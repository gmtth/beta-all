import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { build } from "esbuild";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createTestMiniflare } from "./miniflare-v4-compat";
import { IRIS_TERMS_VERSION } from "../../../mcp/movidesk/app/oauth/clients";

const RESOURCE_ORIGIN = "http://127.0.0.1:43123";
const RESOURCE = `${RESOURCE_ORIGIN}/mcp/`;
const REDIRECT_URI = `${RESOURCE_ORIGIN}/callback`;
const ANALYST_ID = "synthetic-oauth-analyst-1";
const ANALYST_EMAIL = "oauth-analyst@synthetic.invalid";
const MCP_CLIENT_ID = "movidesk-mcp-app";
const MOVIDESK_READ_SCOPE = "movidesk:read";
const KNOWLEDGE_READ_SCOPE = "knowledge:read";
const KNOWLEDGE_WRITE_SCOPE = "knowledge:write";
const TEST_SUPABASE_URL = "https://iris-test.supabase.co";
const TEST_SUPABASE_KEY = "synthetic-postgrest-key-only";
const TEST_MOVIDESK_TOKEN = "synthetic-movidesk-token-only";
const SEARCH_RPC_PATH = "/rest/v1/rpc/search_work_processes_v2";
const SUBMIT_RPC_PATH = "/rest/v1/rpc/submit_work_process_proposal";
const PROPOSAL_ID = "33333333-3333-4333-8333-333333333333";

type LocalWorker = {
  fetch(request: Request, env: Record<string, unknown>, context: {
    waitUntil(promise: Promise<unknown>): void;
    passThroughOnException(): void;
  }): Promise<Response>;
};
type LocalRuntime = { worker: LocalWorker };

