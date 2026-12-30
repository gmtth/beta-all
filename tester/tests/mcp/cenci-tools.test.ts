import assert from "node:assert/strict";
import { test } from "node:test";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CenciClient, CenciError, projectCenciData } from "../../../mcp/movidesk/worker/cenci-client";
import { registerCenciTools } from "../../../mcp/movidesk/worker/cenci-tools";
import { CENCI_SESSION_MAX_MS, cenciSessionKeyAvailable, loginCenci, openCenciSession, sealCenciSession, oauthScopesForOrigin } from "../../../mcp/movidesk/app/oauth/cenci-session";

const secret = btoa("x".repeat(32));
const binding = { userId: "synthetic-user", clientId: "synthetic-client", resource: "https://example.test/mcp/" };
const principal = { userId: binding.userId, email: "test@example.test", role: "support" };

test("Cencihub OAuth scope is advertised only for HML and local development", () => {
  const scopes = ["movidesk:read", "cencihub:read", "offline_access"];
  assert.deepEqual(oauthScopesForOrigin(scopes, "https://beta-mcp.thngrns.chatgpt.site"), ["movidesk:read", "offline_access"]);
  assert.deepEqual(oauthScopesForOrigin(scopes, "https://beta-mcp-homolog.thngrns.chatgpt.site"), scopes);
});
test("Cencihub session encryption binds purpose, identity, resource and expiry", async () => {
  const session = { ...binding, token: "synthetic-bearer", expiresAt: 200000 };
  assert.equal(cenciSessionKeyAvailable(secret), true);
  assert.equal(cenciSessionKeyAvailable("short"), false);
  const code = await sealCenciSession(session, "code", secret);
  assert.ok(!code.includes(session.token));
  assert.deepEqual(await openCenciSession(code, "code", secret, binding, 1000), session);
  assert.equal(await openCenciSession(code, "access", secret, binding, 1000), null);
  assert.equal(await openCenciSession(code, "code", secret, { ...binding, userId: "other" }, 1000), null);
  assert.equal(await openCenciSession(code, "code", secret, { ...binding, resource: "other" }, 1000), null);
  assert.equal(await openCenciSession(code, "code", secret, binding, 200000), null);
  assert.equal(await openCenciSession(code.slice(0, -4) + "AAAA", "code", secret, binding, 1000), null);
  assert.equal(await openCenciSession(code, "code", btoa("y".repeat(32)), binding, 1000), null);
  const access = await sealCenciSession(session, "access", secret);
  const refresh = await sealCenciSession(session, "refresh", secret);
  assert.deepEqual(await openCenciSession(access, "access", secret, binding, 1000), session);
  assert.deepEqual(await openCenciSession(refresh, "refresh", secret, binding, 1000), session);
  assert.notEqual(access, await sealCenciSession(session, "access", secret));
});
test("login uses the fixed HML origin and caps lifetime without retaining password", async () => {
  let calls = 0;
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    calls++;
    assert.equal(String(url), "https://cencihubhomologacao.com.br/api/v1/auth/login");
    assert.equal(init?.method, "POST");
    assert.equal(init?.redirect, "error");
    assert.deepEqual(JSON.parse(String(init?.body)), { email: "test@example.test", password: "synthetic" });
    return Response.json({ status: true, access_token: "synthetic-bearer", expires_in: "3600" });
  }) as typeof fetch;
  assert.deepEqual(await loginCenci("test@example.test", "synthetic", fetcher, 1000), { token: "synthetic-bearer", expiresAt: 1000 + CENCI_SESSION_MAX_MS });
  assert.equal(await loginCenci("bad", "synthetic", fetcher, 1000), null);
  assert.equal(calls, 1);
  assert.equal(await loginCenci("test@example.test", "synthetic", (async () => Response.json({ status: false })) as typeof fetch), null);
});
test("Cencihub requests use only the supplied session, sanitize results and do not retry expired tokens", async () => {
  let calls = 0;
  const client = new CenciClient((async (url: string | URL | Request, init?: RequestInit) => {
    calls++;
    assert.equal(String(url), "https://cencihubhomologacao.com.br/api/v1/medidas");
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer synthetic");
    assert.equal(init?.redirect, "error");
    return calls === 1 ? Response.json([{ status: true, data: [{ id: 1, descricao: "Synthetic", password: "private" }], current_page: 1, last_page: 2 }])
      : Response.json({}, { status: 401 });
  }) as typeof fetch);
  assert.deepEqual(await client.get("/medidas", {}, "synthetic"), { data: [{ id: 1, descricao: "Synthetic" }], truncated: true, pagination: { current_page: 1, last_page: 2 } });
  await assert.rejects(client.get("/medidas", {}, "synthetic"), (e: unknown) => e instanceof CenciError && e.code === "CENCI_SESSION_EXPIRED");
  assert.equal(calls, 2);
  assert.equal(projectCenciData(Array.from({ length: 101 }, () => ({ id: 1 }))).truncated, true);
});
test("Cencihub tools require both Iris authorization and an individual session", async () => {
  const handlers = new Map<string, (args: Record<string, unknown>) => Promise<any>>();
  const server = { registerTool(name: string, _config: unknown, handler: (args: Record<string, unknown>) => Promise<any>) { handlers.set(name, handler); } };
  let calls = 0, authorized = false, session: string | null = null;
  const client = new CenciClient((async (_url: string | URL | Request, _init?: RequestInit) => { calls++; return Response.json({ status: true, data: [] }); }) as typeof fetch);
  registerCenciTools(server as unknown as Parameters<typeof registerCenciTools>[0], {
    resource: binding.resource, authorize: async () => authorized ? { authorized: true, principal } : { authorized: false, error: "insufficient_scope" },
    getSession: async () => session, client,
  });
  assert.equal(handlers.size, 13);
  await handlers.get("cenci_consultar_maquina")!({ maquinaId: 1 });
  authorized = true;
  const missing = await handlers.get("cenci_consultar_maquina")!({ maquinaId: 1 });
  assert.equal(missing.structuredContent.error.code, "CENCI_SESSION_EXPIRED");
  assert.equal(calls, 0);
  session = "synthetic";
  assert.equal((await handlers.get("cenci_consultar_maquina")!({ maquinaId: 1 })).isError, undefined);
  assert.equal(calls, 1);
});
test("Cencihub health check probes without returning records and rejects failures", async () => {
  let status = 404;
  const client = new CenciClient((async (url: string | URL | Request, init?: RequestInit) => {
    assert.equal(String(url), "https://cencihubhomologacao.com.br/api/v1/maquina/0");
    assert.equal(init?.method, "GET");
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer synthetic");
    return Response.json({ status: true, private: "never returned" }, { status });
  }) as typeof fetch);
  const server = new McpServer({ name: "test", version: "1" });
  registerCenciTools(server, { resource: binding.resource, authorize: async () => ({ authorized: true, principal }), getSession: async () => "synthetic", client });
  const remote = new Client({ name: "test", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a); await remote.connect(b);
  try {
    const catalog = await remote.listTools();
    const health = catalog.tools.find(t => t.name === "cenci_health_check");
    assert.ok(health?.outputSchema);
    assert.equal(health.annotations?.readOnlyHint, true);
    const missingRoute = await remote.callTool({ name: "cenci_health_check", arguments: {} });
    assert.equal((missingRoute.structuredContent as { status: string }).status, "degraded");
    status = 422;
    const invalid = await remote.callTool({ name: "cenci_health_check", arguments: {} });
    assert.equal((invalid.structuredContent as { upstream: string }).upstream, "inconclusive");
    status = 200;
    const ok = await remote.callTool({ name: "cenci_health_check", arguments: {} });
    assert.equal((ok.structuredContent as { upstream: string }).upstream, "reachable");
    assert.doesNotMatch(JSON.stringify(ok), /never returned|synthetic/);
    status = 401;
    const expired = await remote.callTool({ name: "cenci_health_check", arguments: {} });
    assert.equal(expired.isError, true);
    assert.equal((expired.structuredContent as { error: { code: string } }).error.code, "CENCI_SESSION_EXPIRED");
  } finally { await remote.close(); await server.close(); }
});

test("Cencihub MCP wire returns structured success and upstream errors", async () => {
  const server = new McpServer({ name: "test", version: "1" });
  let status = 200;
  const client = new CenciClient((async () => Response.json(status === 200 ? { status: true, data: [{ id: 3, ip: "private" }] } : {}, { status })) as typeof fetch);
  registerCenciTools(server, { resource: binding.resource, authorize: async () => ({ authorized: true, principal }), getSession: async () => "synthetic", client });
  const remote = new Client({ name: "test", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a); await remote.connect(b);
  try {
    const ok = await remote.callTool({ name: "cenci_consultar_maquina", arguments: { maquinaId: 3 } });
    assert.deepEqual(ok.structuredContent, { data: [{ id: 3 }], truncated: false, pagination: null });
    status = 404;
    const missing = await remote.callTool({ name: "cenci_consultar_maquina", arguments: { maquinaId: 3 } });
    assert.equal(missing.isError, true);
    assert.equal((missing.structuredContent as { error: { code: string } }).error.code, "NOT_FOUND");
  } finally { await remote.close(); await server.close(); }
});
test("catalog, operation and machine search use documented paths and parameters", async () => {
  const calls: URL[] = [];
  const client = new CenciClient((async (url: string | URL | Request, init?: RequestInit) => {
    assert.equal(init?.method, "GET");
    calls.push(new URL(String(url)));
    return Response.json([{ status: true, data: [{ id: 3, descricao: "Synthetic", password: "private" }], current_page: 1, last_page: 2 }]);
  }) as typeof fetch);
  const handlers = new Map<string, (args: Record<string, unknown>) => Promise<any>>();
  const server = { registerTool(name: string, _config: unknown, handler: (args: Record<string, unknown>) => Promise<any>) { handlers.set(name, handler); } };
  registerCenciTools(server as unknown as Parameters<typeof registerCenciTools>[0], {
    resource: binding.resource, authorize: async () => ({ authorized: true, principal }), getSession: async () => "synthetic", client,
  });
  const catalogs: Record<string, string> = { fornecedores: "fornecedors", cargos: "cargos", centros_custos: "centro-custos", perfis: "perfils", turnos: "turnos", depositos: "depositos", grupos_produtos: "grupo-produtos", marcas: "marcas", medidas: "medidas", tipos_produtos: "tipo-produtos", tipos_contratos: "tipo-contratos", produtos_especificos: "produto-especifico", vinculos_produto_perfil: "produto-perfils", vinculos_produto_cargo: "produto-cargos", motivos_entrada: "motivo-entrada" };
  for (const [cadastro, path] of Object.entries(catalogs)) {
    const result = await handlers.get("cenci_listar_cadastros")!({ cadastro });
    assert.equal(calls.at(-1)?.pathname, "/api/v1/" + path);
    assert.deepEqual(result.structuredContent.data, [{ id: 3, descricao: "Synthetic" }]);
    if (cadastro !== "motivos_entrada") {
      await handlers.get("cenci_consultar_cadastro")!({ cadastro, id: 3 });
      assert.equal(calls.at(-1)?.pathname, "/api/v1/" + path + "/3");
    }
  }
  await handlers.get("cenci_listar_maquinas")!({ page: 2, per_page: 10, status: "all", search: "Local" });
  assert.deepEqual(Object.fromEntries(calls.at(-1)!.searchParams), { page: "2", per_page: "10", status: "all", search: "Local" });
  await handlers.get("cenci_consultar_produtos_maquina")!({ maquinaId: 3 });
  assert.equal(calls.at(-1)?.pathname, "/api/v1/maquina/3/produtos");
});
