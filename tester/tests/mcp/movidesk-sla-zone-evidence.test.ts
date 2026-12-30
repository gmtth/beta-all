import assert from "node:assert/strict";
import { test } from "node:test";
import { registerTicketEditTool } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-tool";
import { assertTicketEditUnchanged, prepareTicketEdit, TicketEditPlanError } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-plan";

test("losing timezone evidence before writing blocks the edit", () => {
  const ticket = { id: 123, slaSolutionDate: "2026-12-07T16:00:00Z" };
  const plan = prepareTicketEdit("123", ticket, { slaSolutionDate: "2026-12-07T17:00:00Z" }, () => true);
  assert.throws(() => assertTicketEditUnchanged(plan, { ...ticket, slaSolutionDate: "2026-12-07T16:00:00" }), TicketEditPlanError);
  assert.doesNotThrow(() => assertTicketEditUnchanged(plan, { ...ticket, slaSolutionDate: "2026-12-07T13:00:00-03:00" }));
});

function fixture(after: string) {
  let writes = 0;
  const client = {
    getTicket: async () => ({ id: 123, subject: "Teste", slaSolutionDate: writes ? after : "2026-12-01T00:00:00" }),
    patchTicket: async () => { writes++; return { outcome: "accepted" }; },
  };
  let handler!: (args: unknown) => Promise<{ structuredContent: { outcome: string; notes: string[] } }>;
  const server = { registerTool(_name: string, _config: unknown, fn: typeof handler) { handler = fn; } };
  registerTicketEditTool(server as never, client as never, { token: "synthetic", authorize: async () => {} });
  return { call: (changes: unknown) => handler({ ticket_id: "123", changes }), writes: () => writes };
}

test("readback without timezone cannot verify the requested instant", async () => {
  const f = fixture("2026-12-07T16:46:48");
  const result = await f.call({ slaSolutionDate: "2026-12-07T16:46:48Z" });
  assert.equal(result.structuredContent.outcome, "accepted_pending");
  assert.ok(result.structuredContent.notes.some(note => note.includes("sem fuso")));
  assert.equal(f.writes(), 1);
});

test("explicit equivalent offsets can verify the requested instant", async () => {
  const f = fixture("2026-12-07T13:46:48-03:00");
  assert.equal((await f.call({ slaSolutionDate: "2026-12-07T16:46:48Z" })).structuredContent.outcome, "verified");
  assert.equal(f.writes(), 1);
});

test("ambiguous nominal match blocks the entire proposal before writing", async () => {
  const f = fixture("2026-12-07T16:46:48");
  const result = await f.call({ subject: "Outro", slaSolutionDate: "2026-12-01T00:00:00Z" });
  assert.equal(result.structuredContent.outcome, "blocked");
  assert.equal(f.writes(), 0);
});
