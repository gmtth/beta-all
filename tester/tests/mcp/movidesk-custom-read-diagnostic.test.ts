import assert from "node:assert/strict";
import { test } from "node:test";
import { registerTicketEditTool } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-tool";
import { ticketCustomFieldsDiagnostic } from "../../../mcp/movidesk/worker/movidesk-edit-context";

test("read-only diagnostic reports the same structural issue without exposing values", () => {
  const message = ticketCustomFieldsDiagnostic({ id: 123, customFieldValues: [
    { customFieldId: 11, line: 1, value: "private-value", items: [] },
  ] }, "123");
  assert.match(message, /Registro 1 \(campo 11\).*customFieldRuleId/);
  assert.doesNotMatch(message, /private-value/);
});

test("custom field preparation identifies the invalid row without exposing values", async () => {
  const good = { customFieldId: 10, customFieldRuleId: 20, line: 1, value: "Antes", items: [] };
  const bad = { customFieldId: 11, line: 1, value: "private-value", items: [] };
  let writes = 0;
  let handler!: (args: unknown) => Promise<{ structuredContent: { outcome: string; message: string } }>;
  registerTicketEditTool({ registerTool(_name: string, _config: unknown, fn: typeof handler) { handler = fn; } } as never, {
    getTicket: async () => ({ id: 123, customFieldValues: [good, bad] }),
    patchTicket: async () => { writes++; return { outcome: "accepted" }; },
  } as never, { token: "synthetic", authorize: async () => {} });
  const result = await handler({ ticket_id: "123", changes: { customFieldValues: [{ ...good, value: "Depois" }] } });
  assert.equal(result.structuredContent.outcome, "blocked");
  assert.match(result.structuredContent.message, /Registro 2 \(campo 11\).*customFieldRuleId/);
  assert.doesNotMatch(result.structuredContent.message, /private-value/);
  assert.equal(writes, 0);
});
