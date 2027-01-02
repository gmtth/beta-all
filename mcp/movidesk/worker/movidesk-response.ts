import { createMcpToolError } from "./mcp-tool-error";

export class InvalidMovideskResponseError extends Error {
  constructor(kind: "collection" | "ticket" = "collection") {
    super(kind === "ticket" ? "Movidesk returned an empty or invalid ticket response." : "Movidesk returned an invalid collection response.");
    this.name = "InvalidMovideskResponseError";
  }
}

export const movideskFailureStages = ["upstream_http", "connection_failed", "timeout", "invalid_json", "invalid_response", "response_too_large", "configuration", "proxy_validation"] as const;
export type MovideskFailureStage = typeof movideskFailureStages[number];
export type MovideskDiagnostic = { stage: MovideskFailureStage; upstreamHttpStatus: number | null };
export function readMovideskDiagnostic(value: unknown): MovideskDiagnostic | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { stage, upstreamHttpStatus } = value as Record<string, unknown>;
  if (!movideskFailureStages.includes(stage as MovideskFailureStage)) return undefined;
  return { stage: stage as MovideskFailureStage, upstreamHttpStatus: typeof upstreamHttpStatus === "number" && Number.isInteger(upstreamHttpStatus) && upstreamHttpStatus >= 100 && upstreamHttpStatus <= 599 ? upstreamHttpStatus : null };
}

export class MovideskProxyError extends Error {
  constructor(readonly code: string, readonly status: number, readonly origin: "movidesk_proxy" | "movidesk_api" = "movidesk_api", readonly retryAfterSeconds: number | null = null, readonly diagnostic?: MovideskDiagnostic) {
    super(`Movidesk request failed with HTTP ${status}`);
    this.name = "MovideskProxyError";
  }
}

// Error responses from intermediaries may be HTML. The caller still has
// the HTTP status and must classify it instead of losing it to JSON parsing.
export function parseMovideskProxyBody(text: string, ok: boolean): unknown {
  if (!text) return null;
  try { return JSON.parse(text); }
  catch {
    if (ok) throw new InvalidMovideskResponseError();
    return null;
  }
}

