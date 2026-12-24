import { connectionScopesForResource, type OAuthTokenFailure } from "../app/oauth/clients";

const RECONNECTION_DESCRIPTION = "A conexao expirou ou foi revogada. Reconecte sua conta para continuar.";
const SCOPE_DESCRIPTION = "Esta autorizacao nao inclui as permissoes necessarias. Reconecte sua conta para continuar.";
const TERMS_DESCRIPTION = "Leia e aceite os Termos de Uso e o Aviso de Privacidade na tela de autorizacao para continuar.";
const USER_DESCRIPTIONS = {
  invalid_token: "A conexão expirou ou foi revogada. Reconecte sua conta para continuar.",
  insufficient_scope: "Esta autorização não inclui as permissões necessárias. Reconecte sua conta para continuar.",
  terms_not_accepted: "Leia e aceite os Termos de Uso e o Aviso de Privacidade na tela de autorização para continuar.",
} satisfies Record<OAuthTokenFailure, string>;

export function protectedResourceMetadataUrl(resource: string) {
  const url = new URL(resource);
  return new URL(url.pathname === "/cenci/mcp/" ? "/.well-known/oauth-protected-resource/cenci/mcp" : "/.well-known/oauth-protected-resource", url).toString();
}

export function bearerAuthenticateChallenge(error: OAuthTokenFailure, resource: string, requiredScopes: string[] = []) {
  const wireError = error === "terms_not_accepted" ? "invalid_token" : error;
  const description = error === "terms_not_accepted" ? TERMS_DESCRIPTION : error === "insufficient_scope" ? SCOPE_DESCRIPTION : RECONNECTION_DESCRIPTION;
  // Without a scope challenge, clients discover the resource catalog via metadata.
  // A step-up challenge describes only the scopes required by this operation.
  const supported = new Set(connectionScopesForResource(resource));
  const advertised = error === "insufficient_scope"
    ? [...new Set(requiredScopes)].filter(scope => supported.has(scope) && scope !== "offline_access")
    : [];
  const scope = advertised.length ? `, scope="${advertised.join(" ")}"` : "";
  return `Bearer error="${wireError}", error_description="${description}", resource_metadata="${protectedResourceMetadataUrl(resource)}"${scope}`;
}

export function missingMcpAuthorizationResponse(resource: string) {
  return Response.json({ error: "invalid_token" }, {
    status: 401,
    headers: { "WWW-Authenticate": bearerAuthenticateChallenge("invalid_token", resource) },
  });
}

export class McpAuthorizationFailure extends Error {
  constructor(readonly reason: OAuthTokenFailure) {
    super(reason);
    this.name = "McpAuthorizationFailure";
  }
}

export function mcpAuthorizationError(error: OAuthTokenFailure, resource: string, requiredScopes: string[]) {
  const description = USER_DESCRIPTIONS[error];
  const challenge = bearerAuthenticateChallenge(error, resource, requiredScopes);
  return {
    isError: true,
    content: [{ type: "text" as const, text: description }],
    _meta: { "mcp/www_authenticate": [challenge] },
  };
}
