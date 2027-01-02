import { readWriteDiagnostic } from "./movidesk-write-diagnostic";
import { classifyPersonWriteDiagnostic } from "./movidesk-person-write-diagnostic";
import type { WriteDiagnostic } from "./movidesk-write-diagnostic";

type FetchBinary = typeof import("../app/api/_movidesk").fetchMovideskBinary;
export type PersonWriteResult = { outcome: "accepted" | "rejected" | "uncertain"; id?: string; status?: number; diagnostic?: WriteDiagnostic };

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
      let value: unknown;
      try { value = bytes ? JSON.parse(new TextDecoder().decode(bytes)) : null; } catch { value = null; }
      const returnedId = typeof value === "string" || typeof value === "number" ? String(value) : "";
      return { outcome: "accepted", ...(operation === "update" ? { id } : returnedId ? { id: returnedId } : {}) };
    }
    const diagnostic = response.status >= 400 && response.status < 500 && response.status !== 408
      ? await readWriteDiagnostic(response, classifyPersonWriteDiagnostic) : undefined;
    return { outcome: response.status >= 400 && response.status < 500 && response.status !== 408 ? "rejected" : "uncertain",
      status: response.status, ...(diagnostic ? { diagnostic } : {}) };
  } catch { return { outcome: "uncertain" }; }
}
