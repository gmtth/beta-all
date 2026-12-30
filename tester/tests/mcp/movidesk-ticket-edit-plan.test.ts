import assert from "node:assert/strict";
import { test } from "node:test";
import { assertTicketEditUnchanged, prepareTicketEdit, TicketEditPlanError, type TicketEditValidation } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-plan";

const ticket = { id: 123, subject: "Título atual", category: "Categoria A", urgency: "Normal", status: "Novo", justification: null, type: 2, serviceFirstLevelId: 10 };
const verified: TicketEditValidation = ({ field, value, resulting }) => {
  if (field === "status") return value === "Resolvido" && resulting.type === 2;
  if (field === "justification") return value === "Concluído" && resulting.status === "Resolvido";
  return false;
};
const fails = (code: TicketEditPlanError["code"]) => (error: unknown) => error instanceof TicketEditPlanError && error.code === code;

test("prepares only changed fields and preserves the exact ticket precondition", () => {
  const plan = prepareTicketEdit("123", ticket, { subject: "Título novo", category: "Categoria A" }, () => true);
  assert.deepEqual(plan.patch, { subject: "Título novo" });
  assert.deepEqual(plan.changes, [{ field: "subject", before: "Título atual", after: "Título novo" }]);
  assert.doesNotThrow(() => assertTicketEditUnchanged(plan, { ...ticket, unrelated: "other" }));
  assert.throws(() => assertTicketEditUnchanged(plan, { ...ticket, status: "Outro" }), fails("ticket_changed"));
  assert.throws(() => assertTicketEditUnchanged(plan, { ...ticket, id: 124 }), fails("ticket_changed"));
});

test("requires trusted validation for configured values and status justification", () => {
  const plan = prepareTicketEdit("123", ticket, { status: "Resolvido", justification: "Concluído" }, verified);
  assert.deepEqual(plan.patch, { status: "Resolvido", justification: "Concluído" });
  const onlyReason = prepareTicketEdit("123", { ...ticket, status: "Resolvido" }, { justification: "Concluído" }, verified);
  assert.deepEqual(onlyReason.patch, { status: "Resolvido", justification: "Concluído" });
  assert.throws(() => prepareTicketEdit("123", ticket, { justification: "Concluído" }, verified), fails("unverified_change"));
  assert.throws(() => prepareTicketEdit("123", ticket, { category: "Não verificada" }, () => false), fails("unverified_change"));
  assert.throws(() => prepareTicketEdit("123", { ...ticket, justification: "Antiga" }, { status: "Resolvido" }, verified), fails("unverified_change"));
  const sameReason = prepareTicketEdit("123", { ...ticket, justification: "Concluído" }, { status: "Resolvido", justification: "Concluído" }, verified);
  assert.deepEqual(sameReason.patch, { status: "Resolvido", justification: "Concluído" });
});

test("rejects actions, unknown fields, invalid values, missing state and mismatched tickets", () => {
  for (const value of [{}, { actions: [] }, { id: 2 }, { owner: { id: "" } }, { subject: " " }, { subject: "x".repeat(351) }, { type: 3 }, { serviceFirstLevelId: -1 }]) {
    assert.throws(() => prepareTicketEdit("123", ticket, value, () => true), fails("invalid_fields"));
  }
  assert.throws(() => prepareTicketEdit("123", ticket, { owner: { id: "1" } }, () => true), fails("unverified_change"));
  assert.throws(() => prepareTicketEdit("124", ticket, { subject: "Novo" }, () => true), fails("invalid_ticket"));
  assert.throws(() => prepareTicketEdit("123", { id: 123 }, { subject: "Novo" }, () => true), fails("missing_current_value"));
});
