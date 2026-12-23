import { z } from "zod";

// Only fields with a documented scalar PATCH representation are prepared here.
// Collection fields and fields with uncertain write semantics remain excluded.
const text = z.string().refine(value => value.trim().length > 0, "Valor vazio.");
export const ticketEditFields = z.object({
  subject: text.max(350).optional(),
  category: text.max(128).optional(),
  urgency: text.max(128).optional(),
  status: text.max(128).optional(),
  justification: text.max(128).optional(),
  type: z.union([z.literal(1), z.literal(2)]).optional(),
  serviceFirstLevelId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
}).strict().refine(value => Object.values(value).some(item => item !== undefined), "Informe ao menos um campo.");

export type TicketEditFields = z.infer<typeof ticketEditFields>;
export type TicketEditField = keyof TicketEditFields;
const dependencies = ["subject", "category", "urgency", "status", "justification", "type", "serviceFirstLevelId"] as const;

export class TicketEditPlanError extends Error {
  constructor(readonly code: "invalid_fields" | "invalid_ticket" | "missing_current_value" | "unverified_change" | "ticket_changed", readonly field?: string) {
    super(code);
    this.name = "TicketEditPlanError";
  }
}

// The caller must obtain this decision from trusted server-side configuration
// and catalog reads. Never accept it from MCP arguments or a model.
export type TicketEditValidation = (input: {
  field: Exclude<TicketEditField, "subject">;
  value: string | number;
  resulting: Readonly<Record<string, unknown>>;
}) => boolean;

function snapshot(ticket: Record<string, unknown>) {
  return Object.fromEntries(dependencies.filter(key => Object.hasOwn(ticket, key)).map(key => [key, ticket[key]]));
}

export function prepareTicketEdit(
  ticketId: string,
  ticket: Record<string, unknown>,
  proposed: unknown,
  validate: TicketEditValidation,
) {
  if (!/^\d{1,30}$/.test(ticketId) || String(ticket.id ?? "") !== ticketId) throw new TicketEditPlanError("invalid_ticket");
  const parsed = ticketEditFields.safeParse(proposed);
  if (!parsed.success) throw new TicketEditPlanError("invalid_fields");
  const current = snapshot(ticket);
  // The ticket API requires a justification when changing status.
  if (parsed.data.status !== undefined && parsed.data.status !== current.status && parsed.data.justification === undefined) {
    throw new TicketEditPlanError("unverified_change", "justification");
  }
  const resulting: Record<string, unknown> = { ...current, ...parsed.data };
  const patch: TicketEditFields = {};
  const changes: Array<{ field: TicketEditField; before: unknown; after: string | number }> = [];
  for (const field of dependencies) {
    const value = parsed.data[field];
    if (value === undefined) continue;
    if (!Object.hasOwn(current, field)) throw new TicketEditPlanError("missing_current_value", field);
    if (current[field] !== null && typeof current[field] !== "string" && typeof current[field] !== "number") {
      throw new TicketEditPlanError("missing_current_value", field);
    }
    if (field !== "subject" && !validate({ field, value, resulting })) throw new TicketEditPlanError("unverified_change", field);
    if (current[field] === value) continue;
    Object.assign(patch, { [field]: value });
    changes.push({ field, before: current[field], after: value });
  }
  if (Object.hasOwn(patch, "justification") && !Object.hasOwn(patch, "status")) {
    if (typeof resulting.status !== "string" || !resulting.status.trim() || !validate({ field: "status", value: resulting.status, resulting })) {
      throw new TicketEditPlanError("unverified_change", "status");
    }
    patch.status = resulting.status;
  }
  if (Object.hasOwn(patch, "status") && parsed.data.justification !== undefined) {
    patch.justification = parsed.data.justification;
  }
  return { ticketId, current, patch, changes };
}

// Compare against a fresh read immediately before any future approved PATCH.
// This is a local precondition check, not an atomic lock in Movidesk.
export function assertTicketEditUnchanged(plan: ReturnType<typeof prepareTicketEdit>, ticket: Record<string, unknown>) {
  if (String(ticket.id ?? "") !== plan.ticketId || JSON.stringify(snapshot(ticket)) !== JSON.stringify(plan.current)) {
    throw new TicketEditPlanError("ticket_changed");
  }
}
