import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { MCP_CLIENT_ID } from "../../../mcp/movidesk/app/oauth/clients";
import { openCenciSession, sealCenciSession } from "../../../mcp/movidesk/app/oauth/cenci-session";

test("OAuth exchanges and rotates individual Cencihub sessions without storing the bearer", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(
    "CREATE TABLE oauth_codes (code_hash TEXT PRIMARY KEY, client_id TEXT, redirect_uri TEXT, user_id TEXT, user_email TEXT, scope TEXT, resource TEXT, code_challenge TEXT, code_challenge_method TEXT, expires_at INTEGER);" +
    "CREATE TABLE oauth_users (email TEXT PRIMARY KEY, active INTEGER);" +
    "CREATE TABLE oauth_settings (setting_key TEXT PRIMARY KEY, setting_value INTEGER);" +
    "CREATE TABLE oauth_tokens (token_hash TEXT PRIMARY KEY, client_id TEXT, user_id TEXT, user_email TEXT, scope TEXT, resource TEXT, family_id TEXT, expires_at INTEGER);" +
    "CREATE TABLE oauth_refresh_tokens (token_hash TEXT PRIMARY KEY, family_id TEXT, client_id TEXT, user_id TEXT, user_email TEXT, scope TEXT, resource TEXT, expires_at INTEGER, created_at INTEGER, consumed_at INTEGER, replaced_by_hash TEXT, revoked_at INTEGER);"
  );
  type Statement = { sql: string; values: SQLInputValue[] };
  const db = {
    prepare(sql: string) {
      const statement: Statement = { sql, values: [] };
      return {
        bind(...values: SQLInputValue[]) { statement.values = values; return this; },
        async first<T>() { return (sqlite.prepare(sql).get(...statement.values) as T | undefined) ?? null; },
        statement,
      };
    },
    async batch(items: { statement: Statement }[]) {
      sqlite.exec("BEGIN");
      try {
        const results = items.map(({ statement }) => ({ meta: { changes: Number(sqlite.prepare(statement.sql).run(...statement.values).changes) } }));
        sqlite.exec("COMMIT");
        return results;
      } catch (e) { sqlite.exec("ROLLBACK"); throw e; }
    },
  };
  const hash = async (s: string) => createHash("sha256").update(s).digest("hex");
  const pkce = async (s: string) => createHash("sha256").update(s).digest("base64url");
  const secret = randomBytes(32).toString("base64url");
  const global = globalThis as unknown as { __cenciOAuthTest?: unknown };
  global.__cenciOAuthTest = { env: { DB: db }, hash, pkce, random: () => randomBytes(32).toString("base64url") };
  const previous = process.env.CENCI_SESSION_KEY;
  process.env.CENCI_SESSION_KEY = secret;
  try {
    const libPath = fileURLToPath(new URL("../../../mcp/movidesk/app/oauth/clients.ts", import.meta.url)).replace(/\\/g, "/");
    const bundled = await build({
      entryPoints: [fileURLToPath(new URL("../../../mcp/movidesk/app/oauth/token/route.ts", import.meta.url))],
      bundle: true, write: false, platform: "node", format: "esm",
      plugins: [{ name: "test-oauth-runtime", setup(b) {
        b.onResolve({ filter: /^cloudflare:workers$/ }, () => ({ path: "env", namespace: "test" }));
        b.onResolve({ filter: /^\.\.\/_lib$/ }, () => ({ path: "lib", namespace: "test" }));
        b.onResolve({ filter: /^\.\.\/user-scopes$/ }, () => ({ path: "scopes", namespace: "test" }));
        b.onLoad({ filter: /.*/, namespace: "test" }, ({ path }) => {
          if (path === "env") return { resolveDir: fileURLToPath(new URL("../../../mcp/movidesk/", import.meta.url)), contents: "export const env = globalThis.__cenciOAuthTest.env;" };
          if (path === "scopes") return { resolveDir: fileURLToPath(new URL("../../../mcp/movidesk/", import.meta.url)), contents: "export const areUserScopesEnabled = async () => true; export const scopesEnabledInGrant = async (_db, _email, scope) => scope;" };
          return { resolveDir: fileURLToPath(new URL("../../../mcp/movidesk/", import.meta.url)), contents:
            "export { oauthClient, validRedirectForClient, OFFLINE_ACCESS_SCOPE, REFRESH_TOKEN_TTL_SECONDS } from " + JSON.stringify(libPath) + ";" +
            "export const ensureSchema = async () => {}; export const hash = s => globalThis.__cenciOAuthTest.hash(s);" +
            "export const pkceS256 = s => globalThis.__cenciOAuthTest.pkce(s); export const randomToken = () => globalThis.__cenciOAuthTest.random();" +
            "export const canonicalResource = origin => origin + '/mcp/'; export const json = (data, init) => Response.json(data, init);"
          };
        });
      } }],
    });
    const module = await import("data:text/javascript;base64," + Buffer.from(bundled.outputFiles[0].contents).toString("base64"));
    const resource = "https://iris.example/mcp/";
    const userId = "user-1", clientId = MCP_CLIENT_ID;
    const redirect = "https://chatgpt.com/connector_platform_oauth_redirect";
    const verifier = "v".repeat(43), now = Date.now();
    const session = { token: "synthetic-upstream-bearer", userId, clientId, resource, expiresAt: now + 120000 };
    const code = await sealCenciSession(session, "code", secret);
    sqlite.prepare("INSERT INTO oauth_users VALUES (?, 1)").run("test@example.test");
    sqlite.prepare("INSERT INTO oauth_codes VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(await hash(code), clientId, redirect, userId, "test@example.test", "cencihub:read offline_access", resource, await pkce(verifier), "S256", now + 300000);
    const exchange = async (fields: Record<string, string>) => module.POST(new Request("https://iris.example/oauth/token", {
      method: "POST", body: new URLSearchParams({ client_id: clientId, resource, ...fields }),
    }));
    const grant = { grant_type: "authorization_code", code, redirect_uri: redirect, code_verifier: verifier };
    assert.equal((await exchange({ ...grant, code_verifier: "wrong" })).status, 400);
    const response = await exchange(grant);
    assert.equal(response.status, 200);
    const issued = await response.json() as { access_token: string; refresh_token: string; expires_in: number };
    assert.ok(issued.expires_in <= 120);
    assert.deepEqual(await openCenciSession(issued.access_token, "access", secret, { userId, clientId, resource }), session);
    assert.equal((await exchange(grant)).status, 400);
    const rotatedResponse = await exchange({ grant_type: "refresh_token", refresh_token: issued.refresh_token });
    assert.equal(rotatedResponse.status, 200);
    const rotated = await rotatedResponse.json() as { access_token: string; refresh_token: string };
    assert.deepEqual(await openCenciSession(rotated.access_token, "access", secret, { userId, clientId, resource }), session);
    const stored = JSON.stringify(sqlite.prepare("SELECT * FROM oauth_tokens").all()) + JSON.stringify(sqlite.prepare("SELECT * FROM oauth_refresh_tokens").all());
    assert.ok(!stored.includes(session.token) && !stored.includes(issued.access_token) && !stored.includes(issued.refresh_token));
    assert.equal((await exchange({ grant_type: "refresh_token", refresh_token: issued.refresh_token })).status, 400);
  } finally {
    if (previous === undefined) delete process.env.CENCI_SESSION_KEY; else process.env.CENCI_SESSION_KEY = previous;
    delete global.__cenciOAuthTest;
    sqlite.close();
  }
});

