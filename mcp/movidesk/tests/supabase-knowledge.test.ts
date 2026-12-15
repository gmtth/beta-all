import assert from "node:assert/strict";
import { test } from "node:test";
import { KnowledgeOverviewError, SupabaseKnowledgeStore } from "../worker/supabase-knowledge";
import { KnowledgeImportError } from "../worker/knowledge-import-errors";
import { InvalidKnowledgeResponseError } from "../worker/knowledge-response-errors";
import type { MovideskKnowledgeRecord } from "../worker/knowledge-ingest";

for (const [status, diagnostic] of [[401, "invalid_credentials"], [403, "permission_denied"]] as const) {
  test(`Supabase admin overview classifies HTTP ${status} as ${diagnostic}`, async () => {
    const previousUrl = process.env.SUPABASE_URL;
    const previousKey = process.env.SUPABASE_SECRET_KEY;
    const previousFetch = globalThis.fetch;
    process.env.SUPABASE_URL = "https://example-project.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "sb_secret_admin-test-only";
    globalThis.fetch = async () => new Response(null, { status });
    try {
      await assert.rejects(new SupabaseKnowledgeStore().getAdminOverview(), (error: unknown) =>
        error instanceof KnowledgeOverviewError && error.diagnostic === diagnostic);
    } finally {
      globalThis.fetch = previousFetch;
      if (previousUrl === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = previousUrl;
      if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
      else process.env.SUPABASE_SECRET_KEY = previousKey;
    }
  });
}

test("Supabase source listing uses the beta schema and returns only bounded metadata", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  let requestUrl: URL | undefined;
  let requestHeaders: Headers | undefined;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret";
  globalThis.fetch = async (input, init) => {
    requestUrl = new URL(String(input));
    requestHeaders = new Headers(init?.headers);
    return Response.json([{ id: "movidesk", display_name: "Movidesk", private_value: "must not escape" }]);
  };

  try {
    const result = await new SupabaseKnowledgeStore().listSources();
    assert.equal(requestUrl?.pathname, "/rest/v1/source_system");
    assert.equal(requestUrl?.searchParams.get("select"), "id,name");
    assert.equal(requestUrl?.searchParams.get("limit"), "10");
    assert.equal(requestHeaders?.get("Accept-Profile"), "beta");
    assert.equal(requestHeaders?.get("apikey"), "unit-test-secret");
    assert.equal(requestHeaders?.get("Authorization"), "Bearer unit-test-secret");
    assert.deepEqual(result, [{ id: "movidesk", name: "Movidesk" }]);
    assert.equal(JSON.stringify(result).includes("must not escape"), false);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("Supabase source listing normalizes the numeric primary key to the public string ID", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret";
  globalThis.fetch = async () => Response.json([{ id: 1, name: "Movidesk" }]);

  try {
    const result = await new SupabaseKnowledgeStore().listSources();
    assert.deepEqual(result, [{ id: "1", name: "Movidesk" }]);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("Supabase source listing rejects rows without source identity", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret";
  globalThis.fetch = async () => Response.json([{ id: null, name: null }]);
  try {
    await assert.rejects(new SupabaseKnowledgeStore().listSources(), (error: unknown) =>
      error instanceof InvalidKnowledgeResponseError && error.reason === "missing_identifier");
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("Supabase source listing identifies malformed JSON without exposing its body", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret";
  globalThis.fetch = async () => new Response("private provider response", { headers: { "Content-Type": "application/json" } });
  try {
    await assert.rejects(new SupabaseKnowledgeStore().listSources(), (error: unknown) =>
      error instanceof InvalidKnowledgeResponseError && error.reason === "invalid_json" && !error.message.includes("private provider response"));
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("Supabase source listing identifies a non-array backend payload", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret";
  globalThis.fetch = async () => Response.json({ error: "private provider response" });
  try {
    await assert.rejects(new SupabaseKnowledgeStore().listSources(), (error: unknown) =>
      error instanceof InvalidKnowledgeResponseError && error.reason === "unexpected_shape" && !error.message.includes("private provider response"));
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("Supabase source listing identifies malformed rows without exposing provider values", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret";
  globalThis.fetch = async () => Response.json(["private provider value"]);
  try {
    await assert.rejects(new SupabaseKnowledgeStore().listSources(), (error: unknown) =>
      error instanceof InvalidKnowledgeResponseError && error.reason === "invalid_row" && !error.message.includes("private provider value"));
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("Supabase source listing identifies an oversized backend page", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret";
  globalThis.fetch = async () => Response.json(Array.from({ length: 11 }, (_, id) => ({ id: id + 1, name: "Fonte" })));
  try {
    await assert.rejects(new SupabaseKnowledgeStore().listSources(), (error: unknown) =>
      error instanceof InvalidKnowledgeResponseError && error.reason === "response_limit_exceeded");
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("Supabase source page uses the safe catalog RPC and returns bounded index metadata", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  let requestUrl: URL | undefined;
  let requestBody: unknown;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret";
  globalThis.fetch = async (input, init) => {
    requestUrl = new URL(String(input));
    requestBody = JSON.parse(String(init?.body));
    return Response.json({
      sources: [
        { id: "2", name: "Movidesk", active: true, index_status: "indexed", sync_status: "not_checked", indexed_record_count: 12, indexed_chunk_count: 60, last_imported_at: "2026-12-01T00:00:00Z", latest_source_updated_at: "2026-11-30T00:00:00Z" },
        { id: "3", name: "Docs", active: true, index_status: "empty", sync_status: "not_checked", indexed_record_count: 0, indexed_chunk_count: 0, last_imported_at: null, latest_source_updated_at: null },
        { id: "4", name: "Another", active: true, index_status: "indexed", sync_status: "not_checked", indexed_record_count: 1, indexed_chunk_count: 1, last_imported_at: "2026-12-02T00:00:00Z", latest_source_updated_at: null },
      ], has_more: true, next_cursor: 4, complete: false,
    });
  };
  try {
    const result = await new SupabaseKnowledgeStore().listSourcePage(2, 1);
    assert.equal(requestUrl?.pathname, "/rest/v1/rpc/list_knowledge_sources_v1");
    assert.deepEqual(requestBody, { p_limit: 2, p_after_id: 1 });
    assert.equal(result.sources.length, 2);
    assert.equal(result.sources[0].syncStatus, "not_checked");
    assert.equal(result.sources[0].indexedRecordCount, 12);
    assert.equal(result.hasMore, true);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("Supabase knowledge search calls the beta RPC and maps bounded source evidence", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  let requestUrl: URL | undefined;
  let requestHeaders: Headers | undefined;
  let requestBody: unknown;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_unit-test-secret";
  globalThis.fetch = async (input, init) => {
    requestUrl = new URL(String(input));
    requestHeaders = new Headers(init?.headers);
    requestBody = JSON.parse(String(init?.body));
    return Response.json([{
      record_id: "42", external_id: "5835", protocol: "20260702000000016", record_type: "ticket", title: "Falha na máquina",
      source_id: "7", source_name: "Movidesk", source_created_at: "2026-07-02T00:00:00Z", source_updated_at: "2026-07-03T00:00:00Z", imported_at: "2026-07-04T00:00:00Z", section_title: "Interação 2", chunk_ordinal: 2,
      excerpt: "O equipamento voltou após reiniciar.", relevance: 0.42,
    }]);
  };

  try {
    const result = await new SupabaseKnowledgeStore().searchRecords("máquina reinicia", 3, { sourceId: "7", recordType: "ticket", createdFrom: "2026-07-01T00:00:00.000Z", createdTo: "2026-07-05T00:00:00.000Z" }, 2);
    assert.equal(requestUrl?.pathname, "/rest/v1/rpc/search_knowledge_v2");
    assert.equal(requestHeaders?.get("Content-Profile"), "beta");
    assert.equal(requestHeaders?.get("apikey"), "sb_secret_unit-test-secret");
    assert.equal(requestHeaders?.get("Authorization"), null);
    assert.deepEqual(requestBody, { p_query: "máquina reinicia", p_source_id: 7, p_record_type: "ticket", p_created_from: "2026-07-01T00:00:00.000Z", p_created_to: "2026-07-05T00:00:00.000Z", p_limit: 3, p_offset: 2 });
    assert.deepEqual(result, [{
      recordId: "42", externalId: "5835", protocol: "20260702000000016", recordType: "ticket", title: "Falha na máquina",
      sourceId: "7", sourceName: "Movidesk", sourceCreatedAt: "2026-07-02T00:00:00.000Z", sourceUpdatedAt: "2026-07-03T00:00:00.000Z", importedAt: "2026-07-04T00:00:00.000Z", sectionTitle: "Interação 2", chunkOrdinal: 2,
      excerpt: "O equipamento voltou após reiniciar.", relevance: 0.42,
    }]);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("Supabase knowledge search rejects malformed responses without exposing provider data", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret";
  globalThis.fetch = async () => Response.json([{ record_id: "42", title: "must not escape" }]);

  try {
    await assert.rejects(new SupabaseKnowledgeStore().searchRecords("máquina offline", 5), (error: unknown) => error instanceof InvalidKnowledgeResponseError);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("Supabase knowledge record reader calls the paginated RPC and validates complete chunk content", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  let requestUrl: URL | undefined;
  let requestHeaders: Headers | undefined;
  let requestBody: unknown;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_unit-test-secret";
  globalThis.fetch = async (input, init) => {
    requestUrl = new URL(String(input));
    requestHeaders = new Headers(init?.headers);
    requestBody = JSON.parse(String(init?.body));
    return Response.json({
      found: true,
      record: { record_id: "42", external_id: "5835", protocol: "20260702000000016", record_type: "ticket", title: "Falha na máquina", status: "open", classification: "internal", source_name: "Movidesk", source_created_at: "2026-07-02T00:00:00Z", source_updated_at: "2026-07-03T00:00:00Z", imported_at: "2026-07-04T00:00:00Z" },
      chunks: [{ ordinal: 1, section_title: "Interação 1", content: "Conteúdo integral sem truncamento." }],
      has_indexed_chunks: true, has_more: false, next_cursor: null, complete: true,
    });
  };

  try {
    const result = await new SupabaseKnowledgeStore().getRecord("42", 0, 5);
    assert.equal(requestUrl?.pathname, "/rest/v1/rpc/get_knowledge_record_v1");
    assert.equal(requestHeaders?.get("Content-Profile"), "beta");
    assert.equal(requestHeaders?.get("apikey"), "sb_secret_unit-test-secret");
    assert.equal(requestHeaders?.get("Authorization"), null);
    assert.deepEqual(requestBody, { p_record_id: "42", p_after_ordinal: 0, p_limit: 5 });
    assert.equal(result.found, true);
    assert.equal(result.record?.protocol, "20260702000000016");
    assert.equal(result.chunks[0].content, "Conteúdo integral sem truncamento.");
    assert.equal(result.hasMore, false);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("Supabase knowledge search accepts historical records with null protocol metadata", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret";
  globalThis.fetch = async () => Response.json([{
    record_id: "42", external_id: "5835", protocol: null, record_type: "ticket", title: "Falha na máquina",
    source_id: "7", source_name: "Movidesk", source_created_at: null, source_updated_at: null, imported_at: "2026-07-04T00:00:00Z", section_title: "Interação 2", chunk_ordinal: 1,
    excerpt: "O equipamento voltou após reiniciar.", relevance: 0.42,
  }]);

  try {
    const result = await new SupabaseKnowledgeStore().searchRecords("máquina reinicia", 3);
    assert.equal(result[0].externalId, "5835");
    assert.equal(result[0].protocol, null);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("Supabase knowledge search rejects stale RPC shapes without required provenance metadata", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret";
  globalThis.fetch = async () => Response.json([{
    record_id: "42", external_id: "5835", record_type: "ticket", title: "Falha na máquina",
    source_name: "Movidesk", source_created_at: null, section_title: "Interação 2",
    excerpt: "O equipamento voltou após reiniciar.", relevance: 0.42,
  }]);

  try {
    await assert.rejects(new SupabaseKnowledgeStore().searchRecords("máquina reinicia", 3), (error: unknown) => error instanceof InvalidKnowledgeResponseError);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("Movidesk ticket import calls the narrow beta RPC and returns only bounded metadata", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  let requestUrl: URL | undefined;
  let requestHeaders: Headers | undefined;
  let requestBody: any;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret";
  globalThis.fetch = async (input, init) => {
    requestUrl = new URL(String(input));
    requestHeaders = new Headers(init?.headers);
    requestBody = JSON.parse(String(init?.body));
    return Response.json({ record_id: "42", chunk_count: 2, outcome: "created" });
  };
  const record: MovideskKnowledgeRecord = {
    external_id: "20260702000000016", title: "Máquina offline", status: "Fechado",
    source_created_at: null, source_updated_at: null, attributes: { category: "Hardware", protocol: "20260702000000016" },
    chunks: [{ ordinal: 0, section_title: "Descrição inicial", content: "Máquina sem conexão" }, { ordinal: 1, section_title: "Interação 1", content: "Reinício realizado" }],
    content_hash: "a".repeat(64),
  };
  try {
    const result = await new SupabaseKnowledgeStore().importMovideskTicket(record, "analista@example.com");
    assert.equal(requestUrl?.pathname, "/rest/v1/rpc/upsert_movidesk_knowledge_record");
    assert.equal(requestHeaders?.get("Content-Profile"), "beta");
    assert.equal(requestHeaders?.get("apikey"), "unit-test-secret");
    assert.equal(requestBody.p_external_id, "20260702000000016");
    assert.deepEqual(requestBody.p_attributes, { category: "Hardware", protocol: "20260702000000016" });
    assert.equal(requestBody.p_actor_email, "analista@example.com");
    assert.deepEqual(result, { recordId: "42", chunkCount: 2, outcome: "created" });
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("ticket import rejects an unrecognized outcome in the RPC response", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret";
  globalThis.fetch = async () => Response.json({ record_id: "42", chunk_count: 2, outcome: "success" });
  const record: MovideskKnowledgeRecord = { external_id: "42", title: "Teste", status: null, source_created_at: null, source_updated_at: null, attributes: {}, chunks: [{ ordinal: 0, section_title: "Descrição", content: "Conteúdo" }], content_hash: "a".repeat(64) };
  try {
    await assert.rejects(new SupabaseKnowledgeStore().importMovideskTicket(record, "analista@example.com"), (error: unknown) => {
      assert.ok(error instanceof KnowledgeImportError);
      assert.equal(error.diagnostic, "supabase_invalid_response");
      return true;
    });
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("ticket import maps a stale source revision to a safe conflict diagnostic", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret";
  globalThis.fetch = async () => Response.json({ code: "40001", message: "stale Movidesk ticket revision; private detail" }, { status: 409 });
  const record: MovideskKnowledgeRecord = { external_id: "42", title: "Teste", status: null, source_created_at: null, source_updated_at: null, attributes: {}, chunks: [{ ordinal: 0, section_title: "Descrição", content: "Conteúdo" }], content_hash: "a".repeat(64) };
  try {
    await assert.rejects(new SupabaseKnowledgeStore().importMovideskTicket(record, "analista@example.com"), (error: unknown) => {
      assert.ok(error instanceof KnowledgeImportError);
      assert.equal(error.diagnostic, "supabase_revision_conflict");
      assert.match(error.message, /versão mais antiga/);
      assert.doesNotMatch(error.message, /private detail|40001/);
      return true;
    });
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("ticket import classifies a missing RPC/schema-cache failure without leaking PostgREST details", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret";
  globalThis.fetch = async () => Response.json({ code: "PGRST202", message: "Function not found; private detail" }, { status: 404 });
  const record: MovideskKnowledgeRecord = { external_id: "42", title: "Teste", status: null, source_created_at: null, source_updated_at: null, attributes: {}, chunks: [{ ordinal: 0, section_title: "Descrição", content: "Conteúdo" }], content_hash: "a".repeat(64) };
  try {
    await assert.rejects(new SupabaseKnowledgeStore().importMovideskTicket(record, "analista@example.com"), (error: unknown) => {
      assert.ok(error instanceof KnowledgeImportError);
      assert.equal(error.diagnostic, "supabase_rpc_unavailable");
      assert.doesNotMatch(error.message, /private detail|PGRST202/);
      assert.match(error.message, /schema configurado/);
      assert.doesNotMatch(error.message, /\bbeta\b/i);
      return true;
    });
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("ticket import distinguishes Supabase permission failures from rejected content", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "unit-test-secret";
  globalThis.fetch = async () => Response.json({ code: "42501", message: "permission denied; private detail" }, { status: 403 });
  const record: MovideskKnowledgeRecord = { external_id: "42", title: "Teste", status: null, source_created_at: null, source_updated_at: null, attributes: {}, chunks: [{ ordinal: 0, section_title: "Descrição", content: "Conteúdo" }], content_hash: "a".repeat(64) };
  try {
    await assert.rejects(new SupabaseKnowledgeStore().importMovideskTicket(record, "analista@example.com"), (error: unknown) => {
      assert.ok(error instanceof KnowledgeImportError);
      assert.equal(error.diagnostic, "supabase_permission_denied");
      assert.doesNotMatch(error.message, /private detail|42501/);
      return true;
    });
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});
