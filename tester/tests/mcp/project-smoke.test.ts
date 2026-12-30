import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { OAuthPrincipalAuthorization } from "../../../mcp/movidesk/app/oauth/_lib";
import { registerMovideskTools, type MovideskReader } from "../../../mcp/movidesk/worker/mcp-tools";
import { registerKnowledgeTools, type KnowledgeSearchResult, type KnowledgeStore } from "../../../mcp/movidesk/worker/knowledge-tools";
import { registerFeedbackTools } from "../../../mcp/movidesk/worker/feedback-tools";
import type { SupabaseFeedbackStore } from "../../../mcp/movidesk/worker/supabase-feedback";
import { KnowledgeImportError } from "../../../mcp/movidesk/worker/knowledge-import-errors";
import { InvalidKnowledgeResponseError } from "../../../mcp/movidesk/worker/knowledge-response-errors";
import {
  type SupabaseWorkProcessStore,
  type WorkProcessProposalInput,
  type WorkProcessSearchResult,
} from "../../../mcp/movidesk/worker/supabase-work-processes";
import { registerWorkProcessTools } from "../../../mcp/movidesk/worker/work-process-tools";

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
  store: Partial<KnowledgeStore>,
  getMovideskTicket: (id: string) => Promise<unknown> = async () => { throw new Error("Ticket access is outside this smoke."); },
) {
  const server = new McpServer({ name: "iris-knowledge-project-smoke", version: "0.0.1" });
  registerKnowledgeTools(server, store as KnowledgeStore, {
    resource,
    authorizeRead: async () => supportPrincipal,
    authorizeImport: async () => supportPrincipal,
    getMovideskTicket,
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

async function connectFeedbackMcpClient(
  record: SupabaseFeedbackStore["record"],
  suggestEventCluster: SupabaseFeedbackStore["suggestEventCluster"] = async () => ({ clusterId: "cluster-smoke", status: "suggested", inserted: true }),
) {
  const server = new McpServer({ name: "iris-feedback-project-smoke", version: "0.0.1" });
  registerFeedbackTools(server, { record, suggestEventCluster } as SupabaseFeedbackStore, {
    resource,
    authorizeWrite: async () => supportPrincipal,
  });
  const serverTransport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: () => crypto.randomUUID(),
  });
  await server.connect(serverTransport);
  const client = new Client({ name: "iris-feedback-project-smoke-client", version: "0.0.1" });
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
  let received: { query: string; clientScopeKey: string | null; limit: number; offset: number } | undefined;
  let searchCalls = 0;
  const approved: WorkProcessSearchResult = {
    processId,
    processTitle: "Processo do Cliente Alpha",
    processSummary: "Resumo autorizado",
    matchedIn: ["content"],
    itemId,
    itemKind: "exception",
    revisionNumber: 2,
    content: "Exceção sintética do cliente de teste.",
    classification: "internal",
    clientSpecific: true,
    approvedAt: "2026-12-03T12:00:00.000Z",
  };
  const store: SmokeStore = {
    search: async (query, clientScopeKey, limit, offset) => {
      searchCalls += 1;
      received = { query, clientScopeKey, limit, offset };
      return [approved];
    },
    submit: async () => proposalId,
  };
  const session = await connectMcpClient(store);
  try {
    const listed = await session.client.listTools();
    const searchTool = listed.tools.find((tool) => tool.name === "work_process_search");
    assert.ok(searchTool);
    assert.match(JSON.stringify(searchTool.outputSchema), /processTitle/);

    const result = await session.client.callTool({
      name: "work_process_search",
      arguments: { query: "  entrega do cliente  ", client: "Client Alpha", limit: 3 },
    });
    assert.equal(result.isError, undefined);
    assert.deepEqual(received, {
      query: "entrega do cliente",
      clientScopeKey: "vclient-s-valpha",
      limit: 4,
      offset: 0,
    });

    const invalidShortQuery = await session.client.callTool({
      name: "work_process_search",
      arguments: { query: "oi" },
    });
    assert.equal(invalidShortQuery.isError, true);
    assert.equal(searchCalls, 1, "short queries must be rejected before searching the store");
    assert.deepEqual(result.structuredContent, {
      results: [approved], returned: 1, hasMore: false, nextCursor: null, complete: true, truncated: false,
    });
    assert.equal(approved.processTitle, "Processo do Cliente Alpha");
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
    assert.deepEqual(empty.structuredContent, {
      results: [], returned: 0, hasMore: false, nextCursor: null, complete: true, truncated: false,
    });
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
    assert.equal(unavailable.structuredContent.error.code, "INTERNAL_ERROR");
    assert.equal(unavailable.structuredContent.error.origin, "knowledge_store");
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
        processSummary: "Resumo sintético",
        matchedIn: ["title", "content"],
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
    const nextCursor = (result.structuredContent as { nextCursor: unknown }).nextCursor;
    assert.equal(typeof nextCursor, "string");
    assert.deepEqual(result.structuredContent, {
      results: [
        {
          processId, processTitle: "Processo sintético", processSummary: "Resumo sintético", matchedIn: ["title", "content"], itemId: "222222222222222222222222222222222221",
          itemKind: "step", revisionNumber: 1, content: "Etapa sintética 1.",
          classification: "internal", clientSpecific: false, approvedAt: "2026-12-03T12:00:00.000Z",
        },
        {
          processId, processTitle: "Processo sintético", processSummary: "Resumo sintético", matchedIn: ["title", "content"], itemId: "222222222222222222222222222222222222",
          itemKind: "step", revisionNumber: 1, content: "Etapa sintética 2.",
          classification: "internal", clientSpecific: false, approvedAt: "2026-12-03T12:00:00.000Z",
        },
      ],
      returned: 2,
      hasMore: true,
      nextCursor,
      complete: false,
      truncated: false,
    });
    assert.match(JSON.stringify(result.content), /há mais resultados disponíveis/);
  } finally {
    await session.close();
  }
});

