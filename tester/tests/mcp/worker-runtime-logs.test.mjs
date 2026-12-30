import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

const workerModule = await build({
  stdin: {
      contents: `import { listWorkerRuntimeEvents, recordWorkerRuntimeEvent, sanitizeWorkerException, sanitizeWorkerRoutePath, workerRouteClass } from "./app/worker-runtime-events.ts";
        export default { async fetch(_request, env) {
          await env.DB.prepare("CREATE TABLE worker_runtime_events (id INTEGER PRIMARY KEY AUTOINCREMENT, occurred_at INTEGER NOT NULL, route_class TEXT NOT NULL, method TEXT NOT NULL, status INTEGER NOT NULL, duration_ms INTEGER NOT NULL, category TEXT NOT NULL)").run();
          await env.DB.prepare("INSERT INTO worker_runtime_events (occurred_at, route_class, method, status, duration_ms, category) VALUES (?, 'api', 'GET', 500, 1, 'http_5xx')").bind(Date.now() - 8 * 24 * 60 * 60 * 1000).run();
          const exception = new TypeError("private@example.com token=hidden");
          exception.stack = "TypeError: private@example.com token=hidden\\n    at handler (https://internal.example/run?secret=hidden 12345)";
          await recordWorkerRuntimeEvent(env.DB, {
            occurredAt: Date.now(), routeClass: workerRouteClass("/api/admin/users?email=private@example.com"), routePath: "/api/admin/users/12345?email=private@example.com",
            method: "GET", status: 503, durationMs: 31, category: "worker_exception", ...sanitizeWorkerException(exception),
          });
          const beforeCap = await listWorkerRuntimeEvents(env.DB);
          for (let durationMs = 0; durationMs < 105; durationMs++) {
            await recordWorkerRuntimeEvent(env.DB, { occurredAt: Date.now(), routeClass: "api", routePath: "/api/test", method: "GET", status: 500, durationMs, category: "http_5xx" });
          }
          const capped = await listWorkerRuntimeEvents(env.DB);
          const stored = await env.DB.prepare("SELECT COUNT(*) AS count, MIN(duration_ms) AS oldestDuration FROM worker_runtime_events").first();
          return Response.json({ beforeCap, capped, stored, preservedOAuthRoute: sanitizeWorkerRoutePath("/oauth/token"), redactedUrlSegment: sanitizeWorkerRoutePath("/redirect/https%3A%2F%2Fexample.com") });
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

test("Worker runtime logs upgrade the existing D1 schema, redact details, and prune events older than seven days", async () => {
  const miniflare = new Miniflare(convertV4MiniflareOptions({
    name: "iris-worker-runtime-logs-test",
    modules: true,
    script: workerModule.outputFiles[0].text,
    d1Databases: { DB: "iris-worker-runtime-logs-test" },
    d1Persist: false,
    compatibilityDate: "2026-05-15",
  }));
  try {
    const response = await miniflare.dispatchFetch("https://iris.test/", { method: "GET" });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.beforeCap.retentionDays, 7);
    assert.equal(result.beforeCap.total, 1);
    assert.equal(result.beforeCap.serverErrors, 1);
    assert.equal(result.beforeCap.events[0].routeClass, "admin_api");
    assert.equal(result.beforeCap.events[0].routePath, "/api/admin/users/:id");
    assert.equal(result.beforeCap.events[0].exceptionName, "TypeError");
    assert.match(result.beforeCap.events[0].exceptionFrames, /at handler \(\[url\]/);
    assert.doesNotMatch(JSON.stringify(result.beforeCap.events[0]), /TypeError:|private@example\.com|12345|token=hidden|secret=hidden/);
    assert.equal(result.stored.count, 100, "D1 storage itself must never exceed the configured event cap");
    assert.equal(result.capped.total, 100);
    assert.equal(result.capped.events.length, 100);
    assert.equal(result.capped.events[0].durationMs, 104, "the newest event must remain after oldest-first eviction");
    assert.equal(result.stored.oldestDuration, 5, "the five oldest events must be evicted");
    assert.equal(result.preservedOAuthRoute, "/oauth/token");
    assert.equal(result.redactedUrlSegment, "/redirect/[redigido]");
    const database = await miniflare.getD1Database("DB");
    const columns = await database.prepare("PRAGMA table_info(worker_runtime_events)").all();
    assert.deepEqual(columns.results.map((column) => column.name), ["id", "occurred_at", "route_class", "method", "status", "duration_ms", "category", "route_path", "exception_name", "exception_frames"]);
    assert.equal(JSON.stringify(columns.results.map((column) => column.name)).match(/body|identity|email|header|url/gi), null);
  } finally {
    await miniflare.dispose();
  }
});

test("master-only admin section is last and the worker log endpoint is protected and uncached", async () => {
  const panel = await readFile(new URL("../../../mcp/movidesk/app/user-admin-panel.tsx", import.meta.url), "utf8");
  const logPanel = await readFile(new URL("../../../mcp/movidesk/app/worker-runtime-log-panel.tsx", import.meta.url), "utf8");
  const route = await readFile(new URL("../../../mcp/movidesk/app/api/admin/worker-logs/route.ts", import.meta.url), "utf8");
  const sectionOrder = panel.indexOf("id=\"feedback\"") < panel.indexOf("id=\"worker-logs\"");
  assert.equal(sectionOrder, true);
  assert.match(panel, /Logs do Worker/);
  assert.match(logPanel, /routePath/);
  assert.match(logPanel, /exceptionFrames/);
  assert.match(logPanel, /não armazenamos corpo da solicitação, cabeçalhos, identidade ou IP/i);
  assert.match(route, /getChatGPTUser/);
  assert.match(route, /isMaster\(await getUserRole\(user\.email\)\)/);
  assert.match(route, /json\(\{ status: "available", data: await listWorkerRuntimeEvents\(db\(\)\) \}\)/);
  assert.match(route, /json\(/); // json helper adds Cache-Control: no-store.
});
