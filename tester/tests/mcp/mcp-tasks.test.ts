import assert from "node:assert/strict";
import { test } from "node:test";
import { createTestMiniflare } from "./miniflare-v4-compat";
import { cleanupExpiredMcpTasks, insertMcpTaskIfBelowLimit } from "../../../mcp/movidesk/worker/mcp-task-store";
import { ensureMcpRuntimeSchema } from "../../../mcp/movidesk/worker/mcp-runtime-events";

test("MCP task admission atomically enforces the per-user and resource concurrency limit", async () => {
  const miniflare = createTestMiniflare({ modules: true, script: "export default { fetch() { return new Response('ok') } }", compatibilityDate: "2026-01-01", d1Databases: { DB: "mcp-task-admission" } });
  try {
    const db = await miniflare.getD1Database("DB");
    await ensureMcpRuntimeSchema(db);
    const now = Date.now();
    const admissions = await Promise.all(Array.from({ length: 8 }, (_, index) => insertMcpTaskIfBelowLimit(db, {
      id: `task-${index}`,
      userId: "analyst-1",
      resource: "https://mcp.example.test/mcp",
      now,
      expiresAt: now + 60_000,
      leaseUntil: now + 10_000,
      requestJson: "{}",
    })));
    assert.equal(admissions.filter(Boolean).length, 3);
    assert.equal(await db.prepare("SELECT COUNT(*) AS count FROM mcp_tasks WHERE status = 'working'").first<{ count: number }>().then((row) => row?.count), 3);
  } finally {
    await miniflare.dispose();
  }
});

test("opportunistic MCP task cleanup physically removes payloads at expiry", async () => {
  const miniflare = createTestMiniflare({ modules: true, script: "export default { fetch() { return new Response('ok') } }", compatibilityDate: "2026-01-01", d1Databases: { DB: "mcp-task-cleanup" } });
  try {
    const db = await miniflare.getD1Database("DB");
    await ensureMcpRuntimeSchema(db);
    const now = Date.now();
    await db.prepare("INSERT INTO mcp_tasks (task_id, user_id, resource, status, created_at, updated_at, expires_at, lease_until, request_json, result_json) VALUES (?, ?, ?, 'completed', ?, ?, ?, ?, ?, ?)")
      .bind("expired-task", "analyst-1", "https://mcp.example.test/mcp", now - 60_000, now - 60_000, now - 1, now - 1, "sensitive request", "sensitive result").run();
    await cleanupExpiredMcpTasks(db, now);
    assert.equal(await db.prepare("SELECT COUNT(*) AS count FROM mcp_tasks WHERE task_id = ?").bind("expired-task").first<{ count: number }>().then((row) => row?.count), 0);
  } finally {
    await miniflare.dispose();
  }
});
