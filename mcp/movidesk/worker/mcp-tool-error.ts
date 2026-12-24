/** Shared envelope for domain errors. Callers supply only sanitized details. */
export function createMcpToolError<Code extends string, Origin extends string>(input: {
  code: Code;
  message: string;
  origin: Origin;
  status?: number;
  retryable: boolean;
  retryAfterSeconds?: number | null;
  traceId?: string;
  details?: Record<string, unknown>;
  partial?: boolean;
  sideEffectsOccurred?: boolean;
}) {
  return {
    code: input.code,
    message: input.message,
    origin: input.origin,
    ...(input.status === undefined ? {} : { status: input.status }),
    retryable: input.retryable,
    retryAfterSeconds: input.retryAfterSeconds ?? null,
    traceId: input.traceId ?? crypto.randomUUID(),
    details: input.details ?? {},
    partial: input.partial ?? false,
    sideEffectsOccurred: input.sideEffectsOccurred ?? false,
  };
}
