import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { exposeToolSecuritySchemes } from "../../../mcp/movidesk/worker/tool-security-schemes";
import { registerKnowledgeTools, type KnowledgeStore } from "../../../mcp/movidesk/worker/knowledge-tools";
import type { ToolSecurityScheme } from "../../../mcp/movidesk/worker/tool-security-schemes";
import { registerMovideskTools, type MovideskReader } from "../../../mcp/movidesk/worker/mcp-tools";
import { registerFeedbackTools } from "../../../mcp/movidesk/worker/feedback-tools";
import { registerWorkProcessTools } from "../../../mcp/movidesk/worker/work-process-tools";
import type { SupabaseWorkProcessStore } from "../../../mcp/movidesk/worker/supabase-work-processes";
import type { SupabaseFeedbackStore } from "../../../mcp/movidesk/worker/supabase-feedback";
import type { OAuthPrincipalAuthorization } from "../../../mcp/movidesk/app/oauth/_lib";
import { registerHealthTools } from "../../../mcp/movidesk/worker/health-tools";

function canonicalizeContract(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalizeContract);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0).map(([key, item]) => [key, canonicalizeContract(item)]));
  }
  return value;
}

test("tools/list emits the configured per-tool OAuth security schemes", async () => {
  const server = new McpServer({ name: "test", version: "1.0.0" });
  server.registerTool("ticket_read", {
    description: "Read a ticket",
    inputSchema: {},
    securitySchemes: [{ type: "oauth2", scopes: ["movidesk:read"] }],
  } as never, async () => ({ content: [{ type: "text", text: "ok" }] }));
  server.registerTool("sources_list", {
    description: "List sources",
    inputSchema: {},
    securitySchemes: [{ type: "oauth2", scopes: ["knowledge:read"] }],
  } as never, async () => ({ content: [{ type: "text", text: "ok" }] }));

  exposeToolSecuritySchemes(server, new Map([
    ["ticket_read", [{ type: "oauth2", scopes: ["movidesk:read"] }]],
    ["sources_list", [{ type: "oauth2", scopes: ["knowledge:read"] }]],
  ]));

  const listHandler = (server.server as unknown as {
    _requestHandlers: Map<string, (request: unknown, extra: unknown) => Promise<{ tools: Array<Record<string, unknown>> }>>;
  })._requestHandlers.get("tools/list");
  assert.ok(listHandler);
  const { tools } = await listHandler({ method: "tools/list", params: {} }, {});
  assert.deepEqual(tools.map(({ name, securitySchemes }) => ({ name, securitySchemes })), [
    { name: "ticket_read", securitySchemes: [{ type: "oauth2", scopes: ["movidesk:read"] }] },
    { name: "sources_list", securitySchemes: [{ type: "oauth2", scopes: ["knowledge:read"] }] },
  ]);
  await server.close();
});

test("tools/list exposes knowledge_search with only the knowledge:read scope", async () => {
  const server = new McpServer({ name: "test", version: "1.0.0" });
  const schemesByTool = new Map<string, ToolSecurityScheme[]>();
  const instrumented = {
    registerTool(name: string, config: unknown, handler: (...args: never[]) => Promise<unknown>) {
      const schemes = (config as { securitySchemes?: ToolSecurityScheme[] }).securitySchemes;
      if (schemes) schemesByTool.set(name, schemes);
      server.registerTool(name, config as never, handler as never);
    },
  };
  const reader: KnowledgeStore = {
    listSources: async () => [],
    searchRecords: async () => [],
    importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }),
  };
  registerKnowledgeTools(instrumented, reader, {
    resource: "https://iris.example/mcp/",
    authorizeRead: async () => ({ authorized: false, error: "invalid_token" }),
    authorizeImport: async () => ({ authorized: false, error: "invalid_token" }),
    getMovideskTicket: async () => null,
  });
  exposeToolSecuritySchemes(server, schemesByTool);

  const listHandler = (server.server as unknown as {
    _requestHandlers: Map<string, (request: unknown, extra: unknown) => Promise<{ tools: Array<Record<string, unknown>> }>>;
  })._requestHandlers.get("tools/list");
  assert.ok(listHandler);
  const { tools } = await listHandler({ method: "tools/list", params: {} }, {});
  assert.ok(schemesByTool.has("knowledge_search"), [...schemesByTool.keys()].join(", "));
  const search = tools.find(({ name }) => name === "knowledge_search");
  assert.ok(search);
  assert.deepEqual(search.securitySchemes, [{ type: "oauth2", scopes: ["knowledge:read"] }]);
  await server.close();
});

