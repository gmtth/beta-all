import assert from "node:assert/strict";
import { test } from "node:test";
import { registerKnowledgeTools, type KnowledgeStore } from "../../../mcp/movidesk/worker/knowledge-tools";
import type { OAuthPrincipalAuthorization } from "../../../mcp/movidesk/app/oauth/_lib";
import { McpAuthorizationFailure } from "../../../mcp/movidesk/worker/oauth-auth-challenge";
import { KnowledgeImportError } from "../../../mcp/movidesk/worker/knowledge-import-errors";
import { buildMovideskKnowledgeRecord, resolveMovideskTicketIdentifier } from "../../../mcp/movidesk/worker/knowledge-ingest";
import { InvalidKnowledgeResponseError, KnowledgeBackendError } from "../../../mcp/movidesk/worker/knowledge-response-errors";

type RegisteredTool = { config: any; handler: (args: unknown) => Promise<any> };

const authorized: OAuthPrincipalAuthorization = { authorized: true, principal: { email: "analista@example.com", role: "support" } };
const invalidToken: OAuthPrincipalAuthorization = { authorized: false, error: "invalid_token" };
const insufficientScope: OAuthPrincipalAuthorization = { authorized: false, error: "insufficient_scope" };

function setup(reader: KnowledgeStore, authorizeRead: () => Promise<OAuthPrincipalAuthorization>, authorizeImport: () => Promise<OAuthPrincipalAuthorization> = async () => invalidToken, getMovideskTicket: (id: string) => Promise<unknown> = async () => null) {
  const tools = new Map<string, RegisteredTool>();
  const server = { registerTool(name: string, config: any, handler: (args: unknown) => Promise<any>) { tools.set(name, { config, handler }); } };
  registerKnowledgeTools(server, reader, { resource: "https://iris.example/mcp/", authorizeRead, authorizeImport, getMovideskTicket });
  return tools;
}

test("knowledge_list_sources returns only bounded source summaries to authorized callers", async () => {
  const tools = setup({ searchRecords: async () => [], listSources: async () => [{ id: "movidesk", name: "Movidesk" }], importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => authorized);
  const registered = tools.get("knowledge_list_sources")!;
  assert.deepEqual(registered.config.securitySchemes, [{ type: "oauth2", scopes: ["knowledge:read"] }]);
  assert.equal(registered.config.annotations.readOnlyHint, true);
  assert.equal(registered.config.annotations.destructiveHint, false);
  assert.deepEqual(await registered.handler({}), {
    content: [{ type: "text", text: "1 fonte(s) listada(s)." }],
    structuredContent: { sources: [{ id: "movidesk", name: "Movidesk" }], total: 1, truncated: false, nextCursor: null, complete: true },
  });
});

test("knowledge_list_sources returns index and sync status and binds the next page to its limit", async () => {
  const calls: Array<{ limit: number; afterId: number | null }> = [];
  const tools = setup({
    listSources: async () => [], searchRecords: async () => [], importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }),
    listSourcePage: async (limit, afterId) => {
      calls.push({ limit, afterId });
      return afterId === null
        ? { sources: [{ id: "2", name: "Movidesk", active: true, indexStatus: "indexed", syncStatus: "not_checked", indexedRecordCount: 10, indexedChunkCount: 40, lastImportedAt: "2026-12-01T00:00:00.000Z", latestSourceUpdatedAt: "2026-11-30T00:00:00.000Z" }], hasMore: true }
        : { sources: [{ id: "3", name: "Documentos", active: true, indexStatus: "empty", syncStatus: "not_checked", indexedRecordCount: 0, indexedChunkCount: 0, lastImportedAt: null, latestSourceUpdatedAt: null }], hasMore: false };
    },
  }, async () => authorized);
  const registered = tools.get("knowledge_list_sources")!;
  const first = await registered.handler({ limit: 1 });
  assert.equal(first.structuredContent.sources[0].syncStatus, "not_checked");
  assert.equal(first.structuredContent.sources[0].indexedRecordCount, 10);
  assert.equal(first.structuredContent.complete, false);
  const second = await registered.handler({ limit: 1, cursor: first.structuredContent.nextCursor });
  assert.deepEqual(calls, [{ limit: 1, afterId: null }, { limit: 1, afterId: 2 }]);
  assert.equal(second.structuredContent.sources[0].id, "3");
  assert.equal(second.structuredContent.complete, true);
});

