import { z } from "zod";

const text = z.string().min(1).refine(value => value.trim().length > 0, "Valor vazio.");
const person = z.object({ id: text.max(64).describe("Código da pessoa no Movidesk.") }).strict();
const utcDate = z.string().datetime({ offset: false });
const fieldCode = z.union([z.number().int().positive().max(Number.MAX_SAFE_INTEGER), z.string().regex(/^[1-9]\d{0,18}$/)]);
const customItem = z.object({
  personId: fieldCode.nullable().optional().describe("Código da pessoa."),
  clientId: fieldCode.nullable().optional().describe("Código do cliente."),
  team: z.string().max(128).nullable().optional().describe("Equipe do agente."),
  customFieldItem: z.string().max(256).nullable().optional().describe("Opção selecionada."),
}).strict();
const customFieldValue = z.object({
  customFieldId: fieldCode.describe("Código do campo adicional."),
  customFieldRuleId: fieldCode.describe("Código da regra de exibição."),
  line: z.number().int().positive().describe("Linha do campo na regra."),
  value: z.string().nullable().optional().describe("Valor textual do campo."),
  items: z.array(customItem).nullable().optional().describe("Itens selecionados do campo."),
}).strict();
// File references returned by Movidesk are carried through unchanged. They
// cannot be supplied or edited through the tool's public input schema.
const readCustomItem = customItem.extend({
  storageFileGuid: z.string().min(1).max(128).optional(),
  fileName: z.string().max(256).nullable().optional(),
}).strict().refine(item => !item.storageFileGuid ||
  (item.personId == null && item.clientId == null && item.team == null && item.customFieldItem == null));
const readCustomFieldValue = customFieldValue.extend({ items: z.array(readCustomItem).nullable().optional() });
const readCustomFields = z.array(readCustomFieldValue).max(200).refine(
  values => new Set(values.map(customKey)).size === values.length, "Campo, regra e linha repetidos.");

function publicCustomField(value: z.infer<typeof readCustomFieldValue>) {
  return { ...value, ...(value.items ? { items: value.items.map(({ storageFileGuid: _guid, fileName: _name, ...item }) => item) } : {}) };
}

// A missing file in the readback needs explicit attention, even if other
// requested values have already been applied.
export function customFilesPreserved(expected: unknown, observed: unknown): boolean | null {
  const a = readableCustomFields(expected);
  if (!a.success) return null;
  const files = a.data.filter(row => row.items?.some(item => item.storageFileGuid));
  if (!files.length) return null;
  const b = readableCustomFields(observed);
  if (!b.success) return false;
  const byKey = new Map(b.data.map(row => [customKey(row), row]));
  return files.every(row => {
    const other = byKey.get(customKey(row));
    return row.items?.filter(item => item.storageFileGuid).every(item =>
      other?.items?.some(candidate => candidate.storageFileGuid === item.storageFileGuid));
  });
}
function customKey(value: z.infer<typeof customFieldValue>) {
  return JSON.stringify([String(value.customFieldId), String(value.customFieldRuleId), value.line]);
}
function customKind(value: z.infer<typeof customFieldValue>) {
  if (typeof value.value === "string" && !value.items?.length) return "text";
  if (value.value != null || !value.items?.length) return null;
  const kinds = value.items.map(item => item.clientId != null ? "client"
    : item.team != null ? "agent" : item.personId != null ? "person" : item.customFieldItem != null ? "option" : null);
  return kinds[0] && kinds.every(kind => kind === kinds[0]) ? kinds[0] : null;
}
function readableCustomFields(value: unknown) {
  if (!Array.isArray(value)) return readCustomFields.safeParse(value);
  const cleaned = value.map(row => {
    if (!row || typeof row !== "object" || !Array.isArray(row.items)) return row;
    return { ...row, items: row.items.map((item: unknown) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return item;
      const copy = { ...item } as Record<string, unknown>;
      const hasFile = typeof copy.storageFileGuid === "string" && copy.storageFileGuid.length > 0;
      for (const key of ["storageFileGuid", "fileName"]) {
        if ((!hasFile || key === "storageFileGuid") && (copy[key] == null || copy[key] === "")) delete copy[key];
      }
      return copy;
    }) };
  });
  return readCustomFields.safeParse(cleaned);
}
const customFields = z.array(customFieldValue).max(200).refine(
  values => new Set(values.map(customKey)).size === values.length, "Campo, regra e linha repetidos.");

