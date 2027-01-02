/** Only known PostgreSQL error codes may leave the provider response. */
const SQL_STATES = ["57014", "53300", "53400", "53100", "55P03", "XX000", "42883", "42P01", "22P02"] as const;
export type KnowledgeSearchSqlState = typeof SQL_STATES[number];
const allowed = new Set<string>(SQL_STATES);
const MAX_BYTES = 2048;
const READ_BUDGET_MS = 500;
const MAX_CHUNKS = 32;

/** Never retain provider messages, details, hints, or arbitrary codes. */
export async function readKnowledgeSearchSqlState(response: Response): Promise<KnowledgeSearchSqlState | null> {
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let complete = false;
  try {
    reader = response.body?.getReader();
    if (!reader) return null;
    const started = performance.now();
    const length = response.headers.get("content-length");
    if (length !== null && Number(length) > MAX_BYTES) return null;
    const deadline = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), READ_BUDGET_MS); });
    const bytes = new Uint8Array(MAX_BYTES);
    let size = 0;
    for (let chunks = 0; chunks < MAX_CHUNKS; chunks++) {
      if (performance.now() - started >= READ_BUDGET_MS) return null;
      const part = await Promise.race([reader.read(), deadline]);
      if (part === null) return null;
      if (part.done) { complete = true; break; }
      if (part.value.byteLength > MAX_BYTES - size) return null;
      bytes.set(part.value, size);
      size += part.value.byteLength;
    }
    if (!complete) return null;
    const body: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)));
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    const code = (body as Record<string, unknown>).code;
    return typeof code === "string" && allowed.has(code) ? code as KnowledgeSearchSqlState : null;
  } catch {
    return null;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (reader && !complete) void reader.cancel().catch(() => undefined);
  }
}