test("knowledge_list_sources fails closed without knowledge:read authorization", async () => {
  const tools = setup({ searchRecords: async () => [], listSources: async () => [{ id: "movidesk", name: "Movidesk" }], importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => invalidToken);
  const result = await tools.get("knowledge_list_sources")!.handler({});
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /conexão expirou/);
  assert.ok(result._meta["mcp/www_authenticate"][0].includes('error="invalid_token"'));
});

test("knowledge_list_sources reports an empty catalog as a valid empty result", async () => {
  const tools = setup({ searchRecords: async () => [], listSources: async () => [], importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => authorized);
  const result = await tools.get("knowledge_list_sources")!.handler({});
  assert.equal(result.isError, undefined);
  assert.deepEqual(result.structuredContent, { sources: [], total: 0, truncated: false, nextCursor: null, complete: true });
  assert.match(result.content[0].text, /^0 fonte\(s\) listada\(s\)\.$/);
});

test("knowledge_list_sources marks a catalog page that reaches the 10-source limit", async () => {
  const sources = Array.from({ length: 11 }, (_, index) => ({ id: `source-${index}`, name: `Fonte ${index}` }));
  let requestedLimit = 0;
  const tools = setup({ searchRecords: async () => [], listSources: async (limit) => { requestedLimit = limit ?? 0; return sources; }, importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => authorized);
  const result = await tools.get("knowledge_list_sources")!.handler({});
  assert.equal(requestedLimit, 11);
  assert.equal(result.structuredContent.sources.length, 10);
  assert.equal(result.structuredContent.truncated, true);
  assert.match(result.content[0].text, /limite disponível/);
});

test("knowledge_list_sources rejects source rows without an identifier", async () => {
  const tools = setup({ searchRecords: async () => [], listSources: async () => [{ id: null, name: null }], importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => authorized);
  const result = await tools.get("knowledge_list_sources")!.handler({});
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /diagnóstico: invalid_backend_response; motivo: missing_identifier/);
  assert.equal(result.structuredContent.error.code, "INTERNAL_ERROR");
  assert.equal(result.structuredContent.error.origin, "knowledge_store");
  assert.equal(result.structuredContent.error.details.reason, "missing_identifier");
  assert.doesNotMatch(result.content[0].text, /Movidesk|secret|source_system/);
});

test("knowledge_list_sources distinguishes an unexpected backend collection shape", async () => {
  const tools = setup({ searchRecords: async () => [], listSources: async () => null as never, importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => authorized);
  const result = await tools.get("knowledge_list_sources")!.handler({});
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /diagnóstico: invalid_backend_response; motivo: unexpected_shape/);
});

test("knowledge_list_sources challenges for insufficient scope and names the requested scope", async () => {
  const tools = setup({ searchRecords: async () => [], listSources: async () => [], importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => insufficientScope);
  const result = await tools.get("knowledge_list_sources")!.handler({});
  assert.equal(result.isError, true);
  assert.ok(result._meta["mcp/www_authenticate"][0].includes('error="insufficient_scope"'));
  assert.ok(result._meta["mcp/www_authenticate"][0].match(/scope="([^"]+)"/)?.[1].split(" ").includes("knowledge:read"));
  assert.ok(result._meta["mcp/www_authenticate"][0].includes('resource_metadata="https://iris.example/.well-known/oauth-protected-resource"'));
});

test("knowledge_list_sources hides backend errors", async () => {
  const tools = setup({ searchRecords: async () => [], listSources: async () => { throw new Error("secret backend details"); }, importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => authorized);
  const result = await tools.get("knowledge_list_sources")!.handler({});
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /indisponível ou não configurada/);
  assert.doesNotMatch(result.content[0].text, /secret backend details/);
});

test("knowledge_list_sources reports a missing RPC as a typed upstream failure", async () => {
  const tools = setup({ listSources: async () => { throw new KnowledgeBackendError("rpc_not_found", 404); }, searchRecords: async () => [], importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => authorized);
  const result = await tools.get("knowledge_list_sources")!.handler({});
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, "UPSTREAM_UNAVAILABLE");
  assert.equal(result.structuredContent.error.status, 404);
  assert.equal(result.structuredContent.error.details.diagnostic, "rpc_not_found");
  assert.equal(result.structuredContent.error.retryable, false);
  assert.match(result.structuredContent.error.message, /migration pendente/);
  assert.doesNotMatch(JSON.stringify(result), /provider body|secret|token/i);
});

test("knowledge read reports missing server configuration as non-retryable", async () => {
  const tools = setup({ listSources: async () => { throw new KnowledgeBackendError("configuration_missing"); }, searchRecords: async () => [], importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => authorized);
  const result = await tools.get("knowledge_list_sources")!.handler({});
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, "UPSTREAM_UNAVAILABLE");
  assert.equal(result.structuredContent.error.retryable, false);
  assert.equal(result.structuredContent.error.details.diagnostic, "configuration_missing");
});

test("knowledge_get_record returns full indexed chunks and a record-bound continuation cursor", async () => {
  const calls: Array<{ recordId: string; afterOrdinal: number | null; limit: number }> = [];
  const record = { recordId: "42", externalId: "5835", protocol: "20260702000000016", recordType: "ticket", title: "Falha na máquina", status: "open", classification: "internal" as const, sourceName: "Movidesk", sourceCreatedAt: "2026-07-02T00:00:00.000Z", sourceUpdatedAt: "2026-07-03T00:00:00.000Z", importedAt: "2026-07-04T00:00:00.000Z" };
  const tools = setup({
    listSources: async () => [], searchRecords: async () => [], importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }),
    getRecord: async (recordId, afterOrdinal, limit) => {
      calls.push({ recordId, afterOrdinal, limit });
      return afterOrdinal === null
        ? { found: true, record, chunks: [{ ordinal: 0, sectionTitle: "Descrição", content: "Texto integral do registro, sem truncamento." }], hasIndexedChunks: true, hasMore: true }
        : { found: true, record, chunks: [{ ordinal: 1, sectionTitle: "Interação", content: "Texto integral da interação." }], hasIndexedChunks: true, hasMore: false };
    },
  }, async () => authorized);
  const registered = tools.get("knowledge_get_record")!;
  assert.deepEqual(registered.config.securitySchemes, [{ type: "oauth2", scopes: ["knowledge:read"] }]);
  assert.equal(registered.config.annotations.readOnlyHint, true);
  const first = await registered.handler({ recordId: "42", limit: 1 });
  assert.equal(first.structuredContent.complete, false);
  assert.equal(first.structuredContent.chunks[0].content, "Texto integral do registro, sem truncamento.");
  assert.equal(typeof first.structuredContent.nextCursor, "string");
  const second = await registered.handler({ recordId: "42", limit: 1, cursor: first.structuredContent.nextCursor });
  assert.deepEqual(calls, [{ recordId: "42", afterOrdinal: null, limit: 1 }, { recordId: "42", afterOrdinal: 0, limit: 1 }]);
  assert.equal(second.structuredContent.complete, true);
  assert.equal(second.structuredContent.chunks[0].ordinal, 1);
});

test("knowledge_get_record distinguishes an absent record from a backend failure", async () => {
  const tools = setup({ listSources: async () => [], searchRecords: async () => [], getRecord: async () => ({ found: false, record: null, chunks: [], hasIndexedChunks: false, hasMore: false }), importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => authorized);
  const result = await tools.get("knowledge_get_record")!.handler({ recordId: "42" });
  assert.equal(result.isError, undefined);
  assert.equal(result.structuredContent.found, false);
  assert.equal(result.structuredContent.complete, true);
  assert.match(result.content[0].text, /não foi encontrado/);
});

test("knowledge_get_record rejects invalid or mismatched cursors before the store call", async () => {
  let storeCalls = 0;
  const tools = setup({ listSources: async () => [], searchRecords: async () => [], getRecord: async () => { storeCalls++; return { found: true, record: { recordId: "42", externalId: "5835", protocol: null, recordType: "ticket", title: "Ticket", status: null, classification: "internal", sourceName: "Movidesk", sourceCreatedAt: null, sourceUpdatedAt: null, importedAt: "2026-07-04T00:00:00.000Z" }, chunks: [{ ordinal: 0, sectionTitle: "Descrição", content: "Conteúdo" }], hasIndexedChunks: true, hasMore: true }; }, importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => authorized);
  const invalidId = await tools.get("knowledge_get_record")!.handler({ recordId: "ticket-42" });
  const firstPage = await tools.get("knowledge_get_record")!.handler({ recordId: "42", limit: 1 });
  const mismatchedCursor = await tools.get("knowledge_get_record")!.handler({ recordId: "43", limit: 1, cursor: firstPage.structuredContent.nextCursor });
  assert.equal(invalidId.isError, true);
  assert.equal(mismatchedCursor.isError, true);
  assert.equal(storeCalls, 1);
});

test("knowledge_search returns bounded lexical evidence to authorized callers", async () => {
  let received: { query: string; limit: number } | undefined;
  const evidence = {
    recordId: "42", externalId: "5835", protocol: "20260702000000016", recordType: "ticket", title: "Falha na máquina",
    sourceName: "Movidesk", sourceCreatedAt: "2026-07-02T00:00:00.000Z", sectionTitle: "Interação 2",
    excerpt: "O equipamento voltou após reiniciar.", relevance: 0.42,
  };
  const reader: KnowledgeStore = {
    listSources: async () => [],
    searchRecords: async (query, limit) => { received = { query, limit }; return [evidence]; },
    importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }),
  };
  const tools = setup(reader, async () => authorized);
  const registered = tools.get("knowledge_search")!;
  assert.deepEqual(registered.config.securitySchemes, [{ type: "oauth2", scopes: ["knowledge:read"] }]);
  assert.equal(registered.config.annotations.readOnlyHint, true);
  const result = await registered.handler({ query: "  máquina reinicia  ", limit: 3 });
  assert.deepEqual(received, { query: "máquina reinicia", limit: 4 });
  assert.deepEqual(result.structuredContent, { query: "máquina reinicia", mode: "lexical", results: [evidence], returned: 1, truncated: false, hasMore: false, nextCursor: null, complete: true });
  assert.match(result.content[0].text, /cópia indexada/);
});

test("knowledge_search rejects invalid arguments before authorization or backend access", async () => {
  let authorizedCalls = 0;
  let searched = false;
  const reader: KnowledgeStore = {
    listSources: async () => [],
    searchRecords: async () => { searched = true; return []; },
    importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }),
  };
  const tools = setup(reader, async () => { authorizedCalls++; return authorized; });
  const result = await tools.get("knowledge_search")!.handler({ query: "xy", limit: 11 });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /3–500 caracteres/);
  assert.equal(authorizedCalls, 0);
  assert.equal(searched, false);
});

