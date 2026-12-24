import assert from "node:assert/strict";
import { build } from "esbuild";
import { test } from "node:test";
import { createTestMiniflare } from "./miniflare-v4-compat";

test("production Worker entry allows unauthenticated MCP discovery through Workerd without outbound fetch", async () => {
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
    const origin = "https://iris-workerd.test";
    for (const path of [
      "/.well-known/oauth-protected-resource/mcp",
      "/.well-known/oauth-protected-resource/mcp/",
      "/.well-known/oauth-protected-resource",
      "/mcp/.well-known/oauth-protected-resource",
    ]) {
      const metadata = await miniflare.dispatchFetch(origin + path, { redirect: "manual" });
      assert.equal(metadata.status, 200, path);
      assert.deepEqual(await metadata.json(), {
        resource: origin + "/mcp/",
        authorization_servers: [origin],
        scopes_supported: ["movidesk:read", "movidesk:write", "knowledge:read", "knowledge:write", "feedback:write"],
        bearer_methods_supported: ["header"],
      }, path);
    }

    const hml = "https://beta-mcp-homolog.thngrns.chatgpt.site";
    const cenciMetadata = await miniflare.dispatchFetch(hml + "/.well-known/oauth-protected-resource/cenci/mcp");
    assert.equal(cenciMetadata.status, 200);
    assert.deepEqual(await cenciMetadata.json(), {
      resource: hml + "/cenci/mcp/", authorization_servers: [hml],
      scopes_supported: ["cencihub:read"], bearer_methods_supported: ["header"],
    });
    const cenciList = await miniflare.dispatchFetch(hml + "/cenci/mcp/", {
      method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    });
    assert.equal(cenciList.status, 200);
    const cenciBody = await cenciList.text();
    assert.match(cenciBody, /cenci_consultar_estoque/);
    assert.doesNotMatch(cenciBody, /movidesk_get_ticket/);
    const modernCenci = await miniflare.dispatchFetch(hml + "/cenci/mcp/", {
      method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/list" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: { _meta: {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientInfo": { name: "synthetic", version: "1" },
        "io.modelcontextprotocol/clientCapabilities": {},
      } } }),
    });
    assert.equal(modernCenci.status, 200);
    const modernBody = await modernCenci.text();
    assert.match(modernBody, /cenci_health_check/);
    assert.doesNotMatch(modernBody, /movidesk_get_ticket/);

    const response = await miniflare.dispatchFetch("https://iris-workerd.test/mcp/", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2026-07-28",
        "mcp-method": "server/discover",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "server/discover",
        params: {
          _meta: {
            "io.modelcontextprotocol/protocolVersion": "2026-07-28",
            "io.modelcontextprotocol/clientInfo": { name: "iris-workerd-smoke", version: "0.0.1" },
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
      }),
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") ?? "", /application\/json/);
    assert.ok((await response.json() as { result?: { supportedVersions?: string[] } }).result?.supportedVersions?.includes("2026-07-28"));
    assert.deepEqual(outboundAttempts, []);
  } finally {
    await miniflare.dispose();
  }
});
