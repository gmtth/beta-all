import type { WriteDiagnostic } from "./movidesk-write-diagnostic";

export type PersonBodyState = "person_body_empty" | "person_body_non_json" | "person_body_unrecognized"
  | "person_body_oversized" | "person_body_timeout" | "person_body_unreadable";

// Inspect bounded provider errors locally. Only fixed labels ever leave this module.
export function classifyPersonWriteDiagnostic(value: unknown): WriteDiagnostic | undefined {
  const messages: string[] = [];
  const visit = (item: unknown, depth: number) => {
    if (depth > 4 || messages.length >= 16) return;
    if (typeof item === "string") { messages.push(item.slice(0, 512)); return; }
    if (Array.isArray(item)) { item.slice(0, 8).forEach(part => visit(part, depth + 1)); return; }
    if (item && typeof item === "object") {
      const row = item as Record<string, unknown>;
      for (const key of ["message", "Message", "exceptionMessage", "ExceptionMessage", "error", "Error", "errors", "Errors", "detail", "title", "ModelState", "modelState"]) {
        if (Object.hasOwn(row, key)) visit(row[key], depth + 1);
      }
      // Validation dictionaries can identify a field by key instead of a message.
      for (const [key, entry] of Object.entries(row).slice(0, 16)) {
        if (/^(relationships|emails|emailType|profileType|accessProfile|teams|businessName|corporateName)(?:\[\d+\])?$/i.test(key)
          && (typeof entry === "string" && entry.length || Array.isArray(entry) && entry.length)) {
          messages.push(key);
          visit(entry, depth + 1);
        }
      }
    }
  };
  visit(value, 0);
  const text = messages.join(" ").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  if (/\brelationships?\b|vinculos? de organizacao|organizac(?:ao|oes)/.test(text)) return "person_relationships";
  if (/\bemails?\b|emailtype|e-mail/.test(text)) return "person_email";
  if (/profiletype|accessprofile|perfil de acesso/.test(text)) return "person_profile";
  if (/\bteams?\b|\bequipes?\b/.test(text)) return "person_teams";
  if (/businessname|corporatename/.test(text)) return "person_name";
  return undefined;
}

export async function readPersonWriteObservation(response: Response): Promise<{
  diagnostic?: WriteDiagnostic; diagnosticState?: PersonBodyState;
}> {
  const reader = response.body?.getReader();
  if (!reader) return { diagnosticState: "person_body_empty" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<{ diagnosticState: PersonBodyState }>(resolve => {
    timer = setTimeout(() => {
      void reader.cancel().catch(() => undefined);
      resolve({ diagnosticState: "person_body_timeout" });
    }, 2000);
  });
  const read = async (): Promise<{ diagnostic?: WriteDiagnostic; diagnosticState?: PersonBodyState }> => {
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) {
        void reader.cancel().catch(() => undefined);
        return { diagnosticState: "person_body_oversized" };
      }
      chunks.push(value);
    }
    if (!size) return { diagnosticState: "person_body_empty" };
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    const body = new TextDecoder().decode(bytes).trim();
    if (!body) return { diagnosticState: "person_body_empty" };
    let value: unknown;
    try { value = JSON.parse(body); }
    catch {
      // HTML and arbitrary text are never returned or logged.
      const diagnostic = body.startsWith("<") ? undefined : classifyPersonWriteDiagnostic(body);
      return diagnostic ? { diagnostic } : { diagnosticState: "person_body_non_json" };
    }
    const diagnostic = classifyPersonWriteDiagnostic(value);
    return diagnostic ? { diagnostic } : { diagnosticState: "person_body_unrecognized" };
  };
  try { return await Promise.race([read(), timeout]); }
  catch { return { diagnosticState: "person_body_unreadable" }; }
  finally { if (timer) clearTimeout(timer); }
}