test("knowledge_search distinguishes an empty index result from an unavailable backend", async () => {
  const tools = setup({ searchRecords: async () => [], listSources: async () => [], importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => authorized);
  const result = await tools.get("knowledge_search")!.handler({ query: "equipamento sem correspondência" });
  assert.equal(result.isError, undefined);
  assert.deepEqual(result.structuredContent, { query: "equipamento sem correspondência", mode: "lexical", results: [], returned: 0, truncated: false, hasMore: false, nextCursor: null, complete: true });
  assert.match(result.content[0].text, /não retornou correspondências/);
});

test("knowledge_search returns only the requested page and signals when more evidence exists", async () => {
  const evidence = (index: number) => ({
    recordId: String(index), externalId: `EXT-${index}`, protocol: null, recordType: "document", title: `Fonte ${index}`,
    sourceId: "2", sourceName: "Documentos", sourceCreatedAt: null, sourceUpdatedAt: null, importedAt: "2026-12-01T00:00:00.000Z",
    sectionTitle: "Seção", chunkOrdinal: 0, excerpt: `Trecho ${index}`, relevance: 0.5,
  });
  const calls: Array<{ query: string; limit: number; filters?: any; offset?: number }> = [];
  const tools = setup({ listSources: async () => [], searchRecords: async (query, limit, filters, offset) => { calls.push({ query, limit, filters, offset }); return offset ? [evidence(3)] : [evidence(1), evidence(2), evidence(3)]; }, importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => authorized);
  const result = await tools.get("knowledge_search")!.handler({ query: "falha equipamento", limit: 2 });
  assert.deepEqual(calls[0], { query: "falha equipamento", limit: 3, filters: { sourceId: undefined, recordType: undefined, createdFrom: undefined, createdTo: undefined }, offset: 0 });
  assert.equal(result.structuredContent.results.length, 2);
  assert.equal(result.structuredContent.returned, 2);
  assert.equal(result.structuredContent.truncated, true);
  assert.equal(result.structuredContent.complete, false);
  assert.match(result.content[0].text, /continue com nextCursor/);
  const next = await tools.get("knowledge_search")!.handler({ query: "falha equipamento", limit: 2, cursor: result.structuredContent.nextCursor });
  assert.equal(calls[1].offset, 2);
  assert.equal(next.structuredContent.results[0].recordId, "3");
  assert.equal(next.structuredContent.complete, true);

  let requestedLimit = 0;
  const maximumPage = setup({ listSources: async () => [], searchRecords: async (_query, limit) => { requestedLimit = limit; return Array.from({ length: limit }, (_, index) => evidence(index + 1)); }, importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => authorized);
  const maximumResult = await maximumPage.get("knowledge_search")!.handler({ query: "falha equipamento", limit: 10 });
  assert.equal(requestedLimit, 11, "the backend fetches one lookahead row for a 10-result page");
  assert.equal(maximumResult.structuredContent.results.length, 10);
  assert.equal(maximumResult.structuredContent.truncated, true, "a lookahead row signals additional results");
});

test("knowledge_search binds pagination to normalized filters and rejects a changed filter", async () => {
  let storeCalls = 0;
  const evidence = { recordId: "42", externalId: "5835", protocol: null, recordType: "ticket", title: "Ticket", sourceId: "2", sourceName: "Movidesk", sourceCreatedAt: null, sourceUpdatedAt: null, importedAt: "2026-12-01T00:00:00.000Z", sectionTitle: "", chunkOrdinal: 0, excerpt: "Conteúdo", relevance: 0.5 };
  const tools = setup({ listSources: async () => [], searchRecords: async () => { storeCalls++; return [evidence, { ...evidence, recordId: "43" }]; }, importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => authorized);
  const first = await tools.get("knowledge_search")!.handler({ query: "ticket falha", limit: 1, sourceId: "2", recordType: "ticket", createdFrom: "2026-12-01T00:00:00-03:00" });
  assert.equal(storeCalls, 1);
  assert.equal(first.structuredContent.complete, false);
  const changed = await tools.get("knowledge_search")!.handler({ query: "ticket falha", limit: 1, sourceId: "3", recordType: "ticket", createdFrom: "2026-12-01T00:00:00-03:00", cursor: first.structuredContent.nextCursor });
  assert.equal(changed.isError, true);
  assert.equal(storeCalls, 1);
});

test("knowledge_search does not query the index without knowledge:read", async () => {
  let searched = false;
  const reader: KnowledgeStore = {
    listSources: async () => [],
    searchRecords: async () => { searched = true; return []; },
    importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }),
  };
  const tools = setup(reader, async () => insufficientScope);
  const result = await tools.get("knowledge_search")!.handler({ query: "máquina offline" });
  assert.equal(result.isError, true);
  assert.ok(result._meta["mcp/www_authenticate"][0].includes('error="insufficient_scope"'));
  assert.ok(result._meta["mcp/www_authenticate"][0].match(/scope="([^"]+)"/)?.[1].split(" ").includes("knowledge:read"));
  assert.equal(searched, false);
});

test("knowledge_search hides backend errors", async () => {
  const reader: KnowledgeStore = {
    listSources: async () => [],
    searchRecords: async () => { throw new Error("private PostgREST details"); },
    importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }),
  };
  const tools = setup(reader, async () => authorized);
  const result = await tools.get("knowledge_search")!.handler({ query: "máquina offline" });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /indisponível ou não configurada/);
  assert.doesNotMatch(result.content[0].text, /private PostgREST details/);
});

