import { registerTicketCreateTool, type CreateClient } from "./movidesk-ticket-create-tool";
import { registerPersonTool } from "./movidesk-person-tool";
import { writeMovideskPerson } from "./movidesk-person-write";
import { registerTicketRelationTool, type RelationPatch } from "./movidesk-ticket-relation-tool";
import { QUERY_UPSTREAM_TIMEOUT_MS } from "./query-timeout";
import { withToolExecutionTrace } from "./mcp-tool-trace";
import { createMovideskTicket, patchMovideskTicket } from "./movidesk-ticket-write";
import { cenciResource, isCenciHmlOrigin } from "../app/oauth/cenci-session";
import { applyMetricResponse, emptyMetricObservation, type MetricSourceObservation, type MetricSourceRead } from "./movidesk-metric-observation";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { acceptedContent, createMcpHandler, fromJsonSchema, inputRequired, inputResponse, McpServer as McpServerV2, ProtocolError, ProtocolErrorCode, type CallToolResult, type ToolAnnotations as ToolAnnotationsV2 } from "@modelcontextprotocol/server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { GET as getTickets } from "../app/api/tickets/route";
import { fetchMovideskBinary, MovideskPayloadTooLargeError, MovideskTimeoutError } from "../app/api/_movidesk";
import { GET as getPersons } from "../app/api/persons/route";
import { GET as getCatalogs } from "../app/api/catalogs/route";
import { GET as getServices } from "../app/api/services/route";
import { authorizeOAuthPrincipal, canonicalResource, db, FEEDBACK_WRITE_SCOPE, KNOWLEDGE_READ_SCOPE, KNOWLEDGE_WRITE_SCOPE, OAUTH_SCOPE, recordMcpToolEvent, SUPPORTED_RESOURCE_SCOPES } from "../app/oauth/_lib";
import { registerKnowledgeTools } from "./knowledge-tools";
import { SupabaseKnowledgeStore } from "./supabase-knowledge";
import { registerWorkProcessTools } from "./work-process-tools";
import { SupabaseWorkProcessStore } from "./supabase-work-processes";
import { registerWorkProcessResources } from "./mcp-work-process-resources";
import { registerIrisPrompts } from "./mcp-prompts";
import { D1ResourceChangeTracker, D1ServerEventBus, workProcessResourceSubscriptionsFromRpc } from "./mcp-runtime-events";
import { handleTaskRequest } from "./mcp-tasks";
import { cleanupExpiredMcpTasks } from "./mcp-task-store";
import { paginateMcpCatalog } from "./mcp-catalog-pagination";
import { registerFeedbackTools } from "./feedback-tools";
import { SupabaseFeedbackStore } from "./supabase-feedback";
import { registerHealthTools } from "./health-tools";
import { registerCenciTools } from "./cenci-tools";
import { CENCIHUB_READ_SCOPE } from "../app/oauth/clients";
import { registerMovideskTools, type MovideskReader } from "./mcp-tools";
import { catalogProbeMaxBytes, registerCatalogProbe } from "./movidesk-catalog-probe";
import { MAX_ATTACHMENT_BYTES } from "./attachment-limits";
import { MovideskProxyError, parseMovideskProxyBody, readMovideskDiagnostic, type MovideskDiagnostic } from "./movidesk-response";
import { exposeToolSecuritySchemes, type ToolSecurityScheme } from "./tool-security-schemes";
import { bearerAuthenticateChallenge, McpAuthorizationFailure, mcpAuthorizationError } from "./oauth-auth-challenge";
import { protectedResourceMetadata as buildProtectedResourceMetadata } from "../app/oauth/metadata";
import { KnowledgeImportError } from "./knowledge-import-errors";
import { resolveMovideskTicketIdentifier } from "./knowledge-ingest";
import { MCP_SERVER_INFO, mcpServerInfo } from "./mcp-identity";
import { hasFormElicitationCapability } from "./mcp-elicitation";
import { registerTicketEditTool } from "./movidesk-ticket-edit-tool";
import type { TicketEditFields } from "./movidesk-ticket-edit-plan";
import { MOVIDESK_WRITE_SCOPE } from "../app/oauth/clients";
import { z } from "zod";

