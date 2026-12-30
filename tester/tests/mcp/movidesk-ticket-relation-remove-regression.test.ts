import assert from "node:assert/strict";
import { test } from "node:test";
import { registerTicketRelationTool } from "../../../mcp/movidesk/worker/movidesk-ticket-relation-tool";

for (const relation of ["child", "parent"] as const) {
  test(`does not write when removal of ${relation} is requested`, async () => {
    let reads = 0, writes = 0;
    let handler: (args: any) => Promise<any>;
    registerTicketRelationTool({ registerTool(_name: string, _config: unknown, cb: typeof handler) { handler = cb; } } as never,
      { async getTicket() { reads++; }, async patchTicket() { writes++; } } as never,
      { token: "test", authorize: async () => {} });
    const result = await handler!({ ticket_id: "10", related_ticket_id: "20", relation, operation: "remove" });
    assert.equal(result.structuredContent.outcome, "blocked");
    assert.equal(reads, 0);
    assert.equal(writes, 0);
  });
}