test("knowledge_search distinguishes an invalid backend response from an unavailable index", async () => {
  const tools = setup({ listSources: async () => [], searchRecords: async () => { throw new InvalidKnowledgeResponseError(); }, importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) }, async () => authorized);
  const result = await tools.get("knowledge_search")!.handler({ query: "máquina offline" });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /invalid_backend_response/);
  assert.equal(result.structuredContent.error.code, "INTERNAL_ERROR");
  assert.equal(result.structuredContent.error.origin, "knowledge_store");
  assert.doesNotMatch(result.content[0].text, /returned an invalid response|Knowledge backend/);
});

test("knowledge_import_movidesk_ticket requires explicit writer scope and persists sanitized source text", async () => {
  let received: any;
  let requestedId = "";
  const reader: KnowledgeStore = {
    searchRecords: async () => [], listSources: async () => [],
    importMovideskTicket: async (record, actorEmail) => { received = { record, actorEmail }; return { recordId: "42", chunkCount: record.chunks.length, outcome: "created" }; },
  };
  const ticket = { id: 20260702000000016, subject: "Máquina offline", description: "Equipamento sem conexão. Contato ana@example.com, CPF 123.456.789-00.", status: "Fechado", actions: [{ description: "Reinício concluído; telefone 11999998888" }] };
  const tools = setup(reader, async () => authorized, async () => authorized, async (id) => { requestedId = id; return ticket; });
  const registered = tools.get("knowledge_import_movidesk_ticket")!;
  assert.deepEqual(registered.config.securitySchemes, [{ type: "oauth2", scopes: ["movidesk:read", "knowledge:write"] }]);
  assert.equal(registered.config.annotations.readOnlyHint, false);
  assert.equal(registered.config.annotations.destructiveHint, true);
  const result = await registered.handler({ ticket_id: "20260702000000016" });
  assert.equal(requestedId, "20260702000000016");
  assert.equal(received.actorEmail, "analista@example.com");
  assert.equal(received.record.external_id, "20260702000000016");
  assert.equal(received.record.attributes.owner_email, undefined);
  assert.ok(received.record.chunks.some((chunk: any) => chunk.content.includes("[e-mail removido]")));
  assert.ok(received.record.chunks.some((chunk: any) => chunk.content.includes("[documento removido]")));
  assert.ok(received.record.chunks.some((chunk: any) => chunk.content.includes("[telefone removido]")));
  assert.equal(JSON.stringify(result.structuredContent).includes("ana@example.com"), false);
  assert.deepEqual(result.structuredContent, { imported: true, outcome: "created", ticket_id: "20260702000000016", chunks: received.record.chunks.length });
});

