import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { assertWorkerOwnedMcp, assertIrisResourceMetadata, assertIrisAuthorizationMetadata, assertManagedSignInRedirect, irisResourceScopes } from "../../../scripts/iris-oauth-contract.mjs";

const origin = "https://iris.example";
const resource = { resource: origin + "/mcp/", authorization_servers: [origin], scopes_supported: irisResourceScopes, bearer_methods_supported: ["header"] };
const issuer = {
  issuer: origin, authorization_endpoint: origin + "/oauth/authorize", token_endpoint: origin + "/oauth/token",
  client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true,
  code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"],
  grant_types_supported: ["authorization_code", "refresh_token"], scopes_supported: [...irisResourceScopes, "offline_access"],
};
function login() {
  const url = new URL("https://auth.openai.com/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: "synthetic-site-client", redirect_uri: origin + "/callback", response_type: "code",
    scope: "openid profile email", state: "synthetic-inner-state", nonce: "synthetic-nonce",
    code_challenge: "A".repeat(43), code_challenge_method: "S256",
  }).toString();
  return url;
}

test("both Sites keep MCP owned by the Worker", () => {
  for (const file of ["../../../mcp/movidesk/.openai/hosting.json", "../../../mcp/movidesk-environments/homolog/.openai/hosting.json"]) {
    assertWorkerOwnedMcp(JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8")));
  }
  assert.throws(() => assertWorkerOwnedMcp({ capabilities: ["mcp"] }));
  assert.throws(() => assertWorkerOwnedMcp({ capabilities: "mcp" }));
});

test("discovery rejects the Sites/OpenAI issuer in the MCP resource", () => {
  assertIrisResourceMetadata(resource, origin);
  assertIrisAuthorizationMetadata(issuer, origin);
  assert.throws(() => assertIrisResourceMetadata({ ...resource, authorization_servers: ["https://auth.openai.com"] }, origin));
  assert.throws(() => assertIrisAuthorizationMetadata({ ...issuer, authorization_endpoint: "https://auth.openai.com/api/accounts/authorize" }, origin));
  assert.throws(() => assertIrisAuthorizationMetadata({ ...issuer, token_endpoint: "https://auth.openai.com/api/accounts/oauth/token" }, origin));
});

test("managed login rejects outer connector parameters and callback", () => {
  assertManagedSignInRedirect(login(), origin);
  for (const [key, value] of [
    ["resource", origin + "/mcp/"], ["resource", ""],
    ["redirect_uri", "https://chatgpt.com/connector/oauth/Synthetic"],
    ["scope", "openid email offline_access movidesk:read"],
    ["code_challenge_method", "plain"],
  ]) {
    const url = login();
    url.searchParams.set(key, value);
    assert.throws(() => assertManagedSignInRedirect(url, origin), key);
  }
  const duplicate = login();
  duplicate.searchParams.append("state", "another");
  assert.throws(() => assertManagedSignInRedirect(duplicate, origin));
});

test("discovery preserves the complete OAuth contract", () => {
  for (const patch of [
    { resource: origin + "/mcp" },
    { authorization_servers: [origin, "https://auth.openai.com"] },
    { scopes_supported: irisResourceScopes.slice(1) },
    { bearer_methods_supported: ["query"] },
  ]) assert.throws(() => assertIrisResourceMetadata({ ...resource, ...patch }, origin));
  for (const patch of [
    { issuer: "https://auth.openai.com" },
    { authorization_endpoint: origin + "/oauth/authorize?resource=wrong" },
    { client_id_metadata_document_supported: false },
    { authorization_response_iss_parameter_supported: false },
    { code_challenge_methods_supported: ["plain", "S256"] },
    { token_endpoint_auth_methods_supported: ["client_secret_basic"] },
    { grant_types_supported: ["authorization_code"] },
    { scopes_supported: [...issuer.scopes_supported, "openid"] },
  ]) assert.throws(() => assertIrisAuthorizationMetadata({ ...issuer, ...patch }, origin));
});

test("managed sign-in rejects missing, duplicated or substituted security parameters", () => {
  for (const key of ["client_id", "redirect_uri", "response_type", "scope", "state", "nonce", "code_challenge", "code_challenge_method"]) {
    const missing = login();
    missing.searchParams.delete(key);
    assert.throws(() => assertManagedSignInRedirect(missing, origin), key);
    const duplicated = login();
    duplicated.searchParams.append(key, duplicated.searchParams.get(key));
    assert.throws(() => assertManagedSignInRedirect(duplicated, origin), key);
  }
  const malformed = login();
  malformed.searchParams.set("code_challenge", "short");
  assert.throws(() => assertManagedSignInRedirect(malformed, origin));
  const foreign = login();
  foreign.hostname = "auth.openai.com.example";
  assert.throws(() => assertManagedSignInRedirect(foreign, origin));
});

test("HML accepts its Cencihub scope without allowing it in the default contract", () => {
  const scopes = [...irisResourceScopes, "cencihub:read"];
  const hmlResource = { ...resource, scopes_supported: scopes };
  const hmlIssuer = { ...issuer, scopes_supported: [...scopes, "offline_access"] };
  assertIrisResourceMetadata(hmlResource, origin, scopes);
  assertIrisAuthorizationMetadata(hmlIssuer, origin, scopes);
  assert.throws(() => assertIrisResourceMetadata(hmlResource, origin));
  assert.throws(() => assertIrisAuthorizationMetadata(hmlIssuer, origin));
});
