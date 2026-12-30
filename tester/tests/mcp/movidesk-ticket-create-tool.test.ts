import assert from "node:assert/strict";
import { test } from "node:test";
import { createTicketPayload, registerTicketCreateTool } from "../../../mcp/movidesk/worker/movidesk-ticket-create-tool";
import { createMovideskTicket } from "../../../mcp/movidesk/worker/movidesk-ticket-write";

const input = { subject: "Falha sintética", description: "Linha <1>\nLinha & 2", type: 1 as const };

test("creates only the initial description with safe HTML and checks paired fields", () => {
  assert.deepEqual(createTicketPayload(input, "person-1"), {
    subject: input.subject, type: 1, createdBy: { id: "person-1" }, actions: [{ type: 1, description: "Linha &lt;1&gt;<br>Linha &amp; 2" }],
  });
  assert.equal(createTicketPayload({ ...input, owner: { id: "123" } }, "person-1"), null);
  assert.equal(createTicketPayload({ ...input, justification: "Motivo" }, "person-1"), null);
});

function fixture(write: { outcome: string; id?: string }, revokeAt = 0) {
  let handler: (args: any) => Promise<any>, writes = 0, reads = 0, authorizations = 0;
  const client = {
    async createTicket() { writes++; return write; },
    async searchPeople(params: Record<string, unknown>) {
      assert.deepEqual(params, { filter: "Emails/any(e: e/email eq 'analyst@example.invalid')", select: "id,isActive", expand: "emails", top: 2 });
      return [{ id: "person-1", emails: [{ email: "analyst@example.invalid" }], isActive: true }]; },
    async getTicket(id: string) { reads++; return [{ id, subject: input.subject, type: input.type, createdBy: { id: "person-1" } }]; },
  };
  registerTicketCreateTool({ registerTool(_name: string, _config: unknown, cb: typeof handler) { handler = cb; } } as never,
    client as never, { token: "synthetic", authorize: async () => {
      authorizations++; if (authorizations === revokeAt) throw new Error("revoked"); return "analyst@example.invalid";
    } });
  return { call: () => handler!(input), counts: () => ({ writes, reads, authorizations }) };
}

test("verifies a single creation through a readback", async () => {
  const f = fixture({ outcome: "accepted", id: "123" });
  const result = await f.call();
  assert.equal(result.structuredContent.outcome, "verified");
  assert.equal(result.structuredContent.ticketId, "123");
  assert.deepEqual(f.counts(), { writes: 1, reads: 1, authorizations: 3 });
});

test("never retries uncertain writes or reports success without read authorization", async () => {
  const uncertain = fixture({ outcome: "uncertain" });
  assert.equal((await uncertain.call()).structuredContent.outcome, "uncertain");
  assert.equal(uncertain.counts().writes, 1);
  const revoked = fixture({ outcome: "accepted", id: "123" }, 3);
  assert.equal((await revoked.call()).structuredContent.outcome, "accepted_pending");
  assert.equal(revoked.counts().reads, 0);
  const blocked = fixture({ outcome: "accepted", id: "123" }, 2);
  assert.equal((await blocked.call()).structuredContent.outcome, "blocked");
  assert.equal(blocked.counts().writes, 0);
});

test("posts once and handles missing ID or transport failure conservatively", async () => {
  const payload = createTicketPayload(input, "person-1")!;
  let calls = 0;
  const fetcher = async (url: URL, init: RequestInit) => {
    calls++;
    assert.equal(url.pathname, "/public/v1/tickets");
    assert.equal(init.method, "POST");
    assert.deepEqual(JSON.parse(String(init.body)), payload);
    return { response: new Response("123"), bytes: new TextEncoder().encode("123") };
  };
  assert.deepEqual(await createMovideskTicket(payload, "synthetic", fetcher as never), { outcome: "accepted", id: "123" });
  assert.equal(calls, 1);
  assert.deepEqual(await createMovideskTicket(payload, "synthetic", (async () => { throw new Error("timeout"); }) as never), { outcome: "uncertain" });
  assert.deepEqual(await createMovideskTicket(payload, "synthetic", (async () => ({ response: new Response("{}"), bytes: new TextEncoder().encode("{}") })) as never), { outcome: "accepted" });
});
import { test as testCreator } from "node:test";
testCreator("blocks unknown or inactive creators before posting", async () => {
  for (const people of [[], [{ id: "person-1", emails: [{ email: "analyst@example.invalid" }], isActive: false }], [{ id: "other", emails: [{ email: "other@example.invalid" }], isActive: true }]]) {
    let handler: (args: any) => Promise<any>, writes = 0;
    registerTicketCreateTool({ registerTool(_name: string, _config: unknown, cb: typeof handler) { handler = cb; } } as never,
      { searchPeople: async () => people, createTicket: async () => { writes++; } } as never,
      { token: "synthetic", authorize: async () => "analyst@example.invalid" });
    assert.equal((await handler!(input)).structuredContent.outcome, "blocked");
    assert.equal(writes, 0);
  }
});
