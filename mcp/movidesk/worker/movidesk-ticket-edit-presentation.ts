import type { prepareTicketEdit } from "./movidesk-ticket-edit-plan";

const fieldLabels: Record<string, string> = {
  subject: "Título", category: "Categoria", urgency: "Urgência", status: "Status",
  justification: "Justificativa", type: "Tipo", serviceFirstLevelId: "Serviço",
  owner: "Responsável", ownerTeam: "Equipe", clients: "Clientes", tags: "Tags",
  sequence: "Sequência", slaSolutionDate: "Prazo de solução (UTC)",
};

function readableText(value: string) {
  return value.replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e-\u200f\u202a-\u202e\u2066-\u2069]/g, character =>
    character === "\n" ? "\\n" : character === "\r" ? "\\r" : character === "\t" ? "\\t"
      : "\\u" + character.charCodeAt(0).toString(16).padStart(4, "0"));
}

function personLabel(value: unknown, names: ReadonlyMap<string, string>): string {
  if (!value || typeof value !== "object" || !("id" in value)) return "Nome não informado";
  const id = String(value.id);
  const name = names.get(id);
  return name ? readableText(name) + " (código " + readableText(id) + ")" : "Código " + readableText(id) + " (nome não informado)";
}

function displayNote(note: string, names: ReadonlyMap<string, string>) {
  let result = note;
  for (const [id, name] of names) {
    result = result.split("Código " + id + " (nome não informado)").join(name + " (código " + id + ")");
  }
  return readableText(result);
}

function displayValue(field: string, value: unknown, names: ReadonlyMap<string, string>, services: ReadonlyMap<string, string>): string {
  if (value === null || value === undefined) return "Sem valor";
  if (field === "type") return value === 1 ? "Interno" : value === 2 ? "Público" : "Tipo não informado";
  if (field === "owner") return personLabel(value, names);
  if (field === "clients" && Array.isArray(value)) return value.map(item => personLabel(item, names)).join(", ") || "Lista vazia";
  if (field === "tags" && Array.isArray(value)) return value.map(item => readableText(String(item))).join(", ") || "Lista vazia";
  if (field === "serviceFirstLevelId") {
    const name = services.get(String(value));
    return name ? readableText(name) + " (código " + String(value) + ")" : "Código " + String(value) + " (nome não informado)";
  }
  if (field === "slaSolutionDate" && typeof value === "string") return value.replace("T", " ").replace(/Z$/, " UTC");
  return readableText(String(value));
}

export function formatTicketEditProposal(
  plan: ReturnType<typeof prepareTicketEdit>,
  names: ReadonlyMap<string, string> = new Map(),
  services: ReadonlyMap<string, string> = new Map(),
) {
  const lines = plan.changes.map(change => {
    const label = fieldLabels[change.field] ?? change.field;
    return "• " + label + ": " + displayValue(change.field, change.before, names, services)
      + " → " + displayValue(change.field, change.after, names, services);
  });
  return ["Confirma a alteração do chamado " + plan.ticketId + "?", ...lines,
    ...(plan.notes.length ? ["Atenção:", ...plan.notes.map(note => "• " + displayNote(note, names))] : [])].join("\n");
}
