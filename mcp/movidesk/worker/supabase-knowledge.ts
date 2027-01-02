import { readKnowledgeSearchSqlState } from "./knowledge-search-sqlstate";
import { QUERY_UPSTREAM_TIMEOUT_MS } from "./query-timeout";
import type { KnowledgeStore, KnowledgeRecordPage, KnowledgeSearchFilters, KnowledgeSearchResult, KnowledgeSourcePage, KnowledgeSourceSummary } from "./knowledge-tools";
import type { MovideskKnowledgeRecord } from "./knowledge-ingest";
import { supabaseRestApiKeyHeaders } from "./supabase-rest-headers";
import {
  DATABASE_BROWSER_TABLES,
  isDatabaseBrowserTable,
  isDatabasePreviewTable,
  parseDatabaseCursor,
  parseDatabasePageSize,
  sanitizeDatabasePreviewRows,
  type DatabaseBrowserTable,
  type DatabasePreviewTable,
} from "./database-browser-contract";
import { KnowledgeImportError } from "./knowledge-import-errors";
import { InvalidKnowledgeResponseError, KnowledgeBackendError, knowledgeBackendErrorForStatus } from "./knowledge-response-errors";

const safeText = (value: unknown) => typeof value === "string" && value.trim() ? value.trim().slice(0, 120) : null;
const safeSourceId = (value: unknown) => typeof value === "string" && value.trim()
  ? value.trim().slice(0, 120)
  : typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? String(value)
    : null;
const safeSearchText = (value: unknown, max: number) => typeof value === "string" && value.trim() && value.length <= max ? value.trim() : null;
const safeAdminText = (value: unknown) => typeof value === "string" || typeof value === "number" ? String(value).trim().slice(0, 180) || null : null;
const safeCount = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
const safeIsoDate = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
const sourceNameKeys = ["display_name", "displayName", "name", "source_name", "sourceName", "system_name", "systemName", "source_system", "source", "system", "slug", "code", "key"];

export type KnowledgeAdminOverview = {
  sources: Array<{ id: string | null; code: string | null; name: string | null; active: boolean; recordCount: number; chunkCount: number }>;
  recordCount: number;
  chunkCount: number;
  recentImports: Array<{ ticketId: string | null; title: string | null; actorEmail: string | null; chunkCount: number; createdAt: string | null }>;
};

export type KnowledgeOverviewDiagnostic = "available" | "configuration_missing" | "invalid_credentials" | "rpc_not_found" | "permission_denied" | "rate_limited" | "service_error" | "request_rejected" | "timeout" | "network_error" | "invalid_response";

export type DatabasePrivilege = { role: string; privileges: string[] };
export type DatabaseBrowserSchema = {
  schema: { name: "beta"; grants: DatabasePrivilege[] };
  missingTables: DatabaseBrowserTable[];
  tables: Array<{
    key: DatabaseBrowserTable;
    previewAllowed: boolean;
    columns: Array<{ name: string; position: number; type: string; nullable: boolean; generated: boolean }>;
    constraints: Array<{ name: string; type: "PRIMARY KEY" | "FOREIGN KEY" | "UNIQUE"; columns: string[]; referencedTable: string | null; referencedColumns: string[] | null }>;
    indexes: Array<{ name: string; method: string; unique: boolean; columns: string[] }>;
    rls: { enabled: boolean; policies: Array<{ name: string; command: "SELECT" | "INSERT" | "UPDATE" | "DELETE" | "ALL" }> };
    grants: DatabasePrivilege[];
  }>;
  rpcs: Array<{ name: string; securityDefiner: boolean; executeRoles: string[] }>;
};
export type DatabaseBrowserPage = { table: DatabasePreviewTable; rows: Array<Record<string, string | number | boolean | null>>; nextCursor: string | null; pageSize: number };
export type DatabaseBrowserDiagnostic = "configuration_missing" | "invalid_credentials" | "rpc_not_found" | "permission_denied" | "rate_limited" | "service_error" | "request_rejected" | "timeout" | "network_error" | "invalid_response";