// Report only structural information. Values and arbitrary property names can
// contain personal data and must never be included in a diagnostic.
export function customFieldReadDiagnostic(value: unknown): string {
  if (!Array.isArray(value)) return "Lista de campos adicionais ausente ou em formato inesperado.";
  if (value.length > 200) return "A lista de campos adicionais excede o limite de 200 registros.";
  const parsed = readableCustomFields(value);
  if (parsed.success) return "";
  const issue = parsed.error.issues[0];
  const index = issue?.path[0];
  if (typeof index !== "number") return "A lista contém identificações de campo, regra e linha repetidas ou inválidas.";
  const row: unknown = value[index];
  const id = row && typeof row === "object" && "customFieldId" in row ? row.customFieldId : undefined;
  const safeId = fieldCode.safeParse(id);
  const known = ["customFieldId", "customFieldRuleId", "line", "value", "items", "personId", "clientId", "team", "customFieldItem"];
  const path = issue.path.slice(1).filter((part): part is string => typeof part === "string" && known.includes(part));
  const reason = issue.code === "unrecognized_keys" ? "propriedade não reconhecida"
    : path.length ? "formato inesperado em " + path.join(".") : "formato de registro inesperado";
  return "Registro " + (index + 1) + (safeId.success ? " (campo " + safeId.data + ")" : "") + ": " + reason + ".";
}

// Fields with a documented ticket PATCH representation. Fields with incomplete
// reads or unknown effects remain excluded until their contracts are established.
export const ticketEditFields = z.object({
  subject: text.max(350).optional().describe("Título do chamado."),
  category: text.max(128).optional().describe("Nome da categoria."),
  urgency: text.max(128).optional().describe("Nome da urgência."),
  status: text.max(128).optional().describe("Nome do status. Informe também a justificativa, inclusive null quando permitido."),
  justification: text.max(128).nullable().optional().describe("Justificativa relacionada ao status. Envie null para removê-la quando o status permitir; omitir preserva o valor."),
  type: z.union([z.literal(1), z.literal(2)]).optional().describe("Tipo do chamado. 1 é interno e 2 é público."),
  serviceFirstLevelId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional().describe("ID do serviço."),
  owner: person.optional().describe("Código da pessoa responsável. Informe também a equipe."),
  ownerTeam: text.max(128).optional().describe("Equipe vinculada ao responsável."),
  clients: z.array(person).min(1, "Informe pelo menos um cliente.").max(100).refine(values => new Set(values.map(value => value.id)).size === values.length, "Clientes repetidos.").optional().describe("Lista final completa de clientes."),
  tags: z.array(text.max(128)).max(100).refine(values => new Set(values).size === values.length, "Tags repetidas.").optional().describe("Lista final completa de tags."),
  sequence: z.number().int().min(-2147483648).max(2147483647).optional().describe("Número do campo Sequência."),
  slaSolutionDate: utcDate.optional().describe("Data UTC para alterar manualmente o SLA de solução."),
  customFieldValues: customFields.optional().describe("Lista final completa dos campos adicionais. Preserve os demais valores, inclusive os ocultos por regras de exibição. Valores omitidos podem ser excluídos pelo Movidesk."),
}).strict().refine(value => Object.values(value).some(item => item !== undefined), "Informe ao menos um campo.");

export type TicketEditFields = z.infer<typeof ticketEditFields>;
export type TicketEditField = keyof TicketEditFields;
const dependencies = ["subject", "category", "urgency", "status", "justification", "type", "serviceFirstLevelId",
  "owner", "ownerTeam", "clients", "tags", "sequence", "slaSolutionDate", "customFieldValues"] as const;
const validatedScalars = new Set<TicketEditField>(["category", "urgency", "status", "justification", "type", "serviceFirstLevelId"]);

// Movidesk may omit the UTC suffix on UTC timestamps. Preserve fractional
// precision while normalizing offsets and trailing fractional zeroes.
export function normalizeTicketTimestamp(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})?$/.exec(value);
  if (!match) return null;
  const milliseconds = Date.parse(match[1] + (match[3] ?? "Z"));
  if (!Number.isFinite(milliseconds)) return null;
  const fraction = (match[2] ?? "").replace(/0+$/, "");
  return new Date(milliseconds).toISOString().slice(0, 19) + (fraction ? "." + fraction : "") + "Z";
}

export function hasTicketTimestampZone(value: unknown) {
  return typeof value === "string" && normalizeTicketTimestamp(value) !== null && /(?:Z|[+-]\d{2}:\d{2})$/.test(value);
}

