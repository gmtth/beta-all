import type { WriteDiagnostic } from "./movidesk-write-diagnostic";

export type TicketBodyState = "ticket_body_empty" | "ticket_body_non_json" | "ticket_body_unrecognized"
  | "ticket_body_oversized" | "ticket_body_timeout" | "ticket_body_unreadable";

// Only bounded, fixed classifications may leave this function. Provider bodies
// can contain personal data or credentials and must never be returned or logged.
export async function readTicketCreateObservation(
  response: Response, classify: (value: unknown) => WriteDiagnostic | undefined,
): Promise<{ diagnostic?: WriteDiagnostic; diagnosticState?: TicketBodyState }> {
  const reader = response.body?.getReader();
  if (!reader) return { diagnosticState: "ticket_body_empty" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<{ diagnosticState: TicketBodyState }>(resolve => {
    timer = setTimeout(() => {
      void reader.cancel().catch(() => undefined);
      resolve({ diagnosticState: "ticket_body_timeout" });
    }, 2000);
  });
  const read = async (): Promise<{ diagnostic?: WriteDiagnostic; diagnosticState?: TicketBodyState }> => {
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) {
        void reader.cancel().catch(() => undefined);
        return { diagnosticState: "ticket_body_oversized" };
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    const body = new TextDecoder().decode(bytes).trim();
    if (!body) return { diagnosticState: "ticket_body_empty" };
    let value: unknown;
    try { value = JSON.parse(body); }
    catch {
      const diagnostic = body.startsWith("<") ? undefined : classify(body);
      return diagnostic ? { diagnostic } : { diagnosticState: "ticket_body_non_json" };
    }
    const diagnostic = classify(value);
    return diagnostic ? { diagnostic } : { diagnosticState: "ticket_body_unrecognized" };
  };
  try { return await Promise.race([read(), timeout]); }
  catch { return { diagnosticState: "ticket_body_unreadable" }; }
  finally { if (timer) clearTimeout(timer); }
}
