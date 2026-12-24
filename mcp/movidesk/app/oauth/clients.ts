export const MCP_CLIENT_ID = "movidesk-mcp-app";
export const OAUTH_SCOPE = "movidesk:read";
export const MOVIDESK_WRITE_SCOPE = "movidesk:write";
export const KNOWLEDGE_READ_SCOPE = "knowledge:read";
export const KNOWLEDGE_WRITE_SCOPE = "knowledge:write";
export const FEEDBACK_WRITE_SCOPE = "feedback:write";
export const CENCIHUB_READ_SCOPE = "cencihub:read";
export const IRIS_TERMS_VERSION = "2026-12-15-v7";
export const OFFLINE_ACCESS_SCOPE = "offline_access";
export const SUPPORTED_RESOURCE_SCOPES = [OAUTH_SCOPE, MOVIDESK_WRITE_SCOPE, KNOWLEDGE_READ_SCOPE, KNOWLEDGE_WRITE_SCOPE, FEEDBACK_WRITE_SCOPE, CENCIHUB_READ_SCOPE] as const;
export const SUPPORTED_OAUTH_SCOPES = [...SUPPORTED_RESOURCE_SCOPES, OFFLINE_ACCESS_SCOPE] as const;

/** Scopes advertised for a new connection or reconnection to this resource.
 * Account permissions are evaluated separately at consent time. */
export function connectionScopesForResource(resource: string): readonly string[] {
  try {
    const path = new URL(resource).pathname.replace(/\/+$/, "");
    if (path === "/cenci/mcp") return [CENCIHUB_READ_SCOPE, OFFLINE_ACCESS_SCOPE];
    if (path === "/mcp") return SUPPORTED_OAUTH_SCOPES.filter(scope => scope !== CENCIHUB_READ_SCOPE);
  } catch { /* Unknown resources must not advertise scopes. */ }
  return [];
}
export const ACCESS_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
export const REFRESH_TOKEN_TTL_SECONDS = 90 * 24 * 60 * 60;

export type OAuthClient = {
  id: string;
  kind: "mcp";
  requiresPkce: boolean;
  stableRedirect: boolean;
};

export function oauthClient(id: string): OAuthClient | null {
  if (id === MCP_CLIENT_ID) return { id, kind: "mcp", requiresPkce: true, stableRedirect: true };
  if (id === "https://chatgpt.com/oauth/client.json") return { id, kind: "mcp", requiresPkce: true, stableRedirect: true };
  if (/^https:\/\/chatgpt\.com\/oauth\/[A-Za-z0-9_-]+\/client\.json$/.test(id)) return { id, kind: "mcp", requiresPkce: true, stableRedirect: false };
  return null;
}

export type OAuthTokenRecord = {
  client_id: string;
  scope: string;
  expires_at: number;
  user_email: string | null;
  resource: string | null;
};

export type OAuthTokenFailure = "invalid_token" | "insufficient_scope" | "terms_not_accepted";

export function oauthTokenFailure(
  row: OAuthTokenRecord | null,
  requiredScopes: readonly string[],
  expectedResource: string,
  now = Date.now(),
  expectedClientKind?: OAuthClient["kind"],
): OAuthTokenFailure | null {
  if (!row || !requiredScopes.length || !expectedResource) return "invalid_token";
  const client = oauthClient(row.client_id);
  if (!client || (expectedClientKind && client.kind !== expectedClientKind) || !row.user_email?.trim()) return "invalid_token";
  if (!row.resource || row.resource !== expectedResource) return "invalid_token";
  if (!Number.isFinite(row.expires_at) || row.expires_at <= now) return "invalid_token";
  if (requiredScopes.some((scope) => !(SUPPORTED_RESOURCE_SCOPES as readonly string[]).includes(scope))) return "invalid_token";
  const granted = new Set(row.scope.split(/\s+/).filter(Boolean));
  return requiredScopes.some((scope) => !granted.has(scope)) ? "insufficient_scope" : null;
}

/** Validate stored OAuth claims before user lookup or protected data access. */
export function isOAuthTokenRecordValid(
  row: OAuthTokenRecord | null,
  requiredScopes: readonly string[],
  expectedResource: string,
  now = Date.now(),
  expectedClientKind?: OAuthClient["kind"],
) {
  return oauthTokenFailure(row, requiredScopes, expectedResource, now, expectedClientKind) === null;
}

