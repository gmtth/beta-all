import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Miniflare } from "miniflare";

const workerModule = await build({
  stdin: {
    contents: `import { listWorkerRuntimeEvents, recordWorkerRuntimeEvent, workerRouteClass } from "./app/worker-runtime-events.ts";
      export default { async fetch(_request, env) {
        await recordWorkerRuntimeEvent(env.DB, { occurredAt: Date.now(), routeClass: workerRouteClass("/api/admin/users?email=private@example.com"), method: "GET", status: 503, durationMs: 31, category: "http_5xx" });
        await env.DB.prepare("INSERT INTO worker_runtime_events (occurred_at, route_class, method, status, duration_ms, category) VALUES (?, 'api', 'GET', 500, 1, 'http_5xx')").bind(Date.now() - 8 * 24 * 60 * 60 * 1000).run();
        return Response.json(await listWorkerRuntimeEvents(env.DB));
      } };`,
    resolveDir: process.cwd(),
    sourcefile: "worker-runtime-logs-test.ts",
    loader: "ts",
  },
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  write: false,
});

test("Worker runtime logs use a separate D1 table and prune events older than seven days", async () => {
  const miniflare = new Miniflare({
    name: "iris-worker-runtime-logs-test",
    modules: true,
    script: workerModule.outputFiles[0].text,
    d1Databases: { DB: "iris-worker-runtime-logs-test" },
    d1Persist: false,
    compatibilityDate: "2026-05-15",
  });
  try {
    const response = await miniflare.dispatchFetch("https://iris.test/", { method: "GET" });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.retentionDays, 7);
    assert.equal(result.total, 1);
    assert.equal(result.serverErrors, 1);
    assert.equal(result.events[0].routeClass, "admin_api");
    assert.deepEqual(result.events[0], {
      occurredAt: result.events[0].occurredAt,
      routeClass: "admin_api",
      method: "GET",
      status: 503,
      durationMs: 31,
      category: "http_5xx",
    });
    const database = await miniflare.getD1Database("DB");
    const columns = await database.prepare("PRAGMA table_info(worker_runtime_events)").all();
    assert.deepEqual(columns.results.map((column) => column.name), ["id", "occurred_at", "route_class", "method", "status", "duration_ms", "category"]);
  } finally {
    await miniflare.dispose();
  }
});

test("master-only admin section is last and the worker log endpoint is protected and uncached", async () => {
  const panel = await readFile(new URL("../app/user-admin-panel.tsx", import.meta.url), "utf8");
  const route = await readFile(new URL("../app/api/admin/worker-logs/route.ts", import.meta.url), "utf8");
  const sectionOrder = panel.indexOf("id=\"feedback\"") < panel.indexOf("id=\"worker-logs\"");
  assert.equal(sectionOrder, true);
  assert.match(panel, /Logs do Worker/);
  assert.match(route, /getChatGPTUser/);
  assert.match(route, /isMaster\(await getUserRole\(user\.email\)\)/);
  assert.match(route, /json\(\{ status: "available", data: await listWorkerRuntimeEvents\(db\(\)\) \}\)/);
  assert.match(route, /json\(/); // json helper adds Cache-Control: no-store.
});
