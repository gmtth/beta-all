import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

test("Movidesk proxy distinguishes insufficient scope from an invalid token", async () => {
  const state = globalThis as unknown as { __irisProxyAuthorization?: unknown };
  const previousToken = process.env.MOVIDESK_TOKEN;
  process.env.MOVIDESK_TOKEN = "synthetic-service-token";
  try {
    const bundle = await build({
      entryPoints: [fileURLToPath(new URL("../../../mcp/movidesk/app/api/_movidesk.ts", import.meta.url))],
      bundle: true, write: false, platform: "node", format: "esm",
      plugins: [{ name: "synthetic-authorization", setup(builder) {
        builder.onResolve({ filter: /^\.\.\/oauth\/_lib$/ }, () => ({ path: "lib", namespace: "fixture" }));
        builder.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents:
          'export const OAUTH_SCOPE="movidesk:read", canonicalResource=o=>o+"/mcp/", json=(v,i)=>Response.json(v,i);' +
          'export const authorizeOAuthPrincipal=async()=>globalThis.__irisProxyAuthorization;' }));
      } }],
    });
    const module = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
    const request = () => new Request("https://iris.example/api/persons", { headers: { authorization: "Bearer synthetic" } });
    for (const [reason, status, wire] of [
      ["insufficient_scope", 403, "insufficient_scope"],
      ["invalid_token", 401, "invalid_token"],
      ["terms_not_accepted", 401, "invalid_token"],
    ] as const) {
      state.__irisProxyAuthorization = { authorized: false, error: reason };
      const result = await module.authorizeMovidesk(request());
      assert.equal(result.response.status, status);
      assert.deepEqual(await result.response.json(), { error: wire });
      assert.ok(result.response.headers.get("www-authenticate")?.includes('error="' + wire + '"'));
    }
    state.__irisProxyAuthorization = { authorized: true, principal: { role: "analyst" } };
    const allowed = await module.authorizeMovidesk(request());
    assert.equal("response" in allowed, false);
  } finally {
    delete state.__irisProxyAuthorization;
    if (previousToken === undefined) delete process.env.MOVIDESK_TOKEN; else process.env.MOVIDESK_TOKEN = previousToken;
  }
});