test("tools/list exposes record_feedback with the feedback:write scope", async () => {
  const server = new McpServer({ name: "test", version: "1.0.0" });
  const schemesByTool = new Map<string, ToolSecurityScheme[]>();
  const instrumented = {
    registerTool(name: string, config: unknown, handler: (...args: never[]) => Promise<unknown>) {
      const schemes = (config as { securitySchemes?: ToolSecurityScheme[] }).securitySchemes;
      if (schemes) schemesByTool.set(name, schemes);
      server.registerTool(name, config as never, handler as never);
    },
  };
  const authorizeWrite = async (): Promise<OAuthPrincipalAuthorization> => ({ authorized: false, error: "invalid_token" });
  registerFeedbackTools(instrumented as unknown as McpServer, { record: async () => ({ eventId: "unused", inserted: true }) } as SupabaseFeedbackStore, {
    resource: "https://iris.example/mcp/",
    authorizeWrite,
  });
  exposeToolSecuritySchemes(server, schemesByTool);

  const listHandler = (server.server as unknown as {
    _requestHandlers: Map<string, (request: unknown, extra: unknown) => Promise<{ tools: Array<Record<string, unknown>> }>>;
  })._requestHandlers.get("tools/list");
  assert.ok(listHandler);
  const { tools } = await listHandler({ method: "tools/list", params: {} }, {});
  assert.deepEqual(tools.map(({ name, securitySchemes }) => ({ name, securitySchemes })), [
    { name: "record_feedback", securitySchemes: [{ type: "oauth2", scopes: ["feedback:write"] }] },
  ]);
  await server.close();
});

test("tools/list exposes work process tools with their minimum knowledge scopes", async () => {
  const server = new McpServer({ name: "test", version: "1.0.0" });
  const schemesByTool = new Map<string, ToolSecurityScheme[]>();
  const instrumented = {
    registerTool(name: string, config: unknown, handler: (...args: never[]) => Promise<unknown>) {
      const schemes = (config as { securitySchemes?: ToolSecurityScheme[] }).securitySchemes;
      if (schemes) schemesByTool.set(name, schemes);
      server.registerTool(name, config as never, handler as never);
    },
  };
  registerWorkProcessTools(instrumented as unknown as McpServer, {} as SupabaseWorkProcessStore, {
    resource: "https://iris.example/mcp/",
    authorizeRead: async () => ({ authorized: false, error: "invalid_token" }),
    authorizeWrite: async () => ({ authorized: false, error: "invalid_token" }),
  });
  exposeToolSecuritySchemes(server, schemesByTool);

  const listHandler = (server.server as unknown as {
    _requestHandlers: Map<string, (request: unknown, extra: unknown) => Promise<{ tools: Array<Record<string, unknown>> }>>;
  })._requestHandlers.get("tools/list");
  assert.ok(listHandler);
  const { tools } = await listHandler({ method: "tools/list", params: {} }, {});
  assert.deepEqual(tools.map(({ name, securitySchemes }) => ({ name, securitySchemes })), [
    { name: "work_process_get", securitySchemes: [{ type: "oauth2", scopes: ["knowledge:read"] }] },
    { name: "work_process_list", securitySchemes: [{ type: "oauth2", scopes: ["knowledge:read"] }] },
    { name: "work_process_get_proposal", securitySchemes: [{ type: "oauth2", scopes: ["knowledge:read"] }] },
    { name: "work_process_list_proposals", securitySchemes: [{ type: "oauth2", scopes: ["knowledge:read"] }] },
    { name: "work_process_search", securitySchemes: [{ type: "oauth2", scopes: ["knowledge:read"] }] },
    { name: "work_process_submit_proposal", securitySchemes: [{ type: "oauth2", scopes: ["knowledge:write"] }] },
  ]);
  await server.close();
});

