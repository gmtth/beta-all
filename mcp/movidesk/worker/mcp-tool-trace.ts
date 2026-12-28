// Keep the identifier outside structuredContent so the published output schema stays stable.
export function withToolExecutionTrace<T extends { content?: unknown; structuredContent?: unknown; isError?: boolean; _meta?: Record<string, unknown> }>(result: T, traceId: string): T {
  if (!result || !Array.isArray(result.content) || (result as { resultType?: unknown }).resultType === "input_required" || (!result.structuredContent && result.isError !== true)) return result;
  return { ...result, content: [...result.content, { type: "text", text: `Identificador de rastreamento: ${traceId}` }],
    _meta: { ...result._meta, "iris/traceId": traceId } };
}
