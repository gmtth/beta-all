import assert from "node:assert/strict";
import { test } from "node:test";
import { clientScopeKeyToLabel, normalizeClientScopeKey } from "../../../mcp/movidesk/app/client-scope-key";
import {
  SupabaseWorkProcessStore,
  WorkProcessProposalConflictError,
  WorkProcessStoreError,
  type WorkProcessProposalInput,
} from "../../../mcp/movidesk/worker/supabase-work-processes";

const processId = "11111111-1111-4111-8111-111111111111";
const itemId = "22222222-2222-4222-8222-222222222222";
const proposalId = "33333333-3333-4333-8333-333333333333";
const oldUrl = process.env.SUPABASE_URL;
const oldSecret = process.env.SUPABASE_SECRET_KEY;
const originalFetch = globalThis.fetch;

test("client scope keys distinguish separators, punctuation, and diacritics while remaining readable", () => {
  const slash = normalizeClientScopeKey("Cliente A/B");
  const spaces = normalizeClientScopeKey("Cliente A B");
  const hyphen = normalizeClientScopeKey("Cliente A-B");
  const accented = normalizeClientScopeKey("Librelató");
  const plain = normalizeClientScopeKey("Librelato");

  assert.equal(slash, "vcliente-s-va-p2f-vb");
  assert.equal(spaces, "vcliente-s-va-s-vb");
  assert.equal(hyphen, "vcliente-s-va-p2d-vb");
  assert.equal(new Set([slash, spaces, hyphen]).size, 3);
  assert.notEqual(accented, plain);
  assert.equal(clientScopeKeyToLabel(slash), "cliente a/b");
  assert.equal(normalizeClientScopeKey(clientScopeKeyToLabel(slash)), slash);
  for (const key of [slash, spaces, hyphen, accented, plain]) {
    assert.match(key, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(key.length <= 120);
  }
});

test("client scope keys reject overlong encodings instead of truncating them", () => {
  assert.equal(normalizeClientScopeKey("a".repeat(119)), `v${"a".repeat(119)}`);
  assert.equal(normalizeClientScopeKey("a".repeat(120)), "");
});

type CapturedRequest = { url: string; init: RequestInit };

function configure(payload: unknown, status = 200) {
  const calls: CapturedRequest[] = [];
  process.env.SUPABASE_URL = "https://beta-test.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_test-only";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return calls;
}

function restore() {
  if (oldUrl === undefined) delete process.env.SUPABASE_URL;
  else process.env.SUPABASE_URL = oldUrl;
  if (oldSecret === undefined) delete process.env.SUPABASE_SECRET_KEY;
  else process.env.SUPABASE_SECRET_KEY = oldSecret;
  globalThis.fetch = originalFetch;
}

test("search sends the scoped beta RPC request and validates normalized database output", async () => {
  const calls = configure([{
    process_id: processId, process_title: "Atendimento", process_summary: "Resumo do processo",
    matched_in: ["title", "content"], item_id: itemId, item_kind: "rule",
    revision_number: 2, content: "Orientação geral.", classification: "shareable", client_specific: false,
    approved_at: "2026-12-03T12:00:00.000Z",
  }]);
  try {
    const store = new SupabaseWorkProcessStore();
    const results = await store.search("atendimento", null, 8);
    assert.equal(calls[0].url, "https://beta-test.supabase.co/rest/v1/rpc/search_work_processes_v2");
    assert.equal(new Headers(calls[0].init.headers).get("Content-Profile"), "beta");
    assert.equal(new Headers(calls[0].init.headers).get("apikey"), "sb_secret_test-only");
    assert.equal(new Headers(calls[0].init.headers).get("Authorization"), null);
    assert.deepEqual(JSON.parse(String(calls[0].init.body)), {
      p_query: "atendimento", p_client_scope_key: null, p_limit: 8, p_offset: 0, p_search_metadata: true,
    });
    assert.equal(results[0].processTitle, "Atendimento");
    assert.equal(results[0].processSummary, "Resumo do processo");
    assert.deepEqual(results[0].matchedIn, ["title", "content"]);
    assert.equal(results[0].approvedAt, "2026-12-03T12:00:00.000Z");
  } finally { restore(); }
});

test("getProcess calls the scoped read RPC and maps current items and directional relations", async () => {
  const calls = configure([{
    process_id: processId, title: "Processo genérico", summary: "Resumo", status: "retired", updated_at: "2026-12-10T12:00:00.000Z",
    items: [{ item_id: itemId, item_kind: "rule", revision_number: 2, content: "Regra atual.", classification: "internal", client_scope_key: "vclient-s-valpha", approved_at: "2026-12-10T12:00:00.000Z", last_confirmed_at: null }],
    relations: [{ relation_id: proposalId, direction: "incoming", relation_type: "depends_on", related_process_id: "44444444-4444-4444-8444-444444444444", related_process_title: "Pré-requisito", related_process_status: "active" }],
    has_more_items: true, next_item_cursor: itemId,
  }]);
  try {
    const result = await new SupabaseWorkProcessStore().getProcess(processId, "vclient-s-valpha", 10, null);
    assert.equal(calls[0].url, "https://beta-test.supabase.co/rest/v1/rpc/get_work_process_v1");
    assert.deepEqual(JSON.parse(String(calls[0].init.body)), { p_process_id: processId, p_client_scope_key: "vclient-s-valpha", p_item_limit: 10, p_item_cursor: null });
    assert.equal(result?.items[0].content, "Regra atual.");
    assert.equal(result?.relations[0].direction, "incoming");
    assert.equal(result?.status, "retired");
  } finally { restore(); }
});

test("listProcesses maps generic metadata and stable keyset cursor", async () => {
  const calls = configure([{ process_id: processId, title: "A", summary: "Resumo genérico", status: "active", updated_at: "2026-12-10T12:00:00.000Z" }]);
  try {
    const result = await new SupabaseWorkProcessStore().listProcesses("active", 10, { title: "Anterior", id: itemId });
    assert.equal(calls[0].url, "https://beta-test.supabase.co/rest/v1/rpc/list_work_processes_v1");
    assert.deepEqual(JSON.parse(String(calls[0].init.body)), { p_status: "active", p_limit: 10, p_cursor_title: "Anterior", p_cursor_id: itemId });
    assert.equal(result[0].title, "A");
  } finally { restore(); }
});

test("listProposals maps base revision and related process titles returned by the hardened RPC", async () => {
  const calls = configure([{
    proposal_id: proposalId, target_process_id: processId, process_title: "Atendimento", process_summary: "Resumo",
    change_summary: "Atualizar orientação", status: "pending", created_by_email: "analista@example.com",
    created_at: "2026-12-04T10:00:00.000Z", decided_by_email: null, decided_at: null, decision_note: null,
    changes: [{
      id: itemId, ordinal: 0, operation: "update_item", target_item_id: itemId, base_revision_number: 2,
      item_kind: "rule", content: "Orientação nova", classification: "internal", client_scope_key: null,
      base_revision_content: "Orientação anterior", related_process_id: processId,
      related_process_title: "Processo relacionado", relation_type: "related_to",
    }],
  }]);
  try {
    const rows = await new SupabaseWorkProcessStore().listProposals("pending", 25, 0);
    assert.equal(calls[0].url, "https://beta-test.supabase.co/rest/v1/rpc/list_work_process_proposals");
    assert.equal(rows[0].changes[0].base_revision_content, "Orientação anterior");
    assert.equal(rows[0].changes[0].related_process_title, "Processo relacionado");
    assert.equal(rows[0].changes[0].base_revision_number, 2);
  } finally { restore(); }
});

test("listProposals accepts a null optional summary from older deployed RPCs", async () => {
  configure([{
    proposal_id: proposalId, target_process_id: null, process_title: "Rotina dos analistas de suporte", process_summary: null,
    change_summary: "Propor quatro regras internas", status: "pending", created_by_email: "analista@example.com",
    created_at: "2026-12-14T12:00:00.000Z", decided_by_email: null, decided_at: null, decision_note: null,
    changes: [{
      id: itemId, ordinal: 0, operation: "add_item", target_item_id: null, base_revision_number: null,
      item_kind: "rule", content: "Orientação interna.", classification: "internal", client_scope_key: null,
      base_revision_content: null, related_process_id: null, related_process_title: null, relation_type: null,
    }],
  }]);
  try {
    const rows = await new SupabaseWorkProcessStore().listProposals("pending", 50, 0);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].processTitle, "Rotina dos analistas de suporte");
    assert.equal(rows[0].processSummary, "");
    assert.equal(rows[0].changes[0].content, "Orientação interna.");
  } finally { restore(); }
});