export function mcpTicketError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const status = error instanceof MovideskProxyError ? (error.diagnostic?.stage === "upstream_http" ? error.diagnostic.upstreamHttpStatus ?? error.status : error.status) : message === "ticket_not_found" || message === "attachment_not_in_ticket" ? 404 : Number(/HTTP\s+(\d{3})/i.exec(message)?.[1] ?? 0) || null;
  const requestedCode = error && typeof error === "object" && typeof (error as { code?: unknown }).code === "string" ? (error as { code: string }).code : "";
  const retryAfter = error && typeof error === "object" ? (error as { retryAfterSeconds?: unknown }).retryAfterSeconds : null;
  const stage = error instanceof MovideskProxyError ? error.diagnostic?.stage : undefined;
  const code = stage === "response_too_large" || requestedCode === "attachment_too_large" ? "RESOURCE_EXHAUSTED"
    : stage === "invalid_json" || stage === "invalid_response" || stage === "configuration" || stage === "proxy_validation" ? "INTERNAL_ERROR"
    : stage === "timeout" ? "TIMEOUT"
    : requestedCode === "attachment_not_found_or_invalid_upstream_credentials" ? "INTERNAL_ERROR"
    : requestedCode === "NOT_FOUND" || message === "ticket_not_found" || status === 404 ? "NOT_FOUND"
    : requestedCode === "INVALID_ARGUMENT" ? "INVALID_ARGUMENT"
    : /Informe exatamente um entre ticket_id e protocol|Informe ticket_id ou keyword|Informe ao menos um critério de escopo|Informe um critério seletivo|filtro combinado excede|Informe from_date e to_date|A métrica pending é uma carteira atual|to_date deve ser igual ou posterior|protocol inválido|ticket_id deve conter apenas números|cursor é inválido/i.test(message) ? "INVALID_ARGUMENT"
    : status === 400 ? "INVALID_ARGUMENT"
    : status === 401 ? "UNAUTHENTICATED"
    : status === 403 ? "PERMISSION_DENIED"
    : status === 429 ? "RATE_LIMITED"
    : status === 504 || (error instanceof Error && error.name === "AbortError") || /timeout|timed out|excedeu o limite de 60 segundos/i.test(message) ? "TIMEOUT"
    : error instanceof InvalidMovideskResponseError ? "INTERNAL_ERROR"
    : status && status >= 500 ? "UPSTREAM_UNAVAILABLE"
    : "INTERNAL_ERROR";
  const messages: Record<string, string> = {
    NOT_FOUND: message === "attachment_not_in_ticket" ? "O anexo informado não foi localizado no chamado consultado."
      : requestedCode === "upstream_catalog_error" || requestedCode === "movidesk_proxy_failure" ? "O recurso solicitado não foi encontrado no Movidesk." : "Ticket não encontrado.",
    RESOURCE_EXHAUSTED: requestedCode === "attachment_too_large" ? "O anexo excede o limite de tamanho permitido para esta ferramenta." : "A resposta excede o limite de tamanho permitido para esta ferramenta.",
    INVALID_ARGUMENT: "A consulta ao ticket contém parâmetros inválidos.",
    UNAUTHENTICATED: "A integração não conseguiu autenticar a consulta ao Movidesk.",
    PERMISSION_DENIED: "A integração não tem permissão para consultar este ticket.",
    RATE_LIMITED: "O Movidesk limitou temporariamente as consultas.",
    UPSTREAM_UNAVAILABLE: "O Movidesk está indisponível para esta consulta.",
    TIMEOUT: "A consulta ao Movidesk excedeu o tempo limite.",
    INTERNAL_ERROR: requestedCode === "attachment_not_found_or_invalid_upstream_credentials"
      ? "O anexo não pôde ser recuperado; o Movidesk não diferencia arquivo ausente de credencial inválida."
      : "A consulta ao Movidesk não pôde ser concluída.",
  };
  const retryable = stage === "configuration" || stage === "invalid_json" || stage === "invalid_response" || stage === "proxy_validation" || requestedCode === "attachment_not_found_or_invalid_upstream_credentials" ? false
    : code === "RATE_LIMITED" || code === "TIMEOUT" || code === "UPSTREAM_UNAVAILABLE";
  return createMcpToolError({
    code,
    message: messages[code],
    origin: requestedCode === "attachment_too_large" || message === "attachment_not_in_ticket" ? "mcp_tool" : error instanceof MovideskProxyError ? error.origin : message === "ticket_not_found" ? "mcp_tool" : status || error instanceof InvalidMovideskResponseError ? "movidesk_api" : "mcp_tool",
    status: status ?? undefined,
    retryable,
    retryAfterSeconds: typeof retryAfter === "number" && Number.isInteger(retryAfter) && retryAfter >= 0 && retryAfter <= 3600 ? retryAfter : null,
    details: error instanceof MovideskProxyError && error.diagnostic ? { ...error.diagnostic, proxyHttpStatus: error.status } : error instanceof InvalidMovideskResponseError ? { stage: "invalid_response" } : {},
  });
}

export function readMovideskCollection(value: unknown, allowSingleRecord = true): unknown[] {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") throw new InvalidMovideskResponseError();
  if ("results" in value) {
    const results = (value as { results?: unknown }).results;
    if (Array.isArray(results)) return results;
    throw new InvalidMovideskResponseError();
  }
  if (allowSingleRecord && ("id" in value || "ticket_id" in value || "protocol" in value)) return [value];
  throw new InvalidMovideskResponseError();
}

export function readMovideskTicket(value: unknown): Record<string, unknown> {
  const ticket = Array.isArray(value) ? value[0] : value;
  if (!ticket || typeof ticket !== "object" || Array.isArray(ticket) || Object.keys(ticket).length === 0) throw new InvalidMovideskResponseError("ticket");
  return ticket as Record<string, unknown>;
}

export function safeMovideskError(error: unknown, fallbackCode = "upstream_search_failed") {
  const message = error instanceof Error ? error.message : "";
  const status = /HTTP\s+(\d{3})/i.exec(message)?.[1];
  const retryAfter = error && typeof error === "object" ? (error as { retryAfterSeconds?: unknown }).retryAfterSeconds : null;
  return {
    code: error instanceof InvalidMovideskResponseError ? "invalid_upstream_response" : fallbackCode,
    ...(status ? { status: Number(status) } : {}),
    ...(typeof retryAfter === "number" && Number.isInteger(retryAfter) && retryAfter >= 0 && retryAfter <= 3600 ? { retryAfterSeconds: retryAfter } : {}),
  };
}