export class KnowledgeOverviewError extends Error {
  constructor(readonly diagnostic: Exclude<KnowledgeOverviewDiagnostic, "available">) {
    super("Supabase admin overview is unavailable.");
  }
}

export class DatabaseBrowserError extends Error {
  constructor(readonly diagnostic: DatabaseBrowserDiagnostic) {
    super("Supabase database browser is unavailable.");
  }
}

function databaseBrowserDiagnosticForStatus(status: number): DatabaseBrowserDiagnostic {
  return status === 404 ? "rpc_not_found"
    : status === 401 ? "invalid_credentials"
      : status === 403 ? "permission_denied"
      : status === 429 ? "rate_limited"
        : status >= 500 ? "service_error" : "request_rejected";
}

const boundedCatalogText = (value: unknown, max = 120): string | null => typeof value === "string" && value.length > 0 && value.length <= max ? value : null;
const isObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const parsePrivileges = (value: unknown): DatabasePrivilege[] | null => {
  if (!Array.isArray(value)) return null;
  const result: DatabasePrivilege[] = [];
  for (const item of value) {
    if (!isObject(item) || !Array.isArray(item.privileges)) return null;
    const role = boundedCatalogText(item.role, 63);
    const privileges = item.privileges.map((privilege) => boundedCatalogText(privilege, 32));
    if (!role || privileges.some((privilege) => !privilege)) return null;
    result.push({ role, privileges: privileges as string[] });
  }
  return result;
};

function parseDatabaseBrowserSchema(value: unknown): DatabaseBrowserSchema | null {
  if (!isObject(value) || !isObject(value.schema) || value.schema.name !== "beta" || !Array.isArray(value.missing_tables) || !Array.isArray(value.tables) || !Array.isArray(value.rpcs)) return null;
  const schemaGrants = parsePrivileges(value.schema.grants);
  if (!schemaGrants) return null;
  const missingTables = value.missing_tables.map((table) => isDatabaseBrowserTable(table) ? table : null);
  if (missingTables.some((table) => !table) || new Set(missingTables).size !== missingTables.length) return null;
  const tables: DatabaseBrowserSchema["tables"] = [];
  const seen = new Set<DatabaseBrowserTable>();
  for (const item of value.tables) {
    if (!isObject(item) || !isDatabaseBrowserTable(item.key) || seen.has(item.key) || typeof item.preview_allowed !== "boolean" || !Array.isArray(item.columns) || !Array.isArray(item.constraints) || !Array.isArray(item.indexes) || !isObject(item.rls) || typeof item.rls.enabled !== "boolean") return null;
    const tableKey = item.key;
    const expectedPreview = tableKey !== "record_chunk";
    if (item.preview_allowed !== expectedPreview) return null;
    const grants = parsePrivileges(item.grants);
    if (!grants) return null;
    const columns: DatabaseBrowserSchema["tables"][number]["columns"] = [];
    for (const column of item.columns) {
      if (!isObject(column)) return null;
      const name = boundedCatalogText(column.name, 63);
      const type = boundedCatalogText(column.type, 128);
      if (!name || !type || !Number.isInteger(column.position) || typeof column.nullable !== "boolean" || typeof column.generated !== "boolean") return null;
      columns.push({ name, position: column.position as number, type, nullable: column.nullable, generated: column.generated });
    }
    const constraints: DatabaseBrowserSchema["tables"][number]["constraints"] = [];
    for (const constraint of item.constraints) {
      if (!isObject(constraint) || !Array.isArray(constraint.columns)) return null;
      const name = boundedCatalogText(constraint.name, 120);
      const type = constraint.type;
      const columns = constraint.columns.map((column) => boundedCatalogText(column, 63));
      const referencedTable = constraint.referenced_table === null ? null : boundedCatalogText(constraint.referenced_table, 128);
      const referencedColumns = constraint.referenced_columns === null ? null : Array.isArray(constraint.referenced_columns) ? constraint.referenced_columns.map((column) => boundedCatalogText(column, 63)) : undefined;
      if (!name || (type !== "PRIMARY KEY" && type !== "FOREIGN KEY" && type !== "UNIQUE") || columns.some((column) => !column) || referencedTable === undefined || referencedColumns === undefined || referencedColumns?.some((column) => !column)) return null;
      constraints.push({ name, type, columns: columns as string[], referencedTable, referencedColumns: referencedColumns as string[] | null });
    }
    const indexes: DatabaseBrowserSchema["tables"][number]["indexes"] = [];
    for (const index of item.indexes) {
      // PostgreSQL's pg_attribute join returns no rows for expression-only
      // index keys. jsonb_agg then emits null, which is valid catalog data.
      if (!isObject(index) || (index.columns !== null && !Array.isArray(index.columns))) return null;
      const name = boundedCatalogText(index.name, 120);
      const method = boundedCatalogText(index.method, 32);
      const columns = (Array.isArray(index.columns) ? index.columns : []).map((column) => boundedCatalogText(column, 63));
      if (!name || !method || typeof index.unique !== "boolean" || columns.some((column) => !column)) return null;
      indexes.push({ name, method, unique: index.unique, columns: columns as string[] });
    }
    if (!Array.isArray(item.rls.policies)) return null;
    const policies: DatabaseBrowserSchema["tables"][number]["rls"]["policies"] = [];
    for (const policy of item.rls.policies) {
      if (!isObject(policy)) return null;
      const name = boundedCatalogText(policy.name, 120);
      const command = policy.command;
      if (!name || (command !== "SELECT" && command !== "INSERT" && command !== "UPDATE" && command !== "DELETE" && command !== "ALL")) return null;
      policies.push({ name, command });
    }
    seen.add(tableKey);
    tables.push({ key: tableKey, previewAllowed: expectedPreview, columns, constraints, indexes, rls: { enabled: item.rls.enabled, policies }, grants });
  }
  if (seen.size + missingTables.length !== DATABASE_BROWSER_TABLES.length || DATABASE_BROWSER_TABLES.some(({ key }) => seen.has(key) === missingTables.includes(key))) return null;
  const rpcs: DatabaseBrowserSchema["rpcs"] = [];
  for (const item of value.rpcs) {
    if (!isObject(item) || !Array.isArray(item.execute_roles)) return null;
    const name = boundedCatalogText(item.name, 100);
    const executeRoles = item.execute_roles.map((role) => boundedCatalogText(role, 63));
    if (!name || typeof item.security_definer !== "boolean" || executeRoles.some((role) => !role)) return null;
    rpcs.push({ name, securityDefiner: item.security_definer, executeRoles: executeRoles as string[] });
  }
  return { schema: { name: "beta", grants: schemaGrants }, missingTables: missingTables as DatabaseBrowserTable[], tables, rpcs };
}

