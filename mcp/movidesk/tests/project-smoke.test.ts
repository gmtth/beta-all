import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { OAuthPrincipalAuthorization } from "../app/oauth/_lib";
import { registerMovideskTools, type MovideskReader } from "../worker/mcp-tools";
import { registerKnowledgeTools, type KnowledgeSearchResult, type KnowledgeStore } from "../worker/knowledge-tools";
import {
  type SupabaseWorkProcessStore,
  type WorkProcessProposalInput,
  type WorkProcessSearchResult,
} from "../worker/supabase-work-processes";
import { registerWorkProcessTools } from "../worker/work-process-tools";

const resource = "https://smoke.invalid/mcp/";
const processId = "11111111-1111-4111-8111-111111111111";
const itemId = "22222222-2222-4222-8222-222222222222";
const proposalId = "33333333-3333-4333-8333-333333333333";
const supportPrincipal: OAuthPrincipalAuthorization = {
  authorized: true,
  principal: { email: "support@example.test", role: "support", userId: "support-1" },
};

type SmokeStore = Pick<SupabaseWorkProcessStore, "search" | "submit">;

async function connectMcpClient(
  store: SmokeStore,
  options: {
    authorizeRead?: () => Promise<OAuthPrincipalAuthorization>;
    authorizeWrite?: () => Promise<OAuthPrincipalAuthorization>;
  } = {},
) {
  const server = new McpServer({ name: "iris-project-smoke", version: "0.0.1" });
  registerWorkProcessTools(server, store as SupabaseWorkProcessStore, {
    resource,
    authorizeRead: options.authorizeRead ?? (async () => supportPrincipal),
    authorizeWrite: options.authorizeWrite ?? (async () => supportPrincipal),
  });
  const serverTransport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: () => crypto.randomUUID(),
  });
  await server.connect(serverTransport);
  const client = new Client({ name: "iris-project-smoke-client", version: "0.0.1" });
  const clientTransport = new StreamableHTTPClientTransport(new URL(resource), {
    fetch: (input, init) => serverTransport.handleRequest(new Request(input, init)),
  });
  await client.connect(clientTransport);

  return {
    client,
    close: async () => {
      await client.close();
      await serverTransport.close();
      await server.close();
    },
  };
}

async function connectKnowledgeMcpClient(
  store: Pick<KnowledgeStore, "listSources" | "searchRecords">,
) {
  const server = new McpServer({ name: "iris-knowledge-project-smoke", version: "0.0.1" });
  registerKnowledgeTools(server, store as KnowledgeStore, {
    resource,
    authorizeRead: async () => supportPrincipal,
    authorizeImport: async () => supportPrincipal,
    getMovideskTicket: async () => { throw new Error("Ticket access is outside this smoke."); },
  });
  const serverTransport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: () => crypto.randomUUID(),
  });
  await server.connect(serverTransport);
  const client = new Client({ name: "iris-knowledge-project-smoke-client", version: "0.0.1" });
  const clientTransport = new StreamableHTTPClientTransport(new URL(resource), {
    fetch: (input, init) => serverTransport.handleRequest(new Request(input, init)),
  });
  await client.connect(clientTransport);
  return {
    client,
    close: async () => {
      await client.close();
      await serverTransport.close();
      await server.close();
    },
  };
}

async function connectMovideskMcpClient(reader: Partial<MovideskReader>) {
  const server = new McpServer({ name: "iris-movidesk-project-smoke", version: "0.0.1" });
  registerMovideskTools(server, reader as MovideskReader, "synthetic-access-token");
  const serverTransport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: () => crypto.randomUUID(),
  });
  await server.connect(serverTransport);
  const client = new Client({ name: "iris-movidesk-project-smoke-client", version: "0.0.1" });
  const clientTransport = new StreamableHTTPClientTransport(new URL(resource), {
    fetch: (input, init) => serverTransport.handleRequest(new Request(input, init)),
  });
  await client.connect(clientTransport);
  return {
    client,
    close: async () => {
      await client.close();
      await serverTransport.close();
      await server.close();
    },
  };
}

