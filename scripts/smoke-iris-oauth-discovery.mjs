import assert from "node:assert/strict";
import { siteOrigins } from "./sites-environments.mjs";

const target = process.argv[2];
if (!Object.hasOwn(siteOrigins, target)) {
  throw new Error("Uso: node scripts/smoke-iris-oauth-discovery.mjs production|homolog");
}
const origin = siteOrigins[target];
const scopes = ["movidesk:read", "knowledge:read", "knowledge:write", "feedback:write"];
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
    verify(await response.json());
    console.log(`OK ${path}`);
  } catch (error) {
    failures.push(`${path}: ${error.message}`);
  }
}

for (const path of [
  "/.well-known/oauth-protected-resource/mcp",
  "/.well-known/oauth-protected-resource/mcp/",
  "/.well-known/oauth-protected-resource",
  "/mcp/.well-known/oauth-protected-resource",
]) {
  await check(path, (metadata) => {
    assert.deepEqual(metadata.authorization_servers, [origin], "emissor do recurso");
    assert.equal(metadata.resource, origin + "/mcp/");
    assert.deepEqual([...metadata.scopes_supported].sort(), [...scopes].sort());
    assert.deepEqual(metadata.bearer_methods_supported, ["header"]);
  });
}

await check("/.well-known/oauth-authorization-server", (metadata) => {
  assert.equal(metadata.issuer, origin);
  assert.equal(metadata.authorization_endpoint, origin + "/oauth/authorize");
  assert.equal(metadata.token_endpoint, origin + "/oauth/token");
  assert.equal(metadata.client_id_metadata_document_supported, true);
  assert.equal(metadata.authorization_response_iss_parameter_supported, true);
  assert.deepEqual(metadata.code_challenge_methods_supported, ["S256"]);
  assert.deepEqual(metadata.token_endpoint_auth_methods_supported, ["none"]);
  assert.deepEqual([...metadata.grant_types_supported].sort(), ["authorization_code", "refresh_token"]);
  assert.deepEqual([...metadata.scopes_supported].sort(), [...scopes, "offline_access"].sort());
});

if (failures.length) throw new Error(failures.join("\n"));
