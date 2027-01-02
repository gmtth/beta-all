// Return only fixed labels derived from a bounded provider error body. Never
// forward raw messages, which can contain credentials or ticket data.
export type WriteDiagnostic = "status_justification" | "clients" | "service" | "category_urgency" | "owner"
  | "ticket_creator" | "ticket_type" | "ticket_action" | "person_email" | "person_profile" | "person_relationships" | "person_teams" | "person_name"
  | "custom_fields" | "custom_field_rule" | "custom_field_person" | "custom_field_value" | "custom_field_items";

export function writeDiagnosticLabel(diagnostic: WriteDiagnostic): string {
  const labels: Partial<Record<WriteDiagnostic, string>> = {
    ticket_creator: "criador do chamado",
    ticket_type: "tipo do chamado",
    ticket_action: "ação inicial do chamado",
    person_email: "e-mails da pessoa",
    person_profile: "perfil da pessoa",
    person_relationships: "vínculos de organização",
    person_teams: "equipes da pessoa",
    person_name: "nome da pessoa",
    custom_fields: "campos personalizados",
    custom_field_rule: "regra de exibição dos campos personalizados",
    custom_field_person: "pessoa vinculada ao campo personalizado",
    custom_field_value: "valor do campo personalizado",
    custom_field_items: "itens do campo personalizado",
  };
  return labels[diagnostic] ?? diagnostic;
}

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
  if (/customfield|custom field|campos? adiciona(?:l|is)|campos? personalizad[oa]s?/.test(text)) {
    if (/customfieldruleid|regra de (?:exibicao|campo)|display rule/.test(text)) return "custom_field_rule";
    if (/personid|lista de pessoas|people list/.test(text)) return "custom_field_person";
    if (/customfielditem|\bitems\b|itens selecionados/.test(text)) return "custom_field_items";
    if (/\bvalue\b|\bvalor\b/.test(text)) return "custom_field_value";
    return "custom_fields";
  }
  if (/justific|\bstatus\b/.test(text)) return "status_justification";
  if (/\bclients?\b|cliente/.test(text)) return "clients";
  if (/servicefirstlevel|servico|\bservice\b/.test(text)) return "service";
  if (/categor|urgenc/.test(text)) return "category_urgency";
  if (/owner|responsavel/.test(text)) return "owner";
  return undefined;
}

export async function readWriteDiagnostic(
  response: Response,
  classify: (value: unknown) => WriteDiagnostic | undefined = classifyWriteDiagnostic,
): Promise<WriteDiagnostic | undefined> {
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
    const body = new TextDecoder().decode(bytes);
    try { return classify(JSON.parse(body)); }
    catch { return classify(body); }
  };
  try { return await Promise.race([read(), timeout]); }
  catch { return undefined; }
  finally { if (timer) clearTimeout(timer); }
}
