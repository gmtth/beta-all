import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { build } from "esbuild";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Miniflare } from "miniflare";

const RESOURCE_ORIGIN = "http://127.0.0.1:43123";
const RESOURCE = `${RESOURCE_ORIGIN}/mcp/`;
const REDIRECT_URI = `${RESOURCE_ORIGIN}/callback`;
const ANALYST_ID = "synthetic-oauth-analyst-1";
const ANALYST_EMAIL = "oauth-analyst@synthetic.invalid";
const MCP_CLIENT_ID = "movidesk-mcp-app";
const KNOWLEDGE_READ_SCOPE = "knowledge:read";

type LocalRuntime = {
  authorizeGet(request: Request): Promise<Response>;
  authorizePost(request: Request): Promise<Response>;
  tokenPost(request: Request): Promise<Response>;
  handleMcp(request: Request): Promise<Response | null>;
};

async function loadProductionHandlers(): Promise<LocalRuntime> {
  const fixtureEntry = `
    export { GET as authorizeGet, POST as authorizePost } from "./app/oauth/authorize/route.ts";
    export { POST as tokenPost } from "./app/oauth/token/route.ts";
    export { handleMcp } from "./worker/mcp.ts";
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
      },
    }],
  });
  const code = result.outputFiles[0]?.text;
  assert.ok(code, "esbuild should produce the isolated production-handler bundle");
  return await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`) as LocalRuntime;
}

async function connectClient(runtime: LocalRuntime, accessToken: string) {
  const client = new Client({ name: "iris-local-oauth-test", version: "0.0.1" });
  let wireTools: Array<Record<string, unknown>> = [];
  const transport = new StreamableHTTPClientTransport(new URL(`${RESOURCE_ORIGIN}/mcp`), {
    fetch: async (input, init) => {
      const request = new Request(input, init);
      const headers = new Headers(request.headers);
      headers.set("Authorization", `Bearer ${accessToken}`);
      const response = await runtime.handleMcp(new Request(request, { headers }));
      assert.ok(response, "the production MCP handler should own /mcp/");
      if (request.method === "POST") {
        const payloads = (await response.clone().text()).split("\n")
          .filter((line) => line.startsWith("data: "))
          .map((line) => JSON.parse(line.slice(6)) as { result?: { tools?: Array<Record<string, unknown>> } });
        wireTools = payloads.find((payload) => payload.result?.tools)?.result?.tools ?? wireTools;
      }
      return response;
    },
  });
  await client.connect(transport);
  return {
    client,
    wireTools: () => wireTools,
    close: async () => {
      await client.close();
      await transport.close();
    },
  };
}

