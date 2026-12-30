import assert from "node:assert/strict";
import { test } from "node:test";
import { registerMovideskTools, type MovideskReader } from "../../../mcp/movidesk/worker/mcp-tools";

test("ticket analysis and attachment tools reject missing or conflicting identifiers before the provider", async () => {
  let calls = 0;
  const handlers = new Map<string, (args: unknown) => Promise<unknown>>();
  const client = {
    getTicket: async () => { calls++; return {}; },
    searchTickets: async () => { calls++; return []; },
  };
  registerMovideskTools({
    registerTool(name: string, _config: unknown, handler: (args: unknown) => Promise<unknown>) {
      handlers.set(name, handler);
    },
  }, client as unknown as MovideskReader, "synthetic");

  for (const name of [
    "movidesk_get_ticket_timeline", "movidesk_list_ticket_attachments",
    "movidesk_get_attachment", "movidesk_summarize_ticket", "movidesk_classify_ticket_issue",
  ]) {
    const handler = handlers.get(name);
    assert.ok(handler, name);
    for (const identifiers of [{}, { ticket_id: "123", protocol: "ABC-123" }]) {
      const result = await handler({ ...identifiers, attachment_id: "synthetic_hash", include_past: false }) as { isError?: boolean };
      assert.equal(result.isError, true, name);
    }
  }
  assert.equal(calls, 0);
});
