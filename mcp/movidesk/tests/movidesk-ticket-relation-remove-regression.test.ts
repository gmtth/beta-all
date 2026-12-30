import assert from "node:assert/strict";
import { test } from "node:test";
import { registerTicketRelationTool } from "../worker/movidesk-ticket-relation-tool";

for (const relation of ["child", "parent"] as const) {
  test(`removes the last ${relation} through the inverse list, preserving other links`, async () => {
    const sourceField = relation === "child" ? "childrenTickets" : "parentTickets";
    const inverseField = relation === "child" ? "parentTickets" : "childrenTickets";
    const source: any = { id: 10, [sourceField]: [{ id: 20 }], lastUpdate: "a" };
    const related: any = { id: 20, [inverseField]: [{ id: 10 }, { id: 30 }], lastUpdate: "b" };
    const writes: any[] = [];
    const client = {
      async getTicket(id: string) { return structuredClone(id === "10" ? source : related); },
      async patchTicket(id: string, patch: any) {
        writes.push({ id, patch });
        if (id === "20" && patch[inverseField]) {
          related[inverseField] = patch[inverseField];
          source[sourceField] = [];
        }
        return { outcome: "accepted" as const };
      },
    };
    let handler: (args: any) => Promise<any>;
    registerTicketRelationTool({ registerTool(_name: string, _config: unknown, cb: typeof handler) { handler = cb; } } as never,
      client as never, { token: "test", authorize: async () => {} });
    const result = await handler!({ ticket_id: "10", related_ticket_id: "20", relation, operation: "remove" });
    assert.equal(result.structuredContent.outcome, "verified");
    assert.deepEqual(writes, [{ id: "20", patch: { [inverseField]: [{ id: 30 }] } }]);
  });
}

test("blocks removal when the inverse link is not observable", async () => {
  let writes = 0;
  let handler: (args: any) => Promise<any>;
  const client = {
    async getTicket(id: string) { return id === "10" ? { id: 10, childrenTickets: [{ id: 20 }] } : { id: 20 }; },
    async patchTicket() { writes++; return { outcome: "accepted" }; },
  };
  registerTicketRelationTool({ registerTool(_name: string, _config: unknown, cb: typeof handler) { handler = cb; } } as never,
    client as never, { token: "test", authorize: async () => {} });
  const result = await handler!({ ticket_id: "10", related_ticket_id: "20", relation: "child", operation: "remove" });
  assert.equal(result.structuredContent.outcome, "blocked");
  assert.equal(writes, 0);
});
