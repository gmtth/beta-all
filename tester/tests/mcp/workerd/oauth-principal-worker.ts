import { authorizeOAuthPrincipalWith } from "../../../../mcp/movidesk/app/oauth/principal-authorization";
import { IRIS_TERMS_VERSION, KNOWLEDGE_READ_SCOPE } from "../../../../mcp/movidesk/app/oauth/clients";
import { ensureOAuthSchema } from "../../../../mcp/movidesk/app/oauth/schema";
import { DEFAULT_ACCESS_TOKEN_LIFETIME_MS } from "../../../../mcp/movidesk/app/oauth/token-lifetime";
import { areUserScopesEnabled } from "../../../../mcp/movidesk/app/oauth/user-scopes";

interface Env {
  DB: D1Database;
}

async function hashToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export default {
  async fetch(request: Request, env: Env) {
    if (new URL(request.url).pathname === "/bootstrap") {
      await ensureOAuthSchema(env.DB, DEFAULT_ACCESS_TOKEN_LIFETIME_MS);
      return Response.json({ ready: true, origin: new URL(request.url).origin });
    }

    const { accessToken, requiredScopes } = await request.json() as { accessToken: string; requiredScopes: string[] };
    const result = await authorizeOAuthPrincipalWith({
      accessToken,
      requiredScopes,
      expectedResource: `${new URL(request.url).origin}/mcp/`,
      expectedClientKind: "mcp",
      database: env.DB,
      ensureSchema: () => ensureOAuthSchema(env.DB, DEFAULT_ACCESS_TOKEN_LIFETIME_MS),
      hashToken,
      scopesEnabled: (email, scopes) => areUserScopesEnabled(env.DB, email, scopes),
      termsVersion: IRIS_TERMS_VERSION,
    });
    return Response.json(result);
  },
};