test("proposal read RPCs map complete records and send a stable keyset cursor", async () => {
  const row = { proposal_id: proposalId, target_process_id: processId, process_title: "Processo", process_summary: "Resumo",
    change_summary: "Mudança", status: "approved", created_by_email: "analyst@example.test", created_at: "2026-12-10T12:00:00.123456+00:00",
    decided_by_email: "reviewer@example.test", decided_at: "2026-12-11T12:00:00.000Z", decision_note: "Validado",
    changes: [{ id: itemId, ordinal: 0, operation: "update_item", target_item_id: itemId, base_revision_number: 2,
      item_kind: "rule", content: "Regra nova", classification: "internal", client_scope_key: null,
      base_revision_content: "Regra anterior", related_process_id: null, related_process_title: null, relation_type: null }] };
  const calls = configure([row]);
  try {
    const store = new SupabaseWorkProcessStore();
    const record = await store.getProposal(proposalId);
    assert.equal(calls[0].url, "https://beta-test.supabase.co/rest/v1/rpc/get_work_process_proposal_v1");
    assert.equal(record?.decisionNote, "Validado");
    assert.equal(record?.createdAt, row.created_at);
    assert.equal(record?.changes[0].base_revision_content, "Regra anterior");
    assert.deepEqual(record, JSON.parse(JSON.stringify(record)));
  } finally { restore(); }

  const pageCalls = configure([row]);
  try {
    await new SupabaseWorkProcessStore().listProposalsPage("all", 20, { priority: 1, createdAt: row.created_at, id: proposalId });
    assert.equal(pageCalls[0].url, "https://beta-test.supabase.co/rest/v1/rpc/list_work_process_proposals_v1");
    assert.deepEqual(JSON.parse(String(pageCalls[0].init.body)), {
      p_status: "all", p_limit: 21, p_cursor_priority: 1, p_cursor_created_at: row.created_at, p_cursor_id: proposalId,
    });
  } finally { restore(); }
});