test("project smoke: knowledge tools preserve empty, truncated, and unavailable states over MCP", async () => {
  let searchMode: "empty" | "truncated" | "unavailable" = "empty";
  let requestedSearchLimit = 0;
  let searchCalls = 0;
  const evidence: KnowledgeSearchResult = {
    recordId: "33333333-3333-4333-8333-333333333331",
    externalId: "20260702000000016",
    protocol: "20260702000000016",
    recordType: "ticket",
    title: "Sintoma sintético",
    sourceId: "1",
    sourceName: "Movidesk",
    sourceCreatedAt: "2026-12-03T12:00:00.000Z",
    sourceUpdatedAt: "2026-12-03T12:00:00.000Z",
    importedAt: "2026-12-04T12:00:00.000Z",
    sectionTitle: "Descrição inicial",
    chunkOrdinal: 0,
    excerpt: "Trecho sintético de teste.",
    relevance: 0.9,
  };
  const session = await connectKnowledgeMcpClient({
    listSources: async (limit) => Array.from({ length: limit ?? 0 }, (_, index) => ({ id: `source-${index + 1}`, name: `Fonte sintética ${index + 1}` })),
    searchRecords: async (_query, limit) => {
      searchCalls += 1;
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
      nextCursor: null,
      complete: false,
    });
    assert.match(JSON.stringify(sources.content), /limite disponível/);

    const invalidQuery = await session.client.callTool({
      name: "knowledge_search",
      arguments: { query: "oi" },
    });
    assert.equal(invalidQuery.isError, true);
    assert.equal(searchCalls, 0, "invalid wire arguments must not reach the knowledge store");

    searchMode = "truncated";
    const successful = await session.client.callTool({
      name: "knowledge_search",
      arguments: { query: "sintoma com evidência", limit: 5 },
    });
    assert.equal(successful.isError, undefined);
    assert.deepEqual(successful.structuredContent, {
      query: "sintoma com evidência", mode: "lexical", results: [evidence, { ...evidence, recordId: "44444444-4444-4444-8444-444444444444", externalId: "20260702000000017" }], returned: 2, truncated: false, hasMore: false, nextCursor: null, complete: true,
    });
    assert.match(JSON.stringify(successful.content), /registro\(s\) correspondente/);

    searchMode = "empty";
    const empty = await session.client.callTool({
      name: "knowledge_search",
      arguments: { query: "sintoma sem correspondências", limit: 1 },
    });
    assert.equal(empty.isError, undefined);
    assert.deepEqual(empty.structuredContent, {
      query: "sintoma sem correspondências", mode: "lexical", results: [], returned: 0, truncated: false, hasMore: false, nextCursor: null, complete: true,
    });
    assert.match(JSON.stringify(empty.content), /não retornou correspondências/);

    searchMode = "truncated";
    const limited = await session.client.callTool({
      name: "knowledge_search",
      arguments: { query: "sintoma parecido", limit: 1 },
    });
    assert.equal(requestedSearchLimit, 2, "the knowledge source receives one lookahead result");
    assert.equal(limited.isError, undefined);
    assert.equal(limited.structuredContent.query, "sintoma parecido");
    assert.equal(limited.structuredContent.mode, "lexical");
    assert.deepEqual(limited.structuredContent.results, [evidence]);
    assert.equal(limited.structuredContent.returned, 1);
    assert.equal(limited.structuredContent.truncated, true);
    assert.equal(limited.structuredContent.hasMore, true);
    assert.equal(typeof limited.structuredContent.nextCursor, "string");
    assert.equal(limited.structuredContent.complete, false);
    assert.match(JSON.stringify(limited.content), /continue com nextCursor/);

    searchMode = "unavailable";
    const unavailable = await session.client.callTool({
      name: "knowledge_search",
      arguments: { query: "sintoma sem acesso à base", limit: 1 },
    });
    assert.equal(unavailable.isError, true);
    assert.equal(unavailable.structuredContent.error.code, "UPSTREAM_UNAVAILABLE");
    assert.equal(unavailable.structuredContent.error.origin, "knowledge_store");
    assert.ok(unavailable.structuredContent.error.traceId);
    assert.match(JSON.stringify(unavailable.content), /indisponível ou não configurada/);
    assert.doesNotMatch(JSON.stringify(unavailable), /private database endpoint|password/);
  } finally {
    await session.close();
  }
});

