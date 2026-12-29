import type { RelationPatch } from "./movidesk-ticket-relation-tool";
import type { TicketEditFields } from "./movidesk-ticket-edit-plan";
import { readWriteDiagnostic, type WriteDiagnostic } from "./movidesk-write-diagnostic";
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
