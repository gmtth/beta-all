import { oauthTokenFailure, SUPPORTED_RESOURCE_SCOPES, type OAuthTokenFailure } from "./clients";

type OAuthAuthorizationDatabase = {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      first<T>(): Promise<T | null>;
    };
  };
};

export type OAuthPrincipal = { email: string; role: string; userId?: string };
export type OAuthPrincipalAuthorization = { authorized: true; principal: OAuthPrincipal } | { authorized: false; error: OAuthTokenFailure };

type OAuthTokenRow = {
  client_id: string;
  user_id: string;
  scope: string;
  expires_at: number;
  user_email: string | null;
  resource: string | null;
};

export async function authorizeOAuthPrincipalWith(options: {
  accessToken: string;
  requiredScopes: string[];
  expectedResource: string;
  expectedClientKind?: "mcp" | "gpt-action";
  database: OAuthAuthorizationDatabase;
  ensureSchema(): Promise<void>;
  hashToken(token: string): Promise<string>;
  scopesEnabled(email: string, scopes: readonly string[]): Promise<boolean>;
  termsVersion: string;
  now?: number;
}): Promise<OAuthPrincipalAuthorization> {
  const { accessToken, requiredScopes, expectedResource, expectedClientKind, database } = options;
  if (!accessToken || !requiredScopes.length || requiredScopes.some((scope) => !(SUPPORTED_RESOURCE_SCOPES as readonly string[]).includes(scope))) {
    return { authorized: false, error: "invalid_token" };
  }

  await options.ensureSchema();
  const row = await database.prepare("SELECT client_id, user_id, scope, expires_at, user_email, resource FROM oauth_tokens WHERE token_hash = ?")
    .bind(await options.hashToken(accessToken))
    .first<OAuthTokenRow>();
  const error = oauthTokenFailure(row, requiredScopes, expectedResource, options.now ?? Date.now(), expectedClientKind);
  const email = row?.user_email?.trim().toLowerCase();
  if (!row || error === "invalid_token" || !row.user_id?.trim() || !email) return { authorized: false, error: "invalid_token" };

  const user = await database.prepare("SELECT role FROM oauth_users WHERE email = ? AND active = 1")
    .bind(email)
    .first<{ role: string }>();
  if (!user?.role) return { authorized: false, error: "invalid_token" };
  if (error) return { authorized: false, error };
  if (!await options.scopesEnabled(email, requiredScopes)) return { authorized: false, error: "insufficient_scope" };

  const acceptance = await database.prepare("SELECT 1 AS accepted FROM oauth_terms_acceptances WHERE user_id = ? AND user_email = ? AND terms_version = ? LIMIT 1")
    .bind(row.user_id.trim(), email, options.termsVersion)
    .first<{ accepted: number }>();
  if (!acceptance) return { authorized: false, error: "terms_not_accepted" };
  return { authorized: true, principal: { email, role: user.role, userId: row.user_id.trim() } };
}