test("project smoke: knowledge sources and imports preserve safe invalid and unavailable states over MCP", async () => {
  const emptySession = await connectKnowledgeMcpClient({ listSources: async () => [], searchRecords: async () => [] });
  try {
    const empty = await emptySession.client.callTool({ name: "knowledge_list_sources", arguments: {} });
    assert.notEqual(empty.isError, true);
    assert.deepEqual(empty.structuredContent, { sources: [], total: 0, truncated: false, nextCursor: null, complete: true });
  } finally {
    await emptySession.close();
  }

  const invalidSession = await connectKnowledgeMcpClient({
    listSources: async () => [{ id: "", name: "provider-secret" }],
    searchRecords: async () => { throw new InvalidKnowledgeResponseError(); },
  });
  try {
    const invalid = await invalidSession.client.callTool({ name: "knowledge_list_sources", arguments: {} });
    assert.equal(invalid.isError, true);
    assert.match(JSON.stringify(invalid.content), /invalid_backend_response/);
    assert.doesNotMatch(JSON.stringify(invalid), /provider-secret|database password/);

    const malformedSearch = await invalidSession.client.callTool({
      name: "knowledge_search",
      arguments: { query: "sintoma sem resposta válida" },
    });
    assert.equal(malformedSearch.isError, true);
    assert.match(JSON.stringify(malformedSearch.content), /invalid_backend_response/);
    assert.doesNotMatch(JSON.stringify(malformedSearch), /Knowledge backend returned an invalid response/i);
  } finally {
    await invalidSession.close();
  }

  const unavailableSession = await connectKnowledgeMcpClient({
    listSources: async () => { throw new Error("database password and private endpoint"); },
    searchRecords: async () => [],
  });
  try {
    const unavailable = await unavailableSession.client.callTool({ name: "knowledge_list_sources", arguments: {} });
    assert.equal(unavailable.isError, true);
    assert.match(JSON.stringify(unavailable.content), /indisponível ou não configurada/);
    assert.doesNotMatch(JSON.stringify(unavailable), /database password|private endpoint/);
  } finally {
    await unavailableSession.close();
  }

  const importSession = await connectKnowledgeMcpClient(
    { listSources: async () => [], searchRecords: async () => [], importMovideskTicket: async () => { throw new Error("provider-secret private endpoint"); } },
    async () => ({ id: "12345", subject: "Sintoma sintético", description: "Conteúdo técnico sintético para teste." }),
  );
  try {
    const failedImport = await importSession.client.callTool({
      name: "knowledge_import_movidesk_ticket",
      arguments: { ticket_id: "12345" },
    });
    assert.equal(failedImport.isError, true);
    assert.match(JSON.stringify(failedImport.content), /diagnóstico: unexpected/);
    assert.doesNotMatch(JSON.stringify(failedImport), /provider-secret|private endpoint|Movidesk credential/);
  } finally {
    await importSession.close();
  }

  const missingTicketSession = await connectKnowledgeMcpClient(
    { listSources: async () => [], searchRecords: async () => [] },
    async () => { throw new KnowledgeImportError("ticket_not_found"); },
  );
  try {
    const missing = await missingTicketSession.client.callTool({
      name: "knowledge_import_movidesk_ticket",
      arguments: { ticket_id: "12345" },
    });
    assert.equal(missing.isError, true);
    assert.match(JSON.stringify(missing.content), /diagnóstico: ticket_not_found/);
    assert.doesNotMatch(JSON.stringify(missing), /provider-secret|private endpoint/);
  } finally {
    await missingTicketSession.close();
  }

  const mismatchedTicketSession = await connectKnowledgeMcpClient(
    { listSources: async () => [], searchRecords: async () => [] },
    async () => ({ id: "99999", protocol: "other-ticket", subject: "Chamado diferente", description: "Conteúdo sintético." }),
  );
  try {
    const mismatch = await mismatchedTicketSession.client.callTool({
      name: "knowledge_import_movidesk_ticket",
      arguments: { ticket_id: "12345" },
    });
    assert.equal(mismatch.isError, true);
    assert.match(JSON.stringify(mismatch.content), /diagnóstico: ticket_mismatch/);
    assert.doesNotMatch(JSON.stringify(mismatch), /Conteúdo sintético/);
  } finally {
    await mismatchedTicketSession.close();
  }

  let unavailableTicketLookups = 0;
  const unavailableTicketSession = await connectKnowledgeMcpClient(
    { listSources: async () => [], searchRecords: async () => [] },
    async () => {
      unavailableTicketLookups += 1;
      throw new KnowledgeImportError("movidesk_unavailable");
    },
  );
  try {
    const unavailable = await unavailableTicketSession.client.callTool({
      name: "knowledge_import_movidesk_ticket",
      arguments: { ticket_id: "12345" },
    });
    assert.equal(unavailable.isError, true);
    assert.match(JSON.stringify(unavailable.content), /diagnóstico: movidesk_unavailable/);
    assert.equal(unavailableTicketLookups, 1);
    assert.doesNotMatch(JSON.stringify(unavailable), /provider-secret|private endpoint/);
  } finally {
    await unavailableTicketSession.close();
  }

  let invalidTicketLookups = 0;
  const invalidTicketIdSession = await connectKnowledgeMcpClient(
    { listSources: async () => [], searchRecords: async () => [] },
    async () => {
      invalidTicketLookups += 1;
      return { id: "12345", subject: "Título sintético", description: "Conteúdo sintético." };
    },
  );
  try {
    const invalidId = await invalidTicketIdSession.client.callTool({
      name: "knowledge_import_movidesk_ticket",
      arguments: { ticket_id: "não-numérico" },
    });
    assert.equal(invalidId.isError, true);
    assert.match(JSON.stringify(invalidId.content), /Input validation error.*ticket_id deve conter apenas números/);
    assert.equal(invalidTicketLookups, 0, "invalid import IDs must be rejected before reading Movidesk");
  } finally {
    await invalidTicketIdSession.close();
  }

  let importedRecord: unknown;
  let importedBy: string | undefined;
  let fetchedId: string | undefined;
  const successfulImportSession = await connectKnowledgeMcpClient({
    listSources: async () => [],
    searchRecords: async () => [],
    importMovideskTicket: async (record, actorEmail) => {
      importedRecord = record;
      importedBy = actorEmail;
      return { recordId: "synthetic-record", chunkCount: 2, outcome: "created" };
    },
  }, async (id) => {
    fetchedId = id;
    return { id: "12345", subject: "Sintoma sintético", description: "Conteúdo técnico sintético para teste." };
  });
  try {
    const result = await successfulImportSession.client.callTool({
      name: "knowledge_import_movidesk_ticket",
      arguments: { ticket_id: "12345" },
    });
    assert.equal(result.isError, undefined);
    assert.deepEqual(result.structuredContent, { imported: true, outcome: "created", ticket_id: "12345", chunks: 2 });
    assert.equal(fetchedId, "12345");
    assert.equal(importedBy, "support@example.test");
    assert.equal(importedRecord && typeof importedRecord === "object" && "external_id" in importedRecord
      ? importedRecord.external_id
      : undefined, "12345");
  } finally {
    await successfulImportSession.close();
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
  let candidateSearchCalls = 0;
  const reader: Partial<MovideskReader> = {
    getTicket: async (id) => tickets.find((item) => String(item.id) === id),
    searchTickets: async (params) => {
      candidateSearchCalls += 1;
      return params.top === 100
        ? tickets.map(({ id, subject, createdDate }) => ({ id, subject, createdDate }))
        : tickets.map(({ id, subject, createdDate }) => ({ id, subject, createdDate }));
    },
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

    const queriesBeforeMissingSelector = candidateSearchCalls;
    const missingSimilaritySelector = await session.client.callTool({
      name: "movidesk_find_similar_tickets",
      arguments: {},
    });
    assert.equal(missingSimilaritySelector.isError, true);
    assert.match(JSON.stringify(missingSimilaritySelector.content), /Informe ticket_id ou keyword/);
    assert.equal(candidateSearchCalls, queriesBeforeMissingSelector, "missing selectors must stop before querying candidate tickets");

    const recurrence = await session.client.callTool({
      name: "movidesk_detect_recurrent_issues",
      arguments: { min_occurrences: 2, top: 1, skip: 0 },
    });
    assert.notEqual(recurrence.isError, true);
    assert.equal((recurrence.structuredContent as { returned: number }).returned, 1);
    assert.equal((recurrence.structuredContent as { hasMore: boolean }).hasMore, true);
    assert.match(JSON.stringify(recurrence.content), /mais grupos/i);

    const recurrenceSecondPage = await session.client.callTool({
      name: "movidesk_detect_recurrent_issues",
      arguments: { min_occurrences: 2, top: 1, skip: 1 },
    });
    assert.notEqual(recurrenceSecondPage.isError, true);
    assert.equal((recurrenceSecondPage.structuredContent as { skip: number }).skip, 1);
    assert.equal((recurrenceSecondPage.structuredContent as { returned: number }).returned, 1);
    assert.notDeepEqual((recurrenceSecondPage.structuredContent as { groups: unknown[] }).groups, (recurrence.structuredContent as { groups: unknown[] }).groups);

    const queriesBeforeInvalidThreshold = candidateSearchCalls;
    const invalidRecurrenceThreshold = await session.client.callTool({
      name: "movidesk_detect_recurrent_issues",
      arguments: { min_occurrences: 1 },
    });
    assert.equal(invalidRecurrenceThreshold.isError, true);
    assert.match(JSON.stringify(invalidRecurrenceThreshold), /Input validation error/);
    assert.equal(candidateSearchCalls, queriesBeforeInvalidThreshold, "invalid recurrence thresholds must stop before querying candidates");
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

test("project smoke: similar-ticket search advances through distinct candidate pages over MCP", async () => {
  const reference = { id: 900, protocol: "SYNTHETIC-900", subject: "Falha no sensor offline", description: "Sensor offline durante o processo." };
  const candidates = [
    { id: 901, protocol: "SYNTHETIC-901", subject: "Falha no sensor offline", description: "Sensor offline durante a partida." },
    { id: 902, protocol: "SYNTHETIC-902", subject: "Falha no sensor offline", description: "Sensor offline durante a calibração." },
  ];
  const requestedSkips: number[] = [];
  const session = await connectMovideskMcpClient({
    searchTickets: async (params) => {
      const skip = Number(params.skip ?? 0);
      requestedSkips.push(skip);
      return [candidates[skip === 0 ? 0 : 1]];
    },
    getTicket: async (id) => id === "900" ? reference : candidates.find((candidate) => String(candidate.id) === id),
  });
  try {
    const firstPage = await session.client.callTool({
      name: "movidesk_find_similar_tickets",
      arguments: { ticket_id: "900", top: 1, skip: 0 },
    });
    const secondPage = await session.client.callTool({
      name: "movidesk_find_similar_tickets",
      arguments: { ticket_id: "900", top: 1, skip: 1 },
    });
    assert.notEqual(firstPage.isError, true);
    assert.notEqual(secondPage.isError, true);
    assert.equal((firstPage.structuredContent as { results: Array<{ id: number }> }).results[0]?.id, 901);
    assert.equal((secondPage.structuredContent as { results: Array<{ id: number }> }).results[0]?.id, 902);
    assert.equal((secondPage.structuredContent as { skip: number }).skip, 1);
    assert.ok(requestedSkips.length > 1);
    assert.ok(requestedSkips.slice(0, requestedSkips.length / 2).every((skip) => skip === 0));
    assert.ok(requestedSkips.slice(requestedSkips.length / 2).every((skip) => skip === 1));
  } finally {
    await session.close();
  }
});

test("project smoke: similarity and recurrence expose partial source outcomes over MCP", async () => {
  const similarSession = await connectMovideskMcpClient({
    getTicket: async (id) => {
      if (id === "1001") return { id: 1001, protocol: "SYNTHETIC-1001", subject: "Falha no sensor", description: "Sensor offline durante a inicialização" };
      throw new Error("HTTP 502 provider-secret private endpoint");
    },
    searchTickets: async () => [{ id: 1002, subject: "Falha no sensor", createdDate: "2026-11-12" }],
  });
  try {
    const failedCandidate = await similarSession.client.callTool({
      name: "movidesk_find_similar_tickets",
      arguments: { ticket_id: "1001", top: 5, skip: 0 },
    });
    assert.equal(failedCandidate.isError, true);
    assert.equal((failedCandidate.structuredContent as { error: { code: string; origin: string; status: number; retryable: boolean } }).error.code, "UPSTREAM_UNAVAILABLE");
    assert.equal((failedCandidate.structuredContent as { error: { origin: string } }).error.origin, "movidesk_api");
    assert.equal((failedCandidate.structuredContent as { error: { status: number } }).error.status, 502);
    assert.equal((failedCandidate.structuredContent as { error: { retryable: boolean } }).error.retryable, true);
    assert.doesNotMatch(JSON.stringify(failedCandidate), /provider-secret|private endpoint/);
  } finally {
    await similarSession.close();
  }

  const recurrenceRows = [
    { id: 2001, protocol: "SYNTHETIC-2001", subject: "Falha sensor offline", description: "Falha sensor offline", createdDate: "2026-01-01" },
    { id: 2002, protocol: "SYNTHETIC-2002", subject: "Falha sensor offline", description: "Falha sensor offline", createdDate: "2026-02-01" },
    { id: 2003, protocol: "SYNTHETIC-2003", subject: "Falha sensor offline", description: "Falha sensor offline", createdDate: "2026-03-01" },
  ];
  const recurrenceSession = await connectMovideskMcpClient({
    searchTickets: async () => recurrenceRows.map(({ id, subject, createdDate }) => ({ id, subject, createdDate })),
    getTicket: async (id) => {
      if (id === "2002") throw new Error("HTTP 502 provider-secret private endpoint");
      return recurrenceRows.find((row) => String(row.id) === id);
    },
  });
  try {
    const partial = await recurrenceSession.client.callTool({
      name: "movidesk_detect_recurrent_issues",
      arguments: { min_occurrences: 2, top: 5, skip: 0 },
    });
    assert.notEqual(partial.isError, true);
    const metadata = (partial.structuredContent as { meta: { candidateCount: number; enrichedCount: number; enrichmentFailures: number; partial: boolean; partialReason?: string } }).meta;
    assert.equal(metadata.candidateCount, 3);
    assert.equal(metadata.enrichedCount, 2);
    assert.equal(metadata.enrichmentFailures, 1);
    assert.equal(metadata.partial, true);
    assert.match(metadata.partialReason ?? "", /somente os registros enriquecidos/);
    assert.doesNotMatch(JSON.stringify(partial), /provider-secret|private endpoint/);
  } finally {
    await recurrenceSession.close();
  }

  const candidatePage = Array.from({ length: 100 }, (_, index) => ({
    id: 3000 + index,
    protocol: `SYNTHETIC-${3000 + index}`,
    subject: "Falha sensor offline",
    description: "Falha sensor offline",
    createdDate: `2026-${String((index % 3) + 1).padStart(2, "0")}-01`,
  }));
  let requestedCandidateLimit: number | undefined;
  const cappedSession = await connectMovideskMcpClient({
    searchTickets: async (params) => {
      requestedCandidateLimit = Number(params.top);
      return candidatePage.map(({ id, subject, createdDate }) => ({ id, subject, createdDate }));
    },
    getTicket: async (id) => candidatePage.find((row) => String(row.id) === id),
  });
  try {
    const capped = await cappedSession.client.callTool({
      name: "movidesk_detect_recurrent_issues",
      arguments: { min_occurrences: 2, top: 1, skip: 0 },
    });
    assert.notEqual(capped.isError, true);
    assert.equal(requestedCandidateLimit, 8);
    const metadata = (capped.structuredContent as { meta: { candidateCount: number; maxCandidates: number; candidateTruncated: boolean; candidateNextSkip: number | null; candidateCoverageNote?: string } }).meta;
    assert.equal(metadata.candidateCount, 8);
    assert.equal(metadata.maxCandidates, 8);
    assert.equal(metadata.candidateTruncated, true);
    assert.equal(metadata.candidateNextSkip, 8);
    assert.match(metadata.candidateCoverageNote ?? "", /analisada isoladamente/);
  } finally {
    await cappedSession.close();
  }
});

test("project smoke: people and service searches preserve success, empty, and paginated states over MCP", async () => {
  let emptyResults = false;
  const personRows = [{ id: "person-1", name: "Pessoa sintética" }, { id: "person-2", name: "Outra pessoa sintética" }];
  const serviceRows = [{ id: "service-1", name: "Serviço sintético" }, { id: "service-2", name: "Outro serviço sintético" }];
  let peopleCalls = 0;
  let serviceCalls = 0;
  const session = await connectMovideskMcpClient({
    searchPeople: async (params) => {
      peopleCalls += 1;
      const skip = Number(params.skip ?? 0);
      return (emptyResults ? [] : personRows).slice(skip, skip + Number(params.top ?? 25));
    },
    listServices: async (params) => {
      serviceCalls += 1;
      const skip = Number(params.skip ?? 0);
      return (emptyResults ? [] : serviceRows).slice(skip, skip + Number(params.top ?? 25));
    },
  });
  try {
    for (const [name, expected] of [
      ["movidesk_search_people", personRows],
      ["movidesk_list_services", serviceRows],
    ] as const) {
      const arguments_ = name === "movidesk_search_people" ? { id: "person-1", top: 5 } : { name: "Serviço sintético", top: 5 };
      const result = await session.client.callTool({ name, arguments: arguments_ });
      assert.equal(result.isError, undefined);
      assert.deepEqual(result.structuredContent, { results: expected, truncated: false }, name);
    }

    emptyResults = true;
    for (const [name, arguments_] of [["movidesk_search_people", { id: "person-1" }], ["movidesk_list_services", { name: "Serviço sintético" }]] as const) {
      const result = await session.client.callTool({ name, arguments: arguments_ });
      assert.equal(result.isError, undefined);
      assert.deepEqual(result.structuredContent, { results: [], truncated: false }, name);
    }

    emptyResults = false;
    const peoplePage = await session.client.callTool({ name: "movidesk_search_people", arguments: { id: "person-1", top: 1 } });
    assert.deepEqual(peoplePage.structuredContent, { results: [personRows[0]], truncated: true });
    assert.match(JSON.stringify(peoplePage.content), /página atingiu o limite/i);

    const servicePage = await session.client.callTool({ name: "movidesk_list_services", arguments: { name: "Serviço sintético", page_size: 1 } });
    assert.deepEqual(servicePage.structuredContent, { results: [serviceRows[0]], truncated: true });
    assert.match(JSON.stringify(servicePage.content), /página atingiu o limite/i);

    const peopleSecondPage = await session.client.callTool({ name: "movidesk_search_people", arguments: { id: "person-1", top: 1, skip: 1 } });
    assert.deepEqual(peopleSecondPage.structuredContent, { results: [personRows[1]], truncated: true });

    const servicesSecondPage = await session.client.callTool({ name: "movidesk_list_services", arguments: { name: "Serviço sintético", page_size: 1, page: 2 } });
    assert.deepEqual(servicesSecondPage.structuredContent, { results: [serviceRows[1]], truncated: true });

    const callsBeforeInvalid = [peopleCalls, serviceCalls];
    const invalidPeopleCriteria = await session.client.callTool({ name: "movidesk_search_people", arguments: { active: true } });
    const invalidServiceCriteria = await session.client.callTool({ name: "movidesk_list_services", arguments: { active: true } });
    assert.equal(invalidPeopleCriteria.isError, true);
    assert.equal(invalidServiceCriteria.isError, true);
    const invalidPeoplePage = await session.client.callTool({ name: "movidesk_search_people", arguments: { top: 0 } });
    const invalidServicePage = await session.client.callTool({ name: "movidesk_list_services", arguments: { page_size: 0 } });
    assert.equal(invalidPeoplePage.isError, true);
    assert.equal(invalidServicePage.isError, true);
    assert.deepEqual([peopleCalls, serviceCalls], callsBeforeInvalid, "invalid page sizes must stop before calling Movidesk");
  } finally {
    await session.close();
  }
});

test("project smoke: open-ticket listing preserves empty and truncated pages with date/status filters over MCP", async () => {
  let mode: "empty" | "truncated" = "empty";
  let received: Record<string, unknown> | undefined;
  let searchCalls = 0;
  const openTicket = { id: 801, protocol: "SYNTHETIC-801", subject: "Chamado aberto sintético", baseStatus: "InProgress" };
  const secondOpenTicket = { id: 802, protocol: "SYNTHETIC-802", subject: "Segundo chamado sintético", baseStatus: "InProgress" };
  const session = await connectMovideskMcpClient({
    searchTickets: async (params) => {
      searchCalls += 1;
      received = params;
      return mode === "empty" ? [] : [openTicket, secondOpenTicket].slice(Number(params.skip ?? 0), Number(params.skip ?? 0) + Number(params.top ?? 25));
    },
  });
  try {
    const empty = await session.client.callTool({
      name: "movidesk_list_open_tickets",
      arguments: { created_date: "2026-11-12", top: 5 },
    });
    assert.equal(empty.isError, undefined);
    assert.deepEqual(empty.structuredContent, { results: [], truncated: false });
    assert.equal(received?.from_date, "2026-11-12");
    assert.equal(received?.to_date, "2026-11-12");
    assert.equal(received?.date_field, "createdDate");
    assert.equal(received?.filter, "baseStatus ne 'Resolved' and baseStatus ne 'Closed' and baseStatus ne 'Canceled'");
    assert.equal(received?.orderby, "createdDate desc");

    mode = "truncated";
    const page = await session.client.callTool({
      name: "movidesk_list_open_tickets",
      arguments: { created_date: "2026-11-12", top: 1 },
    });
    assert.equal(page.isError, undefined);
    assert.deepEqual(page.structuredContent, { results: [openTicket], truncated: true });
    assert.match(JSON.stringify(page.content), /página atingiu o limite/i);

    const secondPage = await session.client.callTool({
      name: "movidesk_list_open_tickets",
      arguments: { created_date: "2026-11-12", top: 2, skip: 1 },
    });
    assert.deepEqual(secondPage.structuredContent, { results: [secondOpenTicket], truncated: false });
    assert.equal(received?.skip, 1);

    const callsBeforeInvalid = searchCalls;
    const invalidPage = await session.client.callTool({
      name: "movidesk_list_open_tickets",
      arguments: { created_date: "2026-11-12", top: 0 },
    });
    assert.equal(invalidPage.isError, true);
    assert.equal(searchCalls, callsBeforeInvalid, "invalid page size must stop before calling Movidesk");
  } finally {
    await session.close();
  }
});

test("project smoke: ticket lookup, timeline, summary, and classification distinguish evidence from no ticket over MCP", async () => {
  const completeTicket = {
    id: 6280,
    protocol: "SYNTHETIC-6280",
    subject: "Máquina inoperante",
    description: "A máquina parou e não liga.",
    category: "Equipamento",
    status: "Aguardando",
    actions: [
      { id: 62800, description: "Reinício da máquina realizado", createdDate: "2026-11-12T09:00:00Z", createdBy: "Equipe", attachments: [{ fileName: "diagnostico.log", path: "A1B2C3D4E5F60718", createdDate: "2026-11-12T09:01:00Z" }] },
      { description: "Aguardar confirmação da visita técnica", createdDate: "2026-11-12T10:00:00Z", createdBy: "Equipe" },
    ],
  };
  const incompleteTicket = {
    id: 6281,
    subject: "Dúvida sintética",
    description: "O terminal inicia e apaga após dois segundos.",
    historyIncomplete: true,
  };
  const fetchedTicketIds: string[] = [];
  const session = await connectMovideskMcpClient({
    getTicket: async (id) => {
      fetchedTicketIds.push(id);
      return id === "6280" ? completeTicket : id === "6281" ? incompleteTicket : null;
    },
    searchTickets: async () => [],
  });
  try {
    const ticket = await session.client.callTool({ name: "movidesk_get_ticket", arguments: { ticket_id: "6280" } });
    assert.equal(ticket.isError, undefined);
    assert.equal((ticket.structuredContent as { ticket: { id: number } }).ticket.id, 6280);

    const timeline = await session.client.callTool({ name: "movidesk_get_ticket_timeline", arguments: { ticket_id: "6280" } });
    assert.equal(timeline.isError, undefined);
    assert.equal((timeline.structuredContent as { events: unknown[] }).events.length, 2);

    const attachments = await session.client.callTool({ name: "movidesk_list_ticket_attachments", arguments: { ticket_id: "6280" } });
    assert.equal(attachments.isError, undefined);
    const listedAttachments = attachments.structuredContent as { attachments: Array<{ fileName: string; interactionId: string }> };
    assert.equal(listedAttachments.attachments[0].fileName, "diagnostico.log");
    assert.equal(listedAttachments.attachments[0].interactionId, "62800");

    const summary = await session.client.callTool({ name: "movidesk_summarize_ticket", arguments: { ticket_id: "6280" } });
    assert.equal(summary.isError, undefined);
    assert.match((summary.structuredContent as { reportedProblem: string }).reportedProblem, /máquina parou/i);

    const classification = await session.client.callTool({ name: "movidesk_classify_ticket_issue", arguments: { ticket_id: "6280" } });
    assert.equal(classification.isError, undefined);
    assert.equal((classification.structuredContent as { officialCategory: string }).officialCategory, "Equipamento");
    assert.equal((classification.structuredContent as { category: string }).category, "máquina inoperante");
    assert.ok((classification.structuredContent as { evidence: string[] }).evidence.some((item) => /Máquina inoperante/i.test(item)));

    const emptyTimeline = await session.client.callTool({ name: "movidesk_get_ticket_timeline", arguments: { ticket_id: "6281" } });
    assert.equal(emptyTimeline.isError, undefined);
    assert.deepEqual((emptyTimeline.structuredContent as { events: unknown[] }).events, []);

    const incompleteSummary = await session.client.callTool({ name: "movidesk_summarize_ticket", arguments: { ticket_id: "6281" } });
    assert.equal(incompleteSummary.isError, undefined);
    assert.equal((incompleteSummary.structuredContent as { incomplete: boolean }).incomplete, true);
    assert.match((incompleteSummary.structuredContent as { reportedProblem: string }).reportedProblem, /apaga após dois segundos/i);

    const insufficientClassification = await session.client.callTool({ name: "movidesk_classify_ticket_issue", arguments: { ticket_id: "6281" } });
    assert.equal(insufficientClassification.isError, undefined);
    assert.deepEqual((insufficientClassification.structuredContent as { categories: string[] }).categories, []);
    assert.equal((insufficientClassification.structuredContent as { category: string }).category, "não classificado");
    assert.equal((insufficientClassification.structuredContent as { confidence: string }).confidence, "low");

    const callsBeforeInvalidIds = fetchedTicketIds.length;
    for (const name of [
      "movidesk_get_ticket", "movidesk_get_ticket_timeline", "movidesk_summarize_ticket", "movidesk_classify_ticket_issue",
    ] as const) {
      const invalid = await session.client.callTool({ name, arguments: { ticket_id: "id-inválido" } });
      assert.equal(invalid.isError, true, `${name} rejects a non-numeric ticket ID`);
      assert.doesNotMatch(JSON.stringify(invalid), /private endpoint|provider-secret/);
    }
    assert.equal(fetchedTicketIds.length, callsBeforeInvalidIds, "invalid ticket IDs must be rejected before Movidesk access");

    for (const [name, args] of [
      ["movidesk_get_ticket", { ticket_id: "9999" }],
      ["movidesk_get_ticket_timeline", { ticket_id: "9999" }],
      ["movidesk_summarize_ticket", { ticket_id: "9999" }],
      ["movidesk_classify_ticket_issue", { ticket_id: "9999" }],
    ] as const) {
      const missing = await session.client.callTool({ name, arguments: args });
      assert.equal(missing.isError, true, `${name} must not turn a missing ticket into an empty success`);
      assert.doesNotMatch(JSON.stringify(missing), /private endpoint|provider-secret/);
    }
  } finally {
    await session.close();
  }
});

test("project smoke: summary and classification keep their configured field and text limits over MCP", async () => {
  const ticket = {
    id: 950,
    protocol: "SYNTHETIC-950",
    subject: "Máquina inoperante",
    description: "A máquina não liga.",
    actions: Array.from({ length: 30 }, (_, index) => ({
      description: `Verificamos teste sintético ${index} ${"x".repeat(600)}`,
      htmlDescription: `<div data-person-role="agent">Verificamos teste sintético ${index} ${"x".repeat(600)}</div>`,
    })),
  };
  const session = await connectMovideskMcpClient({ getTicket: async () => ticket });
  try {
    const timelineResult = await session.client.callTool({ name: "movidesk_get_ticket_timeline", arguments: { ticket_id: "950" } });
    assert.equal(timelineResult.isError, undefined);
    const timeline = timelineResult.structuredContent as { events: Array<{ summary: string }> };
    assert.equal(timeline.events.length, 30);
    assert.ok(timeline.events.every((event) => event.summary.length > 500), "timeline retains complete action text until a truncation contract is approved");

    const summaryResult = await session.client.callTool({ name: "movidesk_summarize_ticket", arguments: { ticket_id: "950" } });
    assert.equal(summaryResult.isError, undefined);
    const summary = summaryResult.structuredContent as {
      actionsTaken: string[];
      evidence: string[];
      hypotheses: string[];
      pendingItems: string[];
    };
    assert.equal(summary.actionsTaken.length, 20);
    assert.ok(summary.evidence.length <= 20);
    assert.ok(summary.hypotheses.length <= 20);
    assert.ok(summary.pendingItems.length <= 20);
    for (const value of [...summary.actionsTaken, ...summary.evidence, ...summary.hypotheses, ...summary.pendingItems]) {
      assert.ok(value.length <= 500, `summary field is capped at 500 characters (got ${value.length})`);
    }

    const classificationResult = await session.client.callTool({ name: "movidesk_classify_ticket_issue", arguments: { ticket_id: "950" } });
    assert.equal(classificationResult.isError, undefined);
    const classification = classificationResult.structuredContent as { categories: string[]; evidence: string[] };
    assert.ok(classification.categories.length <= 1);
    assert.ok(classification.evidence.length <= 20);
    assert.ok(classification.evidence.every((value) => value.length <= 500));
  } finally {
    await session.close();
  }
});

test("project smoke: ticket search preserves success, empty, invalid, and truncated wire results", async () => {
  let emptyResults = false;
  let searchCalls = 0;
  let lastRequestedTop: number | undefined;
  let lastRequestedSkip = 0;
  const tickets = [
    { id: 101, protocol: "SYNTHETIC-101", subject: "Falha sintética no sensor" },
    { id: 102, protocol: "SYNTHETIC-102", subject: "Falha sintética no módulo" },
  ];
  const session = await connectMovideskMcpClient({
    searchTickets: async (params) => {
      searchCalls += 1;
      lastRequestedTop = Number(params.top ?? 25);
      lastRequestedSkip = Number(params.skip ?? 0);
      return (emptyResults ? [] : tickets).slice(lastRequestedSkip, lastRequestedSkip + Number(params.top ?? 25));
    },
  });
  try {
    const typical = await session.client.callTool({
      name: "movidesk_search_tickets",
      arguments: { keyword: "falha", top: 5 },
    });
    assert.equal(typical.isError, undefined);
    assert.deepEqual(typical.structuredContent, { results: tickets, truncated: false });

    emptyResults = true;
    const empty = await session.client.callTool({
      name: "movidesk_search_tickets",
      arguments: { keyword: "sem correspondência", top: 5 },
    });
    assert.equal(empty.isError, undefined);
    assert.deepEqual(empty.structuredContent, { results: [], truncated: false });

    const callsBeforeInvalid = searchCalls;
    const invalid = await session.client.callTool({
      name: "movidesk_search_tickets",
      arguments: { top: 0 },
    });
    assert.equal(invalid.isError, true);
    assert.equal(searchCalls, callsBeforeInvalid, "invalid pagination must not reach Movidesk");

    emptyResults = false;
    const page = await session.client.callTool({
      name: "movidesk_search_tickets",
      arguments: { keyword: "falha", top: 1 },
    });
    assert.equal(page.isError, undefined);
    assert.equal(lastRequestedTop, 1);
    assert.deepEqual(page.structuredContent, { results: [tickets[0]], truncated: true });

    const secondPage = await session.client.callTool({
      name: "movidesk_search_tickets",
      arguments: { keyword: "falha", top: 1, skip: 1 },
    });
    assert.equal(secondPage.isError, undefined);
    assert.equal(lastRequestedSkip, 1);
    assert.deepEqual(secondPage.structuredContent, { results: [tickets[1]], truncated: true });
    assert.notDeepEqual((secondPage.structuredContent as { results: unknown[] }).results, (page.structuredContent as { results: unknown[] }).results);
  } finally {
    await session.close();
  }
});

test("project smoke: ticket-content search distinguishes a match, no match, and missing scope over MCP", async () => {
  let detailHasMatch = true;
  let candidateSearchCalls = 0;
  let requestedCandidateTop: number | undefined;
  const detailCalls: string[] = [];
  const session = await connectMovideskMcpClient({
    searchTickets: async (params) => {
      candidateSearchCalls += 1;
      assert.equal(params.id, "501");
      requestedCandidateTop = Number(params.top);
      return [{ id: 501, protocol: "SYNTHETIC-501", subject: "Falha sintética" }];
    },
    getTicket: async (id) => {
      detailCalls.push(id);
      return {
        id: 501,
        protocol: "SYNTHETIC-501",
        subject: "Falha sintética no sensor",
        description: detailHasMatch ? "Temperatura alta no equipamento." : "Inspeção visual sem anomalia.",
      };
    },
  });
  try {
    const match = await session.client.callTool({
      name: "movidesk_search_ticket_content",
      arguments: { id: "501", keyword: "temperatura alta" },
    });
    assert.equal(match.isError, undefined);
    assert.deepEqual(match.structuredContent, {
      keyword: "temperatura alta",
      results: [{ id: 501, protocol: "SYNTHETIC-501", subject: "Falha sintética no sensor", matchedIn: ["initialDescription"], matchedText: "Temperatura alta no equipamento.", matchedTextTruncated: false }],
      total: 1,
      candidateCount: 1,
      candidateSkip: 0,
      candidatePageSize: 25,
      candidateTruncated: false,
      candidatePageIsolated: true,
      truncated: false,
    });

    detailHasMatch = false;
    const empty = await session.client.callTool({
      name: "movidesk_search_ticket_content",
      arguments: { id: "501", keyword: "temperatura alta" },
    });
    assert.equal(empty.isError, undefined);
    assert.deepEqual(empty.structuredContent, { keyword: "temperatura alta", results: [], total: 0, candidateCount: 1, candidateSkip: 0, candidatePageSize: 25, candidateTruncated: false, candidatePageIsolated: true, truncated: false });

    const fullCandidatePage = await session.client.callTool({
      name: "movidesk_search_ticket_content",
      arguments: { id: "501", keyword: "inspeção visual", top: 1, skip: 0 },
    });
    assert.notEqual(fullCandidatePage.isError, true);
    assert.equal(requestedCandidateTop, 1);
    assert.equal((fullCandidatePage.structuredContent as { truncated: boolean }).truncated, true);
    assert.match(JSON.stringify(fullCandidatePage.content), /página de candidatos atingiu o limite/i);

    const callsBeforeMissingScope = candidateSearchCalls;
    const missingScope = await session.client.callTool({
      name: "movidesk_search_ticket_content",
      arguments: { keyword: "temperatura alta" },
    });
    assert.equal(missingScope.isError, true);
    assert.match(JSON.stringify(missingScope.content), /critério de escopo/);
    assert.equal(candidateSearchCalls, callsBeforeMissingScope, "missing scope must stop before querying candidate tickets");

    const invalidKeyword = await session.client.callTool({
      name: "movidesk_search_ticket_content",
      arguments: { id: "501", keyword: "" },
    });
    assert.equal(invalidKeyword.isError, true);
    assert.match(JSON.stringify(invalidKeyword), /Input validation error/);
    assert.equal(candidateSearchCalls, callsBeforeMissingScope, "invalid keywords must stop before querying candidate tickets");
    assert.deepEqual(detailCalls, ["501", "501", "501"]);
  } finally {
    await session.close();
  }
});

test("project smoke: ticket-content search advances through distinct candidate pages over MCP", async () => {
  const candidates = [
    { id: 611, protocol: "SYNTHETIC-611", subject: "Sensor offline no primeiro caso" },
    { id: 612, protocol: "SYNTHETIC-612", subject: "Sensor offline no segundo caso" },
  ];
  const requestedSkips: number[] = [];
  const session = await connectMovideskMcpClient({
    searchTickets: async (params) => {
      const skip = Number(params.skip ?? 0);
      requestedSkips.push(skip);
      return [candidates[skip === 0 ? 0 : 1]];
    },
    getTicket: async (id) => {
      const candidate = candidates.find((row) => String(row.id) === id);
      return candidate && { ...candidate, description: "O sensor ficou offline durante a inspeção." };
    },
  });
  try {
    const firstPage = await session.client.callTool({
      name: "movidesk_search_ticket_content",
      arguments: { keyword: "offline", owner_team: "Equipe Alfa", top: 1, skip: 0 },
    });
    const secondPage = await session.client.callTool({
      name: "movidesk_search_ticket_content",
      arguments: { keyword: "offline", owner_team: "Equipe Alfa", top: 1, skip: 1 },
    });
    assert.notEqual(firstPage.isError, true);
    assert.notEqual(secondPage.isError, true);
    assert.equal((firstPage.structuredContent as { results: Array<{ id: number }> }).results[0]?.id, 611);
    assert.equal((secondPage.structuredContent as { results: Array<{ id: number }> }).results[0]?.id, 612);
    assert.deepEqual(requestedSkips, [0, 1]);
  } finally {
    await session.close();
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
      ["movidesk_search_people", { id: "100" }],
      ["movidesk_list_services", { id: "100" }],
    ] as const) {
      const result = await session.client.callTool({ name, arguments: arguments_ });
      assert.equal(result.isError, true, `${name} should remain an MCP error when Movidesk is unavailable`);
      assert.doesNotMatch(JSON.stringify(result), /provider-secret|private endpoint/);
      assert.match(JSON.stringify(result), /HTTP 503|upstream_search_failed|upstream_ticket_failed|UPSTREAM_UNAVAILABLE/i);
      if (["movidesk_search_tickets", "movidesk_list_open_tickets", "movidesk_search_people", "movidesk_list_services"].includes(name)) {
        assert.equal((result.structuredContent as { error?: { code?: string } } | undefined)?.error?.code, "UPSTREAM_UNAVAILABLE", name);
      }
    }
  } finally {
    await session.close();
  }
});

test("project smoke: malformed ticket, people, and service collections are safe MCP errors", async () => {
  const session = await connectMovideskMcpClient({
    searchTickets: async () => ({ results: "provider-secret" }) as never,
    searchPeople: async () => null as never,
    listServices: async () => ({ error: "provider-secret" }) as never,
  });
  try {
    for (const [name, args] of [
      ["movidesk_search_tickets", { top: 5, skip: 0 }],
      ["movidesk_list_open_tickets", { created_date: "2026-11-12", top: 5, skip: 0 }],
      ["movidesk_search_people", { id: "synthetic-person", top: 5, skip: 0 }],
      ["movidesk_list_services", { name: "synthetic-service", page_size: 5 }],
    ] as const) {
      const result = await session.client.callTool({ name, arguments: args });
      assert.equal(result.isError, true, `${name} must reject a malformed collection`);
      assert.match(JSON.stringify(result), /invalid_upstream_response/);
      assert.doesNotMatch(JSON.stringify(result), /provider-secret/);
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
    assert.match(submitTool.description ?? "", /proposed_process_summary/);
    assert.match(submitTool.description ?? "", /síntese curta e fiel/);
    assert.match(submitTool.inputSchema.properties?.proposed_process_summary?.description ?? "", /Obrigatório ao criar processo novo/);

    const result = await session.client.callTool({
      name: "work_process_submit_proposal",
      arguments: {
        proposed_process_title: "Processo sintético",
        proposed_process_summary: "Orientação sintética para o processo de teste.",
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
        proposed_process_summary: "Orientação sintética para o processo de teste.",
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

test("project smoke: proposal submission errors stay sanitized over MCP", async () => {
  const session = await connectMcpClient({
    search: async () => [],
    submit: async () => { throw new Error("database password and private endpoint"); },
  });
  try {
    const result = await session.client.callTool({
      name: "work_process_submit_proposal",
      arguments: {
        proposed_process_title: "Processo sintético",
        proposed_process_summary: "Orientação sintética para o processo de teste.",
        change_summary: "Registrar orientação clara de teste.",
        idempotency_key: proposalId,
        changes: [{
          operation: "add_item",
          item_kind: "rule",
          content: "Orientação sintética para smoke local.",
          classification: "internal",
        }],
      },
    });
    assert.equal(result.isError, true);
    assert.match(JSON.stringify(result.content), /Não foi possível registrar a proposta/);
    assert.doesNotMatch(JSON.stringify(result), /database password|private endpoint/);
  } finally {
    await session.close();
  }
});

test("project smoke: invalid proposal arguments are rejected over MCP without writing", async () => {
  let submissions = 0;
  const session = await connectMcpClient({
    search: async () => [],
    submit: async () => { submissions += 1; return proposalId; },
  });
  try {
    const result = await session.client.callTool({
      name: "work_process_submit_proposal",
      arguments: {},
    });
    assert.equal(result.isError, true);
    assert.ok(result.content?.some((item) => item.type === "text" && item.text.trim().length > 0));
    assert.equal(submissions, 0);
    assert.doesNotMatch(JSON.stringify(result), /database password|private endpoint/);
  } finally {
    await session.close();
  }
});

test("project smoke: new process without summary is rejected over MCP before writing", async () => {
  let submissions = 0;
  const session = await connectMcpClient({
    search: async () => [],
    submit: async () => { submissions += 1; return proposalId; },
  });
  try {
    const result = await session.client.callTool({
      name: "work_process_submit_proposal",
      arguments: {
        proposed_process_title: "Processo sintético",
        change_summary: "Registrar orientação clara de teste.",
        idempotency_key: proposalId,
        changes: [{ operation: "add_item", item_kind: "rule", content: "Regra sintética.", classification: "internal" }],
      },
    });
    assert.equal(result.isError, true);
    assert.match(JSON.stringify(result.content), /preencha proposed_process_summary/);
    assert.equal(submissions, 0);
  } finally {
    await session.close();
  }
});

test("project smoke: feedback success and storage failure remain clear over MCP", async () => {
  const previousFlag = process.env.FEEDBACK_CAPTURE_ENABLED;
  process.env.FEEDBACK_CAPTURE_ENABLED = "true";
  try {
    let invalidWrites = 0;
    const invalidFeedback = await connectFeedbackMcpClient(async () => {
      invalidWrites += 1;
      return { eventId: "unexpected", inserted: true };
    });
    try {
      const rejected = await invalidFeedback.client.callTool({
        name: "record_feedback",
        arguments: {
          idempotency_key: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          event_type: "feedback",
          category: "answer_quality",
          signal_source: "observed_task_outcome",
          feedback_polarity: "negative",
          friction_level: 1,
          context: {
            goal_summary: "Obter resposta sintética",
            observed_outcome: "A resposta ficou incompleta",
            identified_gap: "Faltou uma evidência",
            evidence_refs: ["movidesk:125"],
          },
        },
      });
      assert.equal(rejected.isError, true);
      assert.match(JSON.stringify(rejected.content), /incompletos ou excedem os limites/);
      assert.equal(invalidWrites, 0, "semantically invalid feedback must not reach storage");
    } finally {
      await invalidFeedback.close();
    }

    const success = await connectFeedbackMcpClient(async () => ({ eventId: "synthetic-event", inserted: true }));
    try {
      const result = await success.client.callTool({
        name: "record_feedback",
        arguments: {
          idempotency_key: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          event_type: "feedback",
          category: "answer_quality",
          signal_source: "explicit_user",
          feedback_polarity: "negative",
          friction_level: 1,
          context: {
            goal_summary: "Obter resposta sintética",
            observed_outcome: "A resposta ficou incompleta",
            identified_gap: "Faltou uma evidência",
            evidence_refs: ["movidesk:123"],
          },
        },
      });
      assert.notEqual(result.isError, true, JSON.stringify(result));
      assert.deepEqual(result.structuredContent, { recorded: true, duplicate: false, cluster_suggestion_status: "not_requested" });
    } finally {
      await success.close();
    }

    let clusterWrites = 0;
    const clustered = await connectFeedbackMcpClient(
      async () => ({ eventId: "synthetic-cluster-event", inserted: true }),
      async (_eventId, _actorId, suggestion) => {
        clusterWrites += 1;
        assert.equal(suggestion.clusterKey, "missing_process_condition");
        return { clusterId: "synthetic-cluster", status: "linked_confirmed", inserted: true };
      },
    );
    try {
      const result = await clustered.client.callTool({
        name: "record_feedback",
        arguments: {
          idempotency_key: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          event_type: "self_diagnosis", category: "knowledge_coverage", signal_source: "agent_self_report",
          friction_level: 0, frustration_evidence: "none", reason_category: "missing_information",
          context: { goal_summary: "Sintético", observed_outcome: "Faltou informação", identified_gap: "Condição ausente", evidence_refs: [] },
          cluster_suggestion: { cluster_key: "missing_process_condition", label: "Falta condição", summary: "Condição necessária ausente", confidence: 0.86 },
        },
      });
      assert.notEqual(result.isError, true, JSON.stringify(result));
      assert.deepEqual(result.structuredContent, { recorded: true, duplicate: false, cluster_suggestion_status: "linked_confirmed" });
      assert.equal(clusterWrites, 1);
    } finally {
      await clustered.close();
    }

    const failure = await connectFeedbackMcpClient(async () => { throw new Error("database password and private endpoint"); });
    try {
      const result = await failure.client.callTool({
        name: "record_feedback",
        arguments: {
          idempotency_key: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          event_type: "feedback",
          category: "answer_quality",
          signal_source: "explicit_user",
          feedback_polarity: "negative",
          friction_level: 1,
          context: {
            goal_summary: "Obter resposta sintética",
            observed_outcome: "A resposta ficou incompleta",
            identified_gap: "Faltou uma evidência",
            evidence_refs: ["movidesk:124"],
          },
        },
      });
      assert.equal(result.isError, true);
      assert.match(JSON.stringify(result.content), /Não foi possível registrar este feedback/);
      assert.doesNotMatch(JSON.stringify(result), /database password|private endpoint/);
    } finally {
      await failure.close();
    }
  } finally {
    if (previousFlag === undefined) delete process.env.FEEDBACK_CAPTURE_ENABLED;
    else process.env.FEEDBACK_CAPTURE_ENABLED = previousFlag;
  }
});

test("people and services preserve nullable upstream fields in MCP output", async () => {
  const session = await connectMovideskMcpClient({
    searchPeople: async () => [{ id: 42, businessName: "Pessoa sintética", corporateName: null }],
    listServices: async () => [{ id: 42, name: "Serviço sintético", parentServiceId: null }],
  });
  try {
    for (const [name, args, expected] of [
      ["movidesk_search_people", { id: "42" }, { id: 42, businessName: "Pessoa sintética", corporateName: null }],
      ["movidesk_list_services", { id: "42" }, { id: 42, name: "Serviço sintético", parentServiceId: null }],
    ] as const) {
      const result = await session.client.callTool({ name, arguments: args });
      assert.notEqual(result.isError, true, name);
      assert.deepEqual(result.structuredContent, { results: [expected], truncated: false }, name);
    }
  } finally { await session.close(); }
});
