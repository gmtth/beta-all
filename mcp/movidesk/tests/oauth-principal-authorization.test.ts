import assert from "node:assert/strict";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { test } from "node:test";
import { authorizeOAuthPrincipalWith } from "../app/oauth/principal-authorization.js";
import { IRIS_TERMS_VERSION, KNOWLEDGE_READ_SCOPE, KNOWLEDGE_WRITE_SCOPE, MCP_CLIENT_ID, SUPPORTED_OAUTH_SCOPES } from "../app/oauth/clients.js";
import { areUserScopesEnabled } from "../app/oauth/user-scopes.js";

const NOW = 1_800_000_000_000;
const RESOURCE = "https://iris.example/mcp/";
const TOKEN = "synthetic-access-token";
const USER_ID = "synthetic-user-1";

function testDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(`
    CREATE TABLE oauth_tokens (token_hash TEXT PRIMARY KEY, client_id TEXT NOT NULL, user_id TEXT NOT NULL, user_email TEXT, scope TEXT NOT NULL, resource TEXT, expires_at INTEGER NOT NULL);
    CREATE TABLE oauth_users (email TEXT PRIMARY KEY, role TEXT NOT NULL, active INTEGER NOT NULL);
    CREATE TABLE oauth_user_scopes (user_email TEXT NOT NULL, scope TEXT NOT NULL, enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)), updated_at INTEGER NOT NULL, PRIMARY KEY (user_email, scope));
    CREATE TABLE oauth_refresh_tokens (user_email TEXT NOT NULL, scope TEXT NOT NULL, expires_at INTEGER NOT NULL, consumed_at INTEGER, revoked_at INTEGER);
    CREATE TABLE oauth_terms_acceptances (user_id TEXT NOT NULL, user_email TEXT NOT NULL, terms_version TEXT NOT NULL, client_id TEXT NOT NULL, accepted_at INTEGER NOT NULL);
  `);
  const database = {
    prepare(sql: string) {
      const statement: { sql: string; values: SQLInputValue[] } = { sql, values: [] };
      return {
        bind(...values: unknown[]) { statement.values = values as SQLInputValue[]; return this; },
        async first<T>() { return sqlite.prepare(statement.sql).get(...statement.values) as T | undefined ?? null; },
        async all<T>() { return { results: sqlite.prepare(statement.sql).all(...statement.values) as T[] }; },
        async run() { return sqlite.prepare(statement.sql).run(...statement.values); },
      };
    },
    sqlite,
  };
  return database;
}

