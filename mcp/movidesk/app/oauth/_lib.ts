import { env } from "cloudflare:workers";
import { ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_TTL_SECONDS, IRIS_TERMS_VERSION, clientSecretFor, FEEDBACK_WRITE_SCOPE, GPT_ACTION_CLIENT_ID, KNOWLEDGE_READ_SCOPE, KNOWLEDGE_WRITE_SCOPE, MCP_CLIENT_ID, oauthClient, permissionLabelForScopes, OAUTH_SCOPE, OFFLINE_ACCESS_SCOPE, SUPPORTED_OAUTH_SCOPES, SUPPORTED_RESOURCE_SCOPES, validRedirectForClient, validateAuthorizationRequest, oauthTokenFailure, type OAuthTokenFailure } from "./clients";
import { DEFAULT_ACCESS_TOKEN_LIFETIME_MS } from "./token-lifetime";
import { validToolDuration, validToolHttpStatus } from "../tool-telemetry-math";
import { areUserScopesEnabled } from "./user-scopes";
import { ensureOAuthSchema } from "./schema";

const encoder = new TextEncoder();
export const db = () => env.DB as D1Database;
let toolUsageSchemaPromise: Promise<void> | undefined;
export async function ensureToolUsageSchema() {
  if (!toolUsageSchemaPromise) {
    toolUsageSchemaPromise = db().batch([
      db().prepare("CREATE TABLE IF NOT EXISTS mcp_tool_events (id INTEGER PRIMARY KEY AUTOINCREMENT, tool_name TEXT NOT NULL, outcome TEXT NOT NULL CHECK (outcome IN ('success', 'error')), error_code TEXT, duration_ms INTEGER, http_status INTEGER, user_email TEXT, created_at INTEGER NOT NULL)"),
      db().prepare("CREATE INDEX IF NOT EXISTS mcp_tool_events_created_at_idx ON mcp_tool_events(created_at DESC)"),
      db().prepare("CREATE INDEX IF NOT EXISTS mcp_tool_events_tool_created_at_idx ON mcp_tool_events(tool_name, created_at DESC)"),
    ]).then(async () => {
      for (const column of ["duration_ms", "http_status", "user_email"]) {
        try {
          await db().prepare(`ALTER TABLE mcp_tool_events ADD COLUMN ${column} ${column === "user_email" ? "TEXT" : "INTEGER"}`).run();
        } catch (error) {
          if (!/duplicate column name/i.test(error instanceof Error ? error.message : String(error))) throw error;
        }
      }
      await db().prepare("CREATE INDEX IF NOT EXISTS mcp_tool_events_http_status_created_at_idx ON mcp_tool_events(http_status, created_at DESC)").run();
    }).catch((error) => { toolUsageSchemaPromise = undefined; throw error; });
  }
  await toolUsageSchemaPromise;
}
export async function recordMcpToolEvent(toolName: string, outcome: "success" | "error", errorCode: string | null, durationMs: number | null, httpStatus: number | null, userEmail: string | null) {
  try {
    await ensureToolUsageSchema();
    const now = Date.now();
    await db().batch([
      db().prepare("INSERT INTO mcp_tool_events (tool_name, outcome, error_code, duration_ms, http_status, user_email, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(toolName, outcome, errorCode, validToolDuration(durationMs), outcome === "error" ? validToolHttpStatus(httpStatus) : null, outcome === "error" && userEmail ? userEmail.trim().toLowerCase().slice(0, 254) : null, now),
      db().prepare("DELETE FROM mcp_tool_events WHERE created_at < ?").bind(now - 90 * 24 * 60 * 60 * 1000),
    ]);
  } catch {
    // Telemetry must never make an otherwise successful MCP tool call fail.
  }
}
export async function hash(value: string) { const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value)); return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""); }
export function randomToken() { const bytes = new Uint8Array(32); crypto.getRandomValues(bytes); return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
export function masterEmails() { return (process.env.OAUTH_MASTER_EMAILS ?? "").split(",").map((value) => value.trim().toLowerCase()).filter(Boolean); }
export async function ensureSchema() {
  const database = db();
  await ensureOAuthSchema(database, DEFAULT_ACCESS_TOKEN_LIFETIME_MS);
  for (const email of masterEmails()) await database.prepare("INSERT OR IGNORE INTO oauth_users (email, role, active, created_at) VALUES (?, 'master', 1, ?)").bind(email, Date.now()).run();
}
export async function getUserRole(email: string) { return (await db().prepare("SELECT role FROM oauth_users WHERE email = ? AND active = 1").bind(email.trim().toLowerCase()).first<{ role: string }>())?.role ?? null; }
export async function hasCurrentTermsAcceptance(userId: string, email: string) {
  return Boolean(await db().prepare("SELECT 1 AS accepted FROM oauth_terms_acceptances WHERE user_id = ? AND user_email = ? AND terms_version = ? LIMIT 1")
    .bind(userId.trim(), email.trim().toLowerCase(), IRIS_TERMS_VERSION)
    .first<{ accepted: number }>());
}
export type OAuthPrincipal = { email: string; role: string; userId?: string };
export type OAuthPrincipalAuthorization = { authorized: true; principal: OAuthPrincipal } | { authorized: false; error: OAuthTokenFailure };

export async function authorizeOAuthPrincipal(accessToken: string, requiredScopes: string[], expectedResource: string, expectedClientKind?: "mcp" | "gpt-action"): Promise<OAuthPrincipalAuthorization> {
  if (!accessToken || !requiredScopes.length || requiredScopes.some((scope) => !(SUPPORTED_RESOURCE_SCOPES as readonly string[]).includes(scope))) return { authorized: false, error: "invalid_token" };
  await ensureSchema();
  const row = await db().prepare("SELECT client_id, user_id, scope, expires_at, user_email, resource FROM oauth_tokens WHERE token_hash = ?")
    .bind(await hash(accessToken))
    .first<{ client_id: string; user_id: string; scope: string; expires_at: number; user_email: string | null; resource: string | null }>();
  const error = oauthTokenFailure(row, requiredScopes, expectedResource, Date.now(), expectedClientKind);
  const email = row?.user_email?.trim().toLowerCase();
  if (!row || error === "invalid_token" || !row.user_id?.trim() || !email) return { authorized: false, error: "invalid_token" };
  const role = await getUserRole(email);
  if (!role) return { authorized: false, error: "invalid_token" };
  if (error) return { authorized: false, error };
  if (!await areUserScopesEnabled(db(), email, requiredScopes)) return { authorized: false, error: "insufficient_scope" };
  if (!await hasCurrentTermsAcceptance(row.user_id, email)) return { authorized: false, error: "terms_not_accepted" };
  return { authorized: true, principal: { email, role, userId: row.user_id.trim() } };
}
export async function getAuthorizedOAuthPrincipal(accessToken: string, requiredScopes: string[], expectedResource: string, expectedClientKind?: "mcp" | "gpt-action") {
  const result = await authorizeOAuthPrincipal(accessToken, requiredScopes, expectedResource, expectedClientKind);
  return result.authorized ? result.principal : null;
}
export async function authorizeOAuthScope(accessToken: string, requiredScope: string, expectedResource: string) { return Boolean(await getAuthorizedOAuthPrincipal(accessToken, [requiredScope], expectedResource)); }
export { ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_TTL_SECONDS, IRIS_TERMS_VERSION, clientSecretFor, FEEDBACK_WRITE_SCOPE, GPT_ACTION_CLIENT_ID, KNOWLEDGE_READ_SCOPE, KNOWLEDGE_WRITE_SCOPE, MCP_CLIENT_ID, oauthClient, OAUTH_SCOPE, OFFLINE_ACCESS_SCOPE, SUPPORTED_OAUTH_SCOPES, SUPPORTED_RESOURCE_SCOPES, permissionLabelForScopes, validRedirectForClient, validateAuthorizationRequest, oauthTokenFailure };
export function allowedScopes() { return [...SUPPORTED_OAUTH_SCOPES]; }
export function canonicalResource(origin: string) { return `${origin}/mcp/`; }
export function isMaster(role: string | null) { return role === "master"; }
export function validRedirect(uri: string, requestedClient: string) { return validRedirectForClient(requestedClient, uri, process.env); }
export async function pkceS256(value: string) { const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value)); return btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
export function json(data: unknown, init?: ResponseInit) { return Response.json(data, { ...init, headers: { "Cache-Control": "no-store", ...init?.headers } }); }
