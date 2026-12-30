import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../../../mcp/movidesk/", import.meta.url));

async function loadAuthorize() {
  const result = await build({
    stdin: { contents: 'export { GET } from "./app/oauth/authorize/route";', resolveDir: root },
    bundle: true, platform: "node", format: "esm", write: false,
    plugins: [{
      name: "isolated-oauth-boundary",
      setup(builder) {
        builder.onResolve({ filter: /^(\.\.\/_lib|\.\.\/user-scopes|next\/headers|next\/navigation)$/ }, (args) => ({
          path: args.path, namespace: "isolated",
        }));
        builder.onLoad({ filter: /.*/, namespace: "isolated" }, (args) => {
          if (args.path === "next/headers") return { contents: "export async function headers() { return new Headers(); }" };
          if (args.path === "next/navigation") return { contents: 'export function redirect() { throw Error("unexpected redirect"); }' };
          if (args.path === "../user-scopes") return { contents: 'export function getEnabledUserScopes() { throw Error("unexpected database access"); }' };
          const clients = JSON.stringify(resolve(root, "app/oauth/clients.ts"));
          return { resolveDir: root, contents: `
            export { IRIS_TERMS_VERSION, grantedOAuthScopes, oauthClient, SUPPORTED_OAUTH_SCOPES, validateAuthorizationRequest } from ${clients};
            export function canonicalResource(origin) { return origin + "/mcp/"; }
            export async function ensureSchema() {}
            export function json(body, init) { return Response.json(body, init); }
            export function masterEmails() { return []; }
            export function db() { throw Error("unexpected database access"); }
            export function getUserRole() { throw Error("unexpected user lookup"); }
            export function randomToken() { throw Error("unexpected token issuance"); }
            export function hash() { throw Error("unexpected token hashing"); }
          ` };
        });
      },
    }],
  });
  return import("data:text/javascript;base64," + Buffer.from(result.outputFiles[0].contents).toString("base64")) as Promise<{ GET: (request: Request) => Promise<Response> }>;
}

test("unauthenticated connector authorization preserves the outer request only in the Site return path", async () => {
  const { GET } = await loadAuthorize();
  const origin = "https://iris.example";
  const request = new URL("/oauth/authorize", origin);
  request.search = new URLSearchParams({
    response_type: "code", client_id: "https://chatgpt.com/oauth/client.json",
    redirect_uri: "https://chatgpt.com/connector/oauth/Synthetic",
    scope: "movidesk:read offline_access", resource: origin + "/mcp/",
    state: "synthetic-outer-state", code_challenge: "A".repeat(43), code_challenge_method: "S256",
  }).toString();
  const response = await GET(new Request(request));
  assert.equal(response.status, 302);
  const signin = new URL(response.headers.get("location")!);
  assert.equal(signin.origin, origin);
  assert.equal(signin.pathname, "/signin-with-chatgpt");
  assert.deepEqual([...signin.searchParams.keys()], ["return_to"]);
  const resumed = new URL(signin.searchParams.get("return_to")!, origin);
  assert.equal(resumed.pathname, "/oauth/authorize");
  assert.equal(resumed.search, request.search);
});

test("foreign OpenAI client and mixed identity scopes never start Site login", async () => {
  const { GET } = await loadAuthorize();
  for (const [client, scope] of [
    ["oaiapp_synthetic", "movidesk:read"],
    ["https://chatgpt.com/oauth/client.json", "openid email movidesk:read"],
  ]) {
    const request = new URL("https://iris.example/oauth/authorize");
    request.search = new URLSearchParams({
      response_type: "code", client_id: client, redirect_uri: "https://chatgpt.com/connector/oauth/Synthetic",
      scope, resource: "https://iris.example/mcp/", state: "synthetic",
      code_challenge: "A".repeat(43), code_challenge_method: "S256",
    }).toString();
    const response = await GET(new Request(request));
    assert.equal(response.status, 400);
    assert.equal(response.headers.get("location"), null);
  }
});
