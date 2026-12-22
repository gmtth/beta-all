import assert from "node:assert/strict";
import { test } from "node:test";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CenciClient, CenciError, cenciConfig, projectCenciData } from "../worker/cenci-client";
import { registerCenciTools } from "../worker/cenci-tools";
import { CENCIHUB_READ_SCOPE, oauthTokenFailure, supportsScopeRequest, MCP_CLIENT_ID } from "../app/oauth/clients";

const config = { baseUrl: "https://tenant.example.test/api/v1", email: "service@example.test", password: "synthetic-password" };

test("Cenci configuration requires HTTPS, a fixed API root and credentials", () => {
  assert.equal(cenciConfig({ CENCI_API_BASE_URL: "http://tenant.example.test/api/v1", CENCI_API_EMAIL: "x", CENCI_API_PASSWORD: "x" }), null);
  assert.equal(cenciConfig({ CENCI_API_BASE_URL: "https://tenant.example.test/api/v1?token=x", CENCI_API_EMAIL: "x", CENCI_API_PASSWORD: "x" }), null);
  assert.deepEqual(cenciConfig({ CENCI_API_BASE_URL: config.baseUrl, CENCI_API_EMAIL: config.email, CENCI_API_PASSWORD: config.password }), config);
});

test("Cenci login, refresh once after 401, projection and pagination", async () => {
  const calls: Array<{ method: string; path: string; authorization: string | null }> = [];
  let logins = 0;
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    const request = new Request(url, init);
    const path = new URL(request.url).pathname;
    calls.push({ method: request.method, path, authorization: request.headers.get("authorization") });
    assert.equal(init?.redirect, "error");
    if (path.endsWith("/auth/login")) {
      assert.deepEqual(await request.json(), { email: config.email, password: config.password });
      return Response.json({ status: true, access_token: "synthetic-token-" + ++logins, expires_in: 3600 });
    }
    if (logins === 1) return Response.json({}, { status: 401 });
    return Response.json({ status: true, data: { maquina_id: 42, usuario: "private", ip: "private", items: [{ produto_id: 1, quantidade_atual: 2, password: "private" }] }, current_page: 1, last_page: 2 });
  }) as typeof fetch;
  const client = new CenciClient(fetcher, () => config);
  const result = await client.get("/maquina/42/estoque");
  assert.deepEqual(result, { data: { maquina_id: 42, items: [{ produto_id: 1, quantidade_atual: 2 }] }, truncated: true, pagination: { current_page: 1, last_page: 2 } });
  assert.deepEqual(calls.map(({ method, path }) => [method, path]), [["POST", "/api/v1/auth/login"], ["GET", "/api/v1/maquina/42/estoque"], ["POST", "/api/v1/auth/login"], ["GET", "/api/v1/maquina/42/estoque"]]);
  assert.equal(calls[3].authorization, "Bearer synthetic-token-2");
  assert.equal(projectCenciData(Array.from({ length: 101 }, () => ({ id: 1 }))).truncated, true);
});

test("Cenci failures do not expose provider bodies or perform reads when unconfigured", async () => {
  const noConfig = new CenciClient((async () => { throw new Error("must not call"); }) as typeof fetch, () => null);
  await assert.rejects(noConfig.get("/produtos"), (error: unknown) => error instanceof CenciError && error.code === "NOT_CONFIGURED");
  const client = new CenciClient((async (url: string | URL | Request) => String(url).endsWith("/auth/login")
    ? Response.json({ status: true, access_token: "test" }) : Response.json({ message: "private" }, { status: 429 })) as typeof fetch, () => config);
  await assert.rejects(client.get("/produtos"), (error: unknown) => error instanceof CenciError && error.code === "RATE_LIMITED" && !error.message.includes("private"));
  const malformed = new CenciClient((async (url: string | URL | Request) => String(url).endsWith("/auth/login")
    ? Response.json({ status: true, access_token: "test" }) : Response.json({ status: false, message: "private" })) as typeof fetch, () => config);
  await assert.rejects(malformed.get("/produtos"), (error: unknown) => error instanceof CenciError && error.code === "UPSTREAM_UNAVAILABLE");
});

