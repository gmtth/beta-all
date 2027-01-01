import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    loader: "ts",
    contents: `
      import { recordRateLimitedWorkerRuntimeEvent, pruneWorkerRuntimeEvents } from "./mcp/movidesk/app/worker-runtime-events";
      import { ensureMcpRuntimeSchema } from "./mcp/movidesk/worker/mcp-runtime-events";
      import { cleanupExpiredMcpTasks, insertMcpTaskIfBelowLimit } from "./mcp/movidesk/worker/mcp-task-store";
      export default { async fetch(request, env) {
        const db = env.DB;
        const now = Date.now();
        if (new URL(request.url).pathname === "/logs") {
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
test("task admission bounds concurrent and retained work, isolates users and frees expired payloads", async () => {
  assert.deepEqual(await run("tasks"), { burst: 3, retained: 7, other: 30, remaining: 0, afterExpiry: true });
});
test("diagnostic logging tolerates a failed database", async () => {
  const failureBundle = await build({ stdin: { resolveDir: process.cwd(), loader: "ts", contents: `import { recordRateLimitedWorkerRuntimeEvent } from "./mcp/movidesk/app/worker-runtime-events"; export default { async fetch() { await recordRateLimitedWorkerRuntimeEvent({ prepare() { throw Error("offline"); } }, { routeClass: "api" }); return new Response("ok"); } };` }, bundle: true, format: "esm", platform: "browser", write: false });
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: failureBundle.outputFiles[0].text, compatibilityDate: "2026-05-15" }));
  try { assert.equal(await (await mf.dispatchFetch("https://iris.test/")).text(), "ok"); } finally { await mf.dispose(); }
});
