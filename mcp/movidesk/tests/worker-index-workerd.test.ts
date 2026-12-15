import assert from "node:assert/strict";
import { build } from "esbuild";
import { test } from "node:test";
import { createTestMiniflare } from "./miniflare-v4-compat";

test("production Worker entry routes unauthenticated MCP requests through Workerd and makes no outbound fetch", async () => {
  const bundle = await build({
    stdin: {
      contents: 'import worker from "./worker/index.ts"; export default worker;',
      resolveDir: process.cwd(),
      sourcefile: "worker-index-workerd-entry.ts",
      loader: "ts",
    },
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    packages: "bundle",
    write: false,
    plugins: [{
      name: "synthetic-worker-entry-adapters",
      setup(plugin) {
        plugin.onResolve({ filter: /^cloudflare:workers$/ }, () => ({ path: "cloudflare-workers-test", namespace: "iris-workerd-test" }));
        plugin.onLoad({ filter: /^cloudflare-workers-test$/, namespace: "iris-workerd-test" }, () => ({
          contents: "export const env = {};",
          loader: "js",
        }));
        plugin.onResolve({ filter: /^next\/headers$/ }, () => ({ path: "next-headers-test", namespace: "iris-workerd-test" }));
        plugin.onLoad({ filter: /^next-headers-test$/, namespace: "iris-workerd-test" }, () => ({
          contents: "export async function headers() { return new Headers(); }",
          loader: "js",
        }));
        plugin.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: "next-navigation-test", namespace: "iris-workerd-test" }));
        plugin.onLoad({ filter: /^next-navigation-test$/, namespace: "iris-workerd-test" }, () => ({
          contents: "export function redirect() { throw new Error('Unexpected redirect in Worker entry smoke.'); }",
          loader: "js",
        }));
        plugin.onResolve({ filter: /^vinext\/server\/app-router-entry$/ }, () => ({ path: "vinext-app-router-test", namespace: "iris-workerd-test" }));
        plugin.onLoad({ filter: /^vinext-app-router-test$/, namespace: "iris-workerd-test" }, () => ({
          contents: 'export default { async fetch() { return new Response("App-router adapter not used by this MCP smoke.", { status: 404 }); } };',
          loader: "js",
        }));
        plugin.onResolve({ filter: /^vinext\/server\/image-optimization$/ }, () => ({ path: "vinext-image-test", namespace: "iris-workerd-test" }));
        plugin.onLoad({ filter: /^vinext-image-test$/, namespace: "iris-workerd-test" }, () => ({
          contents: "export const DEFAULT_DEVICE_SIZES = []; export const DEFAULT_IMAGE_SIZES = []; export async function handleImageOptimization() { return new Response('Image adapter not used by this MCP smoke.', { status: 404 }); }",
          loader: "js",
        }));
      },
    }],
  });

  const script = bundle.outputFiles[0]?.text;
  assert.ok(script, "esbuild should bundle the production Worker entry");
  const outboundAttempts: string[] = [];
  const miniflare = createTestMiniflare({
    name: "iris-worker-entry-workerd-smoke",
    modules: true,
    script,
    d1Databases: { DB: "iris-worker-entry-workerd-smoke-only" },
    bindings: { SUPABASE_SECRET_KEY: "synthetic-workerd-key" },
    d1Persist: false,
    compatibilityDate: "2026-05-15",
    outboundService: async (request) => {
      outboundAttempts.push(`${request.method} ${new URL(request.url).href}`);
      return new Response("Outbound access is blocked by the test.", { status: 502 });
    },
  });

  try {
    const response = await miniflare.dispatchFetch("https://iris-workerd.test/mcp/", { method: "POST" });
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: "invalid_token" });
    assert.match(response.headers.get("www-authenticate") ?? "", /Bearer error="invalid_token"/);
    assert.match(response.headers.get("www-authenticate") ?? "", /resource_metadata="https:\/\/iris-workerd\.test\/\.well-known\/oauth-protected-resource"/);
    assert.deepEqual(outboundAttempts, []);
    const database = await miniflare.getD1Database("DB");
    const events = await database.prepare("SELECT route_class, method, status, category FROM worker_runtime_events").all();
    assert.deepEqual(events.results, [{ route_class: "mcp", method: "POST", status: 401, category: "http_4xx" }]);
    await miniflare.dispatchFetch("https://iris-workerd.test/api/admin/worker-logs", { method: "GET" });
    const afterViewer = await database.prepare("SELECT COUNT(*) AS total FROM worker_runtime_events").first();
    assert.deepEqual(afterViewer, { total: 1 });
  } finally {
    await miniflare.dispose();
  }
});