test("submit passes an update for an existing process to the proposal RPC", async () => {
  const calls = configure(proposalId);
  const input: WorkProcessProposalInput = {
    target_process_id: processId,
    change_summary: "Atualização ensinada pelo analista",
    idempotency_key: proposalId,
    changes: [{ operation: "update_item", target_item_id: itemId, base_revision_number: 2, content: "Versão nova", classification: "internal" }],
  };
  try {
    const result = await new SupabaseWorkProcessStore().submit(input, "analyst-1", "analista@example.com");
    assert.equal(result, proposalId);
    assert.equal(calls[0].url, "https://beta-test.supabase.co/rest/v1/rpc/submit_work_process_proposal");
    assert.deepEqual(JSON.parse(String(calls[0].init.body)), {
      p_proposal: input, p_actor_user_id: "analyst-1", p_actor_email: "analista@example.com",
    });
  } finally { restore(); }
});

test("submit rejects oversized UTF-8 payloads before making a database request", async () => {
  const calls = configure(proposalId);
  const input: WorkProcessProposalInput = {
    proposed_process_title: "Processo grande", change_summary: "Adicionar conteúdo", idempotency_key: proposalId,
    changes: [{ operation: "add_item", item_kind: "rule", content: "ação".repeat(5_000), classification: "internal" }],
  };
  try {
    await assert.rejects(
      () => new SupabaseWorkProcessStore().submit(input, "analyst-1", "analista@example.com"),
      (error: unknown) => error instanceof WorkProcessStoreError && error.diagnostic === "payload_too_large",
    );
    assert.equal(calls.length, 0);
  } finally { restore(); }
});

test("database errors are categorized without exposing raw response bodies", async () => {
  configure({ message: "private database details" }, 500);
  try {
    await assert.rejects(
      () => new SupabaseWorkProcessStore().search("processo geral", null, 8),
      (error: unknown) => error instanceof WorkProcessStoreError
        && error.diagnostic === "service_error"
        && !error.message.includes("private database details"),
    );
  } finally { restore(); }
});

for (const [status, diagnostic] of [[401, "invalid_credentials"], [403, "permission_denied"], [404, "rpc_not_found"]] as const) {
  test(`process RPC HTTP ${status} is categorized as ${diagnostic} without exposing response details`, async () => {
    configure({ message: "private database details" }, status);
    try {
      await assert.rejects(
        () => new SupabaseWorkProcessStore().search("processo geral", null, 8),
        (error: unknown) => error instanceof WorkProcessStoreError
          && error.diagnostic === diagnostic
          && !error.message.includes("private database details"),
      );
    } finally { restore(); }
  });
}

test("review maps only the structured stale-state code to a safe proposal conflict", async () => {
  const calls = configure({ code: "55000", message: "private outdated revision details" }, 400);
  try {
    await assert.rejects(
      () => new SupabaseWorkProcessStore().reviewProposal(proposalId, "approved", "master-1", "master@example.test", null, []),
      (error: unknown) => error instanceof WorkProcessProposalConflictError
        && !error.message.includes("private outdated revision details"),
    );
    assert.equal(calls[0].url, "https://beta-test.supabase.co/rest/v1/rpc/review_work_process_proposal");
  } finally { restore(); }
});

test("review keeps non-conflict database errors categorized as unavailable", async () => {
  configure({ code: "XX000", message: "private database detail" }, 500);
  try {
    await assert.rejects(
      () => new SupabaseWorkProcessStore().reviewProposal(proposalId, "approved", "master-1", "master@example.test", null, []),
      (error: unknown) => error instanceof WorkProcessStoreError
        && error.diagnostic === "service_error"
        && !error.message.includes("private database detail"),
    );
  } finally { restore(); }
});

test("the proposal conflict code is not reclassified for unrelated RPCs", async () => {
  configure({ code: "55000", message: "private search-side detail" }, 400);
  try {
    await assert.rejects(
      () => new SupabaseWorkProcessStore().search("processo geral", null, 8),
      (error: unknown) => error instanceof WorkProcessStoreError
        && error.diagnostic === "rpc_unavailable"
        && !(error instanceof WorkProcessProposalConflictError),
    );
  } finally { restore(); }
});