// Compare the same field values across the API's optional nulls and ID formats.
// Keep text and item order intact so real changes remain visible.
function comparableCustomFields(value: unknown) {
  const parsed = readCustomFields.safeParse(value);
  if (!parsed.success) return null;
  return parsed.data.map(row => ({
    key: customKey(row),
    value: row.value ?? null,
    items: (row.items ?? []).map(item => ({
      personId: item.personId == null ? null : String(item.personId),
      clientId: item.clientId == null ? null : String(item.clientId),
      team: item.team ?? null,
      customFieldItem: item.customFieldItem ?? null,
      storageFileGuid: item.storageFileGuid ?? null,
      fileName: item.fileName ?? null,
    })),
  })).sort((a, b) => a.key.localeCompare(b.key));
}

export function sameTicketField(field: string, before: unknown, after: unknown) {
  if (field === "slaSolutionDate") {
    const a = normalizeTicketTimestamp(before), b = normalizeTicketTimestamp(after);
    if (a !== null && b !== null) return a === b;
  }
  if (field === "customFieldValues") {
    const a = comparableCustomFields(before), b = comparableCustomFields(after);
    if (a !== null && b !== null) return JSON.stringify(a) === JSON.stringify(b);
  }
  return JSON.stringify(before) === JSON.stringify(after);
}

export class TicketEditPlanError extends Error {
  constructor(readonly code: "invalid_fields" | "invalid_ticket" | "missing_current_value" | "unverified_change" | "ticket_changed", readonly field?: string, readonly detail?: string) {
    super(code);
    this.name = "TicketEditPlanError";
  }
}

export type TicketEditValidation = (input: {
  field: Exclude<TicketEditField, "subject">;
  value: string | number;
  resulting: Readonly<Record<string, unknown>>;
}) => boolean;

function personId(value: unknown): { id: string } | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const id = (value as Record<string, unknown>).id;
  return typeof id === "string" && id.length > 0 ? { id } : undefined;
}

// Keep only the values needed to show and compare the proposed change.
export function ticketEditSnapshot(ticket: Record<string, unknown>, includeCustomFields = false) {
  const current: Record<string, unknown> = {};
  if (typeof ticket.lastUpdate === "string") current.lastUpdate = ticket.lastUpdate;
  for (const field of dependencies) {
    if (field === "customFieldValues" && !includeCustomFields) continue;
    if (!Object.hasOwn(ticket, field)) continue;
    const value = ticket[field];
    if (field === "owner") {
      const owner = personId(value);
      if (value === null || owner) current[field] = owner ?? null;
    } else if (field === "clients") {
      if (Array.isArray(value)) {
        const clients = value.map(personId);
        if (clients.every(item => item !== undefined)) current[field] = clients;
      }
    } else if (field === "slaSolutionDate") {
      if (value === null || typeof value === "string") current[field] = normalizeTicketTimestamp(value) ?? value;
    } else if (field === "tags") {
      if (Array.isArray(value) && value.every(item => typeof item === "string")) current[field] = value;
    } else if (field === "customFieldValues") {
      const parsed = readableCustomFields(value);
      if (parsed.success) current[field] = parsed.data;
    } else if (value === null || typeof value === "string" || typeof value === "number") {
      current[field] = value;
    }
  }
  return current;
}

