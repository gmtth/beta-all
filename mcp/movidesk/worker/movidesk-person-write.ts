import { readPersonWriteObservation, type PersonBodyState } from "./movidesk-person-write-diagnostic";
import type { WriteDiagnostic } from "./movidesk-write-diagnostic";

type FetchBinary = typeof import("../app/api/_movidesk").fetchMovideskBinary;
export type PersonWriteResult = { outcome: "accepted" | "rejected" | "uncertain"; id?: string; status?: number; diagnostic?: WriteDiagnostic; diagnosticState?: PersonBodyState };

// The API documents the created ID as the response body. Providers can return
// a JSON scalar, a plain-text ID, or an object containing the ID.
function createdPersonId(bytes: Uint8Array | null): string | undefined {
  if (!bytes || bytes.byteLength > 4096) return undefined;
  const raw = new TextDecoder().decode(bytes).trim();
  const valid = (value: unknown): string | undefined => {
    const id = typeof value === "string" ? value : typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? String(value) : "";
    return /^[a-zA-Z0-9_-]{1,64}$/.test(id) ? id : undefined;
  };
  try {
    const value: unknown = JSON.parse(raw);
    if (value && typeof value === "object" && !Array.isArray(value)) return valid((value as Record<string, unknown>).id);
    return valid(value);
  } catch {
    // Only unambiguous numeric or UUID-shaped plain text is accepted.
    return /^(?:[1-9]\d{0,63}|[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9-]{0,40})$/.test(raw) ? valid(raw) : undefined;
  }
}

export async function writeMovideskPerson(
  operation: "create" | "update", id: string | undefined, fields: Record<string, unknown>,
  token: string | undefined, fetchBinary: FetchBinary,
): Promise<PersonWriteResult> {
  if (!token || (operation === "update" && !/^[a-zA-Z0-9_-]{1,64}$/.test(id ?? ""))) return { outcome: "rejected" };
  const target = new URL("https://api.movidesk.com/public/v1/persons");
  target.searchParams.set("token", token);
  if (operation === "update") target.searchParams.set("id", id!);
  else target.searchParams.set("returnAllProperties", "false");
  try {
    const { response, bytes } = await fetchBinary(target, {
      method: operation === "create" ? "POST" : "PATCH", redirect: "error",
      headers: { Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify(fields),
    }, 128 * 1024);
    if (response.ok) {
      const returnedId = createdPersonId(bytes);
      return { outcome: "accepted", ...(operation === "update" ? { id } : returnedId ? { id: returnedId } : {}) };
    }
    const observation = response.status >= 400 && response.status < 500 && response.status !== 408
      ? await readPersonWriteObservation(response) : {};
    return { outcome: response.status >= 400 && response.status < 500 && response.status !== 408 ? "rejected" : "uncertain",
      status: response.status, ...observation };
  } catch { return { outcome: "uncertain" }; }
}
