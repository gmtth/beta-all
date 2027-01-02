import type { WriteDiagnostic } from "./movidesk-write-diagnostic";

// Only fixed field labels are returned. The provider body is never exposed.
export function classifyPersonWriteDiagnostic(value: unknown): WriteDiagnostic | undefined {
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
  if (/\brelationships?\b|vinculos? de organizacao|organizac(?:ao|oes)/.test(text)) return "person_relationships";
  if (/\bemails?\b|emailtype|e-mail/.test(text)) return "person_email";
  if (/profiletype|accessprofile|perfil de acesso/.test(text)) return "person_profile";
  if (/\bteams?\b|\bequipes?\b/.test(text)) return "person_teams";
  if (/businessname|corporatename/.test(text)) return "person_name";
  return undefined;
}
