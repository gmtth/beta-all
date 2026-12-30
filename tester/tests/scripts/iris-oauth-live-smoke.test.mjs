import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../../../scripts/smoke-iris-oauth-discovery.mjs", import.meta.url));

// Replace fetch in a child process so the real smoke cannot contact any service.
const fakeFetch = `
const scopes = ["movidesk:read", "movidesk:write", "knowledge:read", "knowledge:write", "feedback:write"];
globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  if (options?.redirect !== "manual") throw Error("redirect must remain manual");
  if (url.hostname === "auth.openai.com") throw Error("external authorization must not be followed");
  const origin = url.origin;
  const environmentScopes = origin.includes("beta-mcp-homolog.") ? [...scopes, "cencihub:read"] : scopes;
  if (origin !== process.env.SMOKE_ORIGIN) throw Error("wrong environment");
  const path = url.pathname;
  if (path === "/signin-with-chatgpt") {
    const nested = new URL(url.searchParams.get("return_to"), origin);
    if (nested.origin !== origin || nested.pathname !== "/oauth/authorize" ||
        !nested.searchParams.get("resource")) throw Error("missing outer request");
    const login = new URL("https://auth.openai.com/oauth/authorize");
    login.search = new URLSearchParams({
      client_id: "synthetic-site-client", redirect_uri: origin + "/callback",
      response_type: "code", scope: "openid profile email", state: "synthetic-session",
      nonce: "synthetic-nonce", code_challenge: "A".repeat(43), code_challenge_method: "S256",
    }).toString();
    if (process.env.SMOKE_FIXTURE === "leaked") login.searchParams.set("resource", nested.searchParams.get("resource"));
    return new Response(null, { status: 302, headers: { location: login.href } });
  }
  if (path === "/.well-known/oauth-authorization-server") {
    return Response.json({
      issuer: process.env.SMOKE_FIXTURE === "wrong-issuer" ? "https://auth.openai.com" : origin,
      authorization_endpoint: origin + "/oauth/authorize", token_endpoint: origin + "/oauth/token",
      client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true,
      code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"],
      grant_types_supported: ["authorization_code", "refresh_token"], scopes_supported: [...environmentScopes, "offline_access"],
    });
  }
  if (["/.well-known/oauth-protected-resource/mcp", "/.well-known/oauth-protected-resource/mcp/",
       "/.well-known/oauth-protected-resource", "/mcp/.well-known/oauth-protected-resource"].includes(path)) {
    return Response.json({ resource: origin + "/mcp/", authorization_servers: [origin],
      scopes_supported: scopes, bearer_methods_supported: ["header"] });
  }
  throw Error("unexpected request");
};`;

function runSmoke(fixture, target = "production") {
  const preload = "data:text/javascript;base64," + Buffer.from(fakeFetch).toString("base64");
  return spawnSync(process.execPath, ["--import", preload, script, target], {
    encoding: "utf8", env: { ...process.env, SMOKE_FIXTURE: fixture,
      SMOKE_ORIGIN: target === "homolog" ? "https://beta-mcp-homolog.thngrns.chatgpt.site" : "https://beta-mcp.thngrns.chatgpt.site" }, timeout: 15_000,
  });
}

test("public smoke validates discovery and first redirect without following authorization", () => {
  for (const target of ["production", "homolog"]) {
    const result = runSmoke("valid", target);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /OK login gerenciado/);
  }
});

test("public smoke fails for a wrong issuer or leaked resource without printing session data", () => {
  for (const fixture of ["wrong-issuer", "leaked"]) {
    const result = runSmoke(fixture);
    assert.notEqual(result.status, 0, fixture);
    assert.doesNotMatch(result.stdout + result.stderr, /synthetic-session|synthetic-site-client/);
  }
});

test("public smoke rejects an unknown environment", () => {
  const result = runSmoke("valid", "unknown");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Uso:/);
});
