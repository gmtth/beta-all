import type { RelationPatch } from "./movidesk-ticket-relation-tool";
import type { TicketEditFields } from "./movidesk-ticket-edit-plan";
import { classifyWriteDiagnostic, readWriteDiagnostic, type WriteDiagnostic } from "./movidesk-write-diagnostic";
type FetchMovideskBinary = typeof import("../app/api/_movidesk").fetchMovideskBinary;

export async function patchMovideskTicket(
  id: string, fields: TicketEditFields | RelationPatch, token: string | undefined, fetchBinary: FetchMovideskBinary,
): Promise<{ outcome: "accepted" | "rejected" | "uncertain"; status?: number; diagnostic?: WriteDiagnostic }> {
  if (!token || !/^\d{1,30}$/.test(id)) return { outcome: "rejected" };
  const target = new URL("https://api.movidesk.com/public/v1/tickets");
  target.searchParams.set("token", token);
  target.searchParams.set("id", id);
  try {
    const { response } = await fetchBinary(target, {
      method: "PATCH", redirect: "error",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    }, 128 * 1024);
    if (response.ok) return { outcome: "accepted" };
    const diagnostic = response.status >= 400 && response.status < 500 && response.status !== 408
      ? await readWriteDiagnostic(response) : undefined;
    if (!diagnostic) await response.body?.cancel().catch(() => undefined);
    return { outcome: response.status >= 400 && response.status < 500 && response.status !== 408 ? "rejected" : "uncertain",
      status: response.status, ...(diagnostic ? { diagnostic } : {}) };
  } catch {
    // A timeout or connection failure after sending PATCH can leave the result unknown.
    return { outcome: "uncertain" };
  }
}

// Only fixed field labels are returned; provider messages may contain private data.
export function classifyTicketCreateDiagnostic(value: unknown): WriteDiagnostic | undefined {
  const messages: string[] = [];
  const visit = (item: unknown, depth: number) => {
    if (depth > 3) return;
    if (typeof item === "string") { messages.push(item.slice(0, 512)); return; }
    if (Array.isArray(item)) { item.slice(0, 8).forEach(part => visit(part, depth + 1)); return; }
    if (item && typeof item === "object") {
      const row = item as Record<string, unknown>;
      for (const key of ["message", "Message", "error", "errors", "detail", "title"]) {
        if (Object.hasOwn(row, key)) visit(row[key], depth + 1);
      }
    }
  };
  visit(value, 0);
  const text = messages.join(" ").toLowerCase();
  if (/\bcreatedby\b|gerador do ticket|criador do chamado/.test(text)) return "ticket_creator";
  if (/\bticket\.type\b|tipo do (?:ticket|chamado)/.test(text)) return "ticket_type";
  if (/\bactions(?:\[|\b)|acao inicial|ação inicial/.test(text)) return "ticket_action";
  return classifyWriteDiagnostic(value);
}

export async function createMovideskTicket(
  fields: Parameters<import("./movidesk-ticket-create-tool").CreateClient["createTicket"]>[0],
  token: string | undefined, fetchBinary: FetchMovideskBinary,
): Promise<import("./movidesk-ticket-create-tool").CreateWriteResult> {
  if (!token) return { outcome: "rejected" };
  const target = new URL("https://api.movidesk.com/public/v1/tickets");
  target.searchParams.set("token", token);
  target.searchParams.set("returnAllProperties", "false");
  try {
    const { response, bytes } = await fetchBinary(target, {
      method: "POST", redirect: "error",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    }, 128 * 1024);
    if (response.ok) {
      let value: unknown;
      try { value = bytes ? JSON.parse(new TextDecoder().decode(bytes)) : null; } catch { value = null; }
      const id = typeof value === "number" || typeof value === "string" ? String(value) : "";
      return { outcome: "accepted", ...(/^[1-9]\d{0,14}$/.test(id) ? { id } : {}) };
    }
    const diagnostic = response.status >= 400 && response.status < 500 && response.status !== 408
      ? await readWriteDiagnostic(response, classifyTicketCreateDiagnostic) : undefined;
    if (!diagnostic) await response.body?.cancel().catch(() => undefined);
    return { outcome: response.status >= 400 && response.status < 500 && response.status !== 408 ? "rejected" : "uncertain",
      status: response.status, ...(diagnostic ? { diagnostic } : {}) };
  } catch { return { outcome: "uncertain" }; }
}
