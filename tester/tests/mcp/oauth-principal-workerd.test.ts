import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { createTestMiniflare } from "./miniflare-v4-compat";
import { IRIS_TERMS_VERSION, KNOWLEDGE_READ_SCOPE, MCP_CLIENT_ID } from "../../../mcp/movidesk/app/oauth/clients.js";

const TOKEN_PREFIX = "synthetic-workerd-token-";

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

test("OAuth principal authorization runs inside Workerd against an isolated D1 binding", async (t) => {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL("./workerd/oauth-principal-worker.ts", import.meta.url))],
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    write: false,
  });
  const miniflare = createTestMiniflare({
    modules: true,
    script: bundle.outputFiles[0].text,
    d1Databases: { DB: "iris-oauth-principal-test" },
    d1Persist: false,
    compatibilityDate: "2026-03-01",
  });

  try {
    const bootstrap = await miniflare.dispatchFetch("http://localhost/bootstrap");
    const bootstrapResult = await bootstrap.json() as { ready: boolean; origin: string };
    assert.equal(bootstrapResult.ready, true);
    const database = await miniflare.getD1Database("DB");
    const origin = bootstrapResult.origin;

    async function seed(email: string, options: {
      expiresAt?: number;
      resource?: string;
      acceptedTerms?: string | null;
      enabledReadScope?: boolean;
    } = {}) {
      const userId = `user-${email}`;
      const accessToken = `${TOKEN_PREFIX}${email}`;
      await database.prepare("INSERT INTO oauth_users (email, role, active, created_at) VALUES (?, 'analyst', 1, ?)")
        .bind(email, Date.now()).run();
      await database.prepare("INSERT INTO oauth_tokens (token_hash, client_id, user_id, user_email, scope, resource, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(hashToken(accessToken), MCP_CLIENT_ID, userId, email, KNOWLEDGE_READ_SCOPE, options.resource ?? `${origin}/mcp/`, options.expiresAt ?? Date.now() + 60_000).run();
      await database.prepare("INSERT INTO oauth_user_scopes (user_email, scope, enabled, updated_at) VALUES (?, ?, ?, ?)")
        .bind(email, KNOWLEDGE_READ_SCOPE, options.enabledReadScope === false ? 0 : 1, Date.now()).run();
      if (options.acceptedTerms !== null) {
        await database.prepare("INSERT INTO oauth_terms_acceptances (user_id, user_email, terms_version, client_id, accepted_at) VALUES (?, ?, ?, ?, ?)")
          .bind(userId, email, options.acceptedTerms ?? IRIS_TERMS_VERSION, MCP_CLIENT_ID, Date.now()).run();
      }
      return accessToken;
    }

    async function authorize(accessToken: string) {
      const response = await miniflare.dispatchFetch("http://localhost/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessToken, requiredScopes: [KNOWLEDGE_READ_SCOPE] }),
      });
      assert.equal(response.status, 200);
      return response.json();
    }

    await t.test("accepts a valid account, token hash, current scope, resource, and terms", async () => {
      const accessToken = await seed("valid@example.invalid");
      assert.deepEqual(await authorize(accessToken), {
        authorized: true,
        principal: { email: "valid@example.invalid", role: "analyst", userId: "user-valid@example.invalid" },
      });
    });

    await t.test("rejects an expired token and a token for another resource", async () => {
      const expiredToken = await seed("expired@example.invalid", { expiresAt: Date.now() - 1 });
      const wrongResourceToken = await seed("wrong-resource@example.invalid", { resource: "https://other.example/mcp/" });
      assert.deepEqual(await authorize(expiredToken), { authorized: false, error: "invalid_token" });
      assert.deepEqual(await authorize(wrongResourceToken), { authorized: false, error: "invalid_token" });
    });

    await t.test("requires the current account grant and current terms version", async () => {
      const disabledToken = await seed("disabled@example.invalid", { enabledReadScope: false });
      const staleTermsToken = await seed("stale-terms@example.invalid", { acceptedTerms: "old-terms-version" });
      const missingTermsToken = await seed("missing-terms@example.invalid", { acceptedTerms: null });
      assert.deepEqual(await authorize(disabledToken), { authorized: false, error: "insufficient_scope" });
      assert.deepEqual(await authorize(staleTermsToken), { authorized: false, error: "terms_not_accepted" });
      assert.deepEqual(await authorize(missingTermsToken), { authorized: false, error: "terms_not_accepted" });
    });
  } finally {
    await miniflare.dispose();
  }
});
