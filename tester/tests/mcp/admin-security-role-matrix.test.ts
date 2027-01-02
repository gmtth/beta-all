import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

// Exercise the real route entry points with synthetic sessions and in-memory stores.
// This does not establish the hosting platform's identity-header guarantees.
test("admin routes enforce role and origin boundaries with synthetic sessions", async () => {
  const root = fileURLToPath(new URL("../../../mcp/movidesk/", import.meta.url));
  const bundle = await build({
    stdin: {
      contents: 'export * as work from "./app/api/admin/work-processes/route"; export * as database from "./app/api/admin/database/schema/route";',
      resolveDir: root, loader: "ts",
    },
    bundle: true, write: false, platform: "node", format: "esm",
    plugins: [{ name: "synthetic-admin-boundaries", setup(plugin) {
      plugin.onResolve({ filter: /chatgpt-auth$/ }, () => ({ path: "identity", namespace: "fixture" }));
      plugin.onResolve({ filter: /oauth\/_lib$/ }, () => ({ path: "authorization", namespace: "fixture" }));
      plugin.onResolve({ filter: /supabase-work-processes$/ }, () => ({ path: "work", namespace: "fixture" }));
      plugin.onResolve({ filter: /supabase-knowledge$/ }, () => ({ path: "database", namespace: "fixture" }));
      plugin.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => {
        const fixture = "globalThis.__irisAdminGate";
        const contents: Record<string, string> = {
          identity: `export const getChatGPTUser = async () => { ${fixture}.calls.push("identity"); return ${fixture}.user; };`,
          authorization: `export const ensureSchema = async () => {}; export const getUserRole = async () => ${fixture}.role; export const isMaster = role => role === "master";`,
          work: `export class WorkProcessProposalConflictError extends Error {} export class WorkProcessStoreError extends Error {} export class SupabaseWorkProcessStore {
            async listProposals() { ${fixture}.calls.push("work-read"); return []; }
            async reviewProposal() { ${fixture}.calls.push("work-write"); }
          }`,
          database: `export class DatabaseBrowserError extends Error {} export class SupabaseKnowledgeStore {
            async getAdminDatabaseSchema() { ${fixture}.calls.push("database-read"); return {}; }
          }`,
        };
        return { contents: contents[path], loader: "js" };
      });
    } }],
  });
  const routes = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
  const fixture = { user: null as { userId: string; email: string } | null, role: null as string | null, calls: [] as string[] };
  const global = globalThis as typeof globalThis & { __irisAdminGate?: typeof fixture };
  global.__irisAdminGate = fixture;
  const origin = "https://beta-mcp-homolog.thngrns.chatgpt.site";
  try {
    for (const [role, expectedWork, expectedDatabase] of [
      [null, 401, 401], ["unknown", 403, 403], ["support", 200, 403], ["master", 200, 200],
    ] as const) {
      fixture.role = role;
      fixture.user = role === null ? null : { userId: "fixture-user", email: "fixture@example.invalid" };
      fixture.calls.length = 0;
      assert.equal((await routes.work.GET(new Request(origin + "/api/admin/work-processes"))).status, expectedWork);
      assert.equal((await routes.database.GET()).status, expectedDatabase);
      assert.equal(fixture.calls.includes("work-read"), expectedWork === 200);
      assert.equal(fixture.calls.includes("database-read"), expectedDatabase === 200);
    }
    fixture.user = { userId: "fixture-user", email: "fixture@example.invalid" };
    fixture.role = null;
    fixture.calls.length = 0;
    assert.equal((await routes.work.GET(new Request(origin + "/api/admin/work-processes"))).status, 403);
    assert.equal((await routes.database.GET()).status, 403);
    assert.equal(fixture.calls.includes("work-read") || fixture.calls.includes("database-read"), false);
    fixture.role = "support";
    for (const suppliedOrigin of [undefined, "null", "https://example.invalid"]) {
      fixture.calls.length = 0;
      const headers = suppliedOrigin ? { origin: suppliedOrigin } : {};
      const response = await routes.work.POST(new Request(origin + "/api/admin/work-processes", { method: "POST", headers, body: "{}" }));
      assert.equal(response.status, 403);
      assert.deepEqual(fixture.calls, []);
    }
    const body = JSON.stringify({ proposal_id: "00000000-0000-4000-8000-000000000001", decision: "rejected", classification_edits: [] });
    fixture.calls.length = 0;
    assert.equal((await routes.work.POST(new Request(origin + "/api/admin/work-processes", {
      method: "POST", headers: { origin }, body,
    }))).status, 200);
    assert.equal(fixture.calls.filter(call => call === "work-write").length, 1);
    fixture.role = "unknown";
    fixture.calls.length = 0;
    assert.equal((await routes.work.POST(new Request(origin + "/api/admin/work-processes", {
      method: "POST", headers: { origin }, body,
    }))).status, 403);
    assert.equal(fixture.calls.includes("work-write"), false);
  } finally {
    delete global.__irisAdminGate;
  }
});
