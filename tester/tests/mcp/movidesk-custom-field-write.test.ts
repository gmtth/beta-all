import assert from "node:assert/strict";
import { test } from "node:test";
import { assertTicketEditUnchanged, prepareTicketEdit, TicketEditPlanError } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-plan";
import { registerTicketEditTool } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-tool";

const initial = [
  { customFieldId: 10, customFieldRuleId: 20, line: 1, value: "Antes", items: [] },
  { customFieldId: 11, customFieldRuleId: 20, line: 1, value: null, items: [{ personId: "123", clientId: null, team: null, customFieldItem: null }] },
];
const next = [{ ...initial[0], value: "Depois" }, initial[1]];
const ticket = { id: 123, subject: "Teste", customFieldValues: initial };

test("additional fields use the existing plan and preserve other rows", () => {
  const plan = prepareTicketEdit("123", ticket, { customFieldValues: next }, () => true);
  assert.deepEqual(plan.patch, { customFieldValues: next });
  assert.deepEqual(plan.changes[0], { field: "customFieldValues", before: initial, after: next });
  assert.doesNotThrow(() => assertTicketEditUnchanged(plan, ticket));
  assert.throws(() => assertTicketEditUnchanged(plan, { ...ticket, customFieldValues: next }), TicketEditPlanError);
});

test("missing, repeated, removed or incompatible rows are blocked", () => {
  for (const fields of [
    [next[0]], [next[0], next[0]], [...next, { customFieldId: 12, customFieldRuleId: 20, line: 1, value: "Novo" }],
    [{ ...initial[0], value: null, items: [{ customFieldItem: "Opção" }] }, initial[1]],
  ]) {
    assert.throws(() => prepareTicketEdit("123", ticket, { customFieldValues: fields }, () => true), TicketEditPlanError);
  }
  assert.throws(() => prepareTicketEdit("123", { id: 123 }, { customFieldValues: next }, () => true), TicketEditPlanError);
});

test("empty file metadata is ignored but actual file values cannot be replaced", () => {
  const withMetadata = { ...initial[1], items: [{ ...initial[1].items[0], storageFileGuid: "", fileName: null }] };
  const withFile = { ...initial[1], items: [{ ...initial[1].items[0], storageFileGuid: "file-reference", fileName: "file.pdf" }] };
  assert.doesNotThrow(() => prepareTicketEdit("123", { ...ticket, customFieldValues: [initial[0], withMetadata] },
    { customFieldValues: next }, () => true));
  assert.throws(() => prepareTicketEdit("123", { ...ticket, customFieldValues: [initial[0], withFile] },
    { customFieldValues: next }, () => true), TicketEditPlanError);
});

test("an agent selection cannot lose its person ID while retaining the team", () => {
  const agent = { customFieldId: 12, customFieldRuleId: 20, line: 1, value: null,
    items: [{ personId: "123", team: "Suporte" }] };
  const source = { ...ticket, customFieldValues: [agent] };
  const proposed = [{ ...agent, items: [{ personId: null, team: "Outra equipe" }] }];
  assert.throws(() => prepareTicketEdit("123", source, { customFieldValues: proposed }, () => true), TicketEditPlanError);
});

test("existing edit flow expands fields, writes once and verifies", async () => {
  let current: Record<string, unknown> = structuredClone(ticket);
  const reads: unknown[][] = [];
  let writes = 0;
  const client = {
    getTicket: async (...args: unknown[]) => { reads.push(args); return structuredClone(current); },
    patchTicket: async (_id: string, patch: Record<string, unknown>) => {
      writes++; current = { ...current, ...patch }; return { outcome: "accepted" };
    },
  };
  let handler!: (args: unknown) => Promise<{ structuredContent: { outcome: string; notes: string[] } }>;
  registerTicketEditTool({ registerTool(_name: string, _config: unknown, fn: typeof handler) { handler = fn; } } as never,
    client as never, { token: "synthetic", authorize: async () => {} });
  const result = await handler({ ticket_id: "123", changes: { customFieldValues: next } });
  assert.equal(result.structuredContent.outcome, "verified");
  assert.ok(result.structuredContent.notes.some(note => note.includes("ocultos")));
  assert.equal(writes, 1);
  assert.equal(reads.length, 3);
  assert.ok(reads.every(args => args[0] === "123" && args[4] === true));
});