const bearerToken = (authorization: string | null) => authorization?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
const processClarificationSchema = z.object({ detail: z.string().trim().min(3).max(500) }).strict();
const PROCESS_CLARIFICATION_KEY = "work_process_missing_detail";
const modernMcpEventBuses = new WeakMap<object, D1ServerEventBus>();
function modernMcpEventBus(db: D1Database, secret: string): D1ServerEventBus {
  let bus = modernMcpEventBuses.get(db as object);
  if (!bus) { bus = new D1ServerEventBus(db, secret); modernMcpEventBuses.set(db as object, bus); }
  return bus;
}
const json = (data: unknown, init: ResponseInit = {}) => new Response(JSON.stringify(data), { ...init, headers: { "content-type": "application/json", ...(init.headers ?? {}) } });
type TelemetryContext = { waitUntil(promise: Promise<unknown>): void };
const knowledgeImportDiagnostics = new Set([
  "ticket_not_found", "movidesk_unavailable", "ticket_mismatch", "ticket_missing_title", "ticket_missing_content", "ticket_too_large",
  "supabase_configuration", "supabase_rpc_unavailable", "supabase_permission_denied", "supabase_source_not_configured",
  "supabase_payload_rejected", "supabase_rate_limited", "supabase_unavailable", "supabase_timeout", "supabase_network_error",
  "supabase_invalid_response", "unexpected",
]);
const telemetryDiagnostics = new Set(["person_relationships", "person_email", "person_profile", "person_teams", "person_name",
  "person_body_empty", "person_body_non_json", "person_body_unrecognized", "person_body_oversized", "person_body_timeout", "person_body_unreadable", "invalid_upstream_response", "upstream_search_failed", "upstream_ticket_failed", "NOT_FOUND", "UNAUTHENTICATED", "RATE_LIMITED"]);

function toolErrorCode(value: unknown): string {
  const error = value && typeof value === "object" ? value as { name?: unknown; message?: unknown; content?: unknown } : {};
  const name = typeof error.name === "string" ? error.name : "";
  const text = typeof error.message === "string" ? error.message : Array.isArray(error.content)
    ? error.content.map((item) => item && typeof item === "object" && typeof (item as { text?: unknown }).text === "string" ? (item as { text: string }).text : "").join(" ")
    : "";
  const diagnostic = /\(diagnóstico: ([a-z_]+)\)/i.exec(text)?.[1];
  if (diagnostic && (knowledgeImportDiagnostics.has(diagnostic) || telemetryDiagnostics.has(diagnostic))) return diagnostic;
  if (/timeout|timed out|tempo limite/i.test(`${name} ${text}`)) return "timeout";
  if (/autorização|autorizacao|insuficiente|invalid_token|forbidden/i.test(text)) return "authorization";
  if (/inválid|invalid|informe|obrigatório|obrigatoria/i.test(text)) return "validation";
  const status = /\bHTTP\s+([45]\d{2})\b/i.exec(text)?.[1];
  if (status) return Number(status) >= 500 ? "upstream_5xx" : "upstream_4xx";
  return value && typeof value === "object" && (value as { isError?: unknown }).isError === true ? "tool_error" : "handler_exception";
}

function toolHttpStatus(value: unknown): number | null {
  const error = value && typeof value === "object" ? value as { message?: unknown; content?: unknown; structuredContent?: unknown; error?: unknown } : {};
  const structured = error.structuredContent && typeof error.structuredContent === "object"
    ? error.structuredContent as { error?: unknown }
    : error;
  const details = structured.error && typeof structured.error === "object"
    ? structured.error as { status?: unknown }
    : {};
  if (typeof details.status === "number" && Number.isInteger(details.status) && details.status >= 400 && details.status <= 599) return details.status;
  const text = typeof error.message === "string" ? error.message : Array.isArray(error.content)
    ? error.content.map((item) => item && typeof item === "object" && typeof (item as { text?: unknown }).text === "string" ? (item as { text: string }).text : "").join(" ")
    : "";
  const status = /\bHTTP\s+([45]\d{2})\b/i.exec(text)?.[1];
  return status ? Number(status) : null;
}

