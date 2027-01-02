import assert from "node:assert/strict";
import { test } from "node:test";
import { registerTicketEditTool } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-tool";

function fixture(mode: "revoked_before" | "revoked_after" | "timeout") {
  let handler!: (args: unknown) => Promise<{ structuredContent: { outcome: string } }>;
  let reads = 0, writes = 0, authorizations = 0;
  const client = {
    async getTicket() { reads++; return { id: 123, subject: "Before" }; },
    async patchTicket() {
      writes++;
      if (mode === "timeout") throw new Error("synthetic timeout after dispatch");
      return { outcome: "accepted" };
    },
  };
  registerTicketEditTool({
    registerTool(_name: string, _config: unknown, callback: typeof handler) { handler = callback; },
  } as never, client as never, {
    token: "synthetic",
    async authorize() {
      authorizations++;
      if ((mode === "revoked_before" && authorizations === 3) ||
          (mode === "revoked_after" && writes > 0)) throw new Error("revoked");
    },
  });
  return { run: () => handler({ ticket_id: "123", changes: { subject: "After" } }),
    counts: () => ({ reads, writes }) };
}

test("revocation immediately before dispatch blocks the edit", async () => {
  const f = fixture("revoked_before");
  assert.equal((await f.run()).structuredContent.outcome, "blocked");
  assert.deepEqual(f.counts(), { reads: 2, writes: 0 });
});

test("revocation after acceptance prevents unauthorized readback", async () => {
  const f = fixture("revoked_after");
  assert.equal((await f.run()).structuredContent.outcome, "accepted_pending");
  assert.deepEqual(f.counts(), { reads: 2, writes: 1 });
});

test("a timeout after dispatch stays uncertain and never retries", async () => {
  const f = fixture("timeout");
  assert.equal((await f.run()).structuredContent.outcome, "uncertain");
  assert.deepEqual(f.counts(), { reads: 2, writes: 1 });
});
