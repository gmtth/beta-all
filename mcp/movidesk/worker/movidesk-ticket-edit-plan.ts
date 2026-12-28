import { z } from "zod";

const text = z.string().min(1).refine(value => value.trim().length > 0, "Valor vazio.");
const person = z.object({ id: text.max(64).describe("Código da pessoa no Movidesk.") }).strict();
const utcDate = z.string().datetime({ offset: false });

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
}).strict().refine(value => Object.values(value).some(item => item !== undefined), "Informe ao menos um campo.");

export type TicketEditFields = z.infer<typeof ticketEditFields>;
export type TicketEditField = keyof TicketEditFields;
const dependencies = ["subject", "category", "urgency", "status", "justification", "type", "serviceFirstLevelId",
  "owner", "ownerTeam", "clients", "tags", "sequence", "slaSolutionDate"] as const;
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

export function sameTicketField(field: string, before: unknown, after: unknown) {
  if (field === "slaSolutionDate") {
    const a = normalizeTicketTimestamp(before), b = normalizeTicketTimestamp(after);
    if (a !== null && b !== null) return a === b;
  }
  return JSON.stringify(before) === JSON.stringify(after);
}

export class TicketEditPlanError extends Error {
  constructor(readonly code: "invalid_fields" | "invalid_ticket" | "missing_current_value" | "unverified_change" | "ticket_changed", readonly field?: string) {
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
export function ticketEditSnapshot(ticket: Record<string, unknown>) {
  const current: Record<string, unknown> = {};
  if (typeof ticket.lastUpdate === "string") current.lastUpdate = ticket.lastUpdate;
  for (const field of dependencies) {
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
  const current = ticketEditSnapshot(ticket);
  if (fields.status !== undefined && fields.status !== current.status && fields.justification === undefined) {
    throw new TicketEditPlanError("unverified_change", "justification");
  }
  if (fields.owner !== undefined || fields.ownerTeam !== undefined) {
    if (!fields.owner || !fields.ownerTeam) throw new TicketEditPlanError("unverified_change", "ownerTeam");
  }
  const resulting: Record<string, unknown> = { ...current, ...fields };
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
    changes.push({ field, before: field === "slaSolutionDate" ? ticket[field] : current[field], after: value });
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
  if ((plan.patch.slaSolutionDate !== undefined && hasTicketTimestampZone(ticket.slaSolutionDate) !== plan.currentSlaHasZone)
    || String(ticket.id ?? "") !== plan.ticketId || JSON.stringify(ticketEditSnapshot(ticket)) !== JSON.stringify(plan.current)) {
    throw new TicketEditPlanError("ticket_changed");
  }
}