function instrumentToolUsage(server: McpServer, accessToken: string, resource: string, context?: TelemetryContext, taskCleanupDatabase?: D1Database) {
  const schemesByTool = new Map<string, ToolSecurityScheme[]>();
  return Object.assign(Object.create(server), {
    registerTool(name: string, config: unknown, handler: (...args: any[]) => Promise<any>) {
      const schemes = (config as { securitySchemes?: ToolSecurityScheme[] }).securitySchemes;
      if (schemes) schemesByTool.set(name, schemes);
      const requiredScopes = schemes?.flatMap((scheme) => scheme.type === "oauth2" ? scheme.scopes : []) ?? [];
      const explicitlyPublic = Boolean(schemes?.length && schemes.every((scheme) => scheme.type === "noauth"));
      return server.registerTool(name, config as any, async (...args: any[]) => {
        const startedAt = performance.now();
        let outcome: "success" | "error" = "success";
        let errorCode: string | null = null;
        let httpStatus: number | null = null;
        let userEmail: string | null = null;
        const traceWrite = name === "movidesk_create_ticket" || name === "movidesk_update_ticket" || name === "movidesk_update_ticket_relation" || name === "movidesk_manage_person" || name === "knowledge_import_movidesk_ticket";
        let traceId: string | null = traceWrite ? crypto.randomUUID() : null;
        const finish = (result: any) => traceWrite && traceId ? withToolExecutionTrace(result, traceId) : result;
        try {
          if (!schemes?.length) {
            outcome = "error";
            errorCode = "authorization";
            return finish(mcpAuthorizationError("invalid_token", resource, []));
          }
          if (!explicitlyPublic) {
            const authorization = await authorizeOAuthPrincipal(accessToken, requiredScopes, resource, "mcp");
            if (!authorization.authorized) {
              outcome = "error";
              errorCode = "authorization";
              return finish(mcpAuthorizationError(authorization.error, resource, requiredScopes));
            }
            userEmail = authorization.principal.email;
          }
          if (name === "iris_health_check" || name === "cenci_health_check") {
            traceId = crypto.randomUUID();
            const previousExtra = args.length && args[args.length - 1] && typeof args[args.length - 1] === "object"
              ? args[args.length - 1] as Record<string, unknown>
              : {};
            args = [...args.slice(0, -1), { ...previousExtra, traceId }];
          }
          let result = await handler(...args);
          const resultTrace = result?.structuredContent && typeof result.structuredContent === "object"
            ? (result.structuredContent as { traceId?: unknown }).traceId : undefined;
          if (typeof resultTrace === "string" && z.string().uuid().safeParse(resultTrace).success) traceId = resultTrace;
          if (result?.isError) {
            outcome = "error";
            errorCode = toolErrorCode(result);
            httpStatus = toolHttpStatus(result);
            const errorDetails = result.structuredContent && typeof result.structuredContent === "object"
              ? (result.structuredContent as { error?: { traceId?: unknown } }).error
              : undefined;
            if (typeof errorDetails?.traceId === "string" && z.string().uuid().safeParse(errorDetails.traceId).success) traceId = errorDetails.traceId;
          }
          return finish(result);
        } catch (error) {
          outcome = "error";
          errorCode = toolErrorCode(error);
          httpStatus = toolHttpStatus(error);
          if (error instanceof McpAuthorizationFailure) return finish(mcpAuthorizationError(error.reason, resource, requiredScopes));
          throw error;
        } finally {
          const cleanupDatabase = taskCleanupDatabase ?? db();
          const persistence = recordMcpToolEvent(name, outcome, errorCode, performance.now() - startedAt, httpStatus, userEmail, traceId)
            .then(() => cleanupExpiredMcpTasks(cleanupDatabase))
            .catch(() => undefined);
          if (context) context.waitUntil(persistence);
          else await persistence;
        }
      });
    },
    exposeSecuritySchemes() { exposeToolSecuritySchemes(server, schemesByTool); },
  }) as McpServer & { exposeSecuritySchemes(): void };
}

class LocalMovideskClient implements MovideskReader {
  constructor(private readonly resourceOrigin: string) {}

