import type { KnowledgeSearchSqlState } from "./knowledge-search-sqlstate";

export type InvalidKnowledgeResponseReason =
  | "invalid_json"
  | "unexpected_shape"
  | "response_limit_exceeded"
  | "invalid_row"
  | "missing_identifier"
  | "invalid_response";

export class InvalidKnowledgeResponseError extends Error {
  constructor(readonly reason: InvalidKnowledgeResponseReason = "invalid_response") {
    super("Knowledge backend returned an invalid response.");
    this.name = "InvalidKnowledgeResponseError";
  }
}

export type KnowledgeBackendDiagnostic = "configuration_missing" | "invalid_credentials" | "permission_denied" | "rpc_not_found" | "rate_limited" | "service_error" | "request_rejected" | "timeout" | "network_error";

/** Sanitized upstream failure; never stores a provider body or credential. */
export class KnowledgeBackendError extends Error {
  constructor(readonly diagnostic: KnowledgeBackendDiagnostic, readonly status?: number, readonly retryAfterSeconds: number | null = null, readonly sqlState: KnowledgeSearchSqlState | null = null) {
    super("Knowledge backend request failed.");
    this.name = "KnowledgeBackendError";
  }
}

export function knowledgeBackendErrorForStatus(status: number, retryAfterHeader?: string | null): KnowledgeBackendError {
  const diagnostic: KnowledgeBackendDiagnostic = status === 401 ? "invalid_credentials"
    : status === 403 ? "permission_denied"
      : status === 404 ? "rpc_not_found"
        : status === 429 ? "rate_limited"
          : status >= 500 ? "service_error" : "request_rejected";
  let retryAfterSeconds: number | null = null;
  if (status === 429 && retryAfterHeader) {
    const seconds = Number(retryAfterHeader);
    const date = Date.parse(retryAfterHeader);
    const parsed = Number.isFinite(seconds) && seconds >= 0 ? seconds
      : Number.isFinite(date) ? Math.ceil((date - Date.now()) / 1000) : NaN;
    if (Number.isFinite(parsed)) retryAfterSeconds = Math.max(0, Math.min(3600, parsed));
  }
  return new KnowledgeBackendError(diagnostic, status, retryAfterSeconds);
}