test("Cenci tools advertise only cencihub:read and deny access before upstream", async () => {
  const tools = new Map<string, { config: { securitySchemes: unknown }; handler: (args: Record<string, unknown>) => Promise<unknown> }>();
  const server = { registerTool(name: string, config: { securitySchemes: unknown }, handler: (args: Record<string, unknown>) => Promise<unknown>) { tools.set(name, { config, handler }); } };
  let calls = 0;
  const client = new CenciClient((async () => { calls++; throw new Error("unexpected"); }) as typeof fetch, () => config);
  registerCenciTools(server as unknown as Parameters<typeof registerCenciTools>[0], {
    resource: "https://example.test/mcp/", authorize: async () => ({ authorized: false, error: "insufficient_scope" }), client,
  });
  assert.equal(tools.size, 12);
  for (const { config: c } of tools.values()) assert.deepEqual(c.securitySchemes, [{ type: "oauth2", scopes: ["cencihub:read"] }]);
  await tools.get("cenci_consultar_maquina")!.handler({ maquinaId: 42 });
  assert.equal(calls, 0);
  assert.equal(supportsScopeRequest(MCP_CLIENT_ID, CENCIHUB_READ_SCOPE), true);
  assert.equal(oauthTokenFailure({ client_id: MCP_CLIENT_ID, scope: "movidesk:read", expires_at: Date.now() + 60000, user_email: "test@example.test", resource: "https://example.test/mcp/" }, [CENCIHUB_READ_SCOPE], "https://example.test/mcp/"), "insufficient_scope");
});
test("all seven Cenci tools call only their documented read endpoints", async () => {
  const paths: string[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    const parsed = new URL(String(url));
    if (parsed.pathname.endsWith("/auth/login")) return Response.json({ status: true, access_token: "synthetic", expires_in: 3600 });
    assert.equal(init?.method, "GET");
    paths.push(parsed.pathname + parsed.search);
    return Response.json({ status: true, data: [] });
  }) as typeof fetch;
  const handlers = new Map<string, (args: Record<string, unknown>) => Promise<unknown>>();
  const server = { registerTool(name: string, _config: unknown, handler: (args: Record<string, unknown>) => Promise<unknown>) { handlers.set(name, handler); } };
  registerCenciTools(server as unknown as Parameters<typeof registerCenciTools>[0], {
    resource: "https://example.test/mcp/",
    authorize: async () => ({ authorized: true, principal: { email: "test@example.test", role: "support", scopes: ["cencihub:read"] } } as never),
    client: new CenciClient(fetcher, () => config),
  });
  const cases: Array<[string, Record<string, unknown>]> = [
    ["cenci_consultar_estoque", { marca: "Sintética" }],
    ["cenci_consultar_maquina", { maquinaId: 42 }],
    ["cenci_consultar_estoque_maquina", { maquinaId: 42 }],
    ["cenci_consultar_avarias", { maquinaId: 42 }],
    ["cenci_consultar_ultimo_ressuprimento", { maquinaId: 42 }],
    ["cenci_consultar_dashboard_maquina", { maquinaId: 42 }],
    ["cenci_listar_produtos", {}],
  ];
  for (const [name, args] of cases) {
    const result = await handlers.get(name)!(args) as { isError?: boolean; structuredContent: unknown };
    assert.notEqual(result.isError, true, name);
    assert.deepEqual(result.structuredContent, { data: [], truncated: false, pagination: null });
  }
  assert.deepEqual(paths.map((path) => path.split("?")[0]), [
    "/api/v1/consulta-estoque", "/api/v1/maquina/42", "/api/v1/maquina/42/estoque",
    "/api/v1/maquina/42/avarias", "/api/v1/maquina/42/ressuprimento/ultimo",
    "/api/v1/maquina/42/dashboard", "/api/v1/produtos",
  ]);
  assert.equal(new URL(paths[0], config.baseUrl).searchParams.get("marca"), "Sintética");
  const unfiltered = await handlers.get("cenci_consultar_estoque")!({}) as { isError?: boolean };
  assert.notEqual(unfiltered.isError, true);
  assert.equal(paths.at(-1), "/api/v1/consulta-estoque");
  assert.equal(paths.length, 8);
});

test("Cenci MCP wire distinguishes success from upstream failure", async () => {
  const server = new McpServer({ name: "cenci-test", version: "1.0.0" });
  let status = 200;
  const fetcher = (async (url: string | URL | Request) => String(url).endsWith("/auth/login")
    ? Response.json({ status: true, access_token: "synthetic" })
    : Response.json(status === 200 ? { status: true, data: [{ id: 42, codigo_maquina: "SYNTHETIC", ip: "private" }] } : {}, { status })) as typeof fetch;
  registerCenciTools(server, { resource: "https://example.test/mcp/", authorize: async () => ({ authorized: true } as never), client: new CenciClient(fetcher, () => config) });
  const client = new Client({ name: "synthetic", version: "1.0.0" });
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const ok = await client.callTool({ name: "cenci_consultar_maquina", arguments: { maquinaId: 42 } });
    assert.notEqual(ok.isError, true);
    assert.deepEqual(ok.structuredContent, { data: [{ id: 42, codigo_maquina: "SYNTHETIC" }], truncated: false, pagination: null });
    status = 404;
    const missing = await client.callTool({ name: "cenci_consultar_maquina", arguments: { maquinaId: 42 } });
    assert.equal(missing.isError, true);
    assert.equal((missing.structuredContent as { error: { code: string } }).error.code, "NOT_FOUND");
  } finally { await client.close(); await server.close(); }
});

