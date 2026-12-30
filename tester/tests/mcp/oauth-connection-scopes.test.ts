import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { connectionScopesForResource, MCP_CLIENT_ID, SUPPORTED_RESOURCE_SCOPES } from "../../../mcp/movidesk/app/oauth/clients";
import { protectedResourceMetadata } from "../../../mcp/movidesk/app/oauth/metadata";
import { bearerAuthenticateChallenge } from "../../../mcp/movidesk/worker/oauth-auth-challenge";

const resource = "https://iris.example/mcp/";
const full = ["movidesk:read", "movidesk:write", "knowledge:read", "knowledge:write", "feedback:write", "offline_access"];

function challengeScope(error: "invalid_token" | "insufficient_scope", target = resource) {
  return /(?:^|, )scope="([^"]*)"/.exec(bearerAuthenticateChallenge(error, target, ["knowledge:read"]))?.[1].split(" ");
}

test("connection and reconnection discover the full catalog while step-up identifies the operation", () => {
  assert.deepEqual(connectionScopesForResource(resource), full);
  assert.equal(challengeScope("invalid_token"), undefined);
  assert.deepEqual(challengeScope("insufficient_scope"), ["knowledge:read"]);
  assert.equal(challengeScope("invalid_token", "https://iris.example/cenci/mcp/"), undefined);
  assert.equal(challengeScope("insufficient_scope", "https://iris.example/cenci/mcp/"), undefined);
  assert.deepEqual(connectionScopesForResource("https://iris.example/cenci/mcp/"), ["cencihub:read", "offline_access"]);
  assert.deepEqual(connectionScopesForResource("https://iris.example/unknown"), []);
});

test("consent displays requested and unrequested scopes and issues only enabled permissions", async () => {
  const state = globalThis as unknown as { __irisScopeTest?: { enabled: string[]; issued: unknown[][] } };
  const fixture = { enabled: ["movidesk:read", "knowledge:read", "offline_access"], issued: [] as unknown[][] };
  state.__irisScopeTest = fixture;
  try {
    const libPath = fileURLToPath(new URL("../../../mcp/movidesk/app/oauth/clients.ts", import.meta.url)).replace(/\\/g, "/");
    const bundled = await build({
      entryPoints: [fileURLToPath(new URL("../../../mcp/movidesk/app/oauth/authorize/route.ts", import.meta.url))],
      bundle: true, write: false, platform: "node", format: "esm",
      plugins: [{ name: "synthetic-oauth", setup(b) {
        b.onResolve({ filter: /^\.\.\/_lib$/ }, () => ({ path: "lib", namespace: "fixture" }));
        b.onResolve({ filter: /^\.\.\/user-scopes$/ }, () => ({ path: "scopes", namespace: "fixture" }));
        b.onResolve({ filter: /^\.\.\/\.\.\/chatgpt-auth$/ }, () => ({ path: "user", namespace: "fixture" }));
        b.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => {
          if (path === "user") return { contents: "export const getChatGPTUser = async () => ({userId:'synthetic', email:'test@example.invalid'}); export const chatGPTSignInPath = () => '/signin';" };
          if (path === "scopes") return { contents: "export const getEnabledUserScopes = async () => globalThis.__irisScopeTest.enabled;" };
          return { resolveDir: fileURLToPath(new URL("../../../mcp/movidesk/", import.meta.url)), contents:
            "export { oauthClient, validateAuthorizationRequest, grantedOAuthScopes, SUPPORTED_OAUTH_SCOPES } from " + JSON.stringify(libPath) + ";" +
            "export const IRIS_TERMS_VERSION='test', canonicalResource=o=>o+'/mcp/', getUserRole=async()=> 'support', masterEmails=()=>[], ensureSchema=async()=>{}, hash=async()=> 'hash', randomToken=()=> 'synthetic';" +
            "export const json=(data,init)=>Response.json(data,init); export const db=()=>({prepare:sql=>({bind:(...args)=>({sql,args})}),batch:async rows=>{globalThis.__irisScopeTest.issued.push(rows.map(r=>r.args));}});" };
        });
      } }],
    });
    const route = await import("data:text/javascript;base64," + Buffer.from(bundled.outputFiles[0].contents).toString("base64"));
    const fields = { response_type: "code", client_id: MCP_CLIENT_ID, redirect_uri: "https://chatgpt.com/connector_platform_oauth_redirect",
      resource, state: "synthetic-state", code_challenge: "synthetic-challenge", code_challenge_method: "S256" };
    const metadata = protectedResourceMetadata("https://iris.example", SUPPORTED_RESOURCE_SCOPES.filter(s => s !== "cencihub:read"));
    const discovered = [...metadata.scopes_supported, "offline_access"].join(" ");
    for (const requested of [full.join(" "), discovered]) {
      const page = await route.GET(new Request("https://iris.example/oauth/authorize?" + new URLSearchParams({ ...fields, scope: requested })));
      const html = await page.text();
      assert.match(html, /Permiss(?:ões|oes) para esta conex/);
      assert.match(html, /Solicitadas e não habilitadas/);
      assert.match(html, /movidesk:write/);
      assert.ok(html.includes('name="requested_scope" value="' + requested + '"'));
      const consented = /name="scope" value="([^"]*)"/.exec(html)?.[1];
      assert.equal(consented, "movidesk:read knowledge:read offline_access");
      fixture.enabled.push("movidesk:write");
      const result = await route.POST(new Request("https://iris.example/oauth/authorize", {
        method: "POST", body: new URLSearchParams({ ...fields, scope: consented!, requested_scope: requested, terms_accepted: "accepted" }),
      }));
      assert.equal(result.status, 302);
      assert.equal(new URL(result.headers.get("location")!).searchParams.get("scope"), "movidesk:read knowledge:read offline_access");
      fixture.enabled = fixture.enabled.filter(scope => scope !== "movidesk:write");
    }
    const partial = await route.GET(new Request("https://iris.example/oauth/authorize?" + new URLSearchParams({ ...fields, scope: "movidesk:read" })));
    const html = await partial.text();
    assert.match(html, /Habilitadas na conta e não solicitadas/);
    assert.match(html, /knowledge:read/);
    assert.equal(fixture.issued.length, 2);
  } finally { delete state.__irisScopeTest; }
});
