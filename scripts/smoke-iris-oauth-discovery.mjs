import assert from "node:assert/strict";
import { siteOrigins } from "./sites-environments.mjs";
import { assertIrisResourceMetadata, assertIrisAuthorizationMetadata, assertManagedSignInRedirect, irisResourceScopes } from "./iris-oauth-contract.mjs";

const target = process.argv[2];
if (!Object.hasOwn(siteOrigins, target)) {
  throw new Error("Uso: node scripts/smoke-iris-oauth-discovery.mjs production|homolog");
}
const origin = siteOrigins[target];
const scopes = target === "homolog" ? [...irisResourceScopes, "cencihub:read"] : irisResourceScopes;
const failures = [];

async function check(path, verify) {
  try {
    const response = await fetch(origin + path, {
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
      headers: { accept: "application/json" },
    });
    assert.equal(response.status, 200, "status HTTP");
    assert.match(response.headers.get("content-type") ?? "", /^application\/json\b/i);
    verify(await response.json(), origin, path === "/.well-known/oauth-authorization-server" ? scopes : irisResourceScopes);
    console.log("OK " + path);
  } catch (error) {
    failures.push(path + ": " + error.message);
  }
}

for (const path of [
  "/.well-known/oauth-protected-resource/mcp",
  "/.well-known/oauth-protected-resource/mcp/",
  "/.well-known/oauth-protected-resource",
  "/mcp/.well-known/oauth-protected-resource",
]) {
  await check(path, assertIrisResourceMetadata);
}
await check("/.well-known/oauth-authorization-server", assertIrisAuthorizationMetadata);

// A synthetic outer request is carried only as a relative return path.
try {
  const outer = new URL("/oauth/authorize", origin);
  outer.search = new URLSearchParams({
    response_type: "code", client_id: "https://chatgpt.com/oauth/client.json",
    redirect_uri: "https://chatgpt.com/connector/oauth/Synthetic",
    scope: "movidesk:read offline_access", resource: origin + "/mcp/",
    state: "synthetic-outer-state", code_challenge: "A".repeat(43), code_challenge_method: "S256",
  }).toString();
  const signin = new URL("/signin-with-chatgpt", origin);
  signin.searchParams.set("return_to", outer.pathname + outer.search);
  const response = await fetch(signin, { redirect: "manual", signal: AbortSignal.timeout(15_000) });
  assert.equal(response.status, 302, "status do login gerenciado");
  const location = response.headers.get("location");
  assert.ok(location, "redirecionamento do login");
  assertManagedSignInRedirect(location, origin);
  console.log("OK login gerenciado sem parâmetros do OAuth MCP");
} catch (error) {
  // Assertion messages may contain URLs with session parameters.
  failures.push("login gerenciado: contrato de redirecionamento inválido (" + error.name + ")");
}
if (failures.length) throw new Error(failures.join("\n"));