test("knowledge_import_movidesk_ticket reports updated and unchanged outcomes clearly", async () => {
  for (const [outcome, expectedText] of [["updated", /cópia atualizada/], ["unchanged", /já estava atualizado/]] as const) {
    const reader: KnowledgeStore = {
      searchRecords: async () => [], listSources: async () => [],
      importMovideskTicket: async () => ({ recordId: "42", chunkCount: 3, outcome }),
    };
    const tools = setup(reader, async () => authorized, async () => authorized, async () => ({ id: 42, subject: "Mudou", description: "Conteúdo" }));
    const result = await tools.get("knowledge_import_movidesk_ticket")!.handler({ ticket_id: "42" });
    assert.deepEqual(result.structuredContent, { imported: true, outcome, ticket_id: "42", chunks: 3 });
    assert.match(result.content[0].text, expectedText);
  }
});

test("knowledge_import_movidesk_ticket fails closed without writer authorization", async () => {
  let fetched = false;
  const reader: KnowledgeStore = { searchRecords: async () => [], listSources: async () => [], importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) };
  const tools = setup(reader, async () => authorized, async () => invalidToken, async () => { fetched = true; return {}; });
  const result = await tools.get("knowledge_import_movidesk_ticket")!.handler({ ticket_id: "20260702000000016" });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /conexão expirou/);
  assert.ok(result._meta["mcp/www_authenticate"][0].includes('error="invalid_token"'));
  assert.equal(fetched, false);
});