export function prepareTicketEdit(
  ticketId: string,
  ticket: Record<string, unknown>,
  proposed: unknown,
  validate: TicketEditValidation,
  notes: string[] = [],
) {
  if (!/^\d{1,30}$/.test(ticketId) || String(ticket.id ?? "") !== ticketId) throw new TicketEditPlanError("invalid_ticket");
  const parsed = ticketEditFields.safeParse(proposed);
  if (!parsed.success) throw new TicketEditPlanError("invalid_fields");
  const fields = parsed.data;
  const current = ticketEditSnapshot(ticket, fields.customFieldValues !== undefined);
  if (fields.status !== undefined && fields.status !== current.status && fields.justification === undefined) {
    throw new TicketEditPlanError("unverified_change", "justification");
  }
  if (fields.owner !== undefined || fields.ownerTeam !== undefined) {
    if (!fields.owner || !fields.ownerTeam) throw new TicketEditPlanError("unverified_change", "ownerTeam");
  }
  const resulting: Record<string, unknown> = { ...current, ...fields };
  if (fields.customFieldValues !== undefined) {
    const existing = readCustomFields.safeParse(current.customFieldValues);
    if (!existing.success) throw new TicketEditPlanError("missing_current_value", "customFieldValues", customFieldReadDiagnostic(ticket.customFieldValues));
    const originalFiles = new Map(existing.data.filter(row => row.items?.some(item => item.storageFileGuid))
      .map(row => [customKey(row), row]));
    // The read tool omits file metadata. Accept only the unchanged public
    // representation and restore the server-read reference for the PATCH.
    for (const row of fields.customFieldValues) {
      const original = originalFiles.get(customKey(row));
      if (original && JSON.stringify(publicCustomField(original)) !== JSON.stringify(row)) {
        throw new TicketEditPlanError("unverified_change", "customFieldValues");
      }
    }
    fields.customFieldValues = fields.customFieldValues.map(row => originalFiles.get(customKey(row)) ?? row);
    const proposedKeys = new Set(fields.customFieldValues.map(customKey));
    const byKey = new Map(existing.data.map(item => [customKey(item), item]));
    if (existing.data.some(item => !proposedKeys.has(customKey(item)))
      || fields.customFieldValues.some(item => {
        const previous = byKey.get(customKey(item));
        if (!previous) return true;
        if (JSON.stringify(previous) === JSON.stringify(item)) return false;
        const kind = customKind(previous);
        if (!kind || customKind(item) !== kind) return true;
        return kind === "agent" && previous.items?.some(entry => entry.personId != null) === true
          && item.items?.some(entry => entry.personId == null) === true;
      })) {
      throw new TicketEditPlanError("unverified_change", "customFieldValues");
    }
  }
  const patch: TicketEditFields = {};
  const changes: Array<{ field: TicketEditField; before: unknown; after: unknown }> = [];
  for (const field of dependencies) {
    const value = fields[field];
    if (value === undefined) continue;
    if (!Object.hasOwn(current, field)) throw new TicketEditPlanError("missing_current_value", field);
    if (validatedScalars.has(field) && (typeof value === "string" || typeof value === "number")
      && !validate({ field: field as Exclude<TicketEditField, "subject">, value, resulting })) {
      throw new TicketEditPlanError("unverified_change", field);
    }
    if (sameTicketField(field, current[field], value)) continue;
    Object.assign(patch, { [field]: value });
    changes.push({ field, before: field === "slaSolutionDate" ? ticket[field]
      : field === "customFieldValues" ? (current[field] as z.infer<typeof readCustomFieldValue>[]).map(publicCustomField) : current[field],
      after: field === "customFieldValues" ? (value as z.infer<typeof readCustomFieldValue>[]).map(publicCustomField) : value });
  }
  if (Object.hasOwn(patch, "justification") && !Object.hasOwn(patch, "status")) {
    if (typeof resulting.status !== "string" || !resulting.status.trim()
      || !validate({ field: "status", value: resulting.status, resulting })) {
      throw new TicketEditPlanError("unverified_change", "status");
    }
    patch.status = resulting.status;
  }
  if (Object.hasOwn(patch, "status") && fields.justification !== undefined) patch.justification = fields.justification;
  if (Object.hasOwn(patch, "owner") || Object.hasOwn(patch, "ownerTeam")) {
    patch.owner = fields.owner;
    patch.ownerTeam = fields.ownerTeam;
  }
  // Show every value sent, including unchanged values required as a pair.
  for (const field of dependencies) {
    if (Object.hasOwn(patch, field) && !changes.some(change => change.field === field)) {
      changes.push({ field, before: current[field], after: patch[field] });
    }
  }
  return { ticketId, current, patch, changes, notes, currentSlaHasZone: hasTicketTimestampZone(ticket.slaSolutionDate) };
}

// A fresh read reduces concurrent changes. Movidesk does not expose an atomic lock here.
export function assertTicketEditUnchanged(plan: ReturnType<typeof prepareTicketEdit>, ticket: Record<string, unknown>) {
  const snapshot = ticketEditSnapshot(ticket, Object.hasOwn(plan.current, "customFieldValues"));
  const { customFieldValues: currentFields, ...currentRest } = plan.current;
  const { customFieldValues: observedFields, ...observedRest } = snapshot;
  if ((plan.patch.slaSolutionDate !== undefined && hasTicketTimestampZone(ticket.slaSolutionDate) !== plan.currentSlaHasZone)
    || String(ticket.id ?? "") !== plan.ticketId || !sameTicketField("customFieldValues", currentFields, observedFields)
    || JSON.stringify(observedRest) !== JSON.stringify(currentRest)) {
    throw new TicketEditPlanError("ticket_changed");
  }
}