test("production OAuth and MCP handlers run in isolated Node runtime with D1 and deny all outbound fetches", async (t) => {
  const miniflare = new Miniflare({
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
  const outboundAttempts: string[] = [];
  try {
    const database = await miniflare.getD1Database("DB");
    await database.prepare("CREATE TABLE oauth_users (email TEXT PRIMARY KEY, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL)").run();
    await database.prepare("INSERT INTO oauth_users (email, role, active, created_at) VALUES (?, 'support', 1, ?)")
      .bind(ANALYST_EMAIL, Date.now()).run();
    (globalThis as typeof globalThis & { __irisLocalRuntimeEnv?: unknown }).__irisLocalRuntimeEnv = { DB: database };
    (globalThis as typeof globalThis & { __irisLocalRuntimeHeaders?: Headers }).__irisLocalRuntimeHeaders = new Headers({
      "oai-authenticated-user-id": ANALYST_ID,
      "oai-authenticated-user-email": ANALYST_EMAIL,
    });
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      outboundAttempts.push(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      throw new Error("Outbound network is disabled by this test.");
    }) as typeof fetch;
    const runtime = await loadProductionHandlers();

    const verifier = "synthetic-pkce-verifier-abcdefghijklmnopqrstuvwxyz-123456";
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const authorizationUrl = new URL("/oauth/authorize", RESOURCE_ORIGIN);
    authorizationUrl.searchParams.set("client_id", MCP_CLIENT_ID);
    authorizationUrl.searchParams.set("response_type", "code");
    authorizationUrl.searchParams.set("redirect_uri", REDIRECT_URI);
    authorizationUrl.searchParams.set("state", "synthetic-oauth-state");
    authorizationUrl.searchParams.set("scope", KNOWLEDGE_READ_SCOPE);
    authorizationUrl.searchParams.set("code_challenge", challenge);
    authorizationUrl.searchParams.set("code_challenge_method", "S256");
    authorizationUrl.searchParams.set("resource", RESOURCE);

    const consentPage = await runtime.authorizeGet(new Request(authorizationUrl));
    assert.equal(consentPage.status, 200);
    const consentHtml = await consentPage.text();
    const grantedScope = consentHtml.match(/name="scope" value="([^"]+)"/)?.[1];
    assert.ok(grantedScope?.split(/\s+/).includes(KNOWLEDGE_READ_SCOPE));

    const consentResponse = await runtime.authorizePost(new Request(`${RESOURCE_ORIGIN}/oauth/authorize`, {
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

    const tokenResponse = await runtime.tokenPost(new Request(`${RESOURCE_ORIGIN}/oauth/token`, {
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

    await t.test("missing bearer token returns the production HTTP challenge", async () => {
      const response = await runtime.handleMcp(new Request(`${RESOURCE_ORIGIN}/mcp/`, { method: "POST" }));
      assert.equal(response?.status, 401);
      assert.match(response?.headers.get("www-authenticate") ?? "", /error="invalid_token"/);
      assert.match(response?.headers.get("www-authenticate") ?? "", /resource_metadata="http:\/\/127\.0\.0\.1:43123\/\.well-known\/oauth-protected-resource"/);
    });

    await t.test("tools/list advertises work_process_search with its minimum scope", async () => {
      const session = await connectClient(runtime, tokenBody.access_token!);
      try {
        const listed = await session.client.listTools();
        assert.ok(listed.tools.find((tool) => tool.name === "work_process_search"));
        const wireSearch = session.wireTools().find((tool) => tool.name === "work_process_search");
        assert.deepEqual(wireSearch?.securitySchemes, [{ type: "oauth2", scopes: [KNOWLEDGE_READ_SCOPE] }]);
      } finally { await session.close(); }
    });

    await t.test("valid search fails closed without Supabase configuration and makes no outbound request", async () => {
      const session = await connectClient(runtime, tokenBody.access_token!);
      try {
        const result = await session.client.callTool({ name: "work_process_search", arguments: { query: "synthetic process query" } });
        assert.equal(result.isError, true);
        assert.match(JSON.stringify(result.content), /indisponível ou não configurada/);
      } finally { await session.close(); }
      assert.deepEqual(outboundAttempts, []);
    });

    await t.test("invalid token yields invalid_token challenge metadata before outbound access", async () => {
      const session = await connectClient(runtime, `${tokenBody.access_token}invalid`);
      try {
        const result = await session.client.callTool({ name: "work_process_search", arguments: { query: "synthetic process query" } });
        assert.equal(result.isError, true);
        const challenges = result._meta?.["mcp/www_authenticate"];
        assert.ok(Array.isArray(challenges));
        assert.match(challenges[0], /error="invalid_token"/);
        assert.match(challenges[0], /resource_metadata=/);
      } finally { await session.close(); }
      assert.deepEqual(outboundAttempts, []);
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalSupabaseUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = originalSupabaseUrl;
    if (originalSupabaseKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = originalSupabaseKey;
    delete (globalThis as typeof globalThis & { __irisLocalRuntimeEnv?: unknown }).__irisLocalRuntimeEnv;
    delete (globalThis as typeof globalThis & { __irisLocalRuntimeHeaders?: Headers }).__irisLocalRuntimeHeaders;
    await miniflare.dispose();
  }
});
