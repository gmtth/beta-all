import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

const repositoryRoot = fileURLToPath(new URL("../../../", import.meta.url));
const bundle = await build({
  stdin: {
    resolveDir: repositoryRoot,
    loader: "ts",
    contents: `
      import { recordRateLimitedWorkerRuntimeEvent, pruneWorkerRuntimeEvents } from "./mcp/movidesk/app/worker-runtime-events";
      import { ensureMcpRuntimeSchema } from "./mcp/movidesk/worker/mcp-runtime-events";
      import { cleanupExpiredMcpTasks, insertMcpTaskIfBelowLimit } from "./mcp/movidesk/worker/mcp-task-store";
      export default { async fetch(request, env) {
        const db = env.DB;
        const now = Date.now();
        if (new URL(request.url).pathname === "/logs") {
          const originalNow = Date.now;
          Date.now = () => now;
          try {
          const event = { occurredAt: now, routeClass: "api", routePath: "/api/test", method: "GET", status: 500, durationMs: 1, category: "http_5xx" };
          await Promise.all(Array.from({ length: 25 }, () => recordRateLimitedWorkerRuntimeEvent(db, event)));
          await recordRateLimitedWorkerRuntimeEvent(db, { ...event, routeClass: "oauth" });
          const count = await db.prepare("SELECT COUNT(*) AS n FROM worker_runtime_events").first();
          await db.prepare("UPDATE worker_runtime_events SET occurred_at = ?").bind(now - 8 * 86400000).run();
          await pruneWorkerRuntimeEvents(db, now);
          const remaining = await db.prepare("SELECT COUNT(*) AS n FROM worker_runtime_events").first();
          const windows = await db.prepare("SELECT COUNT(*) AS n FROM worker_runtime_rate_windows").first();
          await pruneWorkerRuntimeEvents(db, now + 180000);
          const cleaned = await db.prepare("SELECT COUNT(*) AS n FROM worker_runtime_rate_windows").first();
          return Response.json({ count: count.n, remaining: remaining.n, windows: windows.n, cleaned: cleaned.n });
          } finally { Date.now = originalNow; }
        }
        if (new URL(request.url).pathname === "/cap") {
          await recordRateLimitedWorkerRuntimeEvent(db, { occurredAt: now, routeClass: "api", routePath: "/api/test", method: "GET", status: 500, durationMs: 1, category: "http_5xx" });
          await db.prepare("DELETE FROM worker_runtime_events").run();
          for (let start = 0; start < 105; start += 50) {
            const inserts = Array.from({ length: Math.min(50, 105 - start) }, (_, index) =>
              db.prepare("INSERT INTO worker_runtime_events (occurred_at, route_class, method, status, duration_ms, category) VALUES (?, 'api', 'GET', 500, 1, 'http_5xx')").bind(now - (105 - start - index) * 1000));
            await db.batch(inserts);
          }
          await pruneWorkerRuntimeEvents(db, now);
          const result = await db.prepare("SELECT COUNT(*) AS n, MIN(occurred_at) AS oldest, MAX(occurred_at) AS newest FROM worker_runtime_events").first();
          return Response.json({ count: result.n, oldestAge: now - result.oldest, newestAge: now - result.newest });
        }
        await ensureMcpRuntimeSchema(db);
        const add = (id, userId, resource = "r") => insertMcpTaskIfBelowLimit(db, {
          id, userId, resource, now, expiresAt: now + 60000, leaseUntil: now + 10000, requestJson: "{}"
        });
        const burst = await Promise.all(Array.from({ length: 20 }, (_, i) => add("a" + i, "a", "resource" + i)));
        await db.prepare("UPDATE mcp_tasks SET status = 'completed' WHERE user_id = 'a'").run();
        const retained = [];
        for (let i = 0; i < 10; i++) {
          const ok = await add("b" + i, "a");
          retained.push(ok);
          if (ok) await db.prepare("UPDATE mcp_tasks SET status = 'completed' WHERE task_id = ?").bind("b" + i).run();
        }
        const other = [];
        for (let u = 0; u < 4; u++) {
          const user = "user" + u;
          for (let i = 0; i < 10; i++) {
            const ok = await add(user + "-" + i, user, "r" + i);
            other.push(ok);
            if (ok) await db.prepare("UPDATE mcp_tasks SET status = 'completed' WHERE task_id = ?").bind(user + "-" + i).run();
          }
        }
        await cleanupExpiredMcpTasks(db, now + 60000);
        const remaining = await db.prepare("SELECT COUNT(*) AS n FROM mcp_tasks").first();
        const afterExpiry = await insertMcpTaskIfBelowLimit(db, { id: "new", userId: "a", resource: "r", now: now + 60000, expiresAt: now + 120000, leaseUntil: now + 70000, requestJson: "{}" });
        return Response.json({ burst: burst.filter(Boolean).length, retained: retained.filter(Boolean).length, other: other.filter(Boolean).length, remaining: remaining.n, afterExpiry });
      } };
    `
  }, bundle: true, format: "esm", platform: "browser", target: "es2022", write: false
});
async function run(path) {
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: bundle.outputFiles[0].text, d1Databases: { DB: "retention-priority" }, d1Persist: false, compatibilityDate: "2026-05-15" }));
  try {
    const response = await mf.dispatchFetch("https://iris.test/" + path);
    assert.equal(response.status, 200, await response.clone().text());
    return await response.json();
  } finally { await mf.dispose(); }
}
test("concurrent runtime log bursts are bounded by route and idle pruning clears expired rows", async () => {
  assert.deepEqual(await run("logs"), { count: 6, remaining: 0, windows: 2, cleaned: 0 });
});
test("runtime pruning retains only the newest 100 events", async () => {
  assert.deepEqual(await run("cap"), { count: 100, oldestAge: 100000, newestAge: 1000 });
});
test("task admission bounds concurrent and retained work, isolates users and frees expired payloads", async () => {
  assert.deepEqual(await run("tasks"), { burst: 3, retained: 7, other: 30, remaining: 0, afterExpiry: true });
});
test("diagnostic logging tolerates a failed database", async () => {
  const failureBundle = await build({ stdin: { resolveDir: repositoryRoot, loader: "ts", contents: `import { recordRateLimitedWorkerRuntimeEvent } from "./mcp/movidesk/app/worker-runtime-events"; export default { async fetch() { await recordRateLimitedWorkerRuntimeEvent({ prepare() { throw Error("offline"); } }, { routeClass: "api" }); return new Response("ok"); } };` }, bundle: true, format: "esm", platform: "browser", write: false });
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: failureBundle.outputFiles[0].text, compatibilityDate: "2026-05-15" }));
  try { assert.equal(await (await mf.dispatchFetch("https://iris.test/")).text(), "ok"); } finally { await mf.dispose(); }
});
