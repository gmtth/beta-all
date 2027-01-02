import { supabaseRestApiKeyHeaders } from "./supabase-rest-headers";
import { QUERY_UPSTREAM_TIMEOUT_MS } from "./query-timeout";

export type SourceSample = {
  recordsSampled: number;
  chunksSampled: number;
  textBytesSampled: number;
  complete: boolean;
};

export type DatabaseUsage = {
  measuredAt: string;
  databaseBytes: number;
  sharedKnowledgeBytes: number | null;
  workProcessBytes: number | null;
  otherBytes: number | null;
  sourceSamples?: { movidesk: SourceSample | null; clickup: SourceSample | null };
  quota?: { bytes: number; confirmedAt: string; estimatedRemainingBytes: number } | null;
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
  const result: DatabaseUsage = { measuredAt: new Date(row.measured_at).toISOString(), databaseBytes: row.database_bytes, sharedKnowledgeBytes, workProcessBytes, otherBytes };
  if ("source_samples" in row) {
    if (!row.source_samples || typeof row.source_samples !== "object" || Array.isArray(row.source_samples)) return null;
    const samples = row.source_samples as Record<string, unknown>;
    const parseSample = (value: unknown): SourceSample | null | undefined => {
      if (value === null) return null;
      if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
      const sample = value as Record<string, unknown>;
      if (!bytes(sample.records_sampled) || sample.records_sampled > 50 || !bytes(sample.chunks_sampled)
        || sample.chunks_sampled > sample.records_sampled * 100 || !bytes(sample.text_bytes_sampled)
        || typeof sample.complete !== "boolean") return undefined;
      return { recordsSampled: sample.records_sampled, chunksSampled: sample.chunks_sampled, textBytesSampled: sample.text_bytes_sampled, complete: sample.complete };
    };
    const movidesk = parseSample(samples.movidesk);
    const clickup = parseSample(samples.clickup);
    if (movidesk === undefined || clickup === undefined) return null;
    result.sourceSamples = { movidesk, clickup };
  }
  return result;
}

// Set only after an operator verifies the project quota and its unit.
export function configuredDatabaseQuota(databaseBytes: number, env: Record<string, string | undefined>, projectRef: string) {
  const raw = env.SUPABASE_DATABASE_QUOTA_BYTES?.trim();
  const confirmed = env.SUPABASE_DATABASE_QUOTA_CONFIRMED_AT?.trim();
  if (env.SUPABASE_DATABASE_QUOTA_SCOPE !== "organization_single_project" || env.SUPABASE_DATABASE_QUOTA_PROJECT_REF !== projectRef || !projectRef || !raw || !/^\d+$/.test(raw) || !confirmed) return null;
  const size = Number(raw);
  const timestamp = Date.parse(confirmed);
  if (!Number.isSafeInteger(size) || size <= 0 || !Number.isFinite(timestamp) || timestamp > Date.now()) return null;
  return { bytes: size, confirmedAt: new Date(timestamp).toISOString(), estimatedRemainingBytes: Math.max(0, size - databaseBytes) };
}

let cached: { project: string; expires: number; value: DatabaseUsage } | undefined;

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
  if (cached?.project === base.origin && cached.expires > Date.now()) return cached.value;
  let response: Response;
  try {
    response = await fetch(new URL("/rest/v1/rpc/get_admin_database_usage_v2", base), {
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
    if (data?.sourceSamples) {
      data.quota = configuredDatabaseQuota(data.databaseBytes, process.env, base.hostname.split(".")[0]);
      cached = { project: base.origin, expires: Date.now() + 60_000, value: data };
      return data;
    }
  } catch { /* Return only the safe diagnostic below. */ }
  throw new DatabaseUsageError("invalid_response");
}
