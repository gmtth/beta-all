import assert from "node:assert/strict";
import { test } from "node:test";
import { registerWorkProcessTools } from "../../../mcp/movidesk/worker/work-process-tools";
import type { SupabaseWorkProcessStore } from "../../../mcp/movidesk/worker/supabase-work-processes";

const key = "11111111-1111-4111-8111-111111111111";
const proposal = {
  proposed_process_title: "Synthetic handoff",
  proposed_process_summary: "Record the pending step.",
  change_summary: "Add a synthetic instruction.",
  idempotency_key: key,
  changes: [{ operation: "add_item", item_kind: "rule", content: "Record the pending step.",
    classification: "internal", client_scope_key: "Client Alpha" }],
};

function fixture() {
  const handlers = new Map<string, (args: unknown) => Promise<any>>();
  const calls: unknown[][] = [];
  const principal = { userId: "synthetic-a", email: "a@example.invalid", role: "support" };
  const server = { registerTool(name: string, _config: unknown, handler: (args: unknown) => Promise<any>) {
    handlers.set(name, handler);
  } };
  const store = { submit: async (...args: unknown[]) => { calls.push(args); return key; } };
  registerWorkProcessTools(server as never, store as unknown as SupabaseWorkProcessStore, {
    resource: "https://fixture.invalid/mcp/",
    authorizeRead: async () => ({ authorized: true, principal }),
    authorizeWrite: async () => ({ authorized: true, principal }),
  });
  return { call: (args: unknown) => handlers.get("work_process_submit_proposal")!(args), calls };
}

test("proposal carries authenticated authorship, normalized scope and stable retry key", async () => {
  const f = fixture();
  for (let i = 0; i < 2; i++) {
    const result = await f.call(proposal);
    assert.equal(result.structuredContent.status, "pending");
  }
  assert.equal(f.calls.length, 2);
  for (const [input, userId, email] of f.calls) {
    const value = input as { idempotency_key: string; changes: Array<{ client_scope_key: string }> };
    assert.equal(value.idempotency_key, key);
    assert.equal(value.changes[0].client_scope_key, "vclient-s-valpha");
    assert.equal(userId, "synthetic-a");
    assert.equal(email, "a@example.invalid");
  }
});

test("rejects shareable client-specific changes and injected authors before store access", async () => {
  const f = fixture();
  const invalid = [
    { ...proposal, changes: [{ ...proposal.changes[0], classification: "shareable" }] },
    { ...proposal, actor_email: "other@example.invalid" },
  ];
  for (const input of invalid) assert.equal((await f.call(input)).isError, true);
  assert.equal(f.calls.length, 0);
});
