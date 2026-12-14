import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";

export const oauthCodes = sqliteTable("oauth_codes", {
  codeHash: text("code_hash").primaryKey(),
  clientId: text("client_id").notNull(),
  redirectUri: text("redirect_uri").notNull(),
  userId: text("user_id").notNull(),
  userEmail: text("user_email"),
  scope: text("scope").notNull(),
  resource: text("resource"),
  codeChallenge: text("code_challenge"),
  codeChallengeMethod: text("code_challenge_method"),
  expiresAt: integer("expires_at").notNull(),
});

export const oauthTokens = sqliteTable("oauth_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  clientId: text("client_id").notNull(),
  userId: text("user_id").notNull(),
  userEmail: text("user_email"),
  scope: text("scope").notNull(),
  resource: text("resource"),
  familyId: text("family_id"),
  expiresAt: integer("expires_at").notNull(),
});

export const oauthRefreshTokens = sqliteTable("oauth_refresh_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  familyId: text("family_id").notNull(),
  clientId: text("client_id").notNull(),
  userId: text("user_id").notNull(),
  userEmail: text("user_email").notNull(),
  scope: text("scope").notNull(),
  resource: text("resource").notNull(),
  expiresAt: integer("expires_at").notNull(),
  createdAt: integer("created_at").notNull(),
  consumedAt: integer("consumed_at"),
  replacedByHash: text("replaced_by_hash"),
  revokedAt: integer("revoked_at"),
}, (table) => [index("oauth_refresh_tokens_family_idx").on(table.familyId)]);

export const mcpToolEvents = sqliteTable("mcp_tool_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  toolName: text("tool_name").notNull(),
  outcome: text("outcome", { enum: ["success", "error"] }).notNull(),
  errorCode: text("error_code"),
  durationMs: integer("duration_ms"),
  httpStatus: integer("http_status"),
  createdAt: integer("created_at").notNull(),
}, (table) => [
  index("mcp_tool_events_created_at_idx").on(table.createdAt),
  index("mcp_tool_events_tool_created_at_idx").on(table.toolName, table.createdAt),
  index("mcp_tool_events_http_status_created_at_idx").on(table.httpStatus, table.createdAt),
]);

export const mcpTasks = sqliteTable("mcp_tasks", {
  taskId: text("task_id").primaryKey(),
  userId: text("user_id").notNull(),
  resource: text("resource").notNull(),
  status: text("status", { enum: ["working", "completed", "cancelled", "failed"] }).notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
  expiresAt: integer("expires_at").notNull(),
  leaseUntil: integer("lease_until").notNull(),
  requestJson: text("request_json"),
  resultJson: text("result_json"),
}, (table) => [index("mcp_tasks_owner_expiry_idx").on(table.userId, table.resource, table.expiresAt)]);

export const mcpResourceEvents = sqliteTable("mcp_resource_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  createdAt: integer("created_at").notNull(),
  kind: text("kind", { enum: ["resource_updated"] }).notNull(),
  uriHash: text("uri_hash").notNull(),
}, (table) => [index("mcp_resource_events_created_at_idx").on(table.createdAt)]);

export const mcpResourceFingerprints = sqliteTable("mcp_resource_fingerprints", {
  uriHash: text("uri_hash").primaryKey(),
  fingerprint: text("fingerprint").notNull(),
  observedAt: integer("observed_at").notNull(),
});
