import assert from "node:assert/strict";
import { test } from "node:test";
import { CenciClient } from "../../../mcp/movidesk/worker/cenci-client";
import { SupabaseKnowledgeStore } from "../../../mcp/movidesk/worker/supabase-knowledge";
import { SupabaseWorkProcessStore } from "../../../mcp/movidesk/worker/supabase-work-processes";
import { SupabaseFeedbackStore } from "../../../mcp/movidesk/worker/supabase-feedback";
import { checkSupabaseRpc } from "../../../mcp/movidesk/app/integration-status";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { QUERY_UPSTREAM_TIMEOUT_MS } from "../../../mcp/movidesk/worker/query-timeout";

test("queries use 60 seconds while health checks and writes retain their deadlines", async (t) => {
  const oldUrl = process.env.SUPABASE_URL;
  const oldKey = process.env.SUPABASE_SECRET_KEY;
  process.env.SUPABASE_URL = "https://fixture.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "synthetic-key";
  t.after(() => {
    if (oldUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.SUPABASE_SECRET_KEY; else process.env.SUPABASE_SECRET_KEY = oldKey;
  });
  const durations: number[] = [];
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal, "timeout", (ms: number) => { durations.push(ms); return timeout(ms); });
  t.mock.method(globalThis, "fetch", async () => Response.json([], { status: 200 }));
  const cenci = new CenciClient(async () => Response.json({ status: true, data: [] }));
  await cenci.get("/maquina", {}, "synthetic-token");
  await cenci.probe("synthetic-token");
  const knowledge = new SupabaseKnowledgeStore();
  await knowledge.listSources();
  await knowledge.listSourcePage(1, null).catch(() => undefined);
  await knowledge.searchRecords("fixture", 1).catch(() => undefined);
  await knowledge.getRecord("00000000-0000-4000-8000-000000000001", null, 1).catch(() => undefined);
  const processes = new SupabaseWorkProcessStore();
  await processes.search("fixture", null, 1);
  await processes.getProcess("00000000-0000-4000-8000-000000000001", null, 1, null).catch(() => undefined);
  await processes.listProcesses("active", 1, null);
  await processes.getProposal("00000000-0000-4000-8000-000000000001");
  await processes.listProposalsPage("pending", 1, null);
  await processes.listProposals("pending", 1, 0);
  await processes.reviewProposal("00000000-0000-4000-8000-000000000001", "approved", "fixture", "fixture", null, []).catch(() => undefined);
  await knowledge.getAdminOverview().catch(() => undefined);
  await new SupabaseFeedbackStore().getSummary(1).catch(() => undefined);
  await checkSupabaseRpc("fixture", {});
  await knowledge.importMovideskTicket({} as Parameters<typeof knowledge.importMovideskTicket>[0], "fixture").catch(() => undefined);
  await new SupabaseFeedbackStore().record({}, "fixture", "fixture").catch(() => undefined);
  assert.equal(QUERY_UPSTREAM_TIMEOUT_MS, 60_000);
  assert.deepEqual(durations, [60_000, 15_000, 60_000, 60_000, 60_000, 60_000,
    60_000, 60_000, 60_000, 60_000, 60_000, 60_000, 10_000, 60_000, 60_000, 4_000, 30_000, 10_000]);
});

test("Movidesk proxy honors cancellation and the selected deadline", async (t) => {
  const bundle = await build({
    entryPoints: [fileURLToPath(new URL("../../../mcp/movidesk/app/api/_movidesk.ts", import.meta.url))],
    bundle: true, write: false, platform: "node", format: "esm",
    plugins: [{ name: "synthetic-auth", setup(builder) {
      builder.onResolve({ filter: /^\.\.\/oauth\/_lib$/ }, () => ({ path: "lib", namespace: "fixture" }));
      builder.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: 'export const OAUTH_SCOPE={}, canonicalResource=()=>"", json=()=>{}, authorizeOAuthPrincipal=()=>{};' }));
    } }],
  });
  const { fetchMovideskBinary, fetchMovideskText, MovideskTimeoutError } =
    await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
  t.mock.method(globalThis, "fetch", async (_input: RequestInfo | URL, init?: RequestInit) => {
    await new Promise<void>((resolve) => init?.signal?.addEventListener("abort", () => resolve(), { once: true }));
    throw new DOMException("aborted", "AbortError");
  });
  await assert.rejects(fetchMovideskText("https://example.invalid", {}, undefined, 1), MovideskTimeoutError);
  const controller = new AbortController();
  const pending = fetchMovideskBinary("https://example.invalid", {}, 1024, controller.signal, QUERY_UPSTREAM_TIMEOUT_MS);
  controller.abort();
  await assert.rejects(pending, MovideskTimeoutError);
});