test("Cencihub catalog and operations use only fixed documented paths", async () => {
  const calls: string[] = [];
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(url)).pathname;
    if (path.endsWith("/auth/login")) return Response.json({ status: true, access_token: "synthetic" });
    assert.equal(init?.method, "GET");
    calls.push(path);
    return Response.json([{ status: true, data: [{ id: 3, descricao: "Synthetic", password: "private" }], current_page: 1, last_page: 2 }]);
  }) as typeof fetch;
  const handlers = new Map<string, (args: Record<string, unknown>) => Promise<unknown>>();
  const server = { registerTool(name: string, _config: unknown, handler: (args: Record<string, unknown>) => Promise<unknown>) { handlers.set(name, handler); } };
  registerCenciTools(server as unknown as Parameters<typeof registerCenciTools>[0], {
    resource: "https://example.test/mcp/", authorize: async () => ({ authorized: true } as never),
    client: new CenciClient(fetcher, () => config),
  });
  const catalogs = { fornecedores: "/fornecedors", cargos: "/cargos", centros_custos: "/centro-custos", perfis: "/perfils", turnos: "/turnos", depositos: "/depositos", grupos_produtos: "/grupo-produtos", marcas: "/marcas", medidas: "/medidas",
    tipos_produtos: "/tipo-produtos", tipos_contratos: "/tipo-contratos", produtos_especificos: "/produto-especifico",
    vinculos_produto_perfil: "/produto-perfils", vinculos_produto_cargo: "/produto-cargos", motivos_entrada: "/motivo-entrada" };
  for (const [cadastro, path] of Object.entries(catalogs)) {
    const result = await handlers.get("cenci_listar_cadastros")!({ cadastro }) as { structuredContent: unknown };
    assert.equal(calls.at(-1), "/api/v1" + path);
    assert.deepEqual(result.structuredContent, { data: [{ id: 3, descricao: "Synthetic" }], truncated: true, pagination: { current_page: 1, last_page: 2 } });
    if (cadastro !== "motivos_entrada") {
      await handlers.get("cenci_consultar_cadastro")!({ cadastro, id: 3 });
      assert.equal(calls.at(-1), "/api/v1" + path + "/3");
    }
  }
  for (const [operacao, path] of Object.entries({ maquinas: "/maquina", estoques: "/estoques", entradas_estoque: "/entrada-estoque" })) {
    await handlers.get("cenci_listar_operacao")!({ operacao });
    assert.equal(calls.at(-1), "/api/v1" + path);
  }
  for (const cadastro of ["produtos", "estoques"]) {
    await handlers.get("cenci_consultar_cadastro")!({ cadastro, id: 3 });
    assert.equal(calls.at(-1), "/api/v1/" + cadastro + "/3");
  }
});

test("Cencihub machine search sends documented pagination, status and local search", async () => {
  let requested: URL | undefined;
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    const parsed = new URL(String(url));
    if (parsed.pathname.endsWith("/auth/login")) return Response.json({ status: true, access_token: "synthetic" });
    assert.equal(init?.method, "GET");
    requested = parsed;
    return Response.json({ status: true, data: [{ id: 4, codigo_maquina: "SYNTHETIC", ip: "private", porta: "private" }], current_page: 2, last_page: 3, per_page: 10 });
  }) as typeof fetch;
  const handlers = new Map<string, (args: Record<string, unknown>) => Promise<unknown>>();
  const server = { registerTool(name: string, _config: unknown, handler: (args: Record<string, unknown>) => Promise<unknown>) { handlers.set(name, handler); } };
  registerCenciTools(server as unknown as Parameters<typeof registerCenciTools>[0], {
    resource: "https://example.test/mcp/", authorize: async () => ({ authorized: true } as never), client: new CenciClient(fetcher, () => config),
  });
  const result = await handlers.get("cenci_listar_maquinas")!({ page: 2, per_page: 10, status: "all", search: "Local" }) as { structuredContent: unknown };
  assert.equal(requested?.pathname, "/api/v1/maquina");
  assert.deepEqual(Object.fromEntries(requested!.searchParams), { page: "2", per_page: "10", status: "all", search: "Local" });
  assert.deepEqual(result.structuredContent, { data: [{ id: 4, codigo_maquina: "SYNTHETIC" }], truncated: true, pagination: { current_page: 2, last_page: 3, per_page: 10 } });
  await handlers.get("cenci_consultar_produtos_maquina")!({ maquinaId: 4 });
  assert.equal(requested?.pathname, "/api/v1/maquina/4/produtos");
});