function isOfficialMcpRedirect(uri: string) {
  try {
    const parsed = new URL(uri);
    const connector = parsed.origin === "https://chatgpt.com"
      && (/^\/connector\/oauth\/[A-Za-z0-9_-]+$/.test(parsed.pathname)
        || parsed.pathname === "/connector_platform_oauth_redirect");
    const loopback = parsed.protocol === "http:"
      && parsed.hostname === "127.0.0.1"
      && parsed.port !== ""
      && (/^\/callback\/[A-Za-z0-9_-]+$/.test(parsed.pathname) || parsed.pathname === "/callback")
      && parsed.username === ""
      && parsed.password === ""
      && parsed.search === ""
      && parsed.hash === "";
    return connector || loopback;
  } catch {
    return false;
  }
}

export function supportsScopeRequest(clientId: string, scope: string) {
  const client = oauthClient(clientId);
  if (!client) return false;
  const requested = scope.split(" ").filter(Boolean);
  if (!requested.length || new Set(requested).size !== requested.length) return false;
  return requested.every((item) => (SUPPORTED_OAUTH_SCOPES as readonly string[]).includes(item));
}

/** MCP clients may ask for only the scopes needed by their selected tools; account grants remain the upper bound. */
export function grantedOAuthScopes(requestedScope: string, enabledScopes: readonly string[]) {
  const requested = new Set(requestedScope.split(/\s+/).filter(Boolean));
  return enabledScopes.filter((scope) => requested.has(scope));
}

/** Explain the consent intersection without changing the scopes issued to the client. */
export function summarizeOAuthScopes(requestedScope: string, enabledScopes: readonly string[]) {
  const requested = new Set(requestedScope.split(/\s+/).filter(Boolean));
  const enabled = new Set(enabledScopes);
  return {
    granted: grantedOAuthScopes(requestedScope, enabledScopes),
    enabledNotRequested: SUPPORTED_OAUTH_SCOPES.filter((scope) => enabled.has(scope) && !requested.has(scope)),
    requestedNotEnabled: SUPPORTED_OAUTH_SCOPES.filter((scope) => requested.has(scope) && !enabled.has(scope)),
  };
}

export function validRedirectForClient(clientId: string, uri: string, env: Record<string, string | undefined>) {
  const client = oauthClient(clientId);
  if (!client) return false;
  const official = isOfficialMcpRedirect(uri) && (client.stableRedirect || !uri.endsWith("/connector_platform_oauth_redirect"));
  if (!official) return false;
  const configured = (env.OAUTH_MCP_REDIRECT_URIS ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  return configured.length === 0 ? true : configured.includes(uri);
}

export function permissionLabelForScopes(scope: string) {
  const requested = new Set(scope.split(" ").filter(Boolean));
  const labels: string[] = [];
  if (requested.has(OAUTH_SCOPE)) labels.push("Movidesk · leitura de tickets");
  if (requested.has(MOVIDESK_WRITE_SCOPE)) labels.push("Movidesk · edição de chamados");
  if (requested.has(KNOWLEDGE_READ_SCOPE)) labels.push("Base de conhecimento · leitura");
  if (requested.has(KNOWLEDGE_WRITE_SCOPE)) labels.push("Base de conhecimento · importação solicitada e propostas de processos");
  if (requested.has(CENCIHUB_READ_SCOPE)) labels.push("Cencihub · leitura");
  if (requested.has(FEEDBACK_WRITE_SCOPE)) labels.push("Feedback da Íris · registro de avaliações e lacunas observadas");
  if (requested.has(OFFLINE_ACCESS_SCOPE)) labels.push("Sessão contínua · renovação automática");
  return labels.join(" + ");
}

export function validateAuthorizationRequest(clientId: string, responseType: string, redirectUri: string, scope: string, challenge: string, method: string, env: Record<string, string | undefined>) {
  const client = oauthClient(clientId);
  return Boolean(client && responseType === "code" && supportsScopeRequest(clientId, scope) && validRedirectForClient(clientId, redirectUri, env) && (!client.requiresPkce || (challenge.length > 0 && method === "S256")));
}