test("project smoke: MCP discovery and approved-process search preserve the exact client scope", async () => {
  let received: { query: string; clientScopeKey: string | null; limit: number } | undefined;
  const approved: WorkProcessSearchResult = {
    processId,
    processTitle: "Processo de trabalho",
    itemId,
    itemKind: "exception",
    revisionNumber: 2,
    content: "Exceção sintética do cliente de teste.",
    classification: "internal",
    clientSpecific: true,
    approvedAt: "2026-12-03T12:00:00.000Z",
  };
  const store: SmokeStore = {
    search: async (query, clientScopeKey, limit) => {
      received = { query, clientScopeKey, limit };
      return [approved];
    },
    submit: async () => proposalId,
  };
  const session = await connectMcpClient(store);
  try {
    const listed = await session.client.listTools();
    const searchTool = listed.tools.find((tool) => tool.name === "work_process_search");
    assert.ok(searchTool);

    const result = await session.client.callTool({
      name: "work_process_search",
      arguments: { query: "  entrega do cliente  ", client: "Client Alpha", limit: 3 },
    });
    assert.equal(result.isError, undefined);
    assert.deepEqual(received, {
      query: "entrega do cliente",
      clientScopeKey: "vclient-s-valpha",
      limit: 4,
    });
    assert.deepEqual(result.structuredContent, { results: [approved], returned: 1, hasMore: false });
    assert.equal(approved.processTitle, "Processo de trabalho");
  } finally {
    await session.close();
  }
});

test("project smoke: approved-process search distinguishes an empty result from an unavailable source", async () => {
  const emptySession = await connectMcpClient({
    search: async () => [],
    submit: async () => proposalId,
  });
  try {
    const empty = await emptySession.client.callTool({
      name: "work_process_search",
      arguments: { query: "procedimento sem correspondência" },
    });
    assert.equal(empty.isError, undefined);
    assert.deepEqual(empty.structuredContent, { results: [], returned: 0, hasMore: false });
    assert.match(JSON.stringify(empty.content), /Nenhum processo aprovado correspondeu/);
  } finally {
    await emptySession.close();
  }

  const unavailableSession = await connectMcpClient({
    search: async () => { throw new Error("database password and private endpoint"); },
    submit: async () => proposalId,
  });
  try {
    const unavailable = await unavailableSession.client.callTool({
      name: "work_process_search",
      arguments: { query: "procedimento sem resposta da fonte" },
    });
    assert.equal(unavailable.isError, true);
    assert.equal(unavailable.structuredContent, undefined);
    assert.match(JSON.stringify(unavailable.content), /indisponível ou não configurada/);
    assert.doesNotMatch(JSON.stringify(unavailable), /database password|private endpoint/);
  } finally {
    await unavailableSession.close();
  }
});

test("project smoke: approved-process search caps the response and signals additional results over MCP", async () => {
  let requestedLimit = 0;
  const session = await connectMcpClient({
    search: async (_query, _clientScopeKey, limit) => {
      requestedLimit = limit;
      return Array.from({ length: limit }, (_, index) => ({
        processId,
        processTitle: "Processo sintético",
        itemId: `${index + 1}`.padStart(36, "2"),
        itemKind: "step",
        revisionNumber: 1,
        content: `Etapa sintética ${index + 1}.`,
        classification: "internal" as const,
        clientSpecific: false,
        approvedAt: "2026-12-03T12:00:00.000Z",
      }));
    },
    submit: async () => proposalId,
  });
  try {
    const result = await session.client.callTool({
      name: "work_process_search",
      arguments: { query: "processo sintético", limit: 2 },
    });
    assert.equal(requestedLimit, 3, "the source fetch includes one lookahead result");
    assert.equal(result.isError, undefined);
    assert.deepEqual(result.structuredContent, {
      results: [
        {
          processId, processTitle: "Processo sintético", itemId: "222222222222222222222222222222222221",
          itemKind: "step", revisionNumber: 1, content: "Etapa sintética 1.",
          classification: "internal", clientSpecific: false, approvedAt: "2026-12-03T12:00:00.000Z",
        },
        {
          processId, processTitle: "Processo sintético", itemId: "222222222222222222222222222222222222",
          itemKind: "step", revisionNumber: 1, content: "Etapa sintética 2.",
          classification: "internal", clientSpecific: false, approvedAt: "2026-12-03T12:00:00.000Z",
        },
      ],
      returned: 2,
      hasMore: true,
    });
    assert.match(JSON.stringify(result.content), /há mais resultados disponíveis/);
  } finally {
    await session.close();
  }
});

