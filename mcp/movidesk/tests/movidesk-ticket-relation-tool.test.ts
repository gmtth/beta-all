import assert from "node:assert/strict";
import { test } from "node:test";
import { planRelation, registerTicketRelationTool, relationIds } from "../worker/movidesk-ticket-relation-tool";

test("plans one link without losing other links", () => {
  const ticket = { id: 10, childrenTickets: [{ id: 20, subject: "example" }, { id: 30 }], parentTickets: [] };
  assert.deepEqual(planRelation(ticket, "10", "40", "child", "add")?.patch, { childrenTickets: [{ id: 20 }, { id: 30 }, { id: 40 }] });
  assert.deepEqual(planRelation(ticket, "10", "20", "child", "remove")?.patch, { childrenTickets: [{ id: 30 }] });
  assert.deepEqual(planRelation(ticket, "10", "50", "parent", "add")?.patch, { parentTickets: [{ id: 50 }] });
  assert.equal(planRelation(ticket, "10", "10", "child", "add"), null);
  assert.equal(planRelation({ id: 10 }, "10", "20", "child", "add"), null);
  assert.equal(relationIds([{ id: 20 }, { id: "20" }]), null);
});

function fixture() {
  let handler: (args: any) => Promise<any>;
  const ticket: any = { id: 10, childrenTickets: [{ id: 20 }], parentTickets: [], lastUpdate: "a" };
  const writes: any[] = [];
  let reads = 0;
  const client = {
    async getTicket(id: string) { reads++; return id === "10" ? structuredClone(ticket) : { id: Number(id), parentTickets: ticket.childrenTickets.some((x: any) => String(x.id) === id) ? [{ id: 10 }] : [] }; },
    async patchTicket(id: string, patch: any) { writes.push({ id, patch }); Object.assign(ticket, patch); return { outcome: "accepted" as const }; },
  };
  registerTicketRelationTool({ registerTool(_name: string, _config: unknown, cb: typeof handler) { handler = cb; } } as never, client as never,
    { token: "test", authorize: async () => {} });
  return { call: (operation: string, related = "30") => handler!({ ticket_id: "10", related_ticket_id: related, relation: "child", operation }), ticket, writes, reads: () => reads };
}

test("adds and removes a link with one write and readback each", async () => {
  const f = fixture();
  assert.equal((await f.call("add")).structuredContent.outcome, "verified");
  assert.deepEqual(f.writes[0].patch, { childrenTickets: [{ id: 20 }, { id: 30 }] });
  assert.equal((await f.call("remove")).structuredContent.outcome, "verified");
  assert.deepEqual(f.writes[1].patch, { childrenTickets: [{ id: 20 }] });
  assert.equal((await f.call("remove")).structuredContent.outcome, "unchanged");
  assert.equal(f.writes.length, 2);
});

test("blocks missing lists and self links without a write", async () => {
  const f = fixture();
  delete f.ticket.childrenTickets;
  assert.equal((await f.call("add")).structuredContent.outcome, "blocked");
  assert.equal((await f.call("add", "10")).structuredContent.outcome, "blocked");
  assert.equal(f.writes.length, 0);
});

test("does not report rejection as safe when the inverse changed or is unavailable", async () => {
  for (const reverse of [[{ id: 10 }], undefined]) {
    let handler: (args: any) => Promise<any>;
    let relatedReads = 0;
    const client = {
      async getTicket(id: string) {
        if (id === "10") return { id: 10, childrenTickets: [] };
        relatedReads++;
        return { id: 30, parentTickets: relatedReads === 1 ? [] : reverse };
      },
      async patchTicket() { return { outcome: "rejected" }; },
    };
    registerTicketRelationTool({ registerTool(_name: string, _config: unknown, cb: typeof handler) { handler = cb; } } as never, client as never,
      { token: "test", authorize: async () => {} });
    const result = await handler!({ ticket_id: "10", related_ticket_id: "30", relation: "child", operation: "add" });
    assert.equal(result.structuredContent.outcome, "uncertain");
    assert.equal(relatedReads, 2);
  }
});