test("knowledge_import_movidesk_ticket explains persistence failures without exposing provider details", async () => {
  const reader: KnowledgeStore = { searchRecords: async () => [], listSources: async () => [], importMovideskTicket: async () => { throw new Error("private database error"); } };
  const tools = setup(reader, async () => authorized, async () => authorized, async () => ({ id: "20260702000000016", subject: "Falha", description: "Problema técnico" }));
  const result = await tools.get("knowledge_import_movidesk_ticket")!.handler({ ticket_id: "20260702000000016" });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /causa não classificada/);
  assert.match(result.content[0].text, /diagnóstico: unexpected/);
  assert.equal(result.structuredContent.error.code, "INTERNAL_ERROR");
  assert.equal(result.structuredContent.error.details.diagnostic, "unexpected");
  assert.doesNotMatch(result.content[0].text, /private database error/);
});

test("knowledge_import_movidesk_ticket marks timeout outcome and possible side effects", async () => {
  const reader: KnowledgeStore = { searchRecords: async () => [], listSources: async () => [], importMovideskTicket: async () => { throw new KnowledgeImportError("supabase_timeout"); } };
  const tools = setup(reader, async () => authorized, async () => authorized, async () => ({ id: "20260702000000016", subject: "Falha", description: "Problema técnico" }));
  const result = await tools.get("knowledge_import_movidesk_ticket")!.handler({ ticket_id: "20260702000000016" });
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, "TIMEOUT");
  assert.equal(result.structuredContent.error.retryable, true);
  assert.equal(result.structuredContent.error.sideEffectsOccurred, true);
});

