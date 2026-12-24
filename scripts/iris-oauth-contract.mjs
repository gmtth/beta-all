import assert from "node:assert/strict";

export const irisResourceScopes = ["movidesk:read", "movidesk:write", "knowledge:read", "knowledge:write", "feedback:write"];

export function assertWorkerOwnedMcp(manifest) {
  if (manifest.capabilities !== undefined &&
      (!Array.isArray(manifest.capabilities) || manifest.capabilities.includes("mcp"))) {
    throw new Error("Pré-voo bloqueado: o Worker da Íris é o único servidor OAuth de /mcp. Remova a capability nativa mcp do manifesto Sites.");
  }
}

export function assertIrisResourceMetadata(metadata, origin, scopes = irisResourceScopes) {
  assert.equal(metadata.resource, origin + "/mcp/", "recurso canônico");
  assert.deepEqual(metadata.authorization_servers, [origin], "emissor do recurso");
  assert.deepEqual([...metadata.scopes_supported].sort(), [...scopes].sort(), "escopos do recurso");
  assert.deepEqual(metadata.bearer_methods_supported, ["header"], "transporte do token");
}

export function assertIrisAuthorizationMetadata(metadata, origin, scopes = irisResourceScopes) {
  assert.equal(metadata.issuer, origin, "issuer");
  assert.equal(metadata.authorization_endpoint, origin + "/oauth/authorize", "autorização da Íris");
  assert.equal(metadata.token_endpoint, origin + "/oauth/token", "token da Íris");
  assert.equal(metadata.client_id_metadata_document_supported, true, "CIMD");
  assert.equal(metadata.authorization_response_iss_parameter_supported, true, "identificação do emissor");
  assert.deepEqual(metadata.code_challenge_methods_supported, ["S256"], "PKCE");
  assert.deepEqual(metadata.token_endpoint_auth_methods_supported, ["none"], "cliente público");
  assert.deepEqual([...metadata.grant_types_supported].sort(), ["authorization_code", "refresh_token"]);
  assert.deepEqual([...metadata.scopes_supported].sort(), [...scopes, "offline_access"].sort());
}

// Inspect the first redirect only. Never follow it or log its session parameters.
export function assertManagedSignInRedirect(location, origin) {
  const url = new URL(location, origin);
  assert.equal(url.origin, "https://auth.openai.com", "login gerenciado");
  assert.ok(["/oauth/authorize", "/api/accounts/authorize"].includes(url.pathname), "endpoint de login");
  const params = url.searchParams;
  for (const key of ["client_id", "redirect_uri", "response_type", "scope", "state", "nonce", "code_challenge", "code_challenge_method"]) {
    assert.equal(params.getAll(key).length, 1, "parâmetro de login: " + key);
    assert.ok(params.get(key), "parâmetro vazio: " + key);
  }
  assert.equal(params.get("redirect_uri"), origin + "/callback", "callback do Site");
  assert.equal(params.get("response_type"), "code");
  assert.equal(params.get("code_challenge_method"), "S256");
  assert.match(params.get("code_challenge"), /^[A-Za-z0-9_-]{43,128}$/);
  assert.deepEqual(params.get("scope").split(/\s+/).sort(), ["email", "openid", "profile"], "escopos do login");
  assert.equal(params.has("resource"), false, "resource pertence ao OAuth MCP");
}
