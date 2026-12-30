import assert from "node:assert/strict";
import { test } from "node:test";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { IRIS_TERMS_VERSION, MCP_CLIENT_ID, MOVIDESK_WRITE_SCOPE, OAUTH_SCOPE, SUPPORTED_RESOURCE_SCOPES } from "../../../mcp/movidesk/app/oauth/clients";
import { authorizeOAuthPrincipalWith } from "../../../mcp/movidesk/app/oauth/principal-authorization";
import { registerHealthTools } from "../../../mcp/movidesk/worker/health-tools";

const resource = "https://iris.example/mcp/";
const now = 1_800_000_000_000;

function principal(tokenScopes: string[], enabled: string[], failWrite = false) {
  const database = {
    prepare(sql: string) {
      return { bind() { return { async first<T>() {
        const row = sql.includes("FROM oauth_tokens") ? {
          client_id: MCP_CLIENT_ID, user_id: "synthetic-user", user_email: "test@example.invalid",
          scope: tokenScopes.join(" "), resource, expires_at: now + 60_000,
        } : sql.includes("FROM oauth_users") ? { role: "analyst" } : { accepted: 1 };
        return row as T;
      } }; } };
    },
  };
  return (scopes: string[]) => authorizeOAuthPrincipalWith({
    accessToken: "synthetic-token", requiredScopes: scopes, expectedResource: resource,
    expectedClientKind: "mcp", database, ensureSchema: async () => undefined,
    hashToken: async () => "synthetic-hash", termsVersion: IRIS_TERMS_VERSION, now,
    scopesEnabled: async (_email, required) => {
      if (failWrite && required.includes(MOVIDESK_WRITE_SCOPE)) throw new Error("synthetic failure");
      return required.every(scope => enabled.includes(scope));
    },
  });
}

async function health(authorize: ReturnType<typeof principal>) {
  let handler: ((args: unknown) => Promise<unknown>) | undefined;
  const server = { registerTool(_name: string, _config: unknown, callback: typeof handler) { handler = callback; } };
  registerHealthTools(server as unknown as McpServer, { resource, authorize: scope => authorize([scope]) });
  assert.ok(handler);
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json([]);
  try {
    const result = await handler({ depth: "basic" }) as {
      structuredContent: { authentication: { effectiveScopes: string[]; permissionCheck: string } };
    };
    return result.structuredContent.authentication;
  } finally { globalThis.fetch = previousFetch; }
}

test("health reports Movidesk write only when both token and account authorize it", async () => {
  const scopes = SUPPORTED_RESOURCE_SCOPES.filter(scope => scope !== "cencihub:read");
  const allowed = principal(scopes, scopes);
  const report = await health(allowed);
  assert.deepEqual(report.effectiveScopes, scopes);
  assert.equal(report.permissionCheck, "complete");
  assert.equal((await allowed([OAUTH_SCOPE, MOVIDESK_WRITE_SCOPE])).authorized, true);

  for (const denied of [principal([OAUTH_SCOPE], scopes), principal(scopes, [OAUTH_SCOPE])]) {
    assert.equal((await health(denied)).effectiveScopes.includes(MOVIDESK_WRITE_SCOPE), false);
    assert.deepEqual(await denied([OAUTH_SCOPE, MOVIDESK_WRITE_SCOPE]), { authorized: false, error: "insufficient_scope" });
  }
});

test("health marks an unverified write scope as partial", async () => {
  const scopes = [OAUTH_SCOPE, MOVIDESK_WRITE_SCOPE];
  const report = await health(principal(scopes, scopes, true));
  assert.equal(report.permissionCheck, "partial");
  assert.equal(report.effectiveScopes.includes(MOVIDESK_WRITE_SCOPE), false);
});