function seed(database: ReturnType<typeof testDatabase>, overrides: {
  active?: number;
  clientId?: string;
  email?: string;
  expiresAt?: number;
  resource?: string;
  scope?: string;
  acceptedTerms?: string | null;
  enabledScopes?: string[];
} = {}) {
  const email = overrides.email ?? "analyst@example.invalid";
  database.sqlite.prepare("INSERT INTO oauth_users (email, role, active) VALUES (?, 'analyst', ?)").run(email, overrides.active ?? 1);
  database.sqlite.prepare("INSERT INTO oauth_tokens (token_hash, client_id, user_id, user_email, scope, resource, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run("sha256:synthetic-access-token", overrides.clientId ?? MCP_CLIENT_ID, USER_ID, ` ${email.toUpperCase()} `, overrides.scope ?? KNOWLEDGE_READ_SCOPE, overrides.resource ?? RESOURCE, overrides.expiresAt ?? NOW + 60_000);
  for (const scope of SUPPORTED_OAUTH_SCOPES) {
    database.sqlite.prepare("INSERT INTO oauth_user_scopes (user_email, scope, enabled, updated_at) VALUES (?, ?, ?, ?)")
      .run(email, scope, (overrides.enabledScopes ?? [KNOWLEDGE_READ_SCOPE]).includes(scope) ? 1 : 0, NOW);
  }
  if (overrides.acceptedTerms !== null) {
    database.sqlite.prepare("INSERT INTO oauth_terms_acceptances (user_id, user_email, terms_version, client_id, accepted_at) VALUES (?, ?, ?, ?, ?)")
      .run(USER_ID, email, overrides.acceptedTerms ?? IRIS_TERMS_VERSION, MCP_CLIENT_ID, NOW);
  }
}

function authorize(database: ReturnType<typeof testDatabase>, options: {
  token?: string;
  scopes?: string[];
  resource?: string;
  clientKind?: "mcp" | "gpt-action";
  ensureSchema?: () => Promise<void>;
} = {}) {
  return authorizeOAuthPrincipalWith({
    accessToken: options.token ?? TOKEN,
    requiredScopes: options.scopes ?? [KNOWLEDGE_READ_SCOPE],
    expectedResource: options.resource ?? RESOURCE,
    expectedClientKind: options.clientKind ?? "mcp",
    database,
    ensureSchema: options.ensureSchema ?? (async () => undefined),
    hashToken: async (token) => `sha256:${token}`,
    scopesEnabled: (email, scopes) => areUserScopesEnabled(database, email, scopes, NOW),
    termsVersion: IRIS_TERMS_VERSION,
    now: NOW,
  });
}

test("OAuth principal authorization validates the full token, account, scope, and terms chain", async () => {
  const database = testDatabase();
  try {
    seed(database);
    assert.deepEqual(await authorize(database), {
      authorized: true,
      principal: { email: "analyst@example.invalid", role: "analyst", userId: USER_ID },
    });
  } finally { database.sqlite.close(); }
});

test("OAuth principal authorization rejects missing tokens, expiry, resource, and client kind", async (t) => {
  const cases = [
    { name: "unknown token", options: { token: "unknown-token" }, error: "invalid_token" },
    { name: "expired token", seed: { expiresAt: NOW }, error: "invalid_token" },
    { name: "wrong resource", seed: { resource: "https://other.example/mcp/" }, error: "invalid_token" },
    { name: "wrong client kind", options: { clientKind: "gpt-action" as const }, error: "invalid_token" },
  ];
  for (const item of cases) await t.test(item.name, async () => {
    const database = testDatabase();
    try {
      seed(database, item.seed);
      assert.deepEqual(await authorize(database, item.options), { authorized: false, error: item.error });
    } finally { database.sqlite.close(); }
  });
});

test("OAuth principal authorization requires an active account and current account scope grant", async (t) => {
  for (const item of [
    { name: "inactive account", seed: { active: 0 }, scopes: [KNOWLEDGE_READ_SCOPE], error: "invalid_token" },
    { name: "disabled account grant", seed: { enabledScopes: [] }, scopes: [KNOWLEDGE_READ_SCOPE], error: "insufficient_scope" },
    { name: "token lacks required scope", seed: { scope: KNOWLEDGE_WRITE_SCOPE, enabledScopes: [KNOWLEDGE_READ_SCOPE] }, scopes: [KNOWLEDGE_READ_SCOPE], error: "insufficient_scope" },
  ]) await t.test(item.name, async () => {
    const database = testDatabase();
    try {
      seed(database, item.seed);
      assert.deepEqual(await authorize(database, { scopes: item.scopes }), { authorized: false, error: item.error });
    } finally { database.sqlite.close(); }
  });
});

test("OAuth principal authorization requires acceptance of the current terms version", async (t) => {
  for (const acceptedTerms of [null, "old-terms-version"]) await t.test(String(acceptedTerms), async () => {
    const database = testDatabase();
    try {
      seed(database, { acceptedTerms });
      assert.deepEqual(await authorize(database), { authorized: false, error: "terms_not_accepted" });
    } finally { database.sqlite.close(); }
  });
});

test("OAuth principal authorization rejects invalid input before schema access", async () => {
  const database = testDatabase();
  let schemaCalls = 0;
  try {
    seed(database);
    const result = await authorize(database, { token: "", ensureSchema: async () => { schemaCalls += 1; } });
    assert.deepEqual(result, { authorized: false, error: "invalid_token" });
    const unsupported = await authorizeOAuthPrincipalWith({
      accessToken: TOKEN,
      requiredScopes: ["unknown:admin"],
      expectedResource: RESOURCE,
      database,
      ensureSchema: async () => { schemaCalls += 1; },
      hashToken: async (token) => token,
      scopesEnabled: async () => true,
      termsVersion: IRIS_TERMS_VERSION,
      now: NOW,
    });
    assert.deepEqual(unsupported, { authorized: false, error: "invalid_token" });
    assert.equal(schemaCalls, 0);
  } finally { database.sqlite.close(); }
});
