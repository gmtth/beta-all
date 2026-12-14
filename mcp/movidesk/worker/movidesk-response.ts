export class InvalidMovideskResponseError extends Error {
  constructor(kind: "collection" | "ticket" = "collection") {
    super(kind === "ticket" ? "Movidesk returned an empty or invalid ticket response." : "Movidesk returned an invalid collection response.");
    this.name = "InvalidMovideskResponseError";
  }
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
  return {
    code: error instanceof InvalidMovideskResponseError ? "invalid_upstream_response" : fallbackCode,
    ...(status ? { status: Number(status) } : {}),
  };
}
