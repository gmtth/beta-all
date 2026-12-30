import assert from "node:assert/strict";
import { test } from "node:test";
import { registerMovideskTools } from "../../../mcp/movidesk/worker/mcp-tools";
import { registerTicketEditTool } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-tool";
import { prepareTicketEdit } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-plan";

test("SLA proposal preserves the exact original timestamp without inventing a timezone", () => {
  const original = "2027-01-05T18:17:01.7557588";
  const proposed = "2027-01-05T18:18:01.7557588Z";
  const plan = prepareTicketEdit("123", { id: 123, slaSolutionDate: original },
    { slaSolutionDate: proposed }, () => true);
  assert.deepEqual(plan.changes, [{ field: "slaSolutionDate", before: original, after: proposed }]);
  assert.deepEqual(plan.patch, { slaSolutionDate: proposed });
});

test("ticket read preserves relationship arrays, null and absence without fetching related tickets", async () => {
  let reads = 0;
  let ticket: Record<string, unknown> = { id: 123, parentTickets: [{ id: 456, subject: "Sintético", isDeleted: false }], childrenTickets: null };
  let handler!: (args: unknown) => Promise<{ structuredContent: { ticket: Record<string, unknown> } }>;
  const server = { registerTool(name: string, _config: unknown, fn: typeof handler) {
    if (name === "movidesk_get_ticket") handler = fn;
  } };
  registerMovideskTools(server, { getTicket: async () => { reads++; return ticket; } } as never, "synthetic");
  const first = (await handler({ ticket_id: "123" })).structuredContent.ticket;
  assert.deepEqual(first.parentTickets, ticket.parentTickets);
  assert.equal(first.childrenTickets, null);
  ticket = { id: 123 };
  const second = (await handler({ ticket_id: "123" })).structuredContent.ticket;
  assert.equal(Object.hasOwn(second, "parentTickets"), false);
  assert.equal(Object.hasOwn(second, "childrenTickets"), false);
  assert.equal(reads, 2);
});

for (const [observed, expected] of [
  ["2026-12-07T19:46:48", "2026-12-07T19:46:48"],
  [null, "nulo"],
  [undefined, "ausente"],
  ["invalid", "não reconhecido"],
] as const) {
  test("SLA mismatch reports readback without retry: " + expected, async () => {
    let writes = 0;
    const client = {
      getTicket: async () => ({ id: 123, subject: "Teste", ...(writes && observed === undefined ? {} : { slaSolutionDate: writes ? observed : "2026-12-01T00:00:00" }) }),
      patchTicket: async () => { writes++; return { outcome: "accepted" }; },
    };
    let handler!: (args: unknown) => Promise<{ structuredContent: { outcome: string; notes: string[] } }>;
    const server = { registerTool(_name: string, _config: unknown, fn: typeof handler) { handler = fn; } };
    registerTicketEditTool(server as never, client as never, { token: "synthetic", authorize: async () => {} });
    const result = await handler({ ticket_id: "123", changes: { slaSolutionDate: "2026-12-07T16:46:48Z" } });
    assert.equal(result.structuredContent.outcome, "accepted_pending");
    assert.ok(result.structuredContent.notes.some(note => note.includes(expected)));
    assert.equal(writes, 1);
  });
}
