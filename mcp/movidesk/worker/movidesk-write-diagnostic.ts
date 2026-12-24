// Return only fixed labels derived from a bounded provider error body. Never
// forward raw messages, which can contain credentials or ticket data.
export type WriteDiagnostic = "status_justification" | "clients" | "service" | "category_urgency" | "owner";

export function classifyWriteDiagnostic(value: unknown): WriteDiagnostic | undefined {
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
  const text = messages.join(" ").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  if (/justific|\bstatus\b/.test(text)) return "status_justification";
  if (/\bclients?\b|cliente/.test(text)) return "clients";
  if (/servicefirstlevel|servico|\bservice\b/.test(text)) return "service";
  if (/categor|urgenc/.test(text)) return "category_urgency";
  if (/owner|responsavel/.test(text)) return "owner";
  return undefined;
}

export async function readWriteDiagnostic(response: Response): Promise<WriteDiagnostic | undefined> {
  const reader = response.body?.getReader();
  if (!reader) return undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>(resolve => {
    timer = setTimeout(() => { void reader.cancel().catch(() => undefined); resolve(undefined); }, 2000);
  });
  const read = async () => {
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4096) { await reader.cancel(); return undefined; }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    try { return classifyWriteDiagnostic(JSON.parse(new TextDecoder().decode(bytes))); }
    catch { return undefined; }
  };
  try { return await Promise.race([read(), timeout]); }
  catch { return undefined; }
  finally { if (timer) clearTimeout(timer); }
}