test("knowledge_import_movidesk_ticket identifies preparation failures before persistence", async () => {
  let persisted = false;
  const reader: KnowledgeStore = { searchRecords: async () => [], listSources: async () => [], importMovideskTicket: async () => { persisted = true; return { recordId: "1", chunkCount: 1, outcome: "created" }; } };
  const tools = setup(reader, async () => authorized, async () => authorized, async () => ({ id: "20260702000000016", subject: "Falha", description: "" }));
  const result = await tools.get("knowledge_import_movidesk_ticket")!.handler({ ticket_id: "20260702000000016" });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /não contém descrição nem interações/);
  assert.match(result.content[0].text, /diagnóstico: ticket_missing_content/);
  assert.equal(persisted, false);
});

test("knowledge_import_movidesk_ticket distinguishes a missing source ticket", async () => {
  const reader: KnowledgeStore = { searchRecords: async () => [], listSources: async () => [], importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) };
  const tools = setup(reader, async () => authorized, async () => authorized, async () => { throw new KnowledgeImportError("ticket_not_found"); });
  const result = await tools.get("knowledge_import_movidesk_ticket")!.handler({ ticket_id: "20260702000000016" });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /não encontrou esse chamado/);
  assert.match(result.content[0].text, /diagnóstico: ticket_not_found/);
});

test("knowledge_import_movidesk_ticket preserves the reconnect challenge from an authorization failure", async () => {
  const reader: KnowledgeStore = { searchRecords: async () => [], listSources: async () => [], importMovideskTicket: async () => ({ recordId: "1", chunkCount: 1, outcome: "created" }) };
  const tools = setup(reader, async () => authorized, async () => authorized, async () => { throw new McpAuthorizationFailure("invalid_token"); });
  const result = await tools.get("knowledge_import_movidesk_ticket")!.handler({ ticket_id: "20260702000000016" });
  assert.equal(result.isError, true);
  assert.ok(result._meta["mcp/www_authenticate"][0].includes('error="invalid_token"'));
});

test("knowledge_import_movidesk_ticket does not persist a ticket whose returned ID differs", async () => {
  let persisted = false;
  const reader: KnowledgeStore = { searchRecords: async () => [], listSources: async () => [], importMovideskTicket: async () => { persisted = true; return { recordId: "1", chunkCount: 1, outcome: "created" }; } };
  const tools = setup(reader, async () => authorized, async () => authorized, async () => ({ id: "999", subject: "Ticket diferente", description: "Descrição técnica" }));
  const result = await tools.get("knowledge_import_movidesk_ticket")!.handler({ ticket_id: "20260702000000016" });
  assert.equal(result.isError, true);
  assert.equal(persisted, false);
});

