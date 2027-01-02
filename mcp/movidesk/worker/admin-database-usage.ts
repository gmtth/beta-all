import { supabaseRestApiKeyHeaders } from "./supabase-rest-headers";
import { QUERY_UPSTREAM_TIMEOUT_MS } from "./query-timeout";

export type DatabaseUsage = {
  measuredAt: string;
  databaseBytes: number;
  sharedKnowledgeBytes: number | null;
  workProcessBytes: number | null;
  otherBytes: number | null;
};

export type DatabaseUsageDiagnostic = "configuration_missing" | "rpc_not_found" | "permission_denied" | "unavailable" | "invalid_response";

export class DatabaseUsageError extends Error {
  constructor(readonly diagnostic: DatabaseUsageDiagnostic) {
    super("Database usage is unavailable.");
  }
}

const bytes = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

export function parseDatabaseUsage(value: unknown): DatabaseUsage | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.measured_at !== "string" || !Number.isFinite(Date.parse(row.measured_at)) || !bytes(row.database_bytes)) return null;
  const fields = [row.shared_knowledge_bytes, row.work_process_bytes, row.other_bytes];
  if (fields.some((value) => value !== null && !bytes(value))) return null;
  const [sharedKnowledgeBytes, workProcessBytes, otherBytes] = fields as Array<number | null>;
  if (sharedKnowledgeBytes !== null && workProcessBytes !== null && otherBytes !== null
    && sharedKnowledgeBytes + workProcessBytes + otherBytes !== row.database_bytes) return null;
  return { measuredAt: new Date(row.measured_at).toISOString(), databaseBytes: row.database_bytes, sharedKnowledgeBytes, workProcessBytes, otherBytes };
}

export async function getAdminDatabaseUsage(): Promise<DatabaseUsage> {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  let base: URL;
  try {
    if (!url || !key) throw new Error();
    base = new URL(url);
    if (base.protocol !== "https:" || !base.hostname.endsWith(".supabase.co")) throw new Error();
  } catch {
    throw new DatabaseUsageError("configuration_missing");
  }
  let response: Response;
  try {
    response = await fetch(new URL("/rest/v1/rpc/get_admin_database_usage_v1", base), {
      method: "POST",
      headers: { ...supabaseRestApiKeyHeaders(key), "Content-Type": "application/json", "Content-Profile": "beta", Accept: "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(QUERY_UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    throw new DatabaseUsageError("unavailable");
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new DatabaseUsageError(response.status === 404 ? "rpc_not_found" : response.status === 401 || response.status === 403 ? "permission_denied" : "unavailable");
  }
  try {
    const data = parseDatabaseUsage(await response.json());
    if (data) return data;
  } catch { /* Return only the safe diagnostic below. */ }
  throw new DatabaseUsageError("invalid_response");
}
