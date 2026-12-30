import assert from "node:assert/strict";
import { test } from "node:test";
import { createTestMiniflare } from "./miniflare-v4-compat";
import { finishMcpTaskWithLease, insertMcpTaskIfBelowLimit, renewMcpTaskLease } from "../../../mcp/movidesk/worker/mcp-task-store";
import { ensureMcpRuntimeSchema } from "../../../mcp/movidesk/worker/mcp-runtime-events";

test("a superseded or expired task lease cannot renew or publish a result", async () => {
  const miniflare = createTestMiniflare({ modules: true, script: "export default { fetch() { return new Response('ok') } }", compatibilityDate: "2026-01-01", d1Databases: { DB: "task-lease-fencing" } });
  try {
    const db = await miniflare.getD1Database("DB");
    await ensureMcpRuntimeSchema(db);
    const owner = { taskId: "task-1", userId: "user-1", resource: "https://mcp.example.test/mcp" };
    assert.equal(await insertMcpTaskIfBelowLimit(db, { id: owner.taskId, userId: owner.userId, resource: owner.resource, now: 1000, expiresAt: 10000, leaseUntil: 2000, requestJson: "{}" }), true);
    assert.equal(await renewMcpTaskLease(db, { ...owner, leaseUntil: 2000, now: 1500, nextLeaseUntil: 2500 }), true);
    assert.equal(await renewMcpTaskLease(db, { ...owner, leaseUntil: 2000, now: 1600, nextLeaseUntil: 2600 }), false);
    assert.equal(await finishMcpTaskWithLease(db, { ...owner, leaseUntil: 2500, now: 2500, status: "completed", resultJson: "old" }), false);
    // Simulate another execution claiming the expired lease.
    await db.prepare("UPDATE mcp_tasks SET lease_until = 4000 WHERE task_id = ? AND lease_until <= ?").bind(owner.taskId, 2500).run();
    assert.equal(await renewMcpTaskLease(db, { ...owner, leaseUntil: 2500, now: 2600, nextLeaseUntil: 4100 }), false);
    assert.equal(await finishMcpTaskWithLease(db, { ...owner, leaseUntil: 2500, now: 2600, status: "failed", resultJson: "old" }), false);
    assert.equal(await finishMcpTaskWithLease(db, { ...owner, userId: "other", leaseUntil: 4000, now: 2700, status: "completed", resultJson: "wrong" }), false);
    assert.equal(await finishMcpTaskWithLease(db, { ...owner, leaseUntil: 4000, now: 2700, status: "completed", resultJson: "new" }), true);
    const row = await db.prepare("SELECT status, result_json, request_json FROM mcp_tasks WHERE task_id = ?").bind(owner.taskId).first<{ status: string; result_json: string; request_json: string | null }>();
    assert.deepEqual(row, { status: "completed", result_json: "new", request_json: null });
  } finally { await miniflare.dispose(); }
});