test("project smoke: knowledge tools preserve empty, truncated, and unavailable states over MCP", async () => {
  let searchMode: "empty" | "truncated" | "unavailable" = "empty";
  let requestedSearchLimit = 0;
  const evidence: KnowledgeSearchResult = {
    recordId: "33333333-3333-4333-8333-333333333331",
    externalId: "20260702000000016",
    protocol: "20260702000000016",
    recordType: "ticket",
    title: "Sintoma sintético",
    sourceName: "Movidesk",
    sourceCreatedAt: "2026-12-03T12:00:00.000Z",
    sectionTitle: "Descrição inicial",
    excerpt: "Trecho sintético de teste.",
    relevance: 0.9,
  };
  const session = await connectKnowledgeMcpClient({
    listSources: async (limit) => Array.from({ length: limit ?? 0 }, (_, index) => ({ id: `source-${index + 1}`, name: `Fonte sintética ${index + 1}` })),
    searchRecords: async (_query, limit) => {
      requestedSearchLimit = limit;
      if (searchMode === "unavailable") throw new Error("private database endpoint and password");
      if (searchMode === "empty") return [];
      return [evidence, { ...evidence, recordId: "44444444-4444-4444-8444-444444444444", externalId: "20260702000000017" }];
    },
  });
  try {
    const sources = await session.client.callTool({ name: "knowledge_list_sources", arguments: {} });
    assert.equal(sources.isError, undefined);
    assert.deepEqual(sources.structuredContent, {
      sources: Array.from({ length: 10 }, (_, index) => ({ id: `source-${index + 1}`, name: `Fonte sintética ${index + 1}` })),
      total: 10,
      truncated: true,
    });
    assert.match(JSON.stringify(sources.content), /podem existir mais fontes/);

    const empty = await session.client.callTool({
      name: "knowledge_search",
      arguments: { query: "sintoma sem correspondências", limit: 1 },
    });
    assert.equal(empty.isError, undefined);
    assert.deepEqual(empty.structuredContent, {
      query: "sintoma sem correspondências", mode: "lexical", results: [], returned: 0, truncated: false,
    });
    assert.match(JSON.stringify(empty.content), /não retornou correspondências/);

    searchMode = "truncated";
    const limited = await session.client.callTool({
      name: "knowledge_search",
      arguments: { query: "sintoma parecido", limit: 1 },
    });
    assert.equal(requestedSearchLimit, 2, "the knowledge source receives one lookahead result");
    assert.equal(limited.isError, undefined);
    assert.deepEqual(limited.structuredContent, {
      query: "sintoma parecido", mode: "lexical", results: [evidence], returned: 1, truncated: true,
    });
    assert.match(JSON.stringify(limited.content), /podem existir mais evidências/);

    searchMode = "unavailable";
    const unavailable = await session.client.callTool({
      name: "knowledge_search",
      arguments: { query: "sintoma sem acesso à base", limit: 1 },
    });
    assert.equal(unavailable.isError, true);
    assert.equal(unavailable.structuredContent, undefined);
    assert.match(JSON.stringify(unavailable.content), /indisponível ou não configurada/);
    assert.doesNotMatch(JSON.stringify(unavailable), /private database endpoint|password/);
  } finally {
    await session.close();
  }
});

test("project smoke: similar-ticket and recurrence tools preserve empty and paginated states over MCP", async () => {
  const ticket = (id: number, issue: string, detail: string) => ({
    id,
    protocol: String(id),
    subject: `${issue} ${detail}`,
    description: `${issue} ${detail}`,
    createdDate: "2026-11-12",
  });
  const tickets = [
    ticket(101, "sensoralpha", "offline"), ticket(102, "sensoralpha", "offline"),
    ticket(201, "printergamma", "jammed"), ticket(202, "printergamma", "jammed"),
  ];
  const reader: Partial<MovideskReader> = {
    getTicket: async (id) => tickets.find((item) => String(item.id) === id),
    searchTickets: async (params) => params.top === 100
      ? tickets.map(({ id, subject, createdDate }) => ({ id, subject, createdDate }))
      : tickets.map(({ id, subject, createdDate }) => ({ id, subject, createdDate })),
  };
  const session = await connectMovideskMcpClient(reader);
  try {
    const similar = await session.client.callTool({
      name: "movidesk_find_similar_tickets",
      arguments: { ticket_id: "101", top: 1, skip: 0 },
    });
    assert.notEqual(similar.isError, true);
    assert.equal((similar.structuredContent as { results: unknown[] }).results.length, 1);
    assert.equal((similar.structuredContent as { truncated: boolean }).truncated, true);
    assert.match(JSON.stringify(similar.content), /limitada pelo número de candidatos/i);

    const recurrence = await session.client.callTool({
      name: "movidesk_detect_recurrent_issues",
      arguments: { min_occurrences: 2, top: 1, skip: 0 },
    });
    assert.notEqual(recurrence.isError, true);
    assert.equal((recurrence.structuredContent as { returned: number }).returned, 1);
    assert.equal((recurrence.structuredContent as { hasMore: boolean }).hasMore, true);
    assert.match(JSON.stringify(recurrence.content), /mais grupos/i);
  } finally {
    await session.close();
  }

  const emptySession = await connectMovideskMcpClient({
    getTicket: async () => undefined,
    searchTickets: async () => [],
  });
  try {
    const similarEmpty = await emptySession.client.callTool({
      name: "movidesk_find_similar_tickets",
      arguments: { keyword: "sensor sem correspondência", top: 1, skip: 0 },
    });
    assert.notEqual(similarEmpty.isError, true);
    assert.deepEqual((similarEmpty.structuredContent as { results: unknown[] }).results, []);
    assert.equal((similarEmpty.structuredContent as { truncated: boolean }).truncated, false);

    const recurrenceEmpty = await emptySession.client.callTool({
      name: "movidesk_detect_recurrent_issues",
      arguments: { min_occurrences: 2, top: 1, skip: 0 },
    });
    assert.notEqual(recurrenceEmpty.isError, true);
    assert.deepEqual((recurrenceEmpty.structuredContent as { groups: unknown[] }).groups, []);
    assert.equal((recurrenceEmpty.structuredContent as { hasMore: boolean }).hasMore, false);
  } finally {
    await emptySession.close();
  }
});