test("authorization requests individual login only on HML and stores only the code hash", async () => {
  const secret = randomBytes(32).toString("base64url");
  const previousSecret = process.env.CENCI_SESSION_KEY;
  const previousFetch = globalThis.fetch;
  process.env.CENCI_SESSION_KEY = secret;
  const inserts: { sql: string; values: unknown[] }[] = [];
  let loginCalls = 0;
  const global = globalThis as unknown as { __cenciOAuthTest?: unknown };
  const db = {
    prepare(sql: string) { return { bind(...values: unknown[]) { return { sql, values }; } }; },
    async batch(items: { sql: string; values: unknown[] }[]) { inserts.push(...items); return []; },
  };
  global.__cenciOAuthTest = { db, user: { userId: "iris-user", email: "test@example.test" },
    hash: async (s: string) => createHash("sha256").update(s).digest("hex") };
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    loginCalls++;
    assert.equal(String(url), "https://cencihubhomologacao.com.br/api/v1/auth/login");
    assert.equal(init?.method, "POST");
    return Response.json({ status: true, access_token: "synthetic-upstream-bearer", expires_in: "3600" });
  }) as typeof fetch;
  try {
    const libPath = fileURLToPath(new URL("../../../mcp/movidesk/app/oauth/clients.ts", import.meta.url)).replace(/\\/g, "/");
    const bundled = await build({
      entryPoints: [fileURLToPath(new URL("../../../mcp/movidesk/app/oauth/authorize/route.ts", import.meta.url))],
      bundle: true, write: false, platform: "node", format: "esm",
      plugins: [{ name: "test-authorize-runtime", setup(b) {
        b.onResolve({ filter: /^\.\.\/_lib$/ }, () => ({ path: "lib", namespace: "test" }));
        b.onResolve({ filter: /^\.\.\/user-scopes$/ }, () => ({ path: "scopes", namespace: "test" }));
        b.onResolve({ filter: /^\.\.\/\.\.\/chatgpt-auth$/ }, () => ({ path: "user", namespace: "test" }));
        b.onLoad({ filter: /.*/, namespace: "test" }, ({ path }) => {
          if (path === "user") return { contents: "export const getChatGPTUser = async () => globalThis.__cenciOAuthTest.user; export const chatGPTSignInPath = () => '/signin';" };
          if (path === "scopes") return { contents: "export const getEnabledUserScopes = async () => ['movidesk:read', 'knowledge:read', 'cencihub:read'];" };
          return { resolveDir: fileURLToPath(new URL("../../../mcp/movidesk/", import.meta.url)), contents:
            "export { oauthClient, validRedirectForClient, validateAuthorizationRequest, grantedOAuthScopes, SUPPORTED_OAUTH_SCOPES } from " + JSON.stringify(libPath) + ";" +
            "export const IRIS_TERMS_VERSION = 'test'; export const canonicalResource = origin => origin + '/mcp/';" +
            "export const db = () => globalThis.__cenciOAuthTest.db; export const ensureSchema = async () => {};" +
            "export const getUserRole = async () => 'support'; export const masterEmails = () => ['test@example.test'];" +
            "export const hash = s => globalThis.__cenciOAuthTest.hash(s); export const randomToken = () => crypto.randomUUID();" +
            "export const json = (data, init) => Response.json(data, init);"
          };
        });
      } }],
    });
    const route = await import("data:text/javascript;base64," + Buffer.from(bundled.outputFiles[0].contents).toString("base64"));
    const origin = "https://beta-mcp-homolog.thngrns.chatgpt.site";
    const resource = origin + "/cenci/mcp/";
    const fields = { client_id: MCP_CLIENT_ID, redirect_uri: "https://chatgpt.com/connector_platform_oauth_redirect",
      state: "state", scope: "cencihub:read", resource, code_challenge: "synthetic-challenge", code_challenge_method: "S256" };
    const irisFields = { ...fields, resource: origin + "/mcp/", scope: "movidesk:read cencihub:read feedback:write" };
    const irisPage = await route.GET(new Request(origin + "/oauth/authorize?" + new URLSearchParams({ ...irisFields, response_type: "code" })));
    const irisHtml = await irisPage.text();
    assert.doesNotMatch(irisHtml, /name="cenci_password"|Conectar Cencihub/);
    assert.match(irisHtml, /Habilitadas na conta e não solicitadas/);
    assert.match(irisHtml, /knowledge:read/);
    assert.match(irisHtml, /Cencihub em conexão separada/);
    assert.match(irisHtml, /cencihub:read/);
    assert.match(irisHtml, /Solicitadas e não habilitadas/);
    assert.match(irisHtml, /feedback:write/);
    const unrequested = await route.GET(new Request(origin + "/oauth/authorize?" + new URLSearchParams({
      ...irisFields, scope: "movidesk:read", response_type: "code",
    })));
    const unrequestedHtml = await unrequested.text();
    const unrequestedSection = unrequestedHtml.split("Habilitadas na conta e não solicitadas")[1]?.split("</ul>")[0] ?? "";
    assert.match(unrequestedSection, /cencihub:read/);
    assert.match(unrequestedSection, /knowledge:read/);
    assert.doesNotMatch(unrequestedHtml, /name="cenci_password"/);
    const irisGrant = await route.POST(new Request(origin + "/oauth/authorize", {
      method: "POST", headers: { origin }, body: new URLSearchParams({ ...irisFields, terms_accepted: "accepted" }),
    }));
    assert.equal(irisGrant.status, 302);
    assert.equal(new URL(irisGrant.headers.get("location")!).searchParams.get("scope"), "movidesk:read");
    assert.equal(loginCalls, 0);
    const page = await route.GET(new Request(origin + "/oauth/authorize?" + new URLSearchParams({ ...fields, response_type: "code" })));
    const html = await page.text();
    assert.match(html, /name="cenci_password"/);
    assert.doesNotMatch(html, /form.requestSubmit/);
    const post = (from: string, host = origin) => route.POST(new Request(host + "/oauth/authorize", {
      method: "POST", headers: { origin: from }, body: new URLSearchParams({ ...fields, terms_accepted: "accepted", connect_cenci: "yes", cenci_email: "test@example.test", cenci_password: "synthetic-password" }),
    }));
    assert.equal((await post("https://evil.example")).status, 400);
    assert.equal((await post("https://beta-mcp.thngrns.chatgpt.site", "https://beta-mcp.thngrns.chatgpt.site")).status, 400);
    assert.equal(loginCalls, 0);
    const response = await post(origin);
    assert.equal(response.status, 302);
    const code = new URL(response.headers.get("location")!).searchParams.get("code")!;
    const session = await openCenciSession(code, "code", secret, { userId: "iris-user", clientId: MCP_CLIENT_ID, resource });
    assert.equal(session?.token, "synthetic-upstream-bearer");
    const stored = JSON.stringify(inserts);
    assert.ok(!stored.includes("synthetic-upstream-bearer") && !stored.includes("synthetic-password") && !stored.includes(code));
    assert.equal(loginCalls, 1);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousSecret === undefined) delete process.env.CENCI_SESSION_KEY; else process.env.CENCI_SESSION_KEY = previousSecret;
    delete global.__cenciOAuthTest;
  }
});
