import assert from "node:assert/strict";
import { test } from "node:test";
import { assertTicketEditUnchanged, prepareTicketEdit, sameTicketField, TicketEditPlanError } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-plan";
import { registerTicketEditTool } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-tool";

const fields = [
  { customFieldId: 10, customFieldRuleId: 20, line: 1, value: null, items: [{ personId: "123", clientId: null, team: null, customFieldItem: null }] },
  { customFieldId: 11, customFieldRuleId: 20, line: 1, value: "Antes", items: [] },
];
const returned = [
  { customFieldId: "11", customFieldRuleId: "20", line: 1, value: "Antes" },
  { customFieldId: "10", customFieldRuleId: "20", line: 1, items: [{ personId: 123 }] },
];

test("custom field comparison ignores representation differences and detects actual changes", () => {
  assert.equal(sameTicketField("customFieldValues", fields, returned), true);
  assert.equal(sameTicketField("customFieldValues", fields, [{ ...returned[0], value: "Depois" }, returned[1]]), false);
  assert.equal(sameTicketField("customFieldValues", fields, [returned[0], { ...returned[1], items: [{ personId: 124 }] }]), false);
  assert.equal(sameTicketField("customFieldValues", fields, [returned[0]]), false);
  assert.equal(sameTicketField("customFieldValues", fields, [{ ...returned[0], value: "" }, returned[1]]), false);
  assert.equal(sameTicketField("customFieldValues", fields, [{ ...returned[0], extra: true }, returned[1]]), false);
});

test("pre-write check accepts equivalent representations but rejects changed values", () => {
  const plan = prepareTicketEdit("123", { id: 123, customFieldValues: fields }, { customFieldValues: fields }, () => true);
  assert.doesNotThrow(() => assertTicketEditUnchanged(plan, { id: 123, customFieldValues: returned }));
  assert.throws(() => assertTicketEditUnchanged(plan, { id: 123, customFieldValues: [{ ...returned[0], value: "Outro" }, returned[1]] }), TicketEditPlanError);
});

test("post-write verification recognizes equivalent custom field representations", async () => {
  let ticket: Record<string, unknown> = { id: 123, customFieldValues: fields };
  let writes = 0;
  let handler!: (args: unknown) => Promise<{ structuredContent: { outcome: string } }>;
  const client = {
    getTicket: async () => structuredClone(ticket),
    patchTicket: async () => {
      writes++;
      ticket = { ...ticket, customFieldValues: [{ ...returned[0], value: "Depois" }, returned[1]] };
      return { outcome: "accepted" };
    },
  };
  registerTicketEditTool({ registerTool(_name: string, _config: unknown, fn: typeof handler) { handler = fn; } } as never,
    client as never, { token: "synthetic", authorize: async () => {} });
  const result = await handler({ ticket_id: "123", changes: { customFieldValues: [fields[0], { ...fields[1], value: "Depois" }] } });
  assert.equal(result.structuredContent.outcome, "verified");
  assert.equal(writes, 1);
});