async function loadProductionWorker(): Promise<LocalRuntime> {
  const fixtureEntry = `
    import worker from "./worker/index.ts";
    export default worker;
  `;
  const result = await build({
    stdin: {
      contents: fixtureEntry,
      resolveDir: process.cwd(),
      sourcefile: "oauth-mcp-local-runtime-entry.ts",
      loader: "ts",
    },
    bundle: true,
    format: "esm",
    platform: "node",
    packages: "bundle",
    write: false,
    plugins: [{
      name: "synthetic-local-runtime-bindings",
      setup(plugin) {
        plugin.onResolve({ filter: /^cloudflare:workers$/ }, () => ({ path: "cloudflare-workers-test", namespace: "iris-test" }));
        plugin.onResolve({ filter: /^next\/headers$/ }, () => ({ path: "next-headers-test", namespace: "iris-test" }));
        plugin.onLoad({ filter: /^next-headers-test$/, namespace: "iris-test" }, () => ({
          contents: "export async function headers() { return globalThis.__irisLocalRuntimeHeaders ?? new Headers(); }",
          loader: "js",
        }));
        plugin.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: "next-navigation-test", namespace: "iris-test" }));
        plugin.onLoad({ filter: /^next-navigation-test$/, namespace: "iris-test" }, () => ({
          contents: "export function redirect(path) { throw new Error('Unexpected redirect: ' + path); }",
          loader: "js",
        }));
        plugin.onLoad({ filter: /^cloudflare-workers-test$/, namespace: "iris-test" }, () => ({
          contents: "export const env = globalThis.__irisLocalRuntimeEnv;",
          loader: "js",
        }));
        plugin.onResolve({ filter: /^vinext\/server\/app-router-entry$/ }, () => ({ path: "vinext-app-router-test", namespace: "iris-test" }));
        plugin.onLoad({ filter: /^vinext-app-router-test$/, namespace: "iris-test" }, () => ({
          resolveDir: process.cwd(),
          contents: `
            import { GET as authorizeGet, POST as authorizePost } from "./app/oauth/authorize/route.ts";
            import { POST as tokenPost } from "./app/oauth/token/route.ts";
            export default { async fetch(request) {
              const url = new URL(request.url);
              if (url.pathname === "/oauth/authorize") {
                if (request.method === "GET") return authorizeGet(request);
                if (request.method === "POST") return authorizePost(request);
              }
              if (url.pathname === "/oauth/token" && request.method === "POST") return tokenPost(request);
              return new Response("No matching test app route.", { status: 404 });
            } };
          `,
          loader: "js",
        }));
        plugin.onResolve({ filter: /^vinext\/server\/image-optimization$/ }, () => ({ path: "vinext-image-test", namespace: "iris-test" }));
        plugin.onLoad({ filter: /^vinext-image-test$/, namespace: "iris-test" }, () => ({
          contents: `
            export const DEFAULT_DEVICE_SIZES = [];
            export const DEFAULT_IMAGE_SIZES = [];
            export async function handleImageOptimization() { return new Response("Image path not used by this test.", { status: 404 }); }
          `,
          loader: "js",
        }));
      },
    }],
  });
  const code = result.outputFiles[0]?.text;
  assert.ok(code, "esbuild should produce the isolated production Worker bundle");
  const workerModule = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`) as { default: LocalWorker };
  return { worker: workerModule.default };
}

async function connectClient(dispatch: (request: Request) => Promise<Response>, accessToken?: string) {
  const client = new Client({ name: "iris-local-oauth-test", version: "0.0.1" });
  let wireTools: Array<Record<string, unknown>> = [];
  let listResponseHeaders: Headers | null = null;
  const transport = new StreamableHTTPClientTransport(new URL(`${RESOURCE_ORIGIN}/mcp`), {
    fetch: async (input, init) => {
      const request = new Request(input, init);
      const headers = new Headers(request.headers);
      if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
      const response = await dispatch(new Request(request, { headers }));
      if (request.method === "POST") {
        const payloads = (await response.clone().text()).split("\n")
          .filter((line) => line.startsWith("data: "))
          .map((line) => JSON.parse(line.slice(6)) as { result?: { tools?: Array<Record<string, unknown>> } });
        const toolList = payloads.find((payload) => payload.result?.tools)?.result?.tools;
        if (toolList) {
          wireTools = toolList;
          listResponseHeaders = new Headers(response.headers);
        }
      }
      return response;
    },
  });
  await client.connect(transport);
  assert.deepEqual(client.getServerVersion(), { name: "iris-mcp", version: "1.1.0" });
  return {
    client,
    wireTools: () => wireTools,
    listResponseHeaders: () => listResponseHeaders,
    close: async () => {
      await client.close();
      await transport.close();
    },
  };
}

test("production Worker wrapper uses isolated D1, allows only the exact synthetic RPC, and blocks other outbound fetches", async (t) => {
  const miniflare = createTestMiniflare({
    name: "iris-oauth-mcp-node-test",
    modules: true,
    script: "export default { fetch() { return new Response('D1 fixture only'); } }",
    d1Databases: { DB: "iris-oauth-mcp-node-test-only" },
    d1Persist: false,
    compatibilityDate: "2026-05-15",
  });
  const originalFetch = globalThis.fetch;
  const originalSupabaseUrl = process.env.SUPABASE_URL;
  const originalSupabaseKey = process.env.SUPABASE_SECRET_KEY;
  const originalMovideskToken = process.env.MOVIDESK_TOKEN;
  const outboundAttempts: string[] = [];
  const movideskIncludePastAttempts: boolean[] = [];
  const allowedRpcRequests: Array<{ url: string; method: string; payload: unknown }> = [];
  const blockedFetchAttempts: string[] = [];
  let movideskResponseOverride: Response | null = null;
  let movideskResponseQueue: Response[] | null = null;
  let attachmentResponseQueue: Response[] | null = null;
  let catalogFixture: Response | null = null;
  const catalogRequests: URL[] = [];
  let serviceFixtureEnabled = false;
  let serviceFixtureResponse: Response | null = null;
  const serviceFilters: string[] = [];
  let personFixture: Response | null = null;
  const personFilters: string[] = [];
  let holdMovideskReadUntilCancelled = false;
  let heldMovideskReadWasCancelled = false;
  let signalMovideskReadStarted: (() => void) | undefined;
  let workProcessRevision = 3;
  try {
    const database = await miniflare.getD1Database("DB");
    await database.prepare("CREATE TABLE oauth_users (email TEXT PRIMARY KEY, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL)").run();
    await database.prepare("INSERT INTO oauth_users (email, role, active, created_at) VALUES (?, 'support', 1, ?)")
      .bind(ANALYST_EMAIL, Date.now()).run();
    await database.prepare("CREATE TABLE oauth_user_scopes (user_email TEXT NOT NULL, scope TEXT NOT NULL, enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)), updated_at INTEGER NOT NULL, PRIMARY KEY (user_email, scope))").run();
    await database.prepare("INSERT INTO oauth_user_scopes (user_email, scope, enabled, updated_at) VALUES (?, ?, 1, ?)")
      .bind(ANALYST_EMAIL, KNOWLEDGE_READ_SCOPE, Date.now()).run();
    await database.prepare("INSERT INTO oauth_user_scopes (user_email, scope, enabled, updated_at) VALUES (?, ?, 1, ?)")
      .bind(ANALYST_EMAIL, KNOWLEDGE_WRITE_SCOPE, Date.now()).run();
    await database.prepare("INSERT INTO oauth_user_scopes (user_email, scope, enabled, updated_at) VALUES (?, ?, 1, ?)")
      .bind(ANALYST_EMAIL, MOVIDESK_READ_SCOPE, Date.now()).run();
    (globalThis as typeof globalThis & { __irisLocalRuntimeEnv?: unknown }).__irisLocalRuntimeEnv = { DB: database };
    (globalThis as typeof globalThis & { __irisLocalRuntimeHeaders?: Headers }).__irisLocalRuntimeHeaders = new Headers({
      "oai-authenticated-user-id": ANALYST_ID,
      "oai-authenticated-user-email": ANALYST_EMAIL,
    });
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      const url = new URL(request.url);
      const label = url.origin === "https://api.movidesk.com"
        ? `${request.method} ${url.origin}${url.pathname}?id=${url.searchParams.get("id") ?? ""}`
        : `${request.method} ${url.href}`;
      outboundAttempts.push(label);
      const isSyntheticMovideskRead = url.origin === "https://api.movidesk.com"
        && ["/public/v1/tickets", "/public/v1/tickets/past"].includes(url.pathname)
        && url.searchParams.get("token") === TEST_MOVIDESK_TOKEN
        && request.method === "GET";
      const isSyntheticAttachmentRead = url.origin === "https://api.movidesk.com"
        && url.pathname === "/public/v1/storage/download"
        && url.searchParams.get("token") === TEST_MOVIDESK_TOKEN
        && request.method === "GET";
      if (catalogFixture && url.origin === "https://api.movidesk.com" &&
          ["/public/v1/statuses", "/public/v1/urgencies", "/public/v1/categories"].includes(url.pathname) &&
          url.searchParams.get("token") === TEST_MOVIDESK_TOKEN && request.method === "GET") {
        catalogRequests.push(url);
        return catalogFixture.clone();
      }
      if (personFixture && url.origin === "https://api.movidesk.com" &&
          url.pathname === "/public/v1/persons" && url.searchParams.get("token") === TEST_MOVIDESK_TOKEN && request.method === "GET") {
        personFilters.push(url.searchParams.get("$filter") ?? "");
        return personFixture;
      }
      if (serviceFixtureEnabled && url.origin === "https://api.movidesk.com" &&
          url.pathname === "/public/v1/services" && url.searchParams.get("token") === TEST_MOVIDESK_TOKEN && request.method === "GET") {
        serviceFilters.push(url.searchParams.get("$filter") ?? "");
        return serviceFixtureResponse ?? Response.json([]);
      }
      if (isSyntheticAttachmentRead) {
        assert.equal(url.searchParams.get("id"), "A1B2C3D4E5F60718");
        assert.equal(request.headers.get("accept"), "*/*");
        if (attachmentResponseQueue?.length) return attachmentResponseQueue.shift()!;
        return new Response(new Uint8Array([0, 255, 13, 10, 128, 42]), { headers: { "content-type": "application/pdf" } });
      }
      if (isSyntheticMovideskRead) {
        movideskIncludePastAttempts.push(url.pathname.endsWith("/past"));
        assert.ok(url.searchParams.get("id") === null || ["6246", "999999"].includes(url.searchParams.get("id") ?? ""));
        assert.equal(request.headers.get("accept"), "application/json");
        if (holdMovideskReadUntilCancelled) {
          signalMovideskReadStarted?.();
          await new Promise<never>((_resolve, reject) => {
            request.signal.addEventListener("abort", () => { heldMovideskReadWasCancelled = true; reject(request.signal.reason); }, { once: true });
          });
        }
        if (movideskResponseQueue?.length) return movideskResponseQueue.shift()!;
        if (movideskResponseOverride) return movideskResponseOverride;
        return Response.json({
          id: 6246,
          protocol: "SYNTHETIC-6246",
          subject: "Falha intermitente no equipamento",
          actions: [
            { description: "Reinicialização registrada." },
            { description: "Após reconectar o módulo, o desligamento não voltou a ocorrer." },
          ],
        });
      }
      if (url.origin !== TEST_SUPABASE_URL || ![SEARCH_RPC_PATH, SUBMIT_RPC_PATH].includes(url.pathname) || url.search !== "" || request.method !== "POST") {
        blockedFetchAttempts.push(label);
        throw new Error("Outbound network is disabled except for the exact synthetic work-process RPCs and ticket reads.");
      }
      assert.equal(request.headers.get("apikey"), TEST_SUPABASE_KEY);
      assert.equal(request.headers.get("authorization"), `Bearer ${TEST_SUPABASE_KEY}`);
      assert.equal(request.headers.get("content-profile"), "beta");
      const payload = await request.json();
      allowedRpcRequests.push({ url: url.href, method: request.method, payload });
      if (url.pathname === SEARCH_RPC_PATH) {
        const query = (payload as { p_query?: unknown }).p_query;
        assert.ok([
          "procedimento de calibração compartilhado",
          "rotina sem resultado",
          "rotina sem resultado sensor",
        ].includes(String(query)));
        const clientScope = (payload as { p_client_scope_key?: unknown }).p_client_scope_key;
        assert.equal(clientScope, null);
        const limit = (payload as { p_limit?: unknown }).p_limit;
        assert.ok(limit === 9 || limit === 8);
        assert.equal((payload as { p_offset?: unknown }).p_offset, 0);
        if (String(query).startsWith("rotina sem resultado")) return Response.json([]);
        return Response.json([{
          process_id: "11111111-1111-4111-8111-111111111111",
          process_title: "Calibração",
          process_summary: "Resumo do procedimento de calibração.",
          matched_in: ["content"],
          item_id: "22222222-2222-4222-8222-222222222222",
          item_kind: "procedure",
          revision_number: workProcessRevision,
          content: "Registre o desvio medido antes de iniciar o ciclo de calibração.",
          classification: "shareable",
          client_specific: false,
          approved_at: "2026-12-10T15:30:00.000Z",
        }]);
      }
      return Response.json(PROPOSAL_ID);
    }) as typeof fetch;
    const runtime = await loadProductionWorker();
    const pendingTasks: Promise<unknown>[] = [];
    const workerEnv = { DB: database, SUPABASE_SECRET_KEY: TEST_SUPABASE_KEY };
    const workerContext = {
      waitUntil: (promise: Promise<unknown>) => { pendingTasks.push(promise); },
      passThroughOnException: () => undefined,
    };
    const dispatch = async (request: Request) => {
      const response = await runtime.worker.fetch(request, workerEnv, workerContext);
      await Promise.all(pendingTasks.splice(0));
      return response;
    };

    const verifier = "synthetic-pkce-verifier-abcdefghijklmnopqrstuvwxyz-123456";
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const authorizationUrl = new URL("/oauth/authorize", RESOURCE_ORIGIN);
    authorizationUrl.searchParams.set("client_id", MCP_CLIENT_ID);
    authorizationUrl.searchParams.set("response_type", "code");
    authorizationUrl.searchParams.set("redirect_uri", REDIRECT_URI);
    authorizationUrl.searchParams.set("state", "synthetic-oauth-state");
    authorizationUrl.searchParams.set("scope", `${MOVIDESK_READ_SCOPE} ${KNOWLEDGE_READ_SCOPE} ${KNOWLEDGE_WRITE_SCOPE}`);
    authorizationUrl.searchParams.set("code_challenge", challenge);
    authorizationUrl.searchParams.set("code_challenge_method", "S256");
    authorizationUrl.searchParams.set("resource", RESOURCE);

    const consentPage = await dispatch(new Request(authorizationUrl));
    assert.equal(consentPage.status, 200);
    const consentHtml = await consentPage.text();
    const grantedScope = consentHtml.match(/name="scope" value="([^"]+)"/)?.[1];
    assert.ok(grantedScope?.split(/\s+/).includes(KNOWLEDGE_READ_SCOPE));
    assert.ok(grantedScope?.split(/\s+/).includes(MOVIDESK_READ_SCOPE));

    const consentResponse = await dispatch(new Request(`${RESOURCE_ORIGIN}/oauth/authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: MCP_CLIENT_ID,
        redirect_uri: REDIRECT_URI,
        state: "synthetic-oauth-state",
        scope: grantedScope,
        code_challenge: challenge,
        code_challenge_method: "S256",
        resource: RESOURCE,
        terms_accepted: "accepted",
      }).toString(),
    }));
    assert.equal(consentResponse.status, 302);
    const code = new URL(consentResponse.headers.get("location") ?? "").searchParams.get("code");
    assert.ok(code);

    const tokenResponse = await dispatch(new Request(`${RESOURCE_ORIGIN}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: MCP_CLIENT_ID,
        code,
        redirect_uri: REDIRECT_URI,
        code_verifier: verifier,
        resource: RESOURCE,
      }).toString(),
    }));
    assert.equal(tokenResponse.status, 200);
    const tokenBody = await tokenResponse.json() as { access_token?: string; token_type?: string };
    assert.equal(tokenBody.token_type, "Bearer");
    assert.ok(tokenBody.access_token);

    const secondAnalystEmail = "oauth-analyst-readonly@synthetic.invalid";
    const secondAnalystId = "synthetic-oauth-analyst-2";
    const secondAccessToken = "synthetic-knowledge-read-only-access-token";
    const secondAccessTokenHash = createHash("sha256").update(secondAccessToken).digest("hex");
    const now = Date.now();
    await database.prepare("INSERT INTO oauth_users (email, role, active, created_at) VALUES (?, 'support', 1, ?)")
      .bind(secondAnalystEmail, now).run();
    await database.prepare("INSERT INTO oauth_user_scopes (user_email, scope, enabled, updated_at) VALUES (?, ?, 1, ?)")
      .bind(secondAnalystEmail, KNOWLEDGE_READ_SCOPE, now).run();
    await database.prepare("INSERT INTO oauth_terms_acceptances (user_id, user_email, terms_version, client_id, accepted_at) VALUES (?, ?, ?, ?, ?)")
      .bind(secondAnalystId, secondAnalystEmail, IRIS_TERMS_VERSION, MCP_CLIENT_ID, now).run();
    await database.prepare("INSERT INTO oauth_tokens (token_hash, client_id, user_id, user_email, scope, resource, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(secondAccessTokenHash, MCP_CLIENT_ID, secondAnalystId, secondAnalystEmail, KNOWLEDGE_READ_SCOPE, RESOURCE, now + 3600000).run();

    await t.test("2026 MCP discovery and tool listing accept the ChatGPT endpoint suffix", async () => {
      const headers = {
        Authorization: `Bearer ${tokenBody.access_token}`,
        "Content-Type": "application/json",
        "mcp-protocol-version": "2026-07-28",
        "mcp-method": "server/discover",
      };
      const meta = {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientInfo": { name: "synthetic-chatgpt", version: "1.0.0" },
        "io.modelcontextprotocol/clientCapabilities": {},
      };
      const discovery = await dispatch(new Request(`${RESOURCE_ORIGIN}/mcp/%E2%81%A0`, {
        method: "POST",
        headers,
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "server/discover", params: { _meta: meta } }),
      }));
      assert.equal(discovery.status, 200, await discovery.clone().text());
      assert.equal(discovery.headers.get("cache-control"), "private, no-store");
      assert.equal(discovery.headers.get("pragma"), "no-cache");
      const discovered = await discovery.json() as { result?: { supportedVersions?: string[]; capabilities?: { resources?: { subscribe?: boolean }; extensions?: Record<string, unknown> }; _meta?: { "io.modelcontextprotocol/serverInfo"?: { name?: string; version?: string; icons?: Array<{ src?: string; mimeType?: string; sizes?: string[] }> } } } };
      assert.ok(discovered.result?.supportedVersions?.includes("2026-07-28"));
      assert.equal(discovered.result?.capabilities?.resources?.subscribe, true);
      assert.deepEqual(discovered.result?.capabilities?.extensions?.["io.modelcontextprotocol/tasks"], {});
      const serverInfo = discovered.result?._meta?.["io.modelcontextprotocol/serverInfo"];
      assert.equal(serverInfo?.name, "iris-mcp");
      assert.equal(serverInfo?.version, "1.1.0");
      assert.deepEqual(serverInfo?.icons, [{ src: `${RESOURCE_ORIGIN}/iris-wireframe.svg`, mimeType: "image/svg+xml", sizes: ["any"] }]);
      const serverIcon = await readFile(new URL("../../../mcp/movidesk/public/iris-wireframe.svg", import.meta.url), "utf8");
      assert.match(serverIcon, /<svg\b/);

      const listing = await dispatch(new Request(`${RESOURCE_ORIGIN}/mcp/%E2%81%A0`, {
        method: "POST",
        headers: { ...headers, "mcp-method": "tools/list" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: { _meta: meta } }),
      }));
      assert.equal(listing.status, 200, await listing.clone().text());
      assert.equal(listing.headers.get("cache-control"), "private, no-store");
      assert.equal(listing.headers.get("pragma"), "no-cache");
      const listed = await listing.json() as { result?: { tools?: Array<Record<string, unknown> & { name: string; securitySchemes?: unknown[]; inputSchema?: { type?: unknown; properties?: unknown }; outputSchema?: unknown; annotations?: Record<string, unknown>; description?: unknown }> } };
      const expectedScopes: Record<string, string[]> = {
        movidesk_get_ticket: [MOVIDESK_READ_SCOPE], movidesk_get_ticket_timeline: [MOVIDESK_READ_SCOPE],
        movidesk_list_ticket_attachments: [MOVIDESK_READ_SCOPE],
        movidesk_get_attachment: [MOVIDESK_READ_SCOPE],
        movidesk_summarize_ticket: [MOVIDESK_READ_SCOPE], movidesk_classify_ticket_issue: [MOVIDESK_READ_SCOPE],
        movidesk_search_tickets: [MOVIDESK_READ_SCOPE], movidesk_get_backlog: [MOVIDESK_READ_SCOPE], movidesk_get_ticket_metrics: [MOVIDESK_READ_SCOPE], movidesk_list_open_tickets: [MOVIDESK_READ_SCOPE],
        movidesk_search_ticket_content: [MOVIDESK_READ_SCOPE], movidesk_find_similar_tickets: [MOVIDESK_READ_SCOPE],
        movidesk_detect_recurrent_issues: [MOVIDESK_READ_SCOPE], movidesk_search_people: [MOVIDESK_READ_SCOPE],
        movidesk_list_statuses: [MOVIDESK_READ_SCOPE], movidesk_list_urgencies: [MOVIDESK_READ_SCOPE], movidesk_list_categories: [MOVIDESK_READ_SCOPE],
        movidesk_create_ticket: [MOVIDESK_READ_SCOPE, "movidesk:write"],
        movidesk_manage_person: [MOVIDESK_READ_SCOPE, "movidesk:write"],
        movidesk_update_ticket: [MOVIDESK_READ_SCOPE, "movidesk:write"],
        movidesk_update_ticket_relation: [MOVIDESK_READ_SCOPE, "movidesk:write"],
        movidesk_list_services: [MOVIDESK_READ_SCOPE], movidesk_get_agent_teams: [MOVIDESK_READ_SCOPE],
        movidesk_get_person_assets: [MOVIDESK_READ_SCOPE], movidesk_get_ticket_custom_fields: [MOVIDESK_READ_SCOPE],
        movidesk_list_metadata: [MOVIDESK_READ_SCOPE], knowledge_list_sources: [KNOWLEDGE_READ_SCOPE],
        knowledge_search: [KNOWLEDGE_READ_SCOPE], knowledge_get_record: [KNOWLEDGE_READ_SCOPE], knowledge_import_movidesk_ticket: [MOVIDESK_READ_SCOPE, KNOWLEDGE_WRITE_SCOPE],
        work_process_get: [KNOWLEDGE_READ_SCOPE], work_process_list: [KNOWLEDGE_READ_SCOPE],
        work_process_get_proposal: [KNOWLEDGE_READ_SCOPE], work_process_list_proposals: [KNOWLEDGE_READ_SCOPE],
        work_process_search: [KNOWLEDGE_READ_SCOPE], work_process_submit_proposal: [KNOWLEDGE_WRITE_SCOPE],
        record_feedback: ["feedback:write"],
        iris_health_check: [MOVIDESK_READ_SCOPE],
      };
      assert.equal(listed.result?.tools?.length, Object.keys(expectedScopes).length);
      assert.deepEqual(listed.result?.tools?.map(({ name }) => name).sort(), Object.keys(expectedScopes).sort());
      const metricTool = listed.result?.tools?.find(({ name }) => name === "movidesk_get_ticket_metrics");
      const metricProperties = metricTool?.inputSchema?.properties as Record<string, { type?: string; default?: unknown; description?: string }>;
      for (const field of ["current_done", "historical_done"]) {
        assert.equal(metricProperties[field]?.type, "boolean");
        assert.equal(metricProperties[field]?.default, false);
        assert.ok(metricProperties[field]?.description);
      }
      for (const field of ["current_skip", "historical_skip", "current_done", "historical_done"]) {
        assert.ok(String(metricTool?.description).includes(field), field + " documented for clients");
      }
      const recurrenceDescription = listed.result?.tools?.find(({ name }) => name === "movidesk_detect_recurrent_issues")?.description;
      assert.match(String(recurrenceDescription), /resultType='task'.*tasks\/get.*pollIntervalMs.*tasks\/cancel/);
      const catalogOrder = listed.result?.tools?.map(({ name }) => name);
      assert.deepEqual(catalogOrder, [
        "movidesk_get_ticket", "movidesk_get_ticket_timeline", "movidesk_list_ticket_attachments", "movidesk_get_attachment", "movidesk_summarize_ticket", "movidesk_classify_ticket_issue",
        "movidesk_search_tickets", "movidesk_get_backlog", "movidesk_get_ticket_metrics", "movidesk_list_open_tickets", "movidesk_search_ticket_content", "movidesk_find_similar_tickets",
        "movidesk_detect_recurrent_issues", "movidesk_search_people", "movidesk_list_services", "movidesk_list_statuses", "movidesk_list_urgencies", "movidesk_list_categories", "movidesk_get_agent_teams", "movidesk_get_person_assets", "movidesk_get_ticket_custom_fields", "movidesk_list_metadata", "movidesk_create_ticket", "movidesk_update_ticket", "movidesk_update_ticket_relation", "movidesk_manage_person", "knowledge_list_sources",
        "knowledge_get_record", "knowledge_search", "knowledge_import_movidesk_ticket", "work_process_get", "work_process_list", "work_process_get_proposal", "work_process_list_proposals", "work_process_search", "work_process_submit_proposal", "record_feedback", "iris_health_check",
      ], "catalog order is a stable public contract");
      const repeatedListing = await dispatch(new Request(`${RESOURCE_ORIGIN}/mcp/%E2%81%A0`, {
        method: "POST",
        headers: { ...headers, "mcp-method": "tools/list" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/list", params: { _meta: meta } }),
      }));
      assert.equal(repeatedListing.headers.get("cache-control"), "private, no-store");
      assert.equal(repeatedListing.headers.get("pragma"), "no-cache");
      const repeatedCatalog = await repeatedListing.json() as typeof listed;
      assert.deepEqual(repeatedCatalog.result?.tools?.map(({ name }) => name), catalogOrder, "catalog order remains stable across requests");
      for (const tool of listed.result?.tools ?? []) {
        assert.deepEqual(tool.securitySchemes, [{ type: "oauth2", scopes: expectedScopes[tool.name] }], tool.name);
        assert.equal(typeof tool.description, "string", `${tool.name} publishes a description`);
        assert.ok(String(tool.description).trim().length > 0, `${tool.name} description is non-empty`);
        assert.equal(tool.inputSchema?.type, "object", `${tool.name} publishes an object input schema`);
        assert.ok(tool.inputSchema?.properties && typeof tool.inputSchema.properties === "object", `${tool.name} publishes input properties`);
        if (tool.outputSchema !== undefined) {
          assert.equal((tool.outputSchema as { type?: unknown }).type, "object", `${tool.name} output schema is an object`);
        }
        if (tool.annotations) {
          for (const key of ["readOnlyHint", "destructiveHint", "openWorldHint"]) {
            if (key in tool.annotations) assert.equal(typeof tool.annotations[key], "boolean", `${tool.name} ${key} is boolean`);
          }
        }
      }
      assert.ok(listed.result?.tools?.some((tool) => tool.outputSchema !== undefined), "tools with declared output schemas preserve them on the modern wire");
      assert.ok(listed.result?.tools?.every((tool) => tool.name !== "mcp_v2_elicitation_probe"));

      const legacyClient = await connectClient(dispatch, tokenBody.access_token!);
      let legacyTools: Array<Record<string, unknown> & { name: string }>;
      try {
        await legacyClient.client.listTools();
        legacyTools = legacyClient.wireTools() as Array<Record<string, unknown> & { name: string }>;
        assert.equal(legacyClient.listResponseHeaders()?.get("cache-control"), "private, no-store");
        assert.equal(legacyClient.listResponseHeaders()?.get("pragma"), "no-cache");
      } finally {
        await legacyClient.close();
      }
      const legacyOrder = catalogOrder?.filter(name => name !== "movidesk_create_ticket" && name !== "movidesk_update_ticket" && name !== "movidesk_update_ticket_relation" && name !== "movidesk_manage_person");
      assert.equal(legacyTools.length, legacyOrder?.length);
      assert.deepEqual(legacyTools.map(({ name }) => name), legacyOrder, "legacy catalog preserves the deterministic order without tools requiring modern confirmation");
      const publicToolMetadata = (tool: Record<string, unknown>) => Object.fromEntries(
        ["name", "title", "description", "inputSchema", "outputSchema", "annotations", "_meta", "securitySchemes"]
          .filter((key) => key in tool)
          .map((key) => [key, tool[key]]),
      );
      for (const modernTool of listed.result?.tools ?? []) {
        if (modernTool.name === "movidesk_create_ticket" || modernTool.name === "movidesk_update_ticket" || modernTool.name === "movidesk_update_ticket_relation" || modernTool.name === "movidesk_manage_person") {
          assert.deepEqual(modernTool.annotations, { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true });
          continue;
        }
        const legacyTool = legacyTools.find(({ name }) => name === modernTool.name);
        assert.ok(legacyTool, `${modernTool.name} is present in the legacy catalog`);
        assert.deepEqual(publicToolMetadata(modernTool), publicToolMetadata(legacyTool), `${modernTool.name} metadata matches across transports`);
      }

      const concurrentListRequest = (accessToken: string, id: number) => new Request(`${RESOURCE_ORIGIN}/mcp/%E2%81%A0`, {
        method: "POST",
        headers: { ...headers, Authorization: `Bearer ${accessToken}`, "mcp-method": "tools/list" },
        body: JSON.stringify({ jsonrpc: "2.0", id, method: "tools/list", params: { _meta: meta } }),
      });
      const [fullScopeListResponse, readonlyListResponse] = await Promise.all([
        dispatch(concurrentListRequest(tokenBody.access_token!, 5)),
        dispatch(concurrentListRequest(secondAccessToken, 6)),
      ]);
      assert.equal(fullScopeListResponse.status, 200, await fullScopeListResponse.clone().text());
      assert.equal(fullScopeListResponse.headers.get("cache-control"), "private, no-store");
      assert.equal(fullScopeListResponse.headers.get("pragma"), "no-cache");
      const fullScopeCatalog = await fullScopeListResponse.json() as typeof listed;
      assert.deepEqual(fullScopeCatalog.result?.tools?.map(({ name }) => name), catalogOrder);
      assert.equal(readonlyListResponse.status, 200, await readonlyListResponse.clone().text());
      assert.equal(readonlyListResponse.headers.get("cache-control"), "private, no-store");
      assert.equal(readonlyListResponse.headers.get("pragma"), "no-cache");
      const readonlyCatalog = await readonlyListResponse.json() as typeof listed;
      assert.deepEqual(readonlyCatalog.result?.tools?.map(publicToolMetadata), fullScopeCatalog.result?.tools?.map(publicToolMetadata),
        "all published catalog metadata is identical across authorized identities with different grants");

      const outboundBeforeReadonlyDenial = outboundAttempts.length;
      const readonlySession = await connectClient(dispatch, secondAccessToken);
      try {
        const deniedMovideskCall = await readonlySession.client.callTool({
          name: "movidesk_search_tickets",
          arguments: { top: 1 },
        });
        assert.equal(deniedMovideskCall.isError, true);
        assert.match(JSON.stringify(deniedMovideskCall._meta?.["mcp/www_authenticate"]), /insufficient_scope/);
        assert.match(JSON.stringify(deniedMovideskCall._meta?.["mcp/www_authenticate"]), new RegExp(MOVIDESK_READ_SCOPE));
      } finally {
        await readonlySession.close();
      }
      assert.equal(outboundAttempts.length, outboundBeforeReadonlyDenial,
        "a catalog request from another identity cannot grant source access or trigger an outbound request");
    });

    await t.test("Worker serves complete Protected Resource Metadata with the canonical resource", async () => {
      const resourceResponse = await dispatch(new Request(`${RESOURCE_ORIGIN}/.well-known/oauth-protected-resource`));
      assert.equal(resourceResponse.status, 200, await resourceResponse.clone().text());
      const resourceMetadata = await resourceResponse.json() as Record<string, unknown>;
      assert.deepEqual(resourceMetadata, {
        resource: RESOURCE,
        authorization_servers: [RESOURCE_ORIGIN],
        scopes_supported: [MOVIDESK_READ_SCOPE, "movidesk:write", KNOWLEDGE_READ_SCOPE, KNOWLEDGE_WRITE_SCOPE, "feedback:write"],
        bearer_methods_supported: ["header"],
      });
    });

    await t.test("unauthenticated modern discovery succeeds and path-scoped metadata resolves to the canonical resource", async () => {
      const response = await dispatch(new Request(`${RESOURCE_ORIGIN}/mcp/%E2%81%A0`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "mcp-protocol-version": "2026-07-28", "mcp-method": "server/discover" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "server/discover", params: { _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientInfo": { name: "synthetic-chatgpt", version: "1.0.0" },
          "io.modelcontextprotocol/clientCapabilities": {},
        } } }),
      }));
      assert.equal(response.status, 200, await response.clone().text());
      const discoveryBody = await response.json() as { result?: { supportedVersions?: string[] } };
      assert.ok(discoveryBody.result?.supportedVersions?.includes("2026-07-28"));

      const metadata = await dispatch(new Request(`${RESOURCE_ORIGIN}/.well-known/oauth-protected-resource/mcp/%E2%81%A0`));
      assert.equal(metadata.status, 200);
      const body = await metadata.json() as { resource?: string };
      assert.equal(body.resource, RESOURCE);
    });

    const readOnlyAuthorizationUrl = new URL(authorizationUrl);
    readOnlyAuthorizationUrl.searchParams.set("state", "synthetic-read-only-state");
    readOnlyAuthorizationUrl.searchParams.set("scope", KNOWLEDGE_READ_SCOPE);
    const readOnlyConsentPage = await dispatch(new Request(readOnlyAuthorizationUrl));
    assert.equal(readOnlyConsentPage.status, 200);
    const readOnlyHtml = await readOnlyConsentPage.text();
    const readOnlyGrantedScope = readOnlyHtml.match(/name="scope" value="([^"]+)"/)?.[1];
    assert.equal(readOnlyGrantedScope, KNOWLEDGE_READ_SCOPE);
    const readOnlyConsentResponse = await dispatch(new Request(`${RESOURCE_ORIGIN}/oauth/authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: MCP_CLIENT_ID,
        redirect_uri: REDIRECT_URI,
        state: "synthetic-read-only-state",
        scope: readOnlyGrantedScope ?? "",
        code_challenge: challenge,
        code_challenge_method: "S256",
        resource: RESOURCE,
        terms_accepted: "accepted",
      }).toString(),
    }));
    assert.equal(readOnlyConsentResponse.status, 302);
    const readOnlyCode = new URL(readOnlyConsentResponse.headers.get("location") ?? "").searchParams.get("code");
    assert.ok(readOnlyCode);
    const readOnlyTokenResponse = await dispatch(new Request(`${RESOURCE_ORIGIN}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: MCP_CLIENT_ID,
        code: readOnlyCode,
        redirect_uri: REDIRECT_URI,
        code_verifier: verifier,
        resource: RESOURCE,
      }).toString(),
    }));
    assert.equal(readOnlyTokenResponse.status, 200);
    const readOnlyTokenBody = await readOnlyTokenResponse.json() as { access_token?: string; scope?: string };
    assert.equal(readOnlyTokenBody.scope, KNOWLEDGE_READ_SCOPE);
    assert.ok(readOnlyTokenBody.access_token);

    const writeOnlyAuthorizationUrl = new URL(authorizationUrl);
    writeOnlyAuthorizationUrl.searchParams.set("state", "synthetic-write-only-state");
    writeOnlyAuthorizationUrl.searchParams.set("scope", KNOWLEDGE_WRITE_SCOPE);
    const writeOnlyConsentPage = await dispatch(new Request(writeOnlyAuthorizationUrl));
    assert.equal(writeOnlyConsentPage.status, 200);
    const writeOnlyHtml = await writeOnlyConsentPage.text();
    const writeOnlyGrantedScope = writeOnlyHtml.match(/name="scope" value="([^"]+)"/)?.[1];
    assert.equal(writeOnlyGrantedScope, KNOWLEDGE_WRITE_SCOPE);
    const writeOnlyConsentResponse = await dispatch(new Request(`${RESOURCE_ORIGIN}/oauth/authorize`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: MCP_CLIENT_ID,
        redirect_uri: REDIRECT_URI,
        state: "synthetic-write-only-state",
        scope: writeOnlyGrantedScope ?? "",
        code_challenge: challenge,
        code_challenge_method: "S256",
        resource: RESOURCE,
        terms_accepted: "accepted",
      }).toString(),
    }));
    assert.equal(writeOnlyConsentResponse.status, 302);
    const writeOnlyCode = new URL(writeOnlyConsentResponse.headers.get("location") ?? "").searchParams.get("code");
    assert.ok(writeOnlyCode);
    const writeOnlyTokenResponse = await dispatch(new Request(`${RESOURCE_ORIGIN}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: MCP_CLIENT_ID,
        code: writeOnlyCode,
        redirect_uri: REDIRECT_URI,
        code_verifier: verifier,
        resource: RESOURCE,
      }).toString(),
    }));
    assert.equal(writeOnlyTokenResponse.status, 200);
    const writeOnlyTokenBody = await writeOnlyTokenResponse.json() as { access_token?: string; scope?: string };
    assert.equal(writeOnlyTokenBody.scope, KNOWLEDGE_WRITE_SCOPE);
    assert.ok(writeOnlyTokenBody.access_token);

    await t.test("modern tools/call preserves insufficient-scope enforcement without writing", async () => {
      const requestsBefore = allowedRpcRequests.length;
      const response = await dispatch(new Request(`${RESOURCE_ORIGIN}/mcp/%E2%81%A0`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${readOnlyTokenBody.access_token}`,
          "Content-Type": "application/json",
          "mcp-protocol-version": "2026-07-28",
          "mcp-method": "tools/call",
          "mcp-name": "work_process_submit_proposal",
        },
        body: JSON.stringify({
          jsonrpc: "2.0", id: 3, method: "tools/call",
          params: {
            name: "work_process_submit_proposal",
            arguments: {
              proposed_process_title: "Processo sintético",
              proposed_process_summary: "Registrar a regra ensinada no cenário de teste.",
              change_summary: "Validar negação de scope no protocolo moderno.",
              idempotency_key: "66666666-6666-4666-8666-666666666666",
              changes: [{ operation: "add_item", item_kind: "step", content: "Etapa sintética.", classification: "shareable" }],
            },
            _meta: {
              "io.modelcontextprotocol/protocolVersion": "2026-07-28",
              "io.modelcontextprotocol/clientInfo": { name: "synthetic-chatgpt", version: "1.0.0" },
              "io.modelcontextprotocol/clientCapabilities": {},
            },
          },
        }),
      }));
      assert.equal(response.status, 200, await response.clone().text());
      const result = await response.json() as { result?: { isError?: boolean; _meta?: Record<string, unknown>; content?: Array<{ text?: string }> } };
      assert.equal(result.result?.isError, true);
      assert.match(JSON.stringify(result.result?._meta), /insufficient_scope/);
      assert.match(JSON.stringify(result.result?._meta), /knowledge:write/);
      assert.equal(allowedRpcRequests.length, requestsBefore);
      assert.deepEqual(blockedFetchAttempts, []);
    });

    await t.test("unauthenticated MCP discovery succeeds and tool calls return an OAuth challenge", async () => {
      const session = await connectClient(dispatch);
      try {
        const listed = await session.client.listTools();
        assert.ok(listed.tools.find((tool) => tool.name === "movidesk_search_tickets"));
        const wireTool = session.wireTools().find((tool) => tool.name === "movidesk_search_tickets");
        assert.deepEqual(wireTool?.securitySchemes, [{ type: "oauth2", scopes: [MOVIDESK_READ_SCOPE] }]);

        const result = await session.client.callTool({ name: "movidesk_search_tickets", arguments: { top: 1 } });
        assert.equal(result.isError, true);
        assert.match(JSON.stringify(result._meta?.["mcp/www_authenticate"]), /invalid_token/);
        assert.match(JSON.stringify(result._meta?.["mcp/www_authenticate"]), /resource_metadata=/);
      } finally { await session.close(); }
      assert.deepEqual(outboundAttempts, []);
    });

    await t.test("tools/list advertises minimum scopes for process search and proposal submission", async () => {
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const listed = await session.client.listTools();
        assert.ok(listed.tools.find((tool) => tool.name === "work_process_search"));
        const wireSearch = session.wireTools().find((tool) => tool.name === "work_process_search");
        assert.deepEqual(wireSearch?.securitySchemes, [{ type: "oauth2", scopes: [KNOWLEDGE_READ_SCOPE] }]);
        const wireMovideskSearch = session.wireTools().find((tool) => tool.name === "movidesk_search_ticket_content");
        assert.deepEqual(wireMovideskSearch?.securitySchemes, [{ type: "oauth2", scopes: [MOVIDESK_READ_SCOPE] }]);
        const wireSubmit = session.wireTools().find((tool) => tool.name === "work_process_submit_proposal");
        assert.deepEqual(wireSubmit?.securitySchemes, [{ type: "oauth2", scopes: [KNOWLEDGE_WRITE_SCOPE] }]);
        assert.match(wireSubmit?.description ?? "", /proposed_process_summary/);
        assert.match(wireSubmit?.description ?? "", /proposed_process_summary genéricos e visíveis à equipe/);
        assert.match(wireSubmit?.description ?? "", /detalhe específico de cliente/);
        assert.match(wireSubmit?.description ?? "", /sem inventar regras/);
        assert.match(wireSubmit?.inputSchema.properties?.proposed_process_summary?.description ?? "", /Obrigatório ao criar processo novo/);
      } finally { await session.close(); }
    });

    await t.test("valid search fails closed without Supabase configuration and makes no outbound request", async () => {
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const result = await session.client.callTool({ name: "work_process_search", arguments: { query: "synthetic process query" } });
        assert.equal(result.isError, true);
        assert.match(JSON.stringify(result.content), /indisponível ou não configurada/);
      } finally { await session.close(); }
      assert.deepEqual(outboundAttempts, []);
      assert.deepEqual(blockedFetchAttempts, []);
    });

    await t.test("authorized search maps the general RPC row and preserves its provenance", async () => {
      process.env.SUPABASE_URL = TEST_SUPABASE_URL;
      process.env.SUPABASE_SECRET_KEY = TEST_SUPABASE_KEY;
      try {
        const session = await connectClient(dispatch, tokenBody.access_token!);
        try {
          const result = await session.client.callTool({
            name: "work_process_search",
            arguments: { query: "procedimento de calibração compartilhado" },
          });
          assert.equal(result.isError, undefined, JSON.stringify(result));
          assert.deepEqual(result.structuredContent, {
            results: [{
              processId: "11111111-1111-4111-8111-111111111111",
              processTitle: "Calibração",
              processSummary: "Resumo do procedimento de calibração.",
              matchedIn: ["content"],
              itemId: "22222222-2222-4222-8222-222222222222",
              itemKind: "procedure",
              revisionNumber: 3,
              content: "Registre o desvio medido antes de iniciar o ciclo de calibração.",
              classification: "shareable",
              clientSpecific: false,
              approvedAt: "2026-12-10T15:30:00.000Z",
            }],
            returned: 1,
            hasMore: false,
            nextCursor: null,
            complete: true,
            truncated: false,
          });
        } finally { await session.close(); }
      } finally {
        delete process.env.SUPABASE_URL;
        delete process.env.SUPABASE_SECRET_KEY;
      }
      assert.deepEqual(allowedRpcRequests, [{
        url: `${TEST_SUPABASE_URL}${SEARCH_RPC_PATH}`,
        method: "POST",
        payload: { p_query: "procedimento de calibração compartilhado", p_client_scope_key: null, p_limit: 9, p_offset: 0, p_search_metadata: true },
      }]);
      assert.deepEqual(outboundAttempts, [`POST ${TEST_SUPABASE_URL}${SEARCH_RPC_PATH}`]);
      assert.deepEqual(blockedFetchAttempts, []);
    });

    await t.test("modern resources expose only approved general process knowledge and enforce knowledge:read", async () => {
      process.env.SUPABASE_URL = TEST_SUPABASE_URL;
      process.env.SUPABASE_SECRET_KEY = TEST_SUPABASE_KEY;
      const meta = {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientInfo": { name: "synthetic-chatgpt", version: "1.0.0" },
        "io.modelcontextprotocol/clientCapabilities": {},
      };
      const request = (method: string, id: number, params: Record<string, unknown>, name?: string, accessToken = tokenBody.access_token!) => dispatch(new Request(`${RESOURCE_ORIGIN}/mcp/%E2%81%A0`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "mcp-protocol-version": "2026-07-28",
          "mcp-method": method,
          ...(name ? { "mcp-name": name } : {}),
        },
        body: JSON.stringify({ jsonrpc: "2.0", id, method, params: { ...params, _meta: meta } }),
      }));

      try {
        const templatesResponse = await request("resources/templates/list", 90, {});
        assert.equal(templatesResponse.status, 200, await templatesResponse.clone().text());
        const templates = await templatesResponse.json() as { result?: { resourceTemplates?: Array<{ name?: string; uriTemplate?: string }> } };
        assert.ok(templates.result?.resourceTemplates?.some(({ name, uriTemplate }) => name === "approved-work-process-search" && uriTemplate === "iris://work-processes/search/{query}"));

        const resourceUri = "iris://work-processes/search/procedimento%20de%20calibra%C3%A7%C3%A3o%20compartilhado";
        const deniedSubscription = await request("subscriptions/listen", 90, { notifications: { resourceSubscriptions: [resourceUri] } }, undefined, writeOnlyTokenBody.access_token!);
        const deniedSubscriptionPayload = await deniedSubscription.json() as { error?: { message?: string } };
        assert.equal(deniedSubscription.status, 403);
        assert.match(deniedSubscription.headers.get("www-authenticate") ?? "", /knowledge:read/);
        assert.match(deniedSubscriptionPayload.error?.message ?? "", /not authorized/i);

        const readResponse = await request("resources/read", 91, { uri: resourceUri }, resourceUri);
        assert.equal(readResponse.status, 200, await readResponse.clone().text());
        const read = await readResponse.json() as { result?: { contents?: Array<{ uri?: string; mimeType?: string; text?: string }> } };
        const content = read.result?.contents?.[0];
        assert.equal(content?.uri, resourceUri, JSON.stringify({ read, rpc: allowedRpcRequests.at(-1) }));
        assert.equal(content?.mimeType, "application/json");
        assert.deepEqual(JSON.parse(content?.text ?? "{}"), {
          results: [{
            processId: "11111111-1111-4111-8111-111111111111",
            itemId: "22222222-2222-4222-8222-222222222222",
            itemKind: "procedure",
            revisionNumber: 3,
            content: "Registre o desvio medido antes de iniciar o ciclo de calibração.",
            classification: "shareable",
            clientSpecific: false,
            approvedAt: "2026-12-10T15:30:00.000Z",
          }],
          returned: 1,
          hasMore: false,
        });

        const subscription = await request("subscriptions/listen", 93, { notifications: { resourceSubscriptions: [resourceUri] } });
        assert.equal(subscription.status, 200);
        assert.match(subscription.headers.get("content-type") ?? "", /text\/event-stream/i);
        const subscriptionReader = subscription.body?.getReader();
        assert.ok(subscriptionReader, "successful subscriptions/listen should keep its response stream open");
        const decoder = new TextDecoder();
        const readFrame = async (timeoutMs: number) => {
          let timeout: ReturnType<typeof setTimeout> | undefined;
          try {
            return await Promise.race([
              subscriptionReader.read(),
              new Promise<never>((_resolve, reject) => { timeout = setTimeout(() => reject(new Error("Timed out waiting for MCP subscription event.")), timeoutMs); }),
            ]);
          } finally { if (timeout) clearTimeout(timeout); }
        };
        try {
          const acknowledgment = await readFrame(1_000);
          const acknowledgmentText = decoder.decode(acknowledgment.value);
          assert.match(acknowledgmentText, /notifications\/subscriptions\/acknowledged/);
          assert.match(acknowledgmentText, new RegExp(resourceUri.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
          workProcessRevision = 4;
          const changedRead = await request("resources/read", 94, { uri: resourceUri }, resourceUri);
          assert.equal(changedRead.status, 200, await changedRead.clone().text());
          const notification = await readFrame(3_000);
          const notificationText = decoder.decode(notification.value);
          assert.match(notificationText, /notifications\/resources\/updated/);
          assert.match(notificationText, new RegExp(resourceUri.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
        } finally {
          workProcessRevision = 3;
          await subscriptionReader.cancel().catch(() => undefined);
        }

        const requestsBeforeDeniedRead = allowedRpcRequests.length;
        const deniedRead = await request("resources/read", 92, { uri: resourceUri }, resourceUri, writeOnlyTokenBody.access_token!);
        const deniedPayload = await deniedRead.json() as { error?: { data?: unknown; message?: string } };
        assert.match(JSON.stringify(deniedPayload), /insufficient_scope/);
        assert.match(deniedRead.headers.get("www-authenticate") ?? "", /knowledge:read/);
        assert.equal(allowedRpcRequests.length, requestsBeforeDeniedRead, "scope denial must happen before querying Supabase");
      } finally {
        delete process.env.SUPABASE_URL;
        delete process.env.SUPABASE_SECRET_KEY;
      }
      assert.deepEqual(allowedRpcRequests.at(-1), {
        url: `${TEST_SUPABASE_URL}${SEARCH_RPC_PATH}`,
        method: "POST",
        payload: { p_query: "procedimento de calibração compartilhado", p_client_scope_key: null, p_limit: 9, p_offset: 0, p_search_metadata: false },
      });
      assert.deepEqual(blockedFetchAttempts, []);
    });

    await t.test("modern process search asks one material question after a successful empty search and refines without saving knowledge", async () => {
      process.env.SUPABASE_URL = TEST_SUPABASE_URL;
      process.env.SUPABASE_SECRET_KEY = TEST_SUPABASE_KEY;
      const meta = {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientInfo": { name: "synthetic-chatgpt", version: "1.0.0" },
        "io.modelcontextprotocol/clientCapabilities": { elicitation: { form: {} } },
      };
      const call = (id: number, params: Record<string, unknown>, supportsFormElicitation = true) => dispatch(new Request(`${RESOURCE_ORIGIN}/mcp/%E2%81%A0`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenBody.access_token}`,
          "Content-Type": "application/json",
          "mcp-protocol-version": "2026-07-28",
          "mcp-method": "tools/call",
          "mcp-name": "work_process_search",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id, method: "tools/call", params: {
          ...params,
          _meta: { ...meta, "io.modelcontextprotocol/clientCapabilities": supportsFormElicitation ? meta["io.modelcontextprotocol/clientCapabilities"] : {} },
        } }),
      }));
      try {
        const before = allowedRpcRequests.length;
        const first = await call(93, { name: "work_process_search", arguments: { query: "rotina sem resultado" } });
        assert.equal(first.status, 200, await first.clone().text());
        const pending = await first.json() as { result?: { resultType?: string; inputRequests?: Record<string, { method?: string; params?: { message?: string; requestedSchema?: unknown } }> } };
        assert.equal(pending.result?.resultType, "input_required", JSON.stringify(pending));
        const clarification = pending.result?.inputRequests?.work_process_missing_detail;
        assert.equal(clarification?.method, "elicitation/create");
        assert.match(clarification?.params?.message ?? "", /etapa, sintoma ou resultado específico/);
        assert.deepEqual(allowedRpcRequests.slice(before).map(({ payload }) => (payload as { p_query: string }).p_query), ["rotina sem resultado"]);

        const refined = await call(94, {
          name: "work_process_search",
          arguments: { query: "rotina sem resultado" },
          inputResponses: { work_process_missing_detail: { action: "accept", content: { detail: "sensor" } } },
        });
        const result = await refined.json() as { result?: { structuredContent?: { results?: unknown[] }; content?: Array<{ text?: string }> } };
        assert.equal(refined.status, 200, JSON.stringify(result));
        assert.deepEqual(allowedRpcRequests.slice(before).map(({ payload }) => (payload as { p_query: string }).p_query), [
          "rotina sem resultado", "rotina sem resultado sensor",
        ]);
        assert.match(JSON.stringify(result), /Nenhum processo aprovado/);
        assert.equal(allowedRpcRequests.some(({ url }) => url.endsWith(SUBMIT_RPC_PATH)), false, "elicitation must never create or approve knowledge");

        const fallback = await call(95, { name: "work_process_search", arguments: { query: "rotina sem resultado" } }, false);
        const fallbackResult = await fallback.json() as { result?: { resultType?: string; structuredContent?: { results?: unknown[] }; content?: Array<{ text?: string }> } };
        assert.equal(fallback.status, 200);
        assert.equal(fallbackResult.result?.resultType, "complete");
        assert.match(JSON.stringify(fallbackResult), /pergunte esse contexto ao analista/);
        const cancelled = await call(96, {
          name: "work_process_search",
          arguments: { query: "rotina sem resultado" },
          inputResponses: { work_process_missing_detail: { action: "cancel" } },
        });
        const cancelledResult = await cancelled.json() as { result?: { resultType?: string; content?: Array<{ text?: string }> } };
        assert.equal(cancelledResult.result?.resultType, "complete");
        assert.match(JSON.stringify(cancelledResult), /recusada ou cancelada/);
        assert.equal(allowedRpcRequests.some(({ url }) => url.endsWith(SUBMIT_RPC_PATH)), false, "declining clarification must never save knowledge");
        assert.deepEqual(allowedRpcRequests.slice(before).map(({ payload }) => (payload as { p_query: string }).p_query), [
          "rotina sem resultado", "rotina sem resultado sensor", "rotina sem resultado", "rotina sem resultado",
        ]);
      } finally {
        delete process.env.SUPABASE_URL;
        delete process.env.SUPABASE_SECRET_KEY;
      }
    });

    await t.test("modern prompts provide a reusable evidence-first investigation flow without reading source data", async () => {
      const meta = {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientInfo": { name: "synthetic-chatgpt", version: "1.0.0" },
        "io.modelcontextprotocol/clientCapabilities": {},
      };
      const promptRequest = (method: string, id: number, params: Record<string, unknown>, name?: string) => dispatch(new Request(`${RESOURCE_ORIGIN}/mcp/%E2%81%A0`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenBody.access_token}`,
          "Content-Type": "application/json",
          "mcp-protocol-version": "2026-07-28",
          "mcp-method": method,
          ...(name ? { "mcp-name": name } : {}),
        },
        body: JSON.stringify({ jsonrpc: "2.0", id, method, params: { ...params, _meta: meta } }),
      }));
      const requestsBefore = allowedRpcRequests.length;
      const listedResponse = await promptRequest("prompts/list", 93, {});
      assert.equal(listedResponse.status, 200, await listedResponse.clone().text());
      const listed = await listedResponse.json() as { result?: { prompts?: Array<{ name?: string; title?: string; arguments?: Array<{ name?: string }> }> } };
      assert.ok(listed.result?.prompts?.some((prompt) => prompt.name === "evidence-first-process-diagnosis" && prompt.arguments?.some((argument) => argument.name === "question") && prompt.arguments?.some((argument) => argument.name === "area")));

      const promptName = "evidence-first-process-diagnosis";
      const completionResponse = await promptRequest("completion/complete", 94, {
        ref: { type: "ref/prompt", name: promptName },
        argument: { name: "area", value: "proc" },
      });
      assert.equal(completionResponse.status, 200, await completionResponse.clone().text());
      const completion = await completionResponse.json() as { result?: { completion?: { values?: string[]; hasMore?: boolean } } };
      assert.ok(completion.result?.completion?.values?.includes("processo administrativo"));
      assert.equal(completion.result?.completion?.hasMore, false);

      const getResponse = await promptRequest("prompts/get", 95, { name: promptName, arguments: { area: "processo administrativo", question: "Como investigar uma falha intermitente?" } }, promptName);
      assert.equal(getResponse.status, 200, await getResponse.clone().text());
      const got = await getResponse.json() as { result?: { messages?: Array<{ content?: { text?: string } }> } };
      const promptText = got.result?.messages?.[0]?.content?.text ?? "";
      assert.match(promptText, /Como investigar uma falha intermitente/);
      assert.match(promptText, /Cite os registros usados/);
      assert.match(promptText, /hipótese em processo aprovado/);
      assert.equal(allowedRpcRequests.length, requestsBefore, "listing or rendering a prompt must not query knowledge stores");
      assert.deepEqual(blockedFetchAttempts, []);
    });

    await t.test("read-only OAuth grant cannot call tools requiring write scopes and does not touch stores", async () => {
      const outboundBefore = [...outboundAttempts];
      const rpcRequestsBefore = [...allowedRpcRequests];
      const session = await connectClient(dispatch, readOnlyTokenBody.access_token!);
      try {
        const result = await session.client.callTool({
          name: "work_process_submit_proposal",
          arguments: {
            proposed_process_title: "Procedimento de calibração",
            proposed_process_summary: "Registrar o desvio medido antes do ciclo de calibração.",
            change_summary: "Registrar etapa de medição antes do ciclo.",
            idempotency_key: "55555555-5555-4555-8555-555555555555",
            changes: [{ operation: "add_item", item_kind: "step", content: "Etapa de teste.", classification: "shareable" }],
          },
        });
        assert.equal(result.isError, true);
        assert.match(JSON.stringify(result._meta?.["mcp/www_authenticate"]), /insufficient_scope/);
        assert.match(JSON.stringify(result._meta?.["mcp/www_authenticate"]), /knowledge:write/);

        const importResult = await session.client.callTool({
          name: "knowledge_import_movidesk_ticket",
          arguments: { ticket_id: "20260702000000016" },
        });
        assert.equal(importResult.isError, true);
        assert.match(JSON.stringify(importResult._meta?.["mcp/www_authenticate"]), /insufficient_scope/);
        assert.match(JSON.stringify(importResult._meta?.["mcp/www_authenticate"]), /movidesk:read/);
        assert.match(JSON.stringify(importResult._meta?.["mcp/www_authenticate"]), /knowledge:write/);

        const feedbackResult = await session.client.callTool({
          name: "record_feedback",
          arguments: {
            idempotency_key: "66666666-6666-4666-8666-666666666666",
            event_type: "feedback",
            category: "answer_quality",
            signal_source: "explicit_user",
            feedback_polarity: "negative",
            friction_level: 1,
            context: { goal_summary: "objetivo sintético", observed_outcome: "resultado sintético", identified_gap: "lacuna sintética", evidence_refs: [] },
          },
        });
        assert.equal(feedbackResult.isError, true);
        assert.match(JSON.stringify(feedbackResult._meta?.["mcp/www_authenticate"]), /insufficient_scope/);
        assert.match(JSON.stringify(feedbackResult._meta?.["mcp/www_authenticate"]), /feedback:write/);
      } finally { await session.close(); }
      assert.deepEqual(outboundAttempts, outboundBefore);
      assert.deepEqual(allowedRpcRequests, rpcRequestsBefore);
    });

    await t.test("write-only OAuth grant cannot read knowledge or submit a mixed-scope import", async () => {
      const outboundBefore = [...outboundAttempts];
      const rpcRequestsBefore = [...allowedRpcRequests];
      const session = await connectClient(dispatch, writeOnlyTokenBody.access_token!);
      try {
        for (const [name, arguments_, missingScope] of [
          ["knowledge_list_sources", {}, KNOWLEDGE_READ_SCOPE],
          ["knowledge_search", { query: "procedimento de calibração" }, KNOWLEDGE_READ_SCOPE],
          ["work_process_search", { query: "procedimento de calibração" }, KNOWLEDGE_READ_SCOPE],
          ["knowledge_import_movidesk_ticket", { ticket_id: "6246" }, MOVIDESK_READ_SCOPE],
        ] as const) {
          const result = await session.client.callTool({ name, arguments: arguments_ });
          assert.equal(result.isError, true, `${name} must reject a token without every required read scope`);
          assert.match(JSON.stringify(result._meta?.["mcp/www_authenticate"]), /insufficient_scope/);
          assert.match(JSON.stringify(result._meta?.["mcp/www_authenticate"]), new RegExp(missingScope));
        }
      } finally { await session.close(); }
      assert.deepEqual(outboundAttempts, outboundBefore);
      assert.deepEqual(allowedRpcRequests, rpcRequestsBefore);
      assert.deepEqual(blockedFetchAttempts, []);
    });

    await t.test("OAuth-authorized analyst submits a pending proposal with server-derived authorship", async () => {
      process.env.SUPABASE_URL = TEST_SUPABASE_URL;
      process.env.SUPABASE_SECRET_KEY = TEST_SUPABASE_KEY;
      try {
        const session = await connectClient(dispatch, tokenBody.access_token!);
        try {
          const result = await session.client.callTool({
            name: "work_process_submit_proposal",
            arguments: {
              proposed_process_title: "Procedimento de calibração",
              proposed_process_summary: "Registrar o desvio medido antes do ciclo de calibração.",
              change_summary: "Registrar etapa de medição antes do ciclo.",
              idempotency_key: "44444444-4444-4444-8444-444444444444",
              changes: [{ operation: "add_item", item_kind: "step", content: "Registre o desvio medido antes de iniciar o ciclo de calibração.", classification: "shareable" }],
            },
          });
          assert.equal(result.isError, undefined, JSON.stringify(result));
          assert.deepEqual(result.structuredContent, { submitted: true, proposal_id: PROPOSAL_ID, status: "pending" });
          assert.match(JSON.stringify(result.content), /aguarda decisão humana/);
          assert.deepEqual(allowedRpcRequests.find(({ url }) => url.endsWith(SUBMIT_RPC_PATH))?.payload, {
            p_proposal: {
              proposed_process_title: "Procedimento de calibração",
              proposed_process_summary: "Registrar o desvio medido antes do ciclo de calibração.",
              change_summary: "Registrar etapa de medição antes do ciclo.",
              idempotency_key: "44444444-4444-4444-8444-444444444444",
              changes: [{ operation: "add_item", item_kind: "step", content: "Registre o desvio medido antes de iniciar o ciclo de calibração.", classification: "shareable", client_scope_key: null }],
            },
            p_actor_user_id: ANALYST_ID,
            p_actor_email: ANALYST_EMAIL,
          });
        } finally { await session.close(); }
      } finally {
        delete process.env.SUPABASE_URL;
        delete process.env.SUPABASE_SECRET_KEY;
      }
    });

    await t.test("invalid token yields invalid_token challenge metadata before outbound access", async () => {
      const session = await connectClient(dispatch, `${tokenBody.access_token}invalid`);
      try {
        const result = await session.client.callTool({ name: "work_process_search", arguments: { query: "synthetic process query" } });
        assert.equal(result.isError, true);
        const challenges = result._meta?.["mcp/www_authenticate"];
        assert.ok(Array.isArray(challenges));
        assert.match(challenges[0], /error="invalid_token"/);
        assert.match(challenges[0], /resource_metadata=/);
      } finally { await session.close(); }
      assert.deepEqual(outboundAttempts, [
        `POST ${TEST_SUPABASE_URL}${SEARCH_RPC_PATH}`,
        `POST ${TEST_SUPABASE_URL}${SEARCH_RPC_PATH}`,
        `POST ${TEST_SUPABASE_URL}${SEARCH_RPC_PATH}`,
        `POST ${TEST_SUPABASE_URL}${SEARCH_RPC_PATH}`,
        `POST ${TEST_SUPABASE_URL}${SEARCH_RPC_PATH}`,
        `POST ${TEST_SUPABASE_URL}${SEARCH_RPC_PATH}`,
        `POST ${TEST_SUPABASE_URL}${SEARCH_RPC_PATH}`,
        `POST ${TEST_SUPABASE_URL}${SUBMIT_RPC_PATH}`,
      ]);
      assert.deepEqual(blockedFetchAttempts, []);
    });

    await t.test("[senior developer] knowledge-only token cannot call Movidesk and makes no upstream request", async () => {
      const before = outboundAttempts.length;
      const session = await connectClient(dispatch, readOnlyTokenBody.access_token!);
      try {
        const movideskCalls = [
          ["movidesk_get_ticket", { ticket_id: "6246" }],
          ["movidesk_get_ticket_timeline", { ticket_id: "6246" }],
          ["movidesk_summarize_ticket", { ticket_id: "6246" }],
          ["movidesk_classify_ticket_issue", { ticket_id: "6246" }],
          ["movidesk_search_tickets", { keyword: "reconectar" }],
          ["movidesk_get_backlog", {}],
          ["movidesk_get_ticket_metrics", { metric: "pending" }],
          ["movidesk_list_open_tickets", { created_date: "2026-12-01" }],
          ["movidesk_search_ticket_content", { id: "6246", keyword: "reconectar" }],
          ["movidesk_find_similar_tickets", { keyword: "reconectar" }],
          ["movidesk_detect_recurrent_issues", { min_occurrences: 2 }],
          ["movidesk_search_people", {}],
          ["movidesk_list_services", {}],
          ["movidesk_list_statuses", {}], ["movidesk_list_urgencies", {}], ["movidesk_list_categories", {}],
        ] as const;
        for (const [name, arguments_] of movideskCalls) {
          const result = await session.client.callTool({ name, arguments: arguments_ });
          assert.equal(result.isError, true, `${name} must be denied without movidesk:read`);
          assert.match(JSON.stringify(result._meta?.["mcp/www_authenticate"]), /insufficient_scope/);
          assert.match(JSON.stringify(result._meta?.["mcp/www_authenticate"]), /movidesk:read/);
        }
      } finally { await session.close(); }
      assert.deepEqual(outboundAttempts.slice(before), []);
    });

    await t.test("[senior analyst] OAuth MCP search finds a symptom in a ticket interaction without writing", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      const before = outboundAttempts.length;
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const result = await session.client.callTool({
          name: "movidesk_search_ticket_content",
          arguments: { id: "6246", keyword: "reconectar", top: 10, skip: 0 },
        });
        assert.equal(result.isError, undefined, JSON.stringify(result));
        assert.deepEqual(result.structuredContent, {
          keyword: "reconectar",
          results: [{
            id: 6246,
            protocol: "SYNTHETIC-6246",
            subject: "Falha intermitente no equipamento",
            matchedIn: ["interactions"],
            matchedText: "Após reconectar o módulo, o desligamento não voltou a ocorrer.",
            matchedTextTruncated: false,
          }],
          total: 1,
          candidateCount: 1,
          candidateSkip: 0,
          candidatePageSize: 10,
          candidateTruncated: false,
          candidatePageIsolated: true,
          truncated: false,
        });
      } finally { await session.close(); }
      assert.deepEqual(outboundAttempts.slice(before), [
        "GET https://api.movidesk.com/public/v1/tickets?id=6246",
        "GET https://api.movidesk.com/public/v1/tickets?id=6246",
      ]);
      assert.deepEqual(blockedFetchAttempts, []);
    });

    await t.test("Tasks require client capability and keep result private to the owning OAuth principal", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      const syncResponse = await dispatch(new Request(`${RESOURCE_ORIGIN}/mcp`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenBody.access_token}`, "Content-Type": "application/json", "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/call", "mcp-name": "movidesk_detect_recurrent_issues" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 89, method: "tools/call", params: { name: "movidesk_detect_recurrent_issues", arguments: { min_occurrences: 2 }, _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientInfo": { name: "synthetic-chatgpt", version: "1.0.0" }, "io.modelcontextprotocol/clientCapabilities": {} } } }),
      }));
      const synchronous = await syncResponse.json() as { result?: { resultType?: string } };
      assert.equal(synchronous.result?.resultType, "complete", "clients without Tasks support preserve the synchronous call");
      const taskIdResponse = await dispatch(new Request(`${RESOURCE_ORIGIN}/mcp`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenBody.access_token}`, "Content-Type": "application/json", "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/call", "mcp-name": "movidesk_detect_recurrent_issues" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 90, method: "tools/call", params: { name: "movidesk_detect_recurrent_issues", arguments: { min_occurrences: 2 }, _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientInfo": { name: "synthetic-chatgpt", version: "1.0.0" }, "io.modelcontextprotocol/clientCapabilities": { extensions: { "io.modelcontextprotocol/tasks": {} } } } } }),
      }));
      const created = await taskIdResponse.json() as { result?: { resultType?: string; taskId?: string; status?: string } };
      assert.equal(created.result?.resultType, "task", JSON.stringify(created));
      assert.equal(created.result?.status, "working");
      assert.ok(created.result?.taskId);

      const getTask = async (token: string, taskId: string) => dispatch(new Request(`${RESOURCE_ORIGIN}/mcp`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "mcp-protocol-version": "2026-07-28", "mcp-method": "tasks/get", "mcp-name": taskId },
        body: JSON.stringify({ jsonrpc: "2.0", id: 91, method: "tasks/get", params: { taskId, _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientInfo": { name: "synthetic-chatgpt", version: "1.0.0" }, "io.modelcontextprotocol/clientCapabilities": { extensions: { "io.modelcontextprotocol/tasks": {} } } } } }),
      }));
      const completed = await getTask(tokenBody.access_token!, created.result!.taskId!);
      const completedBody = await completed.json() as { result?: { status?: string; result?: { isError?: boolean; structuredContent?: unknown } } };
      assert.equal(completedBody.result?.status, "completed", JSON.stringify(completedBody));
      assert.equal(completedBody.result?.result?.isError, false);

      const secondMovideskToken = "synthetic-movidesk-read-only-token";
      const secondMovideskTokenHash = createHash("sha256").update(secondMovideskToken).digest("hex");
      await database.prepare("INSERT INTO oauth_user_scopes (user_email, scope, enabled, updated_at) VALUES (?, ?, 1, ?)")
        .bind(secondAnalystEmail, MOVIDESK_READ_SCOPE, Date.now()).run();
      await database.prepare("INSERT INTO oauth_tokens (token_hash, client_id, user_id, user_email, scope, resource, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(secondMovideskTokenHash, MCP_CLIENT_ID, secondAnalystId, secondAnalystEmail, MOVIDESK_READ_SCOPE, RESOURCE, Date.now() + 3600000).run();
      const denied = await getTask(secondMovideskToken, created.result!.taskId!);
      const deniedBody = await denied.json() as { error?: { code?: number; message?: string } };
      assert.equal(deniedBody.error?.code, -32602);
      assert.match(deniedBody.error?.message ?? "", /não encontrada/);

      const resumedTaskId = "synthetic-resumable-task-1";
      const resumeRequest = JSON.stringify({ jsonrpc: "2.0", id: 92, method: "tools/call", params: { name: "movidesk_detect_recurrent_issues", arguments: { min_occurrences: 2 }, _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientInfo": { name: "synthetic-chatgpt", version: "1.0.0" }, "io.modelcontextprotocol/clientCapabilities": { extensions: { "io.modelcontextprotocol/tasks": {} } } } } });
      const resumeAt = Date.now();
      await database.prepare("INSERT INTO mcp_tasks (task_id, user_id, resource, status, created_at, updated_at, expires_at, lease_until, request_json) VALUES (?, ?, ?, 'working', ?, ?, ?, ?, ?)")
        .bind(resumedTaskId, ANALYST_ID, RESOURCE, resumeAt - 5_000, resumeAt - 5_000, resumeAt + 60_000, resumeAt - 1, resumeRequest).run();
      const resumePending = await getTask(tokenBody.access_token!, resumedTaskId);
      const resumedStatus = await resumePending.json() as { result?: { status?: string } };
      assert.equal(resumedStatus.result?.status, "working", "the first poll claims and resumes a task whose execution lease expired");
      const resumed = await getTask(tokenBody.access_token!, resumedTaskId);
      const resumedBody = await resumed.json() as { result?: { status?: string } };
      assert.equal(resumedBody.result?.status, "completed");

      const expiredTaskId = "synthetic-expired-task-1";
      await database.prepare("INSERT INTO mcp_tasks (task_id, user_id, resource, status, created_at, updated_at, expires_at, lease_until) VALUES (?, ?, ?, 'completed', ?, ?, ?, ?)")
        .bind(expiredTaskId, ANALYST_ID, RESOURCE, resumeAt - 120_000, resumeAt - 120_000, resumeAt - 1, resumeAt - 1).run();
      const expiredTask = await getTask(tokenBody.access_token!, expiredTaskId);
      const expiredBody = await expiredTask.json() as { error?: { code?: number } };
      assert.equal(expiredBody.error?.code, -32602);
      const expiredCount = await database.prepare("SELECT COUNT(*) AS count FROM mcp_tasks WHERE task_id = ?").bind(expiredTaskId).first<{ count: number }>();
      assert.equal(expiredCount?.count, 0, "expired task payloads are physically removed from D1");

      const expiredBeforeToolLogId = "synthetic-expired-before-tool-log";
      await database.prepare("INSERT INTO mcp_tasks (task_id, user_id, resource, status, created_at, updated_at, expires_at, lease_until, result_json) VALUES (?, ?, ?, 'completed', ?, ?, ?, ?, ?)")
        .bind(expiredBeforeToolLogId, ANALYST_ID, RESOURCE, resumeAt - 120_000, resumeAt - 120_000, resumeAt - 1, resumeAt - 1, "synthetic expired result").run();
      const toolEventsBefore = await database.prepare("SELECT COUNT(*) AS count FROM mcp_tool_events WHERE tool_name = 'movidesk_get_ticket'").first<{ count: number }>();
      const cleanupSession = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const cleanupCall = await cleanupSession.client.callTool({ name: "movidesk_get_ticket", arguments: { ticket_id: "6246" } });
        assert.equal(cleanupCall.isError, undefined, JSON.stringify(cleanupCall));
      } finally { await cleanupSession.close(); }
      let toolEventCount = toolEventsBefore?.count ?? 0;
      let expiredAfterToolLogCount = 1;
      for (let attempt = 0; attempt < 40 && (toolEventCount <= (toolEventsBefore?.count ?? 0) || expiredAfterToolLogCount !== 0); attempt++) {
        while (pendingTasks.length) await Promise.all(pendingTasks.splice(0));
        const toolEvents = await database.prepare("SELECT COUNT(*) AS count FROM mcp_tool_events WHERE tool_name = 'movidesk_get_ticket'").first<{ count: number }>();
        toolEventCount = toolEvents?.count ?? 0;
        const expiredAfterToolLog = await database.prepare("SELECT COUNT(*) AS count FROM mcp_tasks WHERE task_id = ?").bind(expiredBeforeToolLogId).first<{ count: number }>();
        expiredAfterToolLogCount = expiredAfterToolLog?.count ?? 0;
        if (toolEventCount <= (toolEventsBefore?.count ?? 0) || expiredAfterToolLogCount !== 0) await new Promise((resolve) => setTimeout(resolve, 25));
      }
      assert.equal(toolEventCount, (toolEventsBefore?.count ?? 0) + 1, "the successful MCP tool invocation writes a new telemetry event");
      assert.equal(expiredAfterToolLogCount, 0, "recording a normal MCP tool event opportunistically removes expired task payloads");

      const healthSession = await connectClient(dispatch, tokenBody.access_token!);
      let healthTraceId: string | undefined;
      try {
        const health = await healthSession.client.callTool({ name: "iris_health_check", arguments: { depth: "basic" } });
        healthTraceId = (health.structuredContent as { traceId?: string } | undefined)?.traceId;
        assert.match(healthTraceId ?? "", /^[0-9a-f-]{36}$/i, "health response returns a trace ID");
      } finally { await healthSession.close(); }
      let healthEvent: { trace_id: string | null } | null = null;
      for (let attempt = 0; attempt < 40 && !healthEvent?.trace_id; attempt++) {
        while (pendingTasks.length) await Promise.all(pendingTasks.splice(0));
        healthEvent = await database.prepare("SELECT trace_id FROM mcp_tool_events WHERE tool_name = 'iris_health_check' ORDER BY id DESC LIMIT 1").first<{ trace_id: string | null }>();
        if (!healthEvent?.trace_id) await new Promise((resolve) => setTimeout(resolve, 25));
      }
      assert.equal(healthEvent?.trace_id, healthTraceId, "D1 event correlates the response trace ID without storing it in tool arguments");

      holdMovideskReadUntilCancelled = true;
      heldMovideskReadWasCancelled = false;
      const movideskReadStarted = new Promise<void>((resolve) => { signalMovideskReadStarted = resolve; });
      const runningTaskResponse = await runtime.worker.fetch(new Request(`${RESOURCE_ORIGIN}/mcp`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenBody.access_token}`, "Content-Type": "application/json", "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/call", "mcp-name": "movidesk_detect_recurrent_issues" },
        body: resumeRequest,
      }), workerEnv, workerContext);
      const runningTask = await runningTaskResponse.json() as { result?: { taskId?: string } };
      assert.ok(runningTask.result?.taskId);
      await movideskReadStarted;
      const cancelResponse = await runtime.worker.fetch(new Request(`${RESOURCE_ORIGIN}/mcp`, {
        method: "POST",
        headers: { Authorization: `Bearer ${tokenBody.access_token}`, "Content-Type": "application/json", "mcp-protocol-version": "2026-07-28", "mcp-method": "tasks/cancel", "mcp-name": runningTask.result!.taskId! },
        body: JSON.stringify({ jsonrpc: "2.0", id: 93, method: "tasks/cancel", params: { taskId: runningTask.result!.taskId, _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientInfo": { name: "synthetic-chatgpt", version: "1.0.0" }, "io.modelcontextprotocol/clientCapabilities": { extensions: { "io.modelcontextprotocol/tasks": {} } } } } }),
      }), workerEnv, workerContext);
      const cancelled = await cancelResponse.json() as { result?: { status?: string } };
      assert.equal(cancelled.result?.status, "cancelled");
      while (pendingTasks.length) await Promise.all(pendingTasks.splice(0));
      holdMovideskReadUntilCancelled = false;
      assert.equal(heldMovideskReadWasCancelled, true, "tasks/cancel propagates to the active Movidesk request");
    });

    await t.test("Movidesk HTTP failures do not expose provider response bodies", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      movideskResponseOverride = Response.json({ error: "provider-secret", detail: "private upstream response" }, { status: 502 });
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const result = await session.client.callTool({ name: "movidesk_search_tickets", arguments: { id: "6246" } });
        assert.equal(result.isError, true);
        assert.match(JSON.stringify(result.content), /UPSTREAM_UNAVAILABLE/);
        assert.doesNotMatch(JSON.stringify(result), /provider-secret|private upstream response/);
      } finally {
        await session.close();
        movideskResponseOverride = null;
      }
    });

    await t.test("attachment listing returns interaction metadata over Streamable HTTP for current and archived tickets", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      movideskResponseQueue = [false, true].map(() => Response.json({
        id: 6246,
        protocol: "SYNTHETIC-6246",
        actions: [{ id: 17, createdDate: "2026-12-01T10:00:00Z", attachments: [{ fileName: "fixture.pdf", path: "A1B2C3D4E5F60718", createdDate: "2026-12-01T10:01:00Z" }] }],
      }));
      const before = outboundAttempts.length;
      const pastBefore = movideskIncludePastAttempts.length;
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        for (const includePast of [false, true]) {
          const result = await session.client.callTool({ name: "movidesk_list_ticket_attachments", arguments: { ticket_id: "6246", include_past: includePast } });
          assert.equal(result.isError, undefined, JSON.stringify(result));
          const structured = result.structuredContent as { attachments: Array<{ fileName: string; interactionId: string; sizeBytes: null; mimeType: null }>; complete: boolean };
          assert.equal(structured.complete, true);
          assert.equal(structured.attachments[0].fileName, "fixture.pdf");
          assert.equal(structured.attachments[0].interactionId, "17");
          assert.equal(structured.attachments[0].sizeBytes, null);
          assert.equal(structured.attachments[0].mimeType, null);
        }
      } finally {
        await session.close();
        movideskResponseQueue = null;
      }
      assert.deepEqual(outboundAttempts.slice(before), [
        "GET https://api.movidesk.com/public/v1/tickets?id=6246",
        "GET https://api.movidesk.com/public/v1/tickets/past?id=6246",
      ]);
      assert.deepEqual(movideskIncludePastAttempts.slice(pastBefore), [false, true]);
      assert.deepEqual(blockedFetchAttempts, []);
    });

    await t.test("person ID and inactive filters preserve nulls, empty results and upstream failures", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      const session = await connectClient(dispatch, tokenBody.access_token!);
      const args = { id: "person-42", active: false, top: 1 };
      try {
        personFixture = Response.json([{ id: "person-42", corporateName: null, isActive: false }]);
        const found = await session.client.callTool({ name: "movidesk_search_people", arguments: args });
        assert.notEqual(found.isError, true);
        assert.deepEqual(found.structuredContent, { results: [{ id: "person-42", corporateName: null, isActive: false }], truncated: true });
        assert.equal(personFilters.at(-1), "id eq 'person-42' and isActive eq false");
        personFixture = Response.json([]);
        const empty = await session.client.callTool({ name: "movidesk_search_people", arguments: args });
        assert.notEqual(empty.isError, true);
        assert.deepEqual(empty.structuredContent, { results: [], truncated: false });
        personFixture = Response.json({}, { status: 400 });
        const failed = await session.client.callTool({ name: "movidesk_search_people", arguments: args });
        assert.equal(failed.isError, true);
        assert.equal((failed.structuredContent as { error: { code: string } }).error.code, "INVALID_ARGUMENT");
        assert.equal(personFilters.length, 3);
      } finally {
        personFixture = null;
        await session.close();
      }
    });

    await t.test("catalog tools use fixed authorized read routes and preserve paging and failures", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        for (const route of ["statuses", "urgencies", "categories"]) {
          catalogFixture = Response.json([14, 13, 12, 11, 10].map(id => ({ id, name: "Synthetic", isActive: true, secret: TEST_MOVIDESK_TOKEN })));
          const result = await session.client.callTool({ name: "movidesk_list_" + route, arguments: { top: 2, skip: 2, order_by_id: true } });
          assert.notEqual(result.isError, true);
          assert.deepEqual((result.structuredContent as any).results, [12, 13].map(id => ({ id: String(id), name: "Synthetic", attributes: { isActive: true } })));
          assert.equal((result.structuredContent as any).sourceCount, 5);
          const request = catalogRequests.at(-1)!;
          assert.equal(request.pathname, "/public/v1/" + route);
          assert.equal(request.searchParams.has("$top"), false);
          assert.equal(request.searchParams.has("$skip"), false);
          assert.equal(request.searchParams.has("$orderby"), false);
        }
        catalogFixture = Response.json([]);
        const empty = await session.client.callTool({ name: "movidesk_list_statuses", arguments: { top: 2 } });
        assert.deepEqual((empty.structuredContent as any).results, []);
        catalogFixture = Response.json({ error: TEST_MOVIDESK_TOKEN }, { status: 429, headers: { "retry-after": "60" } });
        const failure = await session.client.callTool({ name: "movidesk_list_statuses", arguments: { top: 2 } });
        assert.equal(failure.isError, true);
        assert.equal(JSON.stringify(failure).includes(TEST_MOVIDESK_TOKEN), false);
      } finally { catalogFixture = null; await session.close(); }
    });

    await t.test("service ID and inactive filters reach upstream as typed literals and empty results succeed", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      serviceFixtureEnabled = true;
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const result = await session.client.callTool({ name: "movidesk_list_services", arguments: { id: "42", active: false, top: 1 } });
        assert.notEqual(result.isError, true);
        assert.deepEqual(result.structuredContent, { results: [], truncated: false });
        assert.equal(serviceFilters.at(-1), "id eq 42 and isActive eq false");
      } finally {
        serviceFixtureEnabled = false;
        await session.close();
      }
    });

    await t.test("metrics expose source diagnostics, continue naturally and preserve upstream rate limits", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      movideskResponseQueue = [
        Response.json([{ id: 100 }, { id: 90 }], { headers: { "x-ratelimit-limit": "10", "x-ratelimit-remaining": "8" } }),
        Response.json([{ id: 100 }]),
        Response.json([{ id: 80 }]),
        new Response(null, { status: 429, headers: { "retry-after": "60", "x-ratelimit-remaining": "0" } }),
        Response.json([]),
      ];
      const before = outboundAttempts.length;
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const args = { metric: "created", from_date: "2026-11-01", to_date: "2026-11-02", top: 2 };
        const first = await session.client.callTool({ name: "movidesk_get_ticket_metrics", arguments: args });
        assert.notEqual(first.isError, true, JSON.stringify(first));
        const page = first.structuredContent as {
          traceId: string; diagnostics: { current: { requestCount: number; httpStatus: number; rateLimit: { limit: number; remaining: number } }; historical: { requestCount: number } };
          next: { current_skip: number; historical_skip: number; current_done: boolean; historical_done: boolean };
          complete: boolean; duplicate_tickets_excluded: number;
        };
        assert.match(page.traceId, /^[0-9a-f-]{36}$/);
        assert.equal(page.diagnostics.current.requestCount, 1);
        assert.equal(page.diagnostics.current.httpStatus, 200);
        assert.deepEqual(page.diagnostics.current.rateLimit, { limit: 10, remaining: 8, retryAfterSeconds: null });
        assert.equal(page.duplicate_tickets_excluded, 1);
        assert.equal(page.complete, false);
        assert.deepEqual(page.next, { current_skip: 2, historical_skip: 1, current_done: false, historical_done: true });
        const second = await session.client.callTool({ name: "movidesk_get_ticket_metrics", arguments: { ...args, ...page.next } });
        const end = second.structuredContent as { complete: boolean; next: unknown; diagnostics: { historical: { state: string; requestCount: number } } };
        assert.equal(end.complete, true);
        assert.equal(end.next, null);
        assert.deepEqual([end.diagnostics.historical.state, end.diagnostics.historical.requestCount], ["skipped_done", 0]);
        assert.equal(outboundAttempts.length - before, 3);
        const failed = await session.client.callTool({ name: "movidesk_get_ticket_metrics", arguments: args });
        assert.equal(failed.isError, true);
        const failure = failed.structuredContent as { traceId: string; error: { code: string; traceId: string; retryAfterSeconds: number }; diagnostics: { current: { httpStatus: number; rateLimit: { remaining: number; retryAfterSeconds: number } } } };
        assert.equal(failure.error.code, "RATE_LIMITED");
        assert.equal(failure.error.traceId, failure.traceId);
        assert.equal(failure.error.retryAfterSeconds, 60);
        assert.equal(failure.diagnostics.current.httpStatus, 429);
        assert.equal(failure.diagnostics.current.rateLimit.remaining, 0);
        assert.equal(failure.diagnostics.current.rateLimit.retryAfterSeconds, 60);
      } finally {
        await session.close();
        movideskResponseQueue = null;
      }
    });

    await t.test("attachment download preserves binary bytes, MIME, ticket association, and upstream retry limits", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      const ticket = { id: 6246, protocol: "SYNTHETIC-6246", actions: [{ id: 17, attachments: [{ fileName: "fixture.pdf", path: "A1B2C3D4E5F60718" }] }] };
      movideskResponseQueue = [Response.json(ticket), Response.json(ticket), Response.json(ticket), Response.json(ticket)];
      attachmentResponseQueue = [
        new Response(new Uint8Array([0, 255, 13, 10, 128, 42]), { headers: { "content-type": "application/pdf" } }),
        new Response(null, { status: 429, headers: { "retry-after": "60" } }),
        new Response(new Uint8Array([1]), { headers: { "content-type": "application/octet-stream", "content-length": String(10 * 1024 * 1024 + 1) } }),
        new Response(null, { status: 404 }),
      ];
      const before = outboundAttempts.length;
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const result = await session.client.callTool({ name: "movidesk_get_attachment", arguments: { ticket_id: "6246", attachment_id: "A1B2C3D4E5F60718" } });
        assert.equal(result.isError, undefined, JSON.stringify(result));
        const metadata = result.structuredContent as { fileName: string; interactionId: string; sizeBytes: number; contentUntrusted: true };
        assert.equal(metadata.fileName, "fixture.pdf");
        assert.equal(metadata.interactionId, "17");
        assert.equal(metadata.sizeBytes, 6);
        assert.equal(metadata.contentUntrusted, true);
        const resource = result.content.find((item) => item.type === "resource") as { resource: { mimeType: string; blob: string } };
        assert.equal(resource.resource.mimeType, "application/pdf");
        assert.deepEqual(Buffer.from(resource.resource.blob, "base64"), Buffer.from([0, 255, 13, 10, 128, 42]));

        const limited = await session.client.callTool({ name: "movidesk_get_attachment", arguments: { ticket_id: "6246", attachment_id: "A1B2C3D4E5F60718" } });
        assert.equal(limited.isError, true);
        assert.equal((limited.structuredContent as { error: { code: string; retryAfterSeconds: number } }).error.code, "RATE_LIMITED");
        assert.equal((limited.structuredContent as { error: { retryAfterSeconds: number } }).error.retryAfterSeconds, 60);

        const tooLarge = await session.client.callTool({ name: "movidesk_get_attachment", arguments: { ticket_id: "6246", attachment_id: "A1B2C3D4E5F60718" } });
        assert.equal(tooLarge.isError, true);
        const tooLargeError = (tooLarge.structuredContent as { error: { code: string; origin: string; retryable: boolean; message: string } }).error;
        assert.equal(tooLargeError.code, "RESOURCE_EXHAUSTED");
        assert.equal(tooLargeError.origin, "mcp_tool");
        assert.equal(tooLargeError.retryable, false);
        assert.match(tooLargeError.message, /limite de tamanho/);

        const missing = await session.client.callTool({ name: "movidesk_get_attachment", arguments: { ticket_id: "6246", attachment_id: "A1B2C3D4E5F60718" } });
        assert.equal(missing.isError, true);
        const missingError = (missing.structuredContent as { error: { code: string; origin: string; retryable: boolean; message: string } }).error;
        assert.equal(missingError.code, "INTERNAL_ERROR");
        assert.equal(missingError.origin, "movidesk_api");
        assert.equal(missingError.retryable, false);
        assert.match(missingError.message, /não diferencia arquivo ausente de credencial inválida/);
      } finally {
        await session.close();
        movideskResponseQueue = null;
        attachmentResponseQueue = null;
      }
      assert.deepEqual(outboundAttempts.slice(before), [
        "GET https://api.movidesk.com/public/v1/tickets?id=6246",
        "GET https://api.movidesk.com/public/v1/storage/download?id=A1B2C3D4E5F60718",
        "GET https://api.movidesk.com/public/v1/tickets?id=6246",
        "GET https://api.movidesk.com/public/v1/storage/download?id=A1B2C3D4E5F60718",
        "GET https://api.movidesk.com/public/v1/tickets?id=6246",
        "GET https://api.movidesk.com/public/v1/storage/download?id=A1B2C3D4E5F60718",
        "GET https://api.movidesk.com/public/v1/tickets?id=6246",
        "GET https://api.movidesk.com/public/v1/storage/download?id=A1B2C3D4E5F60718",
      ]);
      assert.deepEqual(blockedFetchAttempts, []);
    });

    await t.test("knowledge import maps a Movidesk 503 to a sanitized unavailable error without retrying as an old ticket", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      movideskResponseOverride = Response.json({ error: "provider-secret", detail: "private upstream response" }, { status: 503 });
      const before = outboundAttempts.length;
      const movideskCallsBefore = movideskIncludePastAttempts.length;
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const result = await session.client.callTool({
          name: "knowledge_import_movidesk_ticket",
          arguments: { ticket_id: "6246" },
        });
        assert.equal(result.isError, true);
        assert.match(JSON.stringify(result.content), /diagnóstico: movidesk_unavailable/);
        assert.doesNotMatch(JSON.stringify(result), /provider-secret|private upstream response/);
      } finally {
        await session.close();
        movideskResponseOverride = null;
      }
      assert.deepEqual(outboundAttempts.slice(before), ["GET https://api.movidesk.com/public/v1/tickets?id=6246"]);
      assert.deepEqual(movideskIncludePastAttempts.slice(movideskCallsBefore), [false]);
      assert.deepEqual(blockedFetchAttempts, []);
    });

    await t.test("knowledge import retries Movidesk 404 as an old ticket and reports a final not-found result", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      movideskResponseQueue = Array.from({ length: 4 }, () => Response.json({ error: "not_found", detail: "provider-private lookup" }, { status: 404 }));
      const before = outboundAttempts.length;
      const movideskCallsBefore = movideskIncludePastAttempts.length;
      const rpcCallsBefore = allowedRpcRequests.length;
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const result = await session.client.callTool({
          name: "knowledge_import_movidesk_ticket",
          arguments: { ticket_id: "6246" },
        });
        assert.equal(result.isError, true);
        assert.match(JSON.stringify(result.content), /diagnóstico: ticket_not_found/);
        assert.doesNotMatch(JSON.stringify(result), /provider-private lookup/);
      } finally {
        await session.close();
        movideskResponseQueue = null;
      }
      assert.equal(outboundAttempts.slice(before).length, 4, "both ID and protocol lookup retry once with include_past after HTTP 404");
      assert.deepEqual(movideskIncludePastAttempts.slice(movideskCallsBefore), [false, true, false, true]);
      assert.equal(allowedRpcRequests.length, rpcCallsBefore, "a ticket not found in both lookups must not reach Supabase");
      assert.deepEqual(blockedFetchAttempts, []);
    });

    await t.test("upstream Movidesk 401 is not misreported as a ChatGPT OAuth challenge", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      movideskResponseOverride = Response.json({ error: "invalid_token", detail: "provider-private credential diagnostics" }, { status: 401 });
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const upstreamStart = outboundAttempts.length;
        const result = await session.client.callTool({ name: "movidesk_get_ticket", arguments: { ticket_id: "6246" } });
        assert.equal(result.isError, true);
        const error = (result.structuredContent as { error?: { code?: string; status?: number; origin?: string; traceId?: string } } | undefined)?.error;
        assert.equal(error?.code, "UNAUTHENTICATED");
        assert.equal(error?.status, 401);
        assert.equal(error?.origin, "movidesk_api");
        assert.match(error?.traceId ?? "", /^[0-9a-f-]{36}$/i);
        assert.equal((result as unknown as { _meta?: Record<string, unknown> })._meta?.["mcp/www_authenticate"], undefined);
        assert.deepEqual(outboundAttempts.slice(upstreamStart), ["GET https://api.movidesk.com/public/v1/tickets?id=6246"]);
        assert.doesNotMatch(JSON.stringify(result), /provider-private credential diagnostics/);
        assert.deepEqual(blockedFetchAttempts, []);
      } finally {
        await session.close();
        movideskResponseOverride = null;
      }
    });

    await t.test("Movidesk 429 returns a sanitized retry interval without an OAuth challenge", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      movideskResponseOverride = Response.json({ error: "provider-secret", detail: "private throttling diagnostics" }, { status: 429, headers: { "retry-after": "120" } });
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const upstreamStart = outboundAttempts.length;
        const result = await session.client.callTool({ name: "movidesk_get_ticket", arguments: { ticket_id: "6246" } });
        assert.equal(result.isError, true);
        const error = (result.structuredContent as { error?: { code?: string; status?: number; origin?: string; retryable?: boolean; retryAfterSeconds?: number | null; traceId?: string } } | undefined)?.error;
        assert.equal(error?.code, "RATE_LIMITED");
        assert.equal(error?.status, 429);
        assert.equal(error?.origin, "movidesk_api");
        assert.equal(error?.retryable, true);
        assert.equal(error?.retryAfterSeconds, 120);
        assert.match(error?.traceId ?? "", /^[0-9a-f-]{36}$/i);
        assert.equal((result as unknown as { _meta?: Record<string, unknown> })._meta?.["mcp/www_authenticate"], undefined);
        assert.deepEqual(outboundAttempts.slice(upstreamStart), ["GET https://api.movidesk.com/public/v1/tickets?id=6246"]);
        assert.doesNotMatch(JSON.stringify(result), /provider-secret|private throttling diagnostics/);
        assert.deepEqual(blockedFetchAttempts, []);
      } finally {
        await session.close();
        movideskResponseOverride = null;
      }
    });

    await t.test("timeline, summary, and classification expose upstream failures as structured MCP errors", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      movideskResponseQueue = Array.from({ length: 3 }, () => Response.json({ error: "provider-secret", detail: "private upstream diagnostics" }, { status: 503 }));
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const upstreamStart = outboundAttempts.length;
        for (const name of ["movidesk_get_ticket_timeline", "movidesk_summarize_ticket", "movidesk_classify_ticket_issue"] as const) {
          const result = await session.client.callTool({ name, arguments: { ticket_id: "6246" } });
          assert.equal(result.isError, true, name);
          const error = (result.structuredContent as { error?: { code?: string; status?: number; origin?: string; retryable?: boolean; traceId?: string } } | undefined)?.error;
          assert.equal(error?.code, "UPSTREAM_UNAVAILABLE", name);
          assert.equal(error?.status, 503, name);
          assert.equal(error?.origin, "movidesk_api", name);
          assert.equal(error?.retryable, true, name);
          assert.match(error?.traceId ?? "", /^[0-9a-f-]{36}$/i, name);
          assert.doesNotMatch(JSON.stringify(result), /provider-secret|private upstream diagnostics/, name);
        }
        movideskResponseQueue = Array.from({ length: 3 }, () => Response.json({ error: "provider-secret", detail: "private not-found diagnostics" }, { status: 404 }));
        for (const name of ["movidesk_get_ticket_timeline", "movidesk_summarize_ticket", "movidesk_classify_ticket_issue"] as const) {
          const result = await session.client.callTool({ name, arguments: { ticket_id: "999999" } });
          assert.equal(result.isError, true, name);
          const error = (result.structuredContent as { error?: { code?: string; status?: number; retryable?: boolean; traceId?: string } } | undefined)?.error;
          assert.equal(error?.code, "NOT_FOUND", name);
          assert.equal(error?.status, 404, name);
          assert.equal(error?.retryable, false, name);
          assert.match(error?.traceId ?? "", /^[0-9a-f-]{36}$/i, name);
          assert.doesNotMatch(JSON.stringify(result), /provider-secret|private not-found diagnostics/, name);
        }
        assert.deepEqual(outboundAttempts.slice(upstreamStart), [
          "GET https://api.movidesk.com/public/v1/tickets?id=6246",
          "GET https://api.movidesk.com/public/v1/tickets?id=6246",
          "GET https://api.movidesk.com/public/v1/tickets?id=6246",
          "GET https://api.movidesk.com/public/v1/tickets?id=999999",
          "GET https://api.movidesk.com/public/v1/tickets?id=999999",
          "GET https://api.movidesk.com/public/v1/tickets?id=999999",
        ]);
        assert.deepEqual(blockedFetchAttempts, []);
      } finally {
        await session.close();
        movideskResponseQueue = null;
      }
    });

    await t.test("520 is an upstream failure, including HTML and a single failed metric source", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      serviceFixtureEnabled = true;
      serviceFixtureResponse = new Response("<html>private provider body</html>", { status: 520 });
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const service = await session.client.callTool({ name: "movidesk_list_services", arguments: { id: "42", top: 1 } });
        assert.equal(service.isError, true);
        const serviceError = (service.structuredContent as { error: { code: string; status: number; retryable: boolean; traceId: string } }).error;
        assert.equal(serviceError.code, "UPSTREAM_UNAVAILABLE");
        assert.equal(serviceError.status, 520);
        assert.equal(serviceError.retryable, true);
        assert.deepEqual((serviceError as any).details, { stage: "upstream_http", upstreamHttpStatus: 520, proxyHttpStatus: 520 });
        assert.match(serviceError.traceId, /^[0-9a-f-]{36}$/i);
        assert.doesNotMatch(JSON.stringify(service), /private provider body/);
        movideskResponseQueue = [Response.json([]), Response.json({ error: "private provider body" }, { status: 520 })];
        const metric = await session.client.callTool({ name: "movidesk_get_ticket_metrics", arguments: { metric: "pending" } });
        assert.equal(metric.isError, true);
        const data = metric.structuredContent as { error: { code: string; status: number }; diagnostics: { current: { httpStatus: number }; historical: { httpStatus: number } }; groups?: unknown };
        assert.equal(data.error.code, "UPSTREAM_UNAVAILABLE");
        assert.equal(data.error.status, 520);
        assert.deepEqual((data.error as any).details, { stage: "upstream_http", upstreamHttpStatus: 520, proxyHttpStatus: 520 });
        assert.equal(data.diagnostics.current.httpStatus, 200);
        assert.equal(data.diagnostics.historical.httpStatus, 520);
        assert.equal(data.groups, undefined, "failed source must not produce totals");
      } finally {
        await session.close();
        serviceFixtureEnabled = false;
        serviceFixtureResponse = null;
        movideskResponseQueue = null;
      }
    });

    await t.test("backlog and ticket metrics preserve multi-source failures as structured MCP errors", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        movideskResponseQueue = [
          Response.json([]),
          Response.json({ error: "provider-secret", detail: "private backlog diagnostics" }, { status: 503 }),
        ];
        const backlog = await session.client.callTool({ name: "movidesk_get_backlog", arguments: { top: 2 } });
        assert.equal(backlog.isError, true);
        const backlogError = (backlog.structuredContent as { error?: { code?: string; status?: number; retryable?: boolean } } | undefined)?.error;
        assert.equal(backlogError?.code, "UPSTREAM_UNAVAILABLE");
        assert.equal(backlogError?.status, 503);
        assert.equal(backlogError?.retryable, true);
        assert.doesNotMatch(JSON.stringify(backlog), /provider-secret|private backlog diagnostics/);

        movideskResponseQueue = [
          Response.json({ error: "provider-secret", detail: "private metric diagnostics" }, { status: 429, headers: { "retry-after": "45" } }),
          Response.json({ error: "provider-secret", detail: "private metric diagnostics" }, { status: 429, headers: { "retry-after": "45" } }),
        ];
        const metrics = await session.client.callTool({ name: "movidesk_get_ticket_metrics", arguments: { metric: "pending" } });
        assert.equal(metrics.isError, true);
        const metricError = (metrics.structuredContent as { error?: { code?: string; status?: number; retryable?: boolean; retryAfterSeconds?: number | null } } | undefined)?.error;
        assert.equal(metricError?.code, "RATE_LIMITED");
        assert.equal(metricError?.status, 429);
        assert.equal(metricError?.retryable, true);
        assert.equal(metricError?.retryAfterSeconds, 45);
        assert.doesNotMatch(JSON.stringify(metrics), /provider-secret|private metric diagnostics/);
        assert.deepEqual(blockedFetchAttempts, []);
      } finally {
        await session.close();
        movideskResponseQueue = null;
      }
    });

    await t.test("open-ticket listing reports malformed collection data on the MCP wire", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      movideskResponseOverride = Response.json({ results: "provider-secret" });
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const result = await session.client.callTool({
          name: "movidesk_list_open_tickets",
          arguments: { created_date: "2026-11-12" },
        });
        assert.equal(result.isError, true);
        assert.match(JSON.stringify(result.content), /invalid_upstream_response/);
        assert.doesNotMatch(JSON.stringify(result), /provider-secret/);
      } finally {
        await session.close();
        movideskResponseOverride = null;
      }
    });

    await t.test("ticket search wraps a direct Movidesk lookup and exposes possible truncation", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const direct = await session.client.callTool({ name: "movidesk_search_tickets", arguments: { id: "6246" } });
        assert.equal(direct.isError, undefined, JSON.stringify(direct));
        assert.deepEqual(direct.structuredContent, {
          results: [{
            id: 6246,
            protocol: "SYNTHETIC-6246",
            subject: "Falha intermitente no equipamento",
            actions: [
              { description: "Reinicialização registrada." },
              { description: "Após reconectar o módulo, o desligamento não voltou a ocorrer." },
            ],
          }],
          truncated: false,
        });

        movideskResponseOverride = Response.json([{ id: 6246, subject: "Falha", protocol: "SYNTHETIC-6246" }]);
        const page = await session.client.callTool({ name: "movidesk_search_tickets", arguments: { keyword: "falha", top: 1 } });
        assert.equal(page.isError, undefined, JSON.stringify(page));
        assert.deepEqual(page.structuredContent, { results: [{ id: 6246, subject: "Falha", protocol: "SYNTHETIC-6246" }], truncated: true });
      } finally {
        await session.close();
        movideskResponseOverride = null;
      }
    });

    await t.test("an unknown direct ticket lookup returns a stable not-found diagnostic without retry", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      movideskResponseOverride = Response.json({ error: "ticket_not_found", detail: "provider-private lookup" }, { status: 404 });
      const before = outboundAttempts.length;
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const result = await session.client.callTool({ name: "movidesk_get_ticket", arguments: { ticket_id: "999999" } });
        assert.equal(result.isError, true);
        const error = (result.structuredContent as { error?: { code?: string; status?: number; retryable?: boolean; origin?: string; retryAfterSeconds?: number | null; traceId?: string; partial?: boolean; sideEffectsOccurred?: boolean } } | undefined)?.error;
        assert.equal(error?.code, "NOT_FOUND", JSON.stringify(result));
        assert.equal(error?.status, 404);
        assert.equal(error?.retryable, false);
        assert.equal(error?.origin, "movidesk_proxy");
        assert.equal(error?.retryAfterSeconds, null);
        assert.match(error?.traceId ?? "", /^[0-9a-f-]{36}$/i);
        assert.equal(error?.partial, false);
        assert.equal(error?.sideEffectsOccurred, false);
        assert.equal(outboundAttempts.length - before, 1);
        assert.doesNotMatch(JSON.stringify(result), /provider-private lookup/);
      } finally {
        await session.close();
        movideskResponseOverride = null;
      }
    });

    await t.test("ticket content search reports malformed collection data instead of an empty match", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      movideskResponseOverride = Response.json({ results: "provider-secret" });
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const result = await session.client.callTool({
          name: "movidesk_search_ticket_content",
          arguments: { id: "6246", keyword: "desligamento" },
        });
        assert.equal(result.isError, true);
        assert.match(JSON.stringify(result.content), /invalid_upstream_response/);
        assert.doesNotMatch(JSON.stringify(result.content), /invalid collection response/i);
        assert.doesNotMatch(JSON.stringify(result), /provider-secret/);
      } finally {
        await session.close();
        movideskResponseOverride = null;
      }
    });

    await t.test("similar-ticket search reports malformed collection data without leaking it on the MCP wire", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      movideskResponseOverride = Response.json({ results: "provider-secret" });
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const result = await session.client.callTool({
          name: "movidesk_find_similar_tickets",
          arguments: { keyword: "sensor", top: 5, skip: 0 },
        });
        assert.equal(result.isError, true);
        assert.equal(result.structuredContent?.error && (result.structuredContent.error as { code?: string }).code, "INTERNAL_ERROR");
        assert.doesNotMatch(JSON.stringify(result), /provider-secret/);
      } finally {
        await session.close();
        movideskResponseOverride = null;
      }
    });

    await t.test("recurrence detection reports malformed collection data without leaking it on the MCP wire", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      movideskResponseOverride = Response.json({ results: "provider-secret" });
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const result = await session.client.callTool({
          name: "movidesk_detect_recurrent_issues",
          arguments: { min_occurrences: 2, top: 5, skip: 0 },
        });
        assert.equal(result.isError, true);
        assert.equal(result.structuredContent?.error && (result.structuredContent.error as { code?: string }).code, "INTERNAL_ERROR");
        assert.doesNotMatch(JSON.stringify(result), /provider-secret/);
      } finally {
        await session.close();
        movideskResponseOverride = null;
      }
    });

    await t.test("recurrence detection rejects ticket rows without an identity on the MCP wire", async () => {
      process.env.MOVIDESK_TOKEN = TEST_MOVIDESK_TOKEN;
      movideskResponseOverride = Response.json([{ subject: "Falha recorrente sem protocolo", description: "provider-secret" }]);
      const session = await connectClient(dispatch, tokenBody.access_token!);
      try {
        const result = await session.client.callTool({
          name: "movidesk_detect_recurrent_issues",
          arguments: { min_occurrences: 2, top: 5, skip: 0 },
        });
        assert.equal(result.isError, true);
        assert.equal(result.structuredContent?.error && (result.structuredContent.error as { code?: string }).code, "INTERNAL_ERROR");
        assert.doesNotMatch(JSON.stringify(result), /provider-secret|Falha recorrente sem protocolo/);
      } finally {
        await session.close();
        movideskResponseOverride = null;
      }
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalSupabaseUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = originalSupabaseUrl;
    if (originalSupabaseKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = originalSupabaseKey;
    if (originalMovideskToken === undefined) delete process.env.MOVIDESK_TOKEN;
    else process.env.MOVIDESK_TOKEN = originalMovideskToken;
    delete (globalThis as typeof globalThis & { __irisLocalRuntimeEnv?: unknown }).__irisLocalRuntimeEnv;
    delete (globalThis as typeof globalThis & { __irisLocalRuntimeHeaders?: Headers }).__irisLocalRuntimeHeaders;
    await miniflare.dispose();
  }
});