test("project smoke: Movidesk tool failures remain errors without provider details over MCP", async () => {
  const session = await connectMovideskMcpClient({
    getTicket: async () => { throw new Error("HTTP 503 provider-secret private endpoint"); },
    searchTickets: async () => { throw new Error("HTTP 503 provider-secret private endpoint"); },
    searchPeople: async () => { throw new Error("HTTP 503 provider-secret private endpoint"); },
    listServices: async () => { throw new Error("HTTP 503 provider-secret private endpoint"); },
  });
  try {
    for (const [name, arguments_] of [
      ["movidesk_get_ticket", { ticket_id: "100" }],
      ["movidesk_get_ticket_timeline", { ticket_id: "100" }],
      ["movidesk_summarize_ticket", { ticket_id: "100" }],
      ["movidesk_classify_ticket_issue", { ticket_id: "100" }],
      ["movidesk_search_tickets", {}],
      ["movidesk_list_open_tickets", { created_date: "2026-12-01" }],
      ["movidesk_search_ticket_content", { keyword: "falha", id: "100" }],
      ["movidesk_find_similar_tickets", { keyword: "falha" }],
      ["movidesk_detect_recurrent_issues", { min_occurrences: 2 }],
      ["movidesk_search_people", {}],
      ["movidesk_list_services", {}],
    ] as const) {
      const result = await session.client.callTool({ name, arguments: arguments_ });
      assert.equal(result.isError, true, `${name} should remain an MCP error when Movidesk is unavailable`);
      assert.doesNotMatch(JSON.stringify(result), /provider-secret|private endpoint/);
      assert.match(JSON.stringify(result), /HTTP 503|upstream_search_failed|upstream_ticket_failed/i);
    }
  } finally {
    await session.close();
  }
});

test("project smoke: missing knowledge:read stops at the MCP boundary before touching the store", async () => {
  let searches = 0;
  const store: SmokeStore = {
    search: async () => { searches += 1; return []; },
    submit: async () => proposalId,
  };
  const denied: OAuthPrincipalAuthorization = { authorized: false, error: "insufficient_scope" };
  const session = await connectMcpClient(store, { authorizeRead: async () => denied });
  try {
    const result = await session.client.callTool({
      name: "work_process_search",
      arguments: { query: "processo de teste" },
    });
    assert.equal(result.isError, true);
    assert.match(JSON.stringify(result._meta), /insufficient_scope/);
    assert.equal(searches, 0);
  } finally {
    await session.close();
  }
});

test("project smoke: clear teaching submits a pending proposal without MCP elicitation and records its OAuth author", async () => {
  let submitted: { proposal: WorkProcessProposalInput; actorUserId: string; actorEmail: string } | undefined;
  const store: SmokeStore = {
    search: async () => [],
    submit: async (proposal, actorUserId, actorEmail) => {
      submitted = { proposal, actorUserId, actorEmail };
      return proposalId;
    },
  };
  const session = await connectMcpClient(store);
  try {
    const listed = await session.client.listTools();
    const submitTool = listed.tools.find((tool) => tool.name === "work_process_submit_proposal");
    assert.ok(submitTool);

    const result = await session.client.callTool({
      name: "work_process_submit_proposal",
      arguments: {
        proposed_process_title: "Processo sintético",
        change_summary: "Registrar orientação clara de teste.",
        idempotency_key: proposalId,
        changes: [{
          operation: "add_item",
          item_kind: "rule",
          content: "Orientação sintética para smoke local.",
          classification: "internal",
          client_scope_key: "Client Alpha",
        }],
      },
    });
    assert.equal(result.isError, undefined);
    assert.deepEqual(result.structuredContent, { submitted: true, proposal_id: proposalId, status: "pending" });
    assert.deepEqual(submitted, {
      proposal: {
        proposed_process_title: "Processo sintético",
        change_summary: "Registrar orientação clara de teste.",
        idempotency_key: proposalId,
        changes: [{
          operation: "add_item",
          item_kind: "rule",
          content: "Orientação sintética para smoke local.",
          classification: "internal",
          client_scope_key: "vclient-s-valpha",
        }],
      },
      actorUserId: "support-1",
      actorEmail: "support@example.test",
    });
  } finally {
    await session.close();
  }
});