export class SupabaseKnowledgeStore implements KnowledgeStore {
  private configuration() {
    const projectUrl = process.env.SUPABASE_URL?.trim();
    const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
    if (!projectUrl || !secretKey) throw new KnowledgeImportError("supabase_configuration");
    try {
      const base = new URL(projectUrl);
      if (base.protocol !== "https:" || !base.hostname.endsWith(".supabase.co")) throw new KnowledgeImportError("supabase_configuration");
      return { base, secretKey };
    } catch {
      throw new KnowledgeImportError("supabase_configuration");
    }
  }

  async listSources(limit = 10): Promise<KnowledgeSourceSummary[]> {
    const { base, secretKey } = this.configuration();
    const endpoint = new URL("/rest/v1/source_system", base);
    endpoint.searchParams.set("select", "id,name");
    const boundedLimit = Math.max(1, Math.min(100, Math.floor(limit)));
    endpoint.searchParams.set("limit", String(boundedLimit));

    const response = await fetch(endpoint, {
      method: "GET",
      headers: {
        ...supabaseRestApiKeyHeaders(secretKey),
        Accept: "application/json",
        "Accept-Profile": "beta",
      },
      signal: AbortSignal.timeout(QUERY_UPSTREAM_TIMEOUT_MS),
    });
    if (!response.ok) { const error = knowledgeBackendErrorForStatus(response.status, response.headers.get("retry-after")); await response.body?.cancel(); throw error; }
    let payload: unknown;
    try { payload = await response.json(); }
    catch { throw new InvalidKnowledgeResponseError("invalid_json"); }
    if (!Array.isArray(payload)) throw new InvalidKnowledgeResponseError("unexpected_shape");

    if (payload.length > boundedLimit) throw new InvalidKnowledgeResponseError("response_limit_exceeded");
    return payload.map((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) throw new InvalidKnowledgeResponseError("invalid_row");
      const row = item as Record<string, unknown>;
      const id = safeSourceId(row.id ?? row.source_system_id ?? row.key);
      if (!id) throw new InvalidKnowledgeResponseError("missing_identifier");
      const name = sourceNameKeys.map((key) => safeText(row[key])).find((value) => value !== null) ?? id;
      return { id, name };
    });
  }

  async listSourcePage(limit: number, afterId: number | null): Promise<KnowledgeSourcePage> {
    const { base, secretKey } = this.configuration();
    const endpoint = new URL("/rest/v1/rpc/list_knowledge_sources_v1", base);
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          ...supabaseRestApiKeyHeaders(secretKey),
          Accept: "application/json",
          "Content-Type": "application/json",
          "Content-Profile": "beta",
        },
        body: JSON.stringify({ p_limit: limit, p_after_id: afterId }),
        signal: AbortSignal.timeout(QUERY_UPSTREAM_TIMEOUT_MS),
      });
    } catch (error) {
      throw new KnowledgeBackendError(error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? "timeout" : "network_error");
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw knowledgeBackendErrorForStatus(response.status, response.headers.get("retry-after"));
    }
    let payload: unknown;
    try { payload = await response.json(); }
    catch { throw new InvalidKnowledgeResponseError("invalid_json"); }
    if (!isObject(payload) || !Array.isArray(payload.sources) || typeof payload.has_more !== "boolean"
      || typeof payload.complete !== "boolean" || payload.complete === payload.has_more) {
      throw new InvalidKnowledgeResponseError("unexpected_shape");
    }
    const sources: KnowledgeSourceSummary[] = [];
    for (const value of payload.sources) {
      if (!isObject(value)) throw new InvalidKnowledgeResponseError("invalid_row");
      const id = safeSourceId(value.id);
      const name = safeText(value.name);
      const indexStatus = value.index_status;
      const syncStatus = value.sync_status;
      const lastImportedAt = value.last_imported_at === null ? null : safeIsoDate(value.last_imported_at);
      const latestSourceUpdatedAt = value.latest_source_updated_at === null ? null : safeIsoDate(value.latest_source_updated_at);
      if (!id || !/^\d{1,5}$/.test(id) || !name || typeof value.active !== "boolean"
        || (indexStatus !== "indexed" && indexStatus !== "empty" && indexStatus !== "inactive")
        || (syncStatus !== "not_checked" && syncStatus !== "not_applicable")
        || !Number.isSafeInteger(value.indexed_record_count) || (value.indexed_record_count as number) < 0
        || !Number.isSafeInteger(value.indexed_chunk_count) || (value.indexed_chunk_count as number) < 0
        || (value.last_imported_at !== null && !lastImportedAt)
        || (value.latest_source_updated_at !== null && !latestSourceUpdatedAt)) {
        throw new InvalidKnowledgeResponseError("invalid_row");
      }
      sources.push({
        id, name, active: value.active, indexStatus, syncStatus,
        indexedRecordCount: value.indexed_record_count as number,
        indexedChunkCount: value.indexed_chunk_count as number,
        lastImportedAt, latestSourceUpdatedAt,
      });
    }
    if (sources.length > limit || (payload.has_more && sources.length !== limit)
      || sources.some((source, index) => index > 0 && Number(source.id) <= Number(sources[index - 1].id))) {
      throw new InvalidKnowledgeResponseError("invalid_response");
    }
    return { sources, hasMore: payload.has_more };
  }

  async searchRecords(query: string, limit: number, filters: KnowledgeSearchFilters = {}, offset = 0): Promise<KnowledgeSearchResult[]> {
    const { base, secretKey } = this.configuration();
    const endpoint = new URL("/rest/v1/rpc/search_knowledge_v2", base);
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          ...supabaseRestApiKeyHeaders(secretKey),
          Accept: "application/json",
          "Content-Type": "application/json",
          "Content-Profile": "beta",
        },
        body: JSON.stringify({
          p_query: query,
          p_source_id: filters.sourceId ? Number(filters.sourceId) : null,
          p_record_type: filters.recordType ?? null,
          p_created_from: filters.createdFrom ?? null,
          p_created_to: filters.createdTo ?? null,
          p_limit: limit,
          p_offset: offset,
        }),
        signal: AbortSignal.timeout(QUERY_UPSTREAM_TIMEOUT_MS),
      });
    } catch (error) {
      throw new KnowledgeBackendError(error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? "timeout" : "network_error");
    }
    if (!response.ok) {
      const failure = knowledgeBackendErrorForStatus(response.status, response.headers.get("retry-after"));
      const sqlState = response.status >= 500 ? await readKnowledgeSearchSqlState(response) : null;
      if (response.status < 500) await response.body?.cancel();
      throw new KnowledgeBackendError(failure.diagnostic, failure.status, failure.retryAfterSeconds, sqlState);
    }
    let payload: unknown;
    try { payload = await response.json(); }
    catch { throw new InvalidKnowledgeResponseError(); }
    if (!Array.isArray(payload) || payload.length > limit) throw new InvalidKnowledgeResponseError();
    const results: KnowledgeSearchResult[] = [];
    for (const value of payload) {
      if (!isObject(value)) throw new InvalidKnowledgeResponseError();
      const recordId = safeText(value.record_id);
      const externalId = safeText(value.external_id);
      const protocol = value.protocol === null || value.protocol === undefined ? null : safeText(value.protocol);
      const recordType = safeText(value.record_type);
      const title = safeSearchText(value.title, 500);
      const sourceId = safeSourceId(value.source_id);
      const sourceName = safeText(value.source_name);
      const sectionTitle = typeof value.section_title === "string" && value.section_title.length <= 500 ? value.section_title : null;
      const excerpt = safeSearchText(value.excerpt, 1600);
      const relevance = typeof value.relevance === "number" && Number.isFinite(value.relevance) ? value.relevance : null;
      const sourceCreatedAt = value.source_created_at === null ? null : safeIsoDate(value.source_created_at);
      const sourceUpdatedAt = value.source_updated_at === null ? null : safeIsoDate(value.source_updated_at);
      const importedAt = safeIsoDate(value.imported_at);
      if (!recordId || !externalId || (value.protocol !== null && value.protocol !== undefined && (!protocol || !/^\d{1,30}$/.test(protocol))) || !recordType || !title || !sourceId || !sourceName || sectionTitle === null || !excerpt || relevance === null
          || (value.source_created_at !== null && sourceCreatedAt === null)
          || (value.source_updated_at !== null && sourceUpdatedAt === null) || !importedAt
          || !Number.isSafeInteger(value.chunk_ordinal) || (value.chunk_ordinal as number) < 0) {
        throw new InvalidKnowledgeResponseError();
      }
      results.push({ recordId, externalId, protocol, recordType, title, sourceId, sourceName, sourceCreatedAt, sourceUpdatedAt, importedAt, sectionTitle, chunkOrdinal: value.chunk_ordinal as number, excerpt, relevance });
    }
    return results;
  }

  async getRecord(recordId: string, afterOrdinal: number | null, limit: number): Promise<KnowledgeRecordPage> {
    const { base, secretKey } = this.configuration();
    const endpoint = new URL("/rest/v1/rpc/get_knowledge_record_v1", base);
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          ...supabaseRestApiKeyHeaders(secretKey),
          Accept: "application/json",
          "Content-Type": "application/json",
          "Content-Profile": "beta",
        },
        body: JSON.stringify({ p_record_id: recordId, p_after_ordinal: afterOrdinal, p_limit: limit }),
        signal: AbortSignal.timeout(QUERY_UPSTREAM_TIMEOUT_MS),
      });
    } catch (error) {
      throw new KnowledgeBackendError(error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? "timeout" : "network_error");
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw knowledgeBackendErrorForStatus(response.status, response.headers.get("retry-after"));
    }
    let payload: unknown;
    try { payload = await response.json(); }
    catch { throw new InvalidKnowledgeResponseError("invalid_json"); }
    if (!isObject(payload) || typeof payload.found !== "boolean" || !Array.isArray(payload.chunks)
      || typeof payload.has_indexed_chunks !== "boolean" || typeof payload.has_more !== "boolean"
      || typeof payload.complete !== "boolean" || payload.complete === payload.has_more) {
      throw new InvalidKnowledgeResponseError("unexpected_shape");
    }
    if (!payload.found) {
      if (payload.record !== null || payload.chunks.length !== 0 || payload.has_more || !payload.complete || payload.has_indexed_chunks) {
        throw new InvalidKnowledgeResponseError("invalid_response");
      }
      return { found: false, record: null, chunks: [], hasIndexedChunks: false, hasMore: false };
    }
    if (!isObject(payload.record)) throw new InvalidKnowledgeResponseError("invalid_row");
    const raw = payload.record;
    const internalId = safeSourceId(raw.record_id);
    const externalId = safeSearchText(raw.external_id, 200);
    const recordType = safeText(raw.record_type);
    const title = safeSearchText(raw.title, 500);
    const sourceName = safeText(raw.source_name);
    const classification = raw.classification;
    const status = raw.status === null ? null : safeText(raw.status);
    const protocol = raw.protocol === null ? null : safeText(raw.protocol);
    const sourceCreatedAt = raw.source_created_at === null ? null : safeIsoDate(raw.source_created_at);
    const sourceUpdatedAt = raw.source_updated_at === null ? null : safeIsoDate(raw.source_updated_at);
    const importedAt = safeIsoDate(raw.imported_at);
    if (internalId !== recordId || !externalId || !recordType || !title || !sourceName
      || (classification !== "internal" && classification !== "shareable")
      || (raw.status !== null && !status) || (raw.protocol !== null && !protocol)
      || (raw.source_created_at !== null && !sourceCreatedAt)
      || (raw.source_updated_at !== null && !sourceUpdatedAt) || !importedAt) {
      throw new InvalidKnowledgeResponseError("invalid_row");
    }
    const chunks: KnowledgeRecordPage["chunks"] = [];
    for (const item of payload.chunks) {
      if (!isObject(item) || !Number.isSafeInteger(item.ordinal) || (item.ordinal as number) < 0
        || typeof item.section_title !== "string" || item.section_title.length > 500
        || typeof item.content !== "string" || item.content.length > 50_000) {
        throw new InvalidKnowledgeResponseError("invalid_row");
      }
      chunks.push({ ordinal: item.ordinal as number, sectionTitle: item.section_title, content: item.content });
    }
    if (chunks.length > limit || chunks.some((item, index) => index > 0 && item.ordinal <= chunks[index - 1].ordinal)
      || (chunks.length > 0 && !payload.has_indexed_chunks)
      || (payload.has_more && chunks.length !== limit) || (payload.has_more && payload.chunks.length === 0)) {
      throw new InvalidKnowledgeResponseError("invalid_response");
    }
    return {
      found: true,
      record: { recordId: internalId, externalId, protocol, recordType, title, status, classification, sourceName, sourceCreatedAt, sourceUpdatedAt, importedAt },
      chunks,
      hasIndexedChunks: payload.has_indexed_chunks,
      hasMore: payload.has_more,
    };
  }

  async getAdminOverview(): Promise<KnowledgeAdminOverview> {
    let base: URL;
    let secretKey: string;
    try {
      ({ base, secretKey } = this.configuration());
    } catch {
      throw new KnowledgeOverviewError("configuration_missing");
    }
    const endpoint = new URL("/rest/v1/rpc/get_knowledge_admin_overview", base);
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          ...supabaseRestApiKeyHeaders(secretKey),
          Accept: "application/json",
          "Content-Type": "application/json",
          "Content-Profile": "beta",
        },
        body: "{}",
        signal: AbortSignal.timeout(QUERY_UPSTREAM_TIMEOUT_MS),
      });
    } catch (error) {
      const diagnostic = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? "timeout" : "network_error";
      throw new KnowledgeOverviewError(diagnostic);
    }
    if (!response.ok) {
      const diagnostic = response.status === 404 ? "rpc_not_found"
        : response.status === 401 ? "invalid_credentials"
          : response.status === 403 ? "permission_denied"
          : response.status === 429 ? "rate_limited"
            : response.status >= 500 ? "service_error" : "request_rejected";
      await response.body?.cancel();
      throw new KnowledgeOverviewError(diagnostic);
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new KnowledgeOverviewError("invalid_response");
    }
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new KnowledgeOverviewError("invalid_response");
    const data = payload as Record<string, unknown>;
    const sources = Array.isArray(data.sources) ? data.sources.slice(0, 10).map((value) => {
      const row = value && typeof value === "object" ? value as Record<string, unknown> : {};
      return {
        id: safeAdminText(row.id),
        code: safeAdminText(row.code),
        name: safeAdminText(row.name),
        active: row.active === true,
        recordCount: safeCount(row.record_count),
        chunkCount: safeCount(row.chunk_count),
      };
    }) : [];
    const recentImports = Array.isArray(data.recent_imports) ? data.recent_imports.slice(0, 30).map((value) => {
      const row = value && typeof value === "object" ? value as Record<string, unknown> : {};
      return {
        ticketId: safeAdminText(row.ticket_id),
        title: safeAdminText(row.title),
        actorEmail: safeAdminText(row.actor_email),
        chunkCount: safeCount(row.chunk_count),
        createdAt: safeIsoDate(row.created_at),
      };
    }) : [];
    return {
      sources,
      recordCount: safeCount(data.record_count),
      chunkCount: safeCount(data.chunk_count),
      recentImports,
    };
  }

  async getAdminDatabaseSchema(): Promise<DatabaseBrowserSchema> {
    let base: URL;
    let secretKey: string;
    try {
      ({ base, secretKey } = this.configuration());
    } catch {
      throw new DatabaseBrowserError("configuration_missing");
    }
    const endpoint = new URL("/rest/v1/rpc/get_admin_database_schema", base);
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          ...supabaseRestApiKeyHeaders(secretKey),
          Accept: "application/json",
          "Content-Type": "application/json",
          "Content-Profile": "beta",
        },
        body: "{}",
        signal: AbortSignal.timeout(QUERY_UPSTREAM_TIMEOUT_MS),
      });
    } catch (error) {
      const diagnostic = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? "timeout" : "network_error";
      throw new DatabaseBrowserError(diagnostic);
    }
    if (!response.ok) {
      const diagnostic = databaseBrowserDiagnosticForStatus(response.status);
      await response.body?.cancel();
      throw new DatabaseBrowserError(diagnostic);
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new DatabaseBrowserError("invalid_response");
    }
    const schema = parseDatabaseBrowserSchema(payload);
    if (!schema) throw new DatabaseBrowserError("invalid_response");
    return schema;
  }

  async getAdminDatabasePage(tableValue: unknown, pageSizeValue: string | null, cursorValue: string | null): Promise<DatabaseBrowserPage> {
    if (!isDatabasePreviewTable(tableValue)) throw new DatabaseBrowserError("request_rejected");
    const pageSize = parseDatabasePageSize(pageSizeValue);
    const cursor = parseDatabaseCursor(cursorValue);
    if (pageSize === null || cursor === undefined) throw new DatabaseBrowserError("request_rejected");
    let base: URL;
    let secretKey: string;
    try {
      ({ base, secretKey } = this.configuration());
    } catch {
      throw new DatabaseBrowserError("configuration_missing");
    }
    const endpoint = new URL("/rest/v1/rpc/get_admin_database_page", base);
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          ...supabaseRestApiKeyHeaders(secretKey),
          Accept: "application/json",
          "Content-Type": "application/json",
          "Content-Profile": "beta",
        },
        body: JSON.stringify({ p_table_key: tableValue, p_page_size: pageSize, p_after_id: cursor }),
        signal: AbortSignal.timeout(QUERY_UPSTREAM_TIMEOUT_MS),
      });
    } catch (error) {
      const diagnostic = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError") ? "timeout" : "network_error";
      throw new DatabaseBrowserError(diagnostic);
    }
    if (!response.ok) {
      const diagnostic = databaseBrowserDiagnosticForStatus(response.status);
      await response.body?.cancel();
      throw new DatabaseBrowserError(diagnostic);
    }
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new DatabaseBrowserError("invalid_response");
    }
    if (!isObject(payload) || payload.table !== tableValue || payload.page_size !== pageSize) throw new DatabaseBrowserError("invalid_response");
    const rows = sanitizeDatabasePreviewRows(tableValue, payload.rows);
    const nextCursor = payload.next_cursor === null ? null : parseDatabaseCursor(String(payload.next_cursor));
    if (!rows || rows.length > pageSize || nextCursor === undefined || (nextCursor !== null && rows.length !== pageSize)) throw new DatabaseBrowserError("invalid_response");
    return { table: tableValue, rows, nextCursor, pageSize };
  }

  async importMovideskTicket(record: MovideskKnowledgeRecord, actorEmail: string): Promise<{ recordId: string; chunkCount: number; outcome: "created" | "updated" | "unchanged" }> {
    const { base, secretKey } = this.configuration();
    const endpoint = new URL("/rest/v1/rpc/upsert_movidesk_knowledge_record", base);
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          ...supabaseRestApiKeyHeaders(secretKey),
          Accept: "application/json",
          "Content-Type": "application/json",
          "Content-Profile": "beta",
        },
        body: JSON.stringify({
          p_external_id: record.external_id,
          p_title: record.title,
          p_status: record.status,
          p_source_created_at: record.source_created_at,
          p_source_updated_at: record.source_updated_at,
          p_content_hash: record.content_hash,
          p_attributes: record.attributes,
          p_chunks: record.chunks,
          p_actor_email: actorEmail,
        }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (error) {
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) throw new KnowledgeImportError("supabase_timeout");
      throw new KnowledgeImportError("supabase_network_error");
    }
    if (!response.ok) {
      let errorPayload: Record<string, unknown> = {};
      try {
        const body: unknown = await response.json();
        if (body && typeof body === "object" && !Array.isArray(body)) errorPayload = body as Record<string, unknown>;
      } catch { /* Do not expose or retain a raw provider response. */ }
      const code = typeof errorPayload.code === "string" ? errorPayload.code : "";
      const message = typeof errorPayload.message === "string" ? errorPayload.message.toLowerCase() : "";
      if (code === "40001" && message.includes("stale movidesk ticket revision")) throw new KnowledgeImportError("supabase_revision_conflict");
      if (response.status === 404 || code === "PGRST202" || code === "PGRST204" || code === "42883") throw new KnowledgeImportError("supabase_rpc_unavailable");
      if (response.status === 401 || response.status === 403 || code === "42501") throw new KnowledgeImportError("supabase_permission_denied");
      if (response.status === 429) throw new KnowledgeImportError("supabase_rate_limited");
      if (response.status >= 500) throw new KnowledgeImportError("supabase_unavailable");
      if (code === "22023" && message.includes("movidesk source system is missing or ambiguous")) throw new KnowledgeImportError("supabase_source_not_configured");
      if (response.status >= 400) throw new KnowledgeImportError("supabase_payload_rejected");
      throw new KnowledgeImportError("unexpected");
    }
    let payload: unknown;
    try { payload = await response.json(); }
    catch { throw new KnowledgeImportError("supabase_invalid_response"); }
    const row = payload && typeof payload === "object" && !Array.isArray(payload) ? payload as Record<string, unknown> : {};
    const recordId = safeText(row.record_id);
    const chunkCount = Number(row.chunk_count);
    const outcome = row.outcome;
    if (!recordId || !Number.isInteger(chunkCount) || chunkCount < 1 || chunkCount > 250
      || (outcome !== "created" && outcome !== "updated" && outcome !== "unchanged")) throw new KnowledgeImportError("supabase_invalid_response");
    return { recordId, chunkCount, outcome };
  }
}