  private async get(resource: "tickets" | "persons" | "services" | "catalogs", params: Record<string, string | number | boolean | undefined>, accessToken: string, signal?: AbortSignal, observation?: MetricSourceObservation) {
    const url = new URL(`/api/${resource}`, this.resourceOrigin);
    for (const [key, value] of Object.entries(params)) if (value !== undefined) url.searchParams.set(key, String(value));
    const request = new Request(url, { headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" }, signal });
    const response = resource === "tickets" ? await getTickets(request) : resource === "persons" ? await getPersons(request) : resource === "catalogs" ? await getCatalogs(request) : await getServices(request);
    if (!response) throw new Error("Movidesk route returned no response");
    if (observation) applyMetricResponse(observation, response);
    const text = await response.text();
    const data = parseMovideskProxyBody(text, response.ok);
    if (data && typeof data === "object" && (data as { error?: unknown }).error === "invalid_token") throw new McpAuthorizationFailure("invalid_token");
    if (data && typeof data === "object" && (data as { error?: unknown }).error === "insufficient_scope") throw new McpAuthorizationFailure("insufficient_scope");
    if (data && typeof data === "object" && (data as { error?: unknown }).error === "forbidden") throw new McpAuthorizationFailure("invalid_token");
    if (!response.ok) {
      const upstreamCode = data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string" ? String((data as { error: string }).error) : "";
      const isProxyNotFound = upstreamCode === "ticket_not_found";
      const retryHeader = response.headers.get("retry-after");
      const retryAfter = response.status === 429 && retryHeader !== null ? Number(retryHeader) : Number.NaN;
      const retryAfterSeconds = Number.isInteger(retryAfter) && retryAfter >= 0 && retryAfter <= 3600 ? retryAfter : null;
      const diagnostic = readMovideskDiagnostic(data && typeof data === "object" ? (data as { diagnostic?: unknown }).diagnostic : undefined);
      const origin = isProxyNotFound || diagnostic && diagnostic.stage !== "upstream_http" ? "movidesk_proxy" : "movidesk_api";
      throw new MovideskProxyError(isProxyNotFound ? "NOT_FOUND" : upstreamCode || "UPSTREAM_HTTP_ERROR", response.status, origin, retryAfterSeconds, diagnostic);
    }
    return data;
  }
  getTicket(id: string, accessToken: string, signal?: AbortSignal, includePast = false, expandCustomFields = false, expandIdentity = false) {
    const expansions = [expandCustomFields ? "customFieldValues($expand=items)" : "", expandIdentity ? "clients,createdBy" : ""].filter(Boolean);
    return this.get("tickets", { id, include_past: includePast || undefined,
      expand: expansions.join(",") || undefined }, accessToken, signal);
  }
  async getAttachment(id: string, accessToken: string, signal?: AbortSignal) {
    const token = process.env.MOVIDESK_TOKEN;
    if (!token) throw new MovideskAttachmentFailure("upstream_unavailable", 503, null, { stage: "configuration", upstreamHttpStatus: null });
    const target = new URL("https://api.movidesk.com/public/v1/storage/download");
    target.searchParams.set("token", token);
    target.searchParams.set("id", id);
    try {
      const { response, bytes } = await fetchMovideskBinary(target, { headers: { Accept: "*/*" } }, MAX_ATTACHMENT_BYTES, signal, QUERY_UPSTREAM_TIMEOUT_MS);
      if (response.status === 404) throw new MovideskAttachmentFailure("attachment_not_found_or_invalid_upstream_credentials", 404, null);
      if (response.status === 429) {
        const retryHeader = response.headers.get("retry-after");
        const retryAfter = retryHeader === null ? Number.NaN : Number(retryHeader);
        throw new MovideskAttachmentFailure("rate_limited", 429, Number.isInteger(retryAfter) && retryAfter >= 0 && retryAfter <= 3600 ? retryAfter : null);
      }
      if (!response.ok) throw new MovideskAttachmentFailure("upstream_unavailable", response.status >= 500 ? response.status : 502, null, { stage: "upstream_http", upstreamHttpStatus: response.status });
      if (!bytes) throw new MovideskAttachmentFailure("invalid_upstream_response", 502, null);
      const declaredMimeType = response.headers.get("content-type")?.split(";", 1)[0]?.trim() ?? "";
      const mimeType = /^[A-Za-z0-9!#$&^_.+-]+\/[A-Za-z0-9!#$&^_.+-]+$/.test(declaredMimeType) ? declaredMimeType : "application/octet-stream";
      return { bytes, mimeType };
    } catch (error) {
      if (error instanceof MovideskAttachmentFailure) throw error;
      if (error instanceof MovideskPayloadTooLargeError) throw new MovideskAttachmentFailure("attachment_too_large", 413, null);
      if (error instanceof MovideskTimeoutError) throw new MovideskAttachmentFailure("timeout", 504, null);
      throw new MovideskAttachmentFailure("upstream_unavailable", 502, null, { stage: "connection_failed", upstreamHttpStatus: null });
    }
  }
  async getTicketForKnowledge(id: string, accessToken: string) {
    const lookup = async (kind: "id" | "protocol", value: string): Promise<unknown | null> => {
      const params = { [kind]: value };
      try { return await this.get("tickets", params, accessToken); }
      catch (error) {
        if (error instanceof McpAuthorizationFailure) throw error;
        if (!(error instanceof Error) || !error.message.includes("HTTP 404")) throw new KnowledgeImportError("movidesk_unavailable");
        try { return await this.get("tickets", { ...params, include_past: true }, accessToken); }
        catch (pastError) {
          if (pastError instanceof McpAuthorizationFailure) throw pastError;
          if (pastError instanceof Error && pastError.message.includes("HTTP 404")) return null;
          throw new KnowledgeImportError("movidesk_unavailable");
        }
      }
    };
    // A numeric identifier may be a protocol; try internal ID first, then protocol.
    return resolveMovideskTicketIdentifier(id, lookup);
  }
  searchTickets(params: Record<string, string | number | boolean | undefined>, accessToken: string, signal?: AbortSignal) { return this.get("tickets", params, accessToken, signal); }
  async searchMetricTickets(params: Record<string, string | number | boolean | undefined>, accessToken: string): Promise<MetricSourceRead> {
    const observation = emptyMetricObservation("unknown");
    const started = performance.now();
    try {
      const data = await this.get("tickets", { ...params, metric_diagnostics: true }, accessToken, undefined, observation);
      return { data, observation };
    } catch (error) {
      return { error, observation };
    } finally {
      observation.latencyMs = Math.max(0, Math.round(performance.now() - started));
    }
  }
  searchPeople(params: Record<string, string | number | boolean | undefined>, accessToken: string) { return this.get("persons", params, accessToken); }
  writePerson(operation: "create" | "update", id: string | undefined, fields: Record<string, unknown>) {
    return writeMovideskPerson(operation, id, fields, process.env.MOVIDESK_TOKEN, fetchMovideskBinary);
  }
  listCatalog(params: Record<string, string | number | boolean | undefined>, accessToken: string) { return this.get("catalogs", params, accessToken); }
  listServices(params: Record<string, string | number | boolean | undefined>, accessToken: string) { return this.get("services", params, accessToken); }
  createTicket(fields: Parameters<CreateClient["createTicket"]>[0]) {
    return createMovideskTicket(fields, process.env.MOVIDESK_TOKEN, fetchMovideskBinary);
  }
  patchTicket(id: string, fields: TicketEditFields | RelationPatch) {
    return patchMovideskTicket(id, fields, process.env.MOVIDESK_TOKEN, fetchMovideskBinary);
  }
}

class MovideskAttachmentFailure extends MovideskProxyError {
  constructor(code: string, status: number, retryAfterSeconds: number | null, diagnostic?: MovideskDiagnostic) {
    const stage = code === "timeout" ? "timeout" : code === "attachment_too_large" ? "response_too_large"
      : code === "invalid_upstream_response" ? "invalid_response" : "upstream_http";
    super(code, status, diagnostic && diagnostic.stage !== "upstream_http" ? "movidesk_proxy" : "movidesk_api", retryAfterSeconds,
      diagnostic ?? { stage, upstreamHttpStatus: stage === "upstream_http" ? status : null });
    this.name = "MovideskAttachmentFailure";
  }
}

export function protectedResourceMetadata(origin: string) {
  return buildProtectedResourceMetadata(origin, SUPPORTED_RESOURCE_SCOPES.filter(s => s !== "cencihub:read"));
}

export async function handleMcp(request: Request, context?: TelemetryContext): Promise<Response | null> {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  if (request.method === "GET" && new Set([
    "/.well-known/oauth-protected-resource",
    "/.well-known/oauth-protected-resource/mcp",
    "/.well-known/oauth-protected-resource/mcp/%E2%81%A0",
    "/.well-known/oauth-protected-resource/mcp/\u2060",
    "/mcp/.well-known/oauth-protected-resource",
    "/mcp/%E2%81%A0/.well-known/oauth-protected-resource",
    "/mcp/\u2060/.well-known/oauth-protected-resource",
  ]).has(pathname)) {
    return json(protectedResourceMetadata(url.origin), { headers: { "cache-control": "public, max-age=300" } });
  }
  if (isCenciHmlOrigin(url.origin) && request.method === "GET" &&
      ["/.well-known/oauth-protected-resource/cenci/mcp", "/cenci/mcp/.well-known/oauth-protected-resource"].includes(pathname)) {
    return json({ resource: cenciResource(url.origin), authorization_servers: [url.origin],
      scopes_supported: ["cencihub:read"], bearer_methods_supported: ["header"] });
  }
  const cenciEndpoint = isCenciHmlOrigin(url.origin) && pathname === "/cenci/mcp";
  if ((!cenciEndpoint && pathname !== "/mcp") || request.method !== "POST") return null;
  // MCP discovery must complete before a client can inspect tool-level OAuth
  // securitySchemes. Protected calls are rejected by each registered handler.
  const accessToken = bearerToken(request.headers.get("authorization")) ?? "";
  if (request.headers.get("mcp-method") === "server/discover") {
    let id: string | number | null = null;
    try { id = ((await request.clone().json()) as { id?: string | number | null }).id ?? null; } catch { /* SDK will handle malformed JSON below. */ }
    return json({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found: server/discover" } }, { status: 404 });
  }
  const server = new McpServer(MCP_SERVER_INFO);
  const resource = cenciEndpoint ? cenciResource(url.origin) : canonicalResource(url.origin);
  const instrumentedServer = instrumentToolUsage(server, accessToken, resource, context);
  const movideskClient = new LocalMovideskClient(url.origin);
  if (!cenciEndpoint) {
  registerMovideskTools(instrumentedServer, movideskClient, accessToken);
  registerCatalogProbe(instrumentedServer, url.origin, (target) => fetchMovideskBinary(target, { method: "GET", headers: { Accept: "application/json" } }, catalogProbeMaxBytes));
  registerKnowledgeTools(instrumentedServer, new SupabaseKnowledgeStore(), {
    resource,
    authorizeRead: () => authorizeOAuthPrincipal(accessToken, [KNOWLEDGE_READ_SCOPE], resource, "mcp"),
    authorizeImport: () => authorizeOAuthPrincipal(accessToken, [OAUTH_SCOPE, KNOWLEDGE_WRITE_SCOPE], resource, "mcp"),
    getMovideskTicket: (id) => movideskClient.getTicketForKnowledge(id, accessToken),
  });
  registerWorkProcessTools(instrumentedServer, new SupabaseWorkProcessStore(), {
    resource,
    authorizeRead: () => authorizeOAuthPrincipal(accessToken, [KNOWLEDGE_READ_SCOPE], resource, "mcp"),
    authorizeWrite: () => authorizeOAuthPrincipal(accessToken, [KNOWLEDGE_WRITE_SCOPE], resource, "mcp"),
  });
  registerFeedbackTools(instrumentedServer, new SupabaseFeedbackStore(), {
    resource,
    authorizeWrite: () => authorizeOAuthPrincipal(accessToken, [FEEDBACK_WRITE_SCOPE], resource, "mcp"),
  });
  registerHealthTools(instrumentedServer, { resource, authorize: (scope) => authorizeOAuthPrincipal(accessToken, [scope], resource, "mcp") });
  } else {
    registerCenciTools(instrumentedServer, { resource, accessToken, authorize: () => authorizeOAuthPrincipal(accessToken, [CENCIHUB_READ_SCOPE], resource, "mcp") });
  }
  instrumentedServer.exposeSecuritySchemes();
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await server.connect(transport);
  return transport.handleRequest(request);
}

/** Serves MCP 2026-07-28 on the canonical endpoint while preserving the legacy transport. */
export async function handleModernMcp(request: Request, context?: TelemetryContext, db?: D1Database, eventSecret = ""): Promise<Response | null> {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/%E2%81%A0$/i, "").replace(/\u2060$/, "").replace(/\/+$/, "") || "/";
  const cenciEndpoint = isCenciHmlOrigin(url.origin) && pathname === "/cenci/mcp";
  if ((!cenciEndpoint && pathname !== "/mcp") || request.method !== "POST" || request.headers.get("mcp-protocol-version") !== "2026-07-28") return null;

  const accessToken = bearerToken(request.headers.get("authorization")) ?? "";
  const resource = cenciEndpoint ? cenciResource(url.origin) : canonicalResource(url.origin);
  if (!db) return json({ jsonrpc: "2.0", id: null, error: { code: -32603, message: "MCP runtime storage is unavailable." } }, { status: 503 });
  const eventBus = modernMcpEventBus(db, eventSecret);
  const resourceChangeTracker = new D1ResourceChangeTracker(db, eventSecret);

  const handler = createMcpHandler(async ({ requestInfo }) => {
    // initialize and tools/list are public protocol discovery. Calls remain
    // protected by instrumentToolUsage and return an MCP OAuth challenge.
    const requestToken = bearerToken(requestInfo?.headers.get("authorization") ?? null) ?? "";

    // Register existing contracts with v1 first so its Zod schemas can be
    // exported as JSON Schema while preserving each established tool handler.
    const registry = new McpServer(MCP_SERVER_INFO);
    const instrumented = instrumentToolUsage(registry, requestToken, resource, context, db);
    const movideskClient = new LocalMovideskClient(url.origin);
    const workProcessStore = new SupabaseWorkProcessStore();
    if (cenciEndpoint) {
      registerCenciTools(instrumented, { resource, accessToken: requestToken, authorize: () => authorizeOAuthPrincipal(requestToken, [CENCIHUB_READ_SCOPE], resource, "mcp") });
    } else {
    registerMovideskTools(instrumented, movideskClient, requestToken);
    registerCatalogProbe(instrumented, url.origin, (target) => fetchMovideskBinary(target, { method: "GET", headers: { Accept: "application/json" } }, catalogProbeMaxBytes));
    registerTicketCreateTool(instrumented, movideskClient, {
      token: requestToken,
      authorize: async () => {
        const authorization = await authorizeOAuthPrincipal(requestToken, [OAUTH_SCOPE, MOVIDESK_WRITE_SCOPE], resource, "mcp");
        if (!authorization.authorized) throw new McpAuthorizationFailure(authorization.error);
        return authorization.principal.email;
      },
    });
    registerTicketEditTool(instrumented, movideskClient, {
      token: requestToken,
      authorize: async () => {
        const authorization = await authorizeOAuthPrincipal(requestToken, [OAUTH_SCOPE, MOVIDESK_WRITE_SCOPE], resource, "mcp");
        if (!authorization.authorized) throw new McpAuthorizationFailure(authorization.error);
      },
    });
    registerTicketRelationTool(instrumented, movideskClient, {
      token: requestToken,
      authorize: async () => {
        const authorization = await authorizeOAuthPrincipal(requestToken, [OAUTH_SCOPE, MOVIDESK_WRITE_SCOPE], resource, "mcp");
        if (!authorization.authorized) throw new McpAuthorizationFailure(authorization.error);
      },
    });
    registerPersonTool(instrumented, movideskClient, {
      token: requestToken,
      authorize: async () => {
        const authorization = await authorizeOAuthPrincipal(requestToken, [OAUTH_SCOPE, MOVIDESK_WRITE_SCOPE], resource, "mcp");
        if (!authorization.authorized) throw new McpAuthorizationFailure(authorization.error);
      },
    });
    registerKnowledgeTools(instrumented, new SupabaseKnowledgeStore(), {
      resource,
      authorizeRead: () => authorizeOAuthPrincipal(requestToken, [KNOWLEDGE_READ_SCOPE], resource, "mcp"),
      authorizeImport: () => authorizeOAuthPrincipal(requestToken, [OAUTH_SCOPE, KNOWLEDGE_WRITE_SCOPE], resource, "mcp"),
      getMovideskTicket: (id) => movideskClient.getTicketForKnowledge(id, requestToken),
    });
    registerWorkProcessTools(instrumented, workProcessStore, {
      resource,
      authorizeRead: () => authorizeOAuthPrincipal(requestToken, [KNOWLEDGE_READ_SCOPE], resource, "mcp"),
      authorizeWrite: () => authorizeOAuthPrincipal(requestToken, [KNOWLEDGE_WRITE_SCOPE], resource, "mcp"),
    });
    registerFeedbackTools(instrumented, new SupabaseFeedbackStore(), {
      resource,
      authorizeWrite: () => authorizeOAuthPrincipal(requestToken, [FEEDBACK_WRITE_SCOPE], resource, "mcp"),
    });
    registerHealthTools(instrumented, { resource, authorize: (scope) => authorizeOAuthPrincipal(requestToken, [scope], resource, "mcp") });
    }
    instrumented.exposeSecuritySchemes();

    const handlers = (registry.server as unknown as { _requestHandlers: Map<string, (request: unknown, extra: unknown) => Promise<unknown>> })._requestHandlers;
    const listTools = handlers.get("tools/list");
    if (!listTools) throw new Error("MCP v1 tool-list handler is unavailable.");
    const manifest = await listTools({ method: "tools/list", params: {} }, {}) as { tools?: Array<Record<string, unknown>> };
    const registeredTools = (registry as unknown as { _registeredTools: Record<string, { inputSchema?: { safeParseAsync(value: unknown): Promise<{ success: boolean; data?: unknown }> }; handler: (args: unknown, extra: unknown) => Promise<unknown> }> })._registeredTools;

    const modernServer = new McpServerV2(mcpServerInfo(url.origin), {
      capabilities: cenciEndpoint ? {} : { resources: { subscribe: true } },
    });
    if (!cenciEndpoint) {
    registerIrisPrompts(modernServer);
    registerWorkProcessResources(modernServer, workProcessStore, {
      resource,
      authorizeRead: () => authorizeOAuthPrincipal(requestToken, [KNOWLEDGE_READ_SCOPE], resource, "mcp"),
      onObservedChange: async (uri, content) => {
        try { await resourceChangeTracker.observe(uri, content, (event) => eventBus.publishDurably(event)); }
        catch { /* Event persistence must not make an authorized resource read unavailable. */ }
      },
    });
    }
    const schemesByTool = new Map<string, ToolSecurityScheme[]>();
    const schemasByTool = new Map<string, { inputSchema?: unknown; outputSchema?: unknown }>();
    for (const tool of manifest.tools ?? []) {
      const name = String(tool.name);
      const registered = registeredTools[name];
      if (!registered) continue;
      const schemes = tool.securitySchemes as ToolSecurityScheme[] | undefined;
      if (schemes) schemesByTool.set(name, schemes);
      schemasByTool.set(name, { inputSchema: tool.inputSchema, outputSchema: tool.outputSchema });
      const outputSchema = tool.outputSchema && typeof tool.outputSchema === "object"
        ? fromJsonSchema(tool.outputSchema as Record<string, unknown>)
        : undefined;

      modernServer.registerTool(name, {
        title: typeof tool.title === "string" ? tool.title : undefined,
        description: typeof tool.description === "string" ? tool.description : undefined,
        inputSchema: fromJsonSchema({ type: "object" }),
        outputSchema,
        annotations: tool.annotations as ToolAnnotationsV2 | undefined,
        _meta: tool._meta as Record<string, unknown> | undefined,
      }, async (args, extra) => {
        const parsed = await registered.inputSchema?.safeParseAsync(args);
        if (parsed && !parsed.success) return { isError: true, content: [{ type: "text", text: "Os parâmetros informados não são válidos para esta ferramenta." }] };
        const normalizedArgs = parsed?.data ?? args;
        if (name !== "work_process_search" || !normalizedArgs || typeof normalizedArgs !== "object") {
          return await registered.handler(normalizedArgs, extra) as CallToolResult;
        }

        const requestContext = extra as { mcpReq?: { inputResponses?: Record<string, unknown>; droppedInputResponseKeys?: string[] } };
        const inputResponses = requestContext.mcpReq?.inputResponses;
        const responseWasProvided = Object.prototype.hasOwnProperty.call(inputResponses ?? {}, PROCESS_CLARIFICATION_KEY)
          || requestContext.mcpReq?.droppedInputResponseKeys?.includes(PROCESS_CLARIFICATION_KEY) === true;
        const clarification = acceptedContent(inputResponses, PROCESS_CLARIFICATION_KEY, processClarificationSchema);
        if (clarification) {
          const searchArgs = normalizedArgs as Record<string, unknown>;
          return await registered.handler({ ...searchArgs, query: `${String(searchArgs.query ?? "")} ${clarification.detail}`.trim() }, extra) as CallToolResult;
        }

        const result = await registered.handler(normalizedArgs, extra) as CallToolResult;
        const structured = result.structuredContent as { results?: unknown[] } | undefined;
        if (!result.isError && structured?.results?.length === 0 && !responseWasProvided
          && hasFormElicitationCapability(modernServer.server.getClientCapabilities())) {
          return inputRequired({ inputRequests: {
            [PROCESS_CLARIFICATION_KEY]: inputRequired.elicit({
              message: "Não encontrei um processo aprovado com esse contexto. Qual etapa, sintoma ou resultado específico ajuda a diferenciar o processo?",
              requestedSchema: {
                type: "object",
                properties: { detail: { type: "string", minLength: 3, maxLength: 500, description: "Etapa, sintoma ou resultado que distingue o processo." } },
                required: ["detail"],
              },
            }),
          } });
        }
        if (!result.isError && structured?.results?.length === 0 && responseWasProvided) {
          const response = inputResponse(inputResponses, PROCESS_CLARIFICATION_KEY);
          return { ...result, content: [...result.content, { type: "text", text: response.kind === "elicit" && response.action === "accept"
            ? "A informação adicional não encontrou um processo aprovado correspondente."
            : response.kind === "elicit"
              ? "A pergunta de esclarecimento foi recusada ou cancelada; nenhum conhecimento foi salvo."
              : "A resposta de esclarecimento não pôde ser validada; nenhum conhecimento foi salvo." }] };
        }
        if (!result.isError && structured?.results?.length === 0) {
          return { ...result, content: [...result.content, { type: "text", text: "Se o processo depender de um detalhe que não foi informado, pergunte esse contexto ao analista e repita a busca. Nenhuma informação foi salva." }] };
        }
        return result;
      });
    }

    // Restore the established input/output JSON Schemas and OpenAI OAuth
    // extension at the wire boundary; SDK v2's registered input schema stays
    // permissive so the existing Zod 3 parser can retain coercion/defaults.
    const modernHandlers = (modernServer.server as unknown as { _requestHandlers: Map<string, (request: unknown, extra: unknown) => Promise<unknown>> })._requestHandlers;
    const originalListTools = modernHandlers.get("tools/list");
    if (!originalListTools) throw new Error("MCP v2 tool-list handler is unavailable.");
    modernHandlers.set("tools/list", async (listRequest, extra) => {
      const result = await originalListTools(listRequest, extra) as { tools?: Array<Record<string, unknown>> };
      const tools = (result.tools ?? []).map((tool) => {
        const schemas = schemasByTool.get(String(tool.name));
        const schemes = schemesByTool.get(String(tool.name));
        return {
          ...tool,
          ...(schemas?.inputSchema ? { inputSchema: schemas.inputSchema } : {}),
          ...(schemas?.outputSchema ? { outputSchema: schemas.outputSchema } : {}),
          ...(schemes ? { securitySchemes: schemes } : {}),
        };
      });
      const params = (listRequest as { params?: { cursor?: unknown } }).params;
      const cursor = params?.cursor;
      if (cursor !== undefined && typeof cursor !== "string") throw new ProtocolError(ProtocolErrorCode.InvalidParams, "Invalid catalog cursor.");
      let page: Awaited<ReturnType<typeof paginateMcpCatalog<Record<string, unknown> & { name: string }>>>;
      try {
        page = await paginateMcpCatalog(tools as Array<Record<string, unknown> & { name: string }>, cursor);
      } catch {
        throw new ProtocolError(ProtocolErrorCode.InvalidParams, "Invalid or expired catalog cursor.");
      }
      return {
        ...result,
        tools: page.items,
        ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}),
      };
    });
    return modernServer;
  }, { legacy: "reject", bus: eventBus });

  let rpc: { method?: unknown; id?: string | number | null; params?: Record<string, unknown> };
  try { rpc = await request.clone().json() as typeof rpc; }
  catch { return handler.fetch(request); }
  if (rpc.method === "subscriptions/listen") {
    const searchUris = workProcessResourceSubscriptionsFromRpc(rpc);
    if (searchUris.length) {
      const authorization = await authorizeOAuthPrincipal(accessToken, [KNOWLEDGE_READ_SCOPE], resource, "mcp");
      if (!authorization.authorized) {
        const status = authorization.error === "invalid_token" ? 401 : 403;
        return json({ jsonrpc: "2.0", id: rpc.id ?? null, error: { code: status === 401 ? -32001 : -32003, message: "Resource subscription is not authorized." } }, {
          status,
          headers: { "WWW-Authenticate": bearerAuthenticateChallenge(authorization.error, resource, [KNOWLEDGE_READ_SCOPE]) },
        });
      }
      await eventBus.rememberSubscribedUris(searchUris);
    }
  }
  const taskResponse = await handleTaskRequest({ request, rpc, db, resource, context, execute: (taskRequest) => handler.fetch(taskRequest) });
  if (taskResponse) return taskResponse;
  const result = await handler.fetch(request);
  if (rpc.method !== "server/discover" || !result.headers.get("content-type")?.includes("application/json")) return result;
  try {
    const payload = await result.clone().json() as { result?: Record<string, unknown> };
    const capabilities = payload.result?.capabilities;
    if (capabilities && typeof capabilities === "object") {
      const serverCapabilities = capabilities as Record<string, unknown>;
      const extensions = serverCapabilities.extensions && typeof serverCapabilities.extensions === "object"
        ? serverCapabilities.extensions as Record<string, unknown>
        : {};
      payload.result!.capabilities = { ...serverCapabilities, extensions: { ...extensions, "io.modelcontextprotocol/tasks": {} } };
      return json(payload, { status: result.status, headers: result.headers });
    }
  } catch { /* Preserve the SDK's original discovery response if it is not JSON. */ }
  return result;
}
