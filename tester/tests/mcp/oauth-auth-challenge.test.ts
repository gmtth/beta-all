import assert from "node:assert/strict";
import { test } from "node:test";
import { bearerAuthenticateChallenge, mcpAuthorizationError, missingMcpAuthorizationResponse, protectedResourceMetadataUrl } from "../../../mcp/movidesk/worker/oauth-auth-challenge";
import { OFFLINE_ACCESS_SCOPE, SUPPORTED_RESOURCE_SCOPES } from "../../../mcp/movidesk/app/oauth/clients";
import { authorizationServerMetadata, protectedResourceMetadata } from "../../../mcp/movidesk/app/oauth/metadata";

test("invalid token challenge advertises safe reconnection metadata", () => {
  const result = mcpAuthorizationError("invalid_token", "https://iris.example/mcp/", []);
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /Reconecte sua conta/);
  assert.deepEqual(result._meta["mcp/www_authenticate"], [
    `Bearer error="invalid_token", error_description="A conexao expirou ou foi revogada. Reconecte sua conta para continuar.", resource_metadata="https://iris.example/.well-known/oauth-protected-resource"`,
  ]);
});

test("insufficient scope challenge identifies the missing scopes", () => {
  const result = mcpAuthorizationError("insufficient_scope", "https://iris.example/mcp/", ["knowledge:read"]);
  assert.equal(result.isError, true);
  assert.ok(result._meta["mcp/www_authenticate"][0].includes('error="insufficient_scope"'));
  assert.match(result._meta["mcp/www_authenticate"][0], /scope="knowledge:read"/);
  assert.doesNotMatch(JSON.stringify(result), /token|secret|analyst@example/);
  assert.match(result.content[0].text, /autorização não inclui as permissões/);
});

test("step-up challenges include only supported operation scopes for the resource", () => {
  const challenge = bearerAuthenticateChallenge("insufficient_scope", "https://iris.example/mcp/",
    ["movidesk:read", "knowledge:write", "movidesk:read", "offline_access", "cencihub:read"]);
  assert.match(challenge, /scope="movidesk:read knowledge:write"/);
  const cenci = bearerAuthenticateChallenge("insufficient_scope", "https://iris.example/cenci/mcp/",
    ["cencihub:read", "movidesk:read"]);
  assert.match(cenci, /scope="cencihub:read"/);
  assert.match(cenci, /oauth-protected-resource\/cenci\/mcp/);
  assert.doesNotMatch(bearerAuthenticateChallenge("terms_not_accepted", "https://iris.example/mcp/", ["knowledge:read"]), /scope=/);
});

test("all bearer challenge descriptions use ASCII-safe header characters", () => {
  for (const error of ["invalid_token", "insufficient_scope", "terms_not_accepted"] as const) {
    const challenge = bearerAuthenticateChallenge(error, "https://iris.example/mcp/", ["knowledge:read"]);
    assert.match(challenge, /^[\x20-\x7E]+$/);
    assert.ok(!challenge.includes("\r") && !challenge.includes("\n"));
  }
});

test("HTTP 401 uses the same invalid-token challenge and canonical metadata URL", async () => {
  const resource = "https://iris.example/mcp/";
  const response = missingMcpAuthorizationResponse(resource);
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "invalid_token" });
  assert.equal(response.headers.get("www-authenticate"), bearerAuthenticateChallenge("invalid_token", resource));
  assert.match(response.headers.get("www-authenticate") ?? "", /^[\x20-\x7E]+$/);
  assert.match(response.headers.get("www-authenticate") ?? "", /error="invalid_token"/);
  assert.match(response.headers.get("www-authenticate") ?? "", /error_description="[^"]+"/);
  assert.equal(protectedResourceMetadataUrl(resource), "https://iris.example/.well-known/oauth-protected-resource");
});

test("OAuth discovery and protected-resource metadata agree on issuer, scopes, and implemented endpoints", () => {
  const origin = "https://iris.example";
  const scopes = [...SUPPORTED_RESOURCE_SCOPES];
  const resource = protectedResourceMetadata(origin, scopes);
  const authorizationScopes: string[] = [...scopes, OFFLINE_ACCESS_SCOPE];
  const authorization = authorizationServerMetadata(origin, authorizationScopes, ["movidesk-mcp-app"]);
  assert.deepEqual(resource, {
    resource: `${origin}/mcp/`,
    authorization_servers: [origin],
    scopes_supported: scopes,
    bearer_methods_supported: ["header"],
  });
  assert.deepEqual(authorization, {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/oauth/token`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: authorizationScopes,
    token_endpoint_auth_methods_supported: ["none"],
    authorization_response_iss_parameter_supported: true,
    client_id_metadata_document_supported: true,
    client_ids_supported: ["movidesk-mcp-app"],
  });
  assert.ok(!(resource.scopes_supported as readonly string[]).includes(OFFLINE_ACCESS_SCOPE));
});