test("knowledge import resolves a requested Movidesk protocol and stores the canonical internal ID", async () => {
  const record = await buildMovideskKnowledgeRecord({
    id: 5835,
    protocol: "20260702000000016",
    subject: "Máquina sem conexão",
    description: "Equipamento não comunica com o sistema.",
  }, "20260702000000016");

  assert.equal(record.external_id, "5835");
  assert.equal(record.attributes.protocol, "20260702000000016");
  assert.equal(record.title, "Máquina sem conexão");
});

test("knowledge import preserves long ticket text across more than 50 bounded chunks", async () => {
  const description = "detalhe técnico registrado ".repeat(10_900);
  const record = await buildMovideskKnowledgeRecord({
    id: 5835,
    protocol: "20260702000000016",
    subject: "Histórico longo",
    description,
  }, "20260702000000016");

  assert.ok(record.chunks.length > 50);
  assert.ok(record.chunks.length <= 250);
  assert.ok(record.chunks.every((chunk) => chunk.content.length <= 1_500));
  assert.equal(record.chunks.map((chunk) => chunk.content).join(" ").replace(/\s+/g, " "), description.trim().replace(/\s+/g, " "));
});

test("knowledge import rejects records beyond the expanded pilot cap", async () => {
  const description = "x".repeat(350_001);
  await assert.rejects(
    () => buildMovideskKnowledgeRecord({ id: 5835, subject: "Histórico acima do limite", description }, "5835"),
    (error: unknown) => error instanceof KnowledgeImportError && error.diagnostic === "ticket_too_large",
  );
});

test("Movidesk ticket lookup falls back from internal ID to an exact protocol match", async () => {
  const lookups: Array<[string, string]> = [];
  const ticket = await resolveMovideskTicketIdentifier("20260702000000016", async (kind, value) => {
    lookups.push([kind, value]);
    return kind === "id" ? { id: 5835, protocol: "different" } : { id: 5835, protocol: value };
  });

  assert.deepEqual(lookups, [["id", "20260702000000016"], ["protocol", "20260702000000016"]]);
  assert.deepEqual(ticket, { id: 5835, protocol: "20260702000000016" });
});

test("Movidesk ticket lookup rejects an identifier that resolves to different tickets by ID and protocol", async () => {
  await assert.rejects(
    () => resolveMovideskTicketIdentifier("5835", async (kind) => kind === "id"
      ? { id: 5835, protocol: "other" }
      : { id: 9012, protocol: "5835" }),
    (error: unknown) => error instanceof KnowledgeImportError && error.diagnostic === "ticket_mismatch",
  );
});

test("knowledge_import_movidesk_ticket stores by canonical ID when called with a protocol", async () => {
  let persistedExternalId = "";
  const reader: KnowledgeStore = {
    searchRecords: async () => [], listSources: async () => [],
    importMovideskTicket: async (record) => { persistedExternalId = record.external_id; return { recordId: "42", chunkCount: record.chunks.length, outcome: "created" }; },
  };
  const ticket = { id: 5835, protocol: "20260702000000016", subject: "Máquina sem conexão", description: "Equipamento não comunica com o sistema." };
  const tools = setup(reader, async () => authorized, async () => authorized, async () => ticket);
  const result = await tools.get("knowledge_import_movidesk_ticket")!.handler({ ticket_id: "20260702000000016" });

  assert.equal(result.structuredContent.imported, true);
  assert.equal(persistedExternalId, "5835");
});

test("knowledge import selects the matching ticket from a Movidesk result array", async () => {
  const record = await buildMovideskKnowledgeRecord([
    { id: 17, protocol: "other", subject: "Outro chamado", description: "Outra descrição" },
    { id: 5835, protocol: "20260702000000016", subject: "Chamado correto", description: "Descrição correta" },
  ], "20260702000000016");

  assert.equal(record.external_id, "5835");
  assert.equal(record.title, "Chamado correto");
});
