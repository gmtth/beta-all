import { json, MCP_CLIENT_ID, SUPPORTED_OAUTH_SCOPES } from "../../oauth/_lib";
import { authorizationServerMetadata } from "../../oauth/metadata";
import { oauthScopesForOrigin } from "../../oauth/cenci-session";

export async function GET(request: Request) {
  const issuer = new URL(request.url).origin;
  const scopes = oauthScopesForOrigin(SUPPORTED_OAUTH_SCOPES, issuer);
  return json(authorizationServerMetadata(issuer, scopes, [MCP_CLIENT_ID]), { headers: { "cache-control": "public, max-age=300" } });
}