test("full MCP catalog preserves each tool's MVP metadata, minimum scope, and object schemas over Streamable HTTP", async () => {
  const server = new McpServer({ name: "catalog-contract", version: "1.0.0" });
  const schemesByTool = new Map<string, ToolSecurityScheme[]>();
  const instrumented = {
    registerTool(name: string, config: unknown, handler: (...args: never[]) => Promise<unknown>) {
      const schemes = (config as { securitySchemes?: ToolSecurityScheme[] }).securitySchemes;
      if (schemes) schemesByTool.set(name, schemes);
      server.registerTool(name, config as never, handler as never);
    },
  };
  const denied: OAuthPrincipalAuthorization = { authorized: false, error: "invalid_token" };
  const resource = "https://catalog.invalid/mcp/";
  const movidesk: MovideskReader = {
    getTicket: async () => null,
    searchTickets: async () => [],
    searchPeople: async () => [],
    listServices: async () => [],
  };
  const knowledge: KnowledgeStore = {
    listSources: async () => [],
    searchRecords: async () => [],
    importMovideskTicket: async () => ({ recordId: "synthetic", chunkCount: 0, outcome: "created" }),
  };
  registerMovideskTools(instrumented, movidesk, "synthetic-token");
  registerKnowledgeTools(instrumented, knowledge, {
    resource, authorizeRead: async () => denied, authorizeImport: async () => denied, getMovideskTicket: async () => null,
  });
  registerWorkProcessTools(instrumented as unknown as McpServer, {} as SupabaseWorkProcessStore, {
    resource, authorizeRead: async () => denied, authorizeWrite: async () => denied,
  });
  registerFeedbackTools(instrumented as unknown as McpServer, {} as SupabaseFeedbackStore, {
    resource, authorizeWrite: async () => denied,
  });
  registerHealthTools(instrumented as unknown as McpServer, { resource, authorize: async () => denied });
  exposeToolSecuritySchemes(server, schemesByTool);

  const serverTransport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: () => crypto.randomUUID() });
  await server.connect(serverTransport);
  const client = new Client({ name: "catalog-contract-client", version: "1.0.0" });
  let wireCatalog: Array<Record<string, unknown>> | undefined;
  const clientTransport = new StreamableHTTPClientTransport(new URL(resource), {
    fetch: async (input, init) => {
      const response = await serverTransport.handleRequest(new Request(input, init));
      if (init?.method === "POST") {
        const body = await response.clone().text();
        const payloads = body.split("\n").filter((line) => line.startsWith("data: ")).map((line) => JSON.parse(line.slice(6)) as { result?: { tools?: Array<Record<string, unknown>> } });
        const listed = payloads.find((payload) => payload.result?.tools);
        if (listed?.result?.tools) wireCatalog = listed.result.tools;
      }
      return response;
    },
  });
  await client.connect(clientTransport);
  try {
    const catalog = await client.listTools();
    assert.ok(wireCatalog, "tools/list is returned on the transport");
    for (const [name, field] of [["movidesk_search_people", "corporateName"], ["movidesk_list_services", "parentServiceId"]]) {
      const tool = catalog.tools.find((entry) => entry.name === name)!;
      const schema = JSON.stringify(tool.outputSchema);
      const record = (tool.outputSchema as { properties: { results: { items: { properties: Record<string, unknown> } } } }).properties.results.items.properties[field];
      assert.ok(record && JSON.stringify(record).includes('"null"'), name + "." + field + " accepts null on the wire");
      assert.ok(schema.includes(field));
    }
    const metricTool = catalog.tools.find(({ name }) => name === "movidesk_get_ticket_metrics")!;
    const properties = metricTool.inputSchema.properties as Record<string, { type?: string; default?: unknown; description?: string }>;
    for (const field of ["current_done", "historical_done"]) {
      assert.equal(properties[field]?.type, "boolean");
      assert.equal(properties[field]?.default, false);
      assert.ok(properties[field]?.description);
    }
    for (const field of ["current_skip", "historical_skip", "current_done", "historical_done"]) {
      assert.ok(metricTool.description?.includes(field), field + " documented for clients");
    }
    const expectedScopes: Record<string, string[]> = {
      movidesk_get_ticket: ["movidesk:read"],
      movidesk_get_ticket_timeline: ["movidesk:read"],
      movidesk_list_ticket_attachments: ["movidesk:read"],
      movidesk_get_attachment: ["movidesk:read"],
      movidesk_summarize_ticket: ["movidesk:read"],
      movidesk_classify_ticket_issue: ["movidesk:read"],
      movidesk_search_tickets: ["movidesk:read"],
      movidesk_get_backlog: ["movidesk:read"],
      movidesk_get_ticket_metrics: ["movidesk:read"],
      movidesk_list_open_tickets: ["movidesk:read"],
      movidesk_search_ticket_content: ["movidesk:read"],
      movidesk_find_similar_tickets: ["movidesk:read"],
      movidesk_detect_recurrent_issues: ["movidesk:read"],
      movidesk_search_people: ["movidesk:read"],
      movidesk_list_services: ["movidesk:read"],
      movidesk_list_statuses: ["movidesk:read"],
      movidesk_list_urgencies: ["movidesk:read"],
      movidesk_list_categories: ["movidesk:read"],
      movidesk_get_agent_teams: ["movidesk:read"],
      movidesk_get_person_assets: ["movidesk:read"],
      movidesk_get_ticket_custom_fields: ["movidesk:read"],
      movidesk_list_metadata: ["movidesk:read"],
      knowledge_list_sources: ["knowledge:read"],
      knowledge_search: ["knowledge:read"],
      knowledge_get_record: ["knowledge:read"],
      knowledge_import_movidesk_ticket: ["movidesk:read", "knowledge:write"],
      work_process_get: ["knowledge:read"],
      work_process_list: ["knowledge:read"],
      work_process_get_proposal: ["knowledge:read"],
      work_process_list_proposals: ["knowledge:read"],
      work_process_search: ["knowledge:read"],
      work_process_submit_proposal: ["knowledge:write"],
      record_feedback: ["feedback:write"],
      iris_health_check: ["movidesk:read"],
    };
    const readOnlyAnnotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
    const expectedAnnotations = Object.fromEntries(Object.keys(expectedScopes).map((name) => [
      name,
      name === "knowledge_import_movidesk_ticket"
        ? { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true }
        : name === "iris_health_check"
          ? { ...readOnlyAnnotations, openWorldHint: true }
        : name.startsWith("movidesk_")
          ? { ...readOnlyAnnotations, openWorldHint: true }
        : name === "work_process_submit_proposal" || name === "record_feedback"
          ? { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
        : readOnlyAnnotations,
    ]));
    assert.equal(catalog.tools.length, 34);
    assert.deepEqual(catalog.tools.map(({ name }) => name).sort(), Object.keys(expectedScopes).sort());
    assert.equal(catalog.tools.some(({ name }) => name === "beta_record_feedback"), false);
    const normalizedCatalog = [...wireCatalog].sort((left, right) => String(left.name) < String(right.name) ? -1 : String(left.name) > String(right.name) ? 1 : 0);
    const catalogTools = new Set(["movidesk_list_statuses", "movidesk_list_urgencies", "movidesk_list_categories"]);
    const existingCatalog = normalizedCatalog.filter(tool => !catalogTools.has(String(tool.name)));
    const newTools = new Set(["movidesk_get_agent_teams", "movidesk_get_person_assets", "movidesk_get_ticket_custom_fields"]);
    const getTicket = existingCatalog.find(tool => tool.name === "movidesk_get_ticket")!;
    const output = getTicket.outputSchema as { properties: { ticket: { properties: Record<string, unknown>; required?: string[] } } };
    for (const field of ["type", "justification", "serviceFirstLevelId"]) {
      assert.ok(output.properties.ticket.properties[field], field + " is declared");
      assert.ok(!output.properties.ticket.required?.includes(field), field + " remains optional");
    }
    const previousCatalog = existingCatalog.filter((tool) => !newTools.has(String(tool.name)));
    const previousFingerprint = createHash("sha256").update(JSON.stringify(canonicalizeContract(previousCatalog))).digest("hex");
    assert.equal(previousFingerprint, "20b00960f870219ae3270ae80c770b55fd48d598c44b5812756de30b703ecb45", "Existing tool contracts must match the reviewed baseline.");
    const catalogFingerprint = createHash("sha256").update(JSON.stringify(canonicalizeContract(existingCatalog))).digest("hex");
    assert.equal(catalogFingerprint, "3be8eec9be3bf8d1eedea1e664d827130d5a124e55bc40605a77ef93a52971d8", "MCP tool catalog contract changed; review the wire-contract diff before updating the pinned baseline.");
    for (const tool of catalog.tools) {
      const wireTool = wireCatalog.find(({ name }) => name === tool.name);
      assert.ok(wireTool, `${tool.name} is present in the raw wire manifest`);
      assert.deepEqual(wireTool.securitySchemes, [{ type: "oauth2", scopes: expectedScopes[tool.name] }], tool.name);
      assert.equal(typeof wireTool.title, "string", `${tool.name} publishes a human-readable title on the wire`);
      assert.ok(String(wireTool.title).trim().length > 0, `${tool.name} title is non-empty`);
      assert.equal(tool.inputSchema.type, "object", `${tool.name} input schema remains an object`);
      assert.ok(typeof tool.description === "string" && tool.description.length > 0, `${tool.name} description is present`);
      assert.ok(tool.description.length >= 120, `${tool.name} description teaches when/how to use it, not only its title`);
      const assertDescribed = (schema: unknown, path: string) => {
        if (!schema || typeof schema !== "object") return;
        const value = schema as Record<string, unknown>;
        if (value.properties && typeof value.properties === "object") {
          for (const [propertyName, propertySchema] of Object.entries(value.properties as Record<string, unknown>)) {
            const property = propertySchema as Record<string, unknown>;
            assert.ok(typeof property.description === "string" && property.description.trim().length > 0, `${tool.name}.${path}${propertyName} describes its purpose and use`);
            assertDescribed(property, `${path}${propertyName}.`);
          }
        }
        for (const key of ["items", "additionalProperties"]) if (value[key] && typeof value[key] === "object") assertDescribed(value[key], `${path}${key}.`);
        for (const key of ["anyOf", "oneOf", "allOf"]) if (Array.isArray(value[key])) (value[key] as unknown[]).forEach((part, index) => assertDescribed(part, `${path}${key}[${index}].`));
      };
      assertDescribed(tool.inputSchema, "");
      assert.equal(typeof wireTool.description, "string", `${tool.name} description is preserved on the wire`);
      assert.ok(String(wireTool.description).trim().length > 0, `${tool.name} wire description is non-empty`);
      assert.deepEqual(wireTool.inputSchema, tool.inputSchema, `${tool.name} input schema matches the serialized wire contract`);
      assert.ok(wireTool.outputSchema && typeof wireTool.outputSchema === "object", `${tool.name} publishes its output schema`);
      assert.equal((wireTool.outputSchema as { type?: unknown }).type, "object", `${tool.name} output schema is an object`);
      if (["iris_health_check", "movidesk_list_ticket_attachments", "movidesk_get_attachment", "movidesk_list_metadata", "movidesk_get_backlog", "movidesk_get_ticket_metrics", "movidesk_get_ticket", "movidesk_search_tickets", "movidesk_list_open_tickets", "movidesk_search_ticket_content", "movidesk_search_people", "movidesk_list_services", "movidesk_list_statuses", "movidesk_list_urgencies", "movidesk_list_categories", "movidesk_get_agent_teams", "movidesk_get_person_assets", "movidesk_get_ticket_custom_fields"].includes(tool.name)) assertDescribed(wireTool.outputSchema, "output.");
      assert.ok(wireTool.annotations && typeof wireTool.annotations === "object", `${tool.name} publishes annotations`);
      for (const key of ["readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"]) {
        assert.equal(typeof (wireTool.annotations as Record<string, unknown>)[key], "boolean", `${tool.name} declares ${key}`);
      }
      assert.deepEqual(wireTool.annotations, expectedAnnotations[tool.name], `${tool.name} annotations match its read/write and source-access behavior`);
      assert.deepEqual(
        Object.fromEntries(["name", "title", "description", "inputSchema", "outputSchema", "annotations", "_meta"]
          .filter((key) => key in wireTool)
          .map((key) => [key, wireTool[key]])),
        Object.fromEntries(["name", "title", "description", "inputSchema", "outputSchema", "annotations", "_meta"]
          .filter((key) => key in tool)
          .map((key) => [key, (tool as unknown as Record<string, unknown>)[key]])),
        `${tool.name} SDK and wire metadata stay aligned`,
      );
    }
    assert.ok("ticket_id" in (catalog.tools.find(({ name }) => name === "movidesk_get_ticket")!.inputSchema.properties ?? {}));
    assert.ok("query" in (catalog.tools.find(({ name }) => name === "knowledge_search")!.inputSchema.properties ?? {}));
    assert.ok("changes" in (catalog.tools.find(({ name }) => name === "work_process_submit_proposal")!.inputSchema.properties ?? {}));
    assert.ok("processId" in (catalog.tools.find(({ name }) => name === "work_process_get")!.inputSchema.properties ?? {}));
    assert.ok("status" in (catalog.tools.find(({ name }) => name === "work_process_list")!.inputSchema.properties ?? {}));
    assert.ok("context" in (catalog.tools.find(({ name }) => name === "record_feedback")!.inputSchema.properties ?? {}));
    const recurrenceWire = wireCatalog.find(({ name }) => name === "movidesk_detect_recurrent_issues")!;
    const recurrenceOutput = recurrenceWire.outputSchema as { properties: Record<string, any> };
    const group = recurrenceOutput.properties.groups.items as { type: string; properties: Record<string, any> };
    assert.equal(group.type, "object");
    assert.deepEqual(group.properties.trend.properties.direction.enum, ["rising", "falling", "stable", "insufficient_data"]);
    assert.equal(group.properties.statusCounts.additionalProperties.type, "number");
    assert.equal(group.properties.signalDetails.items.properties.fields.additionalProperties.type, "number");
    assert.equal(recurrenceOutput.properties.meta.properties.candidatePageIsolated.type, "boolean");
    const timelineOutput = wireCatalog.find(({ name }) => name === "movidesk_get_ticket_timeline")!.outputSchema as { properties: Record<string, any> };
    assert.equal(timelineOutput.properties.events.items.properties.sourceIndex.type, "integer");
    assert.equal(timelineOutput.properties.firstClientManifestation.anyOf[0].properties.hasAttachments.type, "boolean");
    const similarityOutput = wireCatalog.find(({ name }) => name === "movidesk_find_similar_tickets")!.outputSchema as { properties: Record<string, any> };
    assert.equal(similarityOutput.properties.results.items.properties.similarityScore.type, "number");
    assert.equal(similarityOutput.properties.results.items.properties.signalDetails.items.properties.weight.type, "number");
    for (const name of ["movidesk_search_tickets", "movidesk_search_people", "movidesk_list_services"]) {
      const output = wireCatalog.find(({ name: toolName }) => toolName === name)!.outputSchema as { properties: Record<string, any> };
      assert.deepEqual(output.properties.results.items.additionalProperties, {}, `${name} preserves selected and expanded upstream fields`);
    }
    for (const name of ["record_feedback", "knowledge_search", "movidesk_get_ticket"]) {
      const output = wireCatalog.find(({ name: toolName }) => toolName === name)!.outputSchema as { properties: Record<string, any> };
      const error = output.properties.error;
      if (!error) continue;
      assert.ok(error.properties.details.additionalProperties.$ref, `${name} error details reference the recursive JSON value schema`);
    }
  } finally {
    await client.close();
    await serverTransport.close();
    await server.close();
  }
});
