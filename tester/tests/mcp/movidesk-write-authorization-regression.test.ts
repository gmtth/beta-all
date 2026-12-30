import assert from "node:assert/strict";
import { test } from "node:test";
import { registerTicketEditTool } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-tool";
import { registerTicketRelationTool } from "../../../mcp/movidesk/worker/movidesk-ticket-relation-tool";
import { McpAuthorizationFailure } from "../../../mcp/movidesk/worker/oauth-auth-challenge";

test("both Movidesk write handlers authorize before reading any ticket", async () => {
  for (const relation of [false, true]) {
    let handler: (args: any) => Promise<any>;
    let reads = 0;
    const server = { registerTool(_name: string, _config: unknown, callback: typeof handler) { handler = callback; } };
    const client = { async getTicket() { reads++; throw new Error("unexpected read"); } };
    const options = { token: "test", authorize: async () => { throw new McpAuthorizationFailure("insufficient_scope"); } };
    if (relation) registerTicketRelationTool(server as never, client as never, options);
    else registerTicketEditTool(server as never, client as never, options);
    await assert.rejects(() => handler!(relation
      ? { ticket_id: "10", related_ticket_id: "30", relation: "child", operation: "add" }
      : { ticket_id: "10", changes: { subject: "Example" } }), McpAuthorizationFailure);
    assert.equal(reads, 0);
  }
});

test("relation write reports pending when authorization is revoked before readback", async () => {
  let handler: (args: any) => Promise<any>;
  let written = false, readsAfterWrite = 0, writes = 0;
  const client = {
    async getTicket(id: string) {
      if (written) readsAfterWrite++;
      return id === "10" ? { id: 10, childrenTickets: [], lastUpdate: "a" } : { id: 30, parentTickets: [] };
    },
    async patchTicket() { writes++; written = true; return { outcome: "accepted" }; },
  };
  registerTicketRelationTool({ registerTool(_name: string, _config: unknown, callback: typeof handler) { handler = callback; } } as never,
    client as never, { token: "test", authorize: async () => { if (written) throw new McpAuthorizationFailure("insufficient_scope"); } });
  const result = await handler!({ ticket_id: "10", related_ticket_id: "30", relation: "child", operation: "add" });
  assert.equal(result.structuredContent.outcome, "accepted_pending");
  assert.equal(writes, 1);
  assert.equal(readsAfterWrite, 0);
});
