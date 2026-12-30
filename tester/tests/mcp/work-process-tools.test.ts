import assert from "node:assert/strict";
import { test } from "node:test";
import type { OAuthPrincipalAuthorization } from "../../../mcp/movidesk/app/oauth/_lib";
import { WorkProcessStoreError, type SupabaseWorkProcessStore, type WorkProcessProposalInput } from "../../../mcp/movidesk/worker/supabase-work-processes";
import { registerWorkProcessTools } from "../../../mcp/movidesk/worker/work-process-tools";

type ToolResult = {
  isError?: boolean;
  content?: Array<{ text?: string }>;
  _meta?: Record<string, string[]>;
  structuredContent?: Record<string, unknown>;
};
type RegisteredTool = { config: Record<string, unknown>; handler: (args: unknown) => Promise<unknown> };
const readAuthorization: OAuthPrincipalAuthorization = {
  authorized: true,
  principal: { email: "analista@example.com", role: "support", userId: "analyst-1" },
};
const writeAuthorization: OAuthPrincipalAuthorization = readAuthorization;
const insufficientScope: OAuthPrincipalAuthorization = { authorized: false, error: "insufficient_scope" };
const processId = "11111111-1111-4111-8111-111111111111";
const itemId = "22222222-2222-4222-8222-222222222222";
const proposalId = "33333333-3333-4333-8333-333333333333";

function setup(store: Partial<SupabaseWorkProcessStore>, authorizeRead = async () => readAuthorization, authorizeWrite = async () => writeAuthorization) {
  const tools = new Map<string, RegisteredTool>();
  const server = { registerTool(name: string, config: Record<string, unknown>, handler: (args: unknown) => Promise<unknown>) { tools.set(name, { config, handler }); } };
  registerWorkProcessTools(server, store as SupabaseWorkProcessStore, {
    resource: "https://beta.example/mcp/", authorizeRead, authorizeWrite,
  });
  return tools;
}

async function invoke(tool: RegisteredTool, args: unknown): Promise<ToolResult> {
  return await tool.handler(args) as ToolResult;
}

test("work_process_search requires knowledge:read, scopes the client, and requests one lookahead result", async () => {
  let received: { query: string; clientScopeKey: string | null; limit: number; offset: number } | undefined;
  const tools = setup({ search: async (query, clientScopeKey, limit, offset) => {
    received = { query, clientScopeKey, limit, offset };
    return [{
      processId, processTitle: "Atendimento especial", processSummary: "Resumo do processo", matchedIn: ["title"], itemId, itemKind: "exception", revisionNumber: 2,
      content: "Exceção específica do cliente.", classification: "internal", clientSpecific: true,
      approvedAt: "2026-12-03T12:00:00.000Z",
    }];
  } });
  const tool = tools.get("work_process_search")!;
  assert.deepEqual(tool.config.securitySchemes, [{ type: "oauth2", scopes: ["knowledge:read"] }]);
  assert.equal(tool.config.annotations.readOnlyHint, true);
  assert.match(String(tool.config.description), /título, resumo ou conteúdo/i);
  assert.match(String(tool.config.description), /metadados genéricos visíveis à equipe/i);
  assert.match(String(tool.config.description), /conteúdo dos itens continua filtrado pelo escopo/i);
  assert.match(JSON.stringify(tool.config.outputSchema), /processTitle/);
  assert.ok(tool.config.inputSchema.cursor);

  const result = await invoke(tool, { query: "  fluxo de entrega  ", client: "Thyssenkrupp do Brasil", limit: 3 });
  assert.deepEqual(received, { query: "fluxo de entrega", clientScopeKey: "vthyssenkrupp-s-vdo-s-vbrasil", limit: 4, offset: 0 });
  assert.deepEqual(result.structuredContent, {
    results: [{
      processId, processTitle: "Atendimento especial", processSummary: "Resumo do processo", matchedIn: ["title"], itemId, itemKind: "exception", revisionNumber: 2,
      content: "Exceção específica do cliente.", classification: "internal", clientSpecific: true,
      approvedAt: "2026-12-03T12:00:00.000Z",
    }],
    returned: 1,
    hasMore: false,
    nextCursor: null,
    complete: true,
    truncated: false,
  });
  assert.equal((result.structuredContent.results as Array<Record<string, unknown>>)[0].processTitle, "Atendimento especial");
});

test("work_process_get returns current scoped items and active incoming/outgoing relations with continuation", async () => {
  let call: unknown[] | undefined;
  const tools = setup({ getProcess: async (...args: unknown[]) => {
    call = args;
    return { processId, title: "Rotina geral", summary: "Resumo genérico", status: "active", updatedAt: "2026-12-10T12:00:00.000Z",
      items: [{ itemId, itemKind: "rule", revisionNumber: 3, content: "Regra aprovada.", classification: "internal", clientScopeKey: null, approvedAt: "2026-12-10T12:00:00.000Z", lastConfirmedAt: null }],
      relations: [{ relationId: "44444444-4444-4444-8444-444444444444", direction: "incoming", relationType: "depends_on", relatedProcessId: "55555555-5555-4555-8555-555555555555", relatedProcessTitle: "Pré-requisito", relatedProcessStatus: "retired" }],
      hasMoreItems: true, nextItemCursor: itemId };
  } });
  const tool = tools.get("work_process_get")!;
  assert.deepEqual(tool.config.securitySchemes, [{ type: "oauth2", scopes: ["knowledge:read"] }]);
  assert.equal(tool.config.annotations.readOnlyHint, true);
  const result = await invoke(tool, { processId, client: "Client Alpha", limit: 1 });
  assert.deepEqual(call, [processId, "vclient-s-valpha", 1, null]);
  assert.equal(result.structuredContent.found, true);
  assert.equal(result.structuredContent.process.title, "Rotina geral");
  assert.equal(result.structuredContent.relations[0].direction, "incoming");
  assert.equal(result.structuredContent.hasMore, true);
  assert.equal(result.structuredContent.complete, false);
  const continued = await invoke(tool, { processId, client: "Client Alpha", limit: 1, cursor: result.structuredContent.nextCursor });
  assert.deepEqual(call, [processId, "vclient-s-valpha", 1, itemId]);
  assert.equal(continued.isError, undefined);
});

test("work_process_get_proposal returns any author's state, changes, and recorded decision details", async () => {
  const proposal = { proposalId, targetProcessId: processId, processTitle: "Rotina genérica", processSummary: "Resumo",
    changeSummary: "Ajustar orientação", status: "rejected" as const, createdByEmail: "outra@example.test", createdAt: "2026-12-10T12:00:00.000Z",
    decidedByEmail: "analyst@example.test", decidedAt: "2026-12-11T12:00:00.000Z", decisionNote: "Falta evidência.",
    changes: [{ id: itemId, ordinal: 0, operation: "update_item" as const, target_item_id: itemId, base_revision_number: 2,
      content: "Nova regra", classification: "internal" as const, client_scope_key: null, base_revision_content: "Regra atual", related_process_title: null }] };
  let requested = "";
  const tools = setup({ getProposal: async (id) => { requested = id; return proposal; } });
  const tool = tools.get("work_process_get_proposal")!;
  assert.deepEqual(tool.config.securitySchemes, [{ type: "oauth2", scopes: ["knowledge:read"] }]);
  assert.equal(tool.config.annotations.readOnlyHint, true);
  const result = await invoke(tool, { proposalId });
  assert.equal(requested, proposalId);
  assert.equal(result.structuredContent.proposal.status, "rejected");
  assert.equal(result.structuredContent.proposal.decisionNote, "Falta evidência.");
  const missing = await invoke(setup({ getProposal: async () => null }).get("work_process_get_proposal")!, { proposalId });
  assert.deepEqual(missing.structuredContent, { found: false, proposal: null });
});

test("work_process_list_proposals pages all statuses with a filter-bound stable cursor", async () => {
  const proposal = { proposalId, targetProcessId: null, processTitle: "Processo", processSummary: "Resumo", changeSummary: "Mudança",
    status: "pending" as const, createdByEmail: "other@example.test", createdAt: "2026-12-10T12:00:00.000Z",
    decidedByEmail: null, decidedAt: null, decisionNote: null, changes: [] };
  const calls: unknown[][] = [];
  const tools = setup({ listProposalsPage: async (...args) => { calls.push(args); return [proposal, { ...proposal, proposalId: "44444444-4444-4444-8444-444444444444" }]; } });
  const tool = tools.get("work_process_list_proposals")!;
  assert.deepEqual(tool.config.securitySchemes, [{ type: "oauth2", scopes: ["knowledge:read"] }]);
  const first = await invoke(tool, { status: "all", limit: 1 });
  assert.equal(first.structuredContent.proposals.length, 1);
  assert.equal(first.structuredContent.hasMore, true);
  assert.ok(first.structuredContent.nextCursor);
  const second = await invoke(tool, { status: "all", limit: 1, cursor: first.structuredContent.nextCursor });
  assert.equal(second.structuredContent.proposals.length, 1);
  assert.equal(calls.length, 2);
  assert.equal(calls[0][0], "all");
  assert.deepEqual(calls[1][1], 1);
  assert.equal(typeof calls[1][2], "object");
  const wrongFilter = await invoke(tool, { status: "rejected", limit: 1, cursor: first.structuredContent.nextCursor });
  assert.equal(wrongFilter.isError, true);
  assert.equal(calls.length, 2, "invalid cursor must not reach the store");
});

test("proposal reads reject invalid arguments and missing knowledge:read before store access", async () => {
  let touched = false;
  const tools = setup({ getProposal: async () => { touched = true; return null; }, listProposalsPage: async () => { touched = true; return []; } },
    async () => insufficientScope);
  const invalid = await invoke(tools.get("work_process_get_proposal")!, { proposalId: "not-a-uuid" });
  assert.equal(invalid.isError, true);
  const denied = await invoke(tools.get("work_process_list_proposals")!, { status: "pending" });
  assert.equal(denied.isError, true);
  assert.ok(denied._meta?.["mcp/www_authenticate"]?.[0].match(/scope="([^"]+)"/)?.[1].split(" ").includes("knowledge:read"));
  assert.equal(touched, false);
});

test("work_process_get rejects a cursor bound to a different client before reading", async () => {
  let reads = 0;
  const tools = setup({ getProcess: async () => { reads++; return null; } });
  const tool = tools.get("work_process_get")!;
  const first = await invoke(tool, { processId, client: "Alpha" });
  assert.equal(first.structuredContent?.found, false);
  assert.equal(reads, 1);
  const cursor = btoa(JSON.stringify({ version: 1, fingerprint: "a".repeat(64), key: "", id: itemId })).replace(/=/g, "");
  const second = await invoke(tool, { processId, client: "Beta", cursor });
  assert.equal(second.isError, true);
  assert.equal(reads, 1);
});

test("work_process_list paginates generic process metadata and binds cursors to its filter", async () => {
  let received: unknown[] | undefined;
  const row = (suffix: string, title: string) => ({ processId: suffix, title, summary: "Resumo genérico", status: "active" as const, updatedAt: "2026-12-10T12:00:00.000Z" });
  const tools = setup({ listProcesses: async (...args: unknown[]) => {
    received = args;
    return [row(processId, "A"), row("22222222-2222-4222-8222-222222222223", "B"), row("33333333-3333-4333-8333-333333333334", "C")];
  } });
  const tool = tools.get("work_process_list")!;
  const first = await invoke(tool, { status: "active", limit: 2 });
  assert.deepEqual(received, ["active", 2, null]);
  assert.equal(first.structuredContent.processes.length, 2);
  assert.equal(first.structuredContent.hasMore, true);
  assert.equal(first.structuredContent.complete, false);
  const cursor = first.structuredContent.nextCursor;
  const second = await invoke(tool, { status: "active", limit: 2, cursor });
  assert.deepEqual(received, ["active", 2, { title: "B", id: "22222222-2222-4222-8222-222222222223" }]);
  assert.equal(second.isError, undefined);
  const wrongFilter = await invoke(tool, { status: "retired", limit: 2, cursor });
  assert.equal(wrongFilter.isError, true);
});

test("work_process_search returns only the requested limit and signals when approved results continue", async () => {
  let fetchedLimit = 0;
  const tools = setup({ search: async (_query, _clientScopeKey, limit) => {
    fetchedLimit = limit;
    return Array.from({ length: limit }, (_, index) => ({
      processId, processTitle: "Processo geral", processSummary: "Resumo geral", matchedIn: ["content"], itemId: `${index}`.padStart(36, "2"), itemKind: "step", revisionNumber: 1,
      content: `Etapa ${index + 1}.`, classification: "internal" as const, clientSpecific: false,
      approvedAt: "2026-12-03T12:00:00.000Z",
    }));
  } });
  const result = await invoke(tools.get("work_process_search")!, { query: "processo geral", limit: 2 });
  assert.equal(fetchedLimit, 3);
  assert.equal(result.structuredContent.results.length, 2);
  assert.equal(result.structuredContent.returned, 2);
  assert.equal(result.structuredContent.hasMore, true);
  assert.equal(typeof result.structuredContent.nextCursor, "string");
  assert.equal(result.structuredContent.complete, false);
  assert.equal(result.structuredContent.truncated, false);
  assert.match(result.content[0].text, /há mais resultados/);
});

test("work_process_search cursor continues the same query and scope from the next offset", async () => {
  const offsets: number[] = [];
  const row = (suffix: string) => ({
    processId, processTitle: "Processo geral", processSummary: "Resumo geral", matchedIn: ["content"], itemId: `22222222-2222-4222-8222-${suffix}`, itemKind: "step", revisionNumber: 1,
    content: "Conteúdo aprovado.", classification: "shareable" as const, clientSpecific: false,
    approvedAt: "2026-12-03T12:00:00.000Z",
  });
  const tools = setup({ search: async (_query, _scope, _limit, offset) => {
    offsets.push(offset);
    return offset === 0 ? [row("222222222221"), row("222222222222")] : [row("222222222222")];
  } });
  const tool = tools.get("work_process_search")!;
  const first = await invoke(tool, { query: "processo geral", limit: 1 });
  const cursor = first.structuredContent.nextCursor;
  assert.equal(typeof cursor, "string");
  const second = await invoke(tool, { query: "processo geral", limit: 1, cursor });
  assert.deepEqual(offsets, [0, 1]);
  assert.equal(second.structuredContent.hasMore, false);
  assert.equal(second.structuredContent.complete, true);
});

test("work_process_search rejects a cursor from another query before touching the store", async () => {
  let searches = 0;
  const tools = setup({ search: async (_query, _scope, _limit, offset) => {
    searches += 1;
    return offset === 0 ? [
      { processId, processTitle: "A", processSummary: "", matchedIn: ["content"], itemId, itemKind: "step", revisionNumber: 1, content: "A", classification: "shareable", clientSpecific: false, approvedAt: "2026-12-03T12:00:00.000Z" },
      { processId, processTitle: "B", processSummary: "", matchedIn: ["content"], itemId: "44444444-4444-4444-8444-444444444444", itemKind: "step", revisionNumber: 1, content: "B", classification: "shareable", clientSpecific: false, approvedAt: "2026-12-03T12:00:00.000Z" },
    ] : [];
  } });
  const tool = tools.get("work_process_search")!;
  const first = await invoke(tool, { query: "processo geral", limit: 1 });
  const cursor = first.structuredContent.nextCursor;
  assert.equal(typeof cursor, "string");
  const changed = await invoke(tool, { query: "processo diferente", limit: 1, cursor });
  assert.equal(changed.isError, true);
  assert.match(changed.content[0].text, /cursor/i);
  assert.equal(searches, 1); // cursor mismatch is rejected before the second store call
});

test("work_process_search reports no more results for empty, shorter, or exact-limit pages", async () => {
  const oneResult = {
    processId, processTitle: "Processo geral", processSummary: "Resumo geral", matchedIn: ["content"], itemId, itemKind: "step", revisionNumber: 1,
    content: "Uma etapa.", classification: "internal" as const, clientSpecific: false,
    approvedAt: "2026-12-03T12:00:00.000Z",
  };
  for (const results of [[], [oneResult], [oneResult, { ...oneResult, itemId: "44444444-4444-4444-8444-444444444444" }]]) {
    const tools = setup({ search: async () => results });
    const result = await invoke(tools.get("work_process_search")!, { query: "processo geral", limit: 2 });
    assert.equal(result.structuredContent.hasMore, false);
    assert.equal(result.structuredContent.returned, results.length);
  }
});

test("work_process_search fails closed without knowledge:read and does not query the store", async () => {
  let searched = false;
  const tools = setup({ search: async () => { searched = true; return []; } }, async () => insufficientScope);
  const result = await invoke(tools.get("work_process_search")!, { query: "processo geral" });
  assert.equal(result.isError, true);
  assert.ok(result._meta["mcp/www_authenticate"][0].match(/scope="([^"]+)"/)?.[1].split(" ").includes("knowledge:read"));
  assert.equal(searched, false);
});

test("work_process_search returns a structured, non-empty failure for a missing upstream RPC", async () => {
  const result = await invoke(setup({ search: async () => { throw new WorkProcessStoreError("rpc_not_found", 404); } }).get("work_process_search")!, { query: "falha operacional" });
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, "UPSTREAM_UNAVAILABLE");
  assert.equal(result.structuredContent.error.origin, "knowledge_store");
  assert.equal(result.structuredContent.error.status, 404);
  assert.equal(result.structuredContent.error.retryable, false);
  assert.equal(result.structuredContent.error.partial, false);
  assert.equal(result.structuredContent.error.sideEffectsOccurred, false);
  assert.equal(result.structuredContent.error.details.diagnostic, "rpc_not_found");
  assert.match(result.structuredContent.error.traceId, /^[0-9a-f-]{36}$/);
  assert.doesNotMatch(JSON.stringify(result), /bearer|secret|password/i);
});

test("work_process_search reports missing server configuration as non-retryable", async () => {
  const result = await invoke(setup({ search: async () => { throw new WorkProcessStoreError("configuration_missing"); } }).get("work_process_search")!, { query: "falha operacional" });
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, "UPSTREAM_UNAVAILABLE");
  assert.equal(result.structuredContent.error.retryable, false);
  assert.equal(result.structuredContent.error.details.diagnostic, "configuration_missing");
});

test("work-process errors preserve a bounded upstream retry interval", async () => {
  const tools = setup({ search: async () => { throw new WorkProcessStoreError("rate_limited", 429, 42); } });
  const result = await invoke(tools.get("work_process_search")!, { query: "regras gerais", limit: 10 });
  assert.equal(result.structuredContent.error.code, "RATE_LIMITED");
  assert.equal(result.structuredContent.error.status, 429);
  assert.equal(result.structuredContent.error.retryAfterSeconds, 42);
});

test("work_process_search refuses an unnormalizable client before touching the store", async () => {
  let searched = false;
  const tools = setup({ search: async () => { searched = true; return []; } });
  const result = await invoke(tools.get("work_process_search")!, { query: "processo geral", client: "漢".repeat(40) });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /identificar o cliente/);
  assert.equal(searched, false);
});

test("work_process_submit_proposal accepts an update to an existing process and records authenticated authorship", async () => {
  let received: { input: WorkProcessProposalInput; actorUserId: string; actorEmail: string } | undefined;
  const tools = setup({ submit: async (input, actorUserId, actorEmail) => {
    received = { input, actorUserId, actorEmail };
    return proposalId;
  } });
  const tool = tools.get("work_process_submit_proposal")!;
  assert.deepEqual(tool.config.securitySchemes, [{ type: "oauth2", scopes: ["knowledge:write"] }]);
  assert.equal(tool.config.annotations.readOnlyHint, false);

  const result = await invoke(tool, {
    target_process_id: processId,
    change_summary: "Atualizar a orientação ensinada.",
    idempotency_key: proposalId,
    changes: [{
      operation: "update_item", target_item_id: itemId, base_revision_number: 3,
      content: "Orientação atualizada.", classification: "internal", client_scope_key: "Thyssenkrupp do Brasil",
    }],
  });
  assert.equal(received?.input.target_process_id, processId);
  assert.equal(received?.input.proposed_process_title, undefined);
  assert.equal(received?.input.changes[0].client_scope_key, "vthyssenkrupp-s-vdo-s-vbrasil");
  assert.equal(received?.actorUserId, "analyst-1");
  assert.equal(received?.actorEmail, "analista@example.com");
  assert.deepEqual(result.structuredContent, { submitted: true, proposal_id: proposalId, status: "pending" });
});

test("work_process_submit_proposal teaches and requires a faithful summary for a new process", async () => {
  let submitted = false;
  let authorized = false;
  const tools = setup({ submit: async () => { submitted = true; return proposalId; } }, async () => readAuthorization, async () => { authorized = true; return writeAuthorization; });
  const tool = tools.get("work_process_submit_proposal")!;
  assert.match(String(tool.config.description), /proposed_process_title e proposed_process_summary genéricos e visíveis à equipe/);
  assert.match(String(tool.config.description), /detalhe específico de cliente/);
  assert.match(String(tool.config.description), /síntese curta e fiel[\s\S]*sem inventar regras/);
  const summaryProperty = (tool.config.inputSchema as { proposed_process_summary?: { description?: string } }).proposed_process_summary;
  assert.match(summaryProperty?.description ?? "", /Obrigatório ao criar processo novo/);
  assert.match(summaryProperty?.description ?? "", /sem acrescentar regras não ensinadas/);

  const result = await invoke(tool, {
    proposed_process_title: "Processo novo", change_summary: "Adicionar processo.", idempotency_key: proposalId,
    changes: [{ operation: "add_item", item_kind: "rule", content: "Regra geral.", classification: "shareable" }],
  });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /preencha proposed_process_summary/);
  assert.equal(authorized, false, "invalid new-process metadata must be rejected before authorization or storage");
  assert.equal(submitted, false);

  const nullSummary = await invoke(tool, {
    proposed_process_title: "Processo novo", proposed_process_summary: null,
    change_summary: "Adicionar processo.", idempotency_key: proposalId,
    changes: [{ operation: "add_item", item_kind: "rule", content: "Regra geral.", classification: "shareable" }],
  });
  assert.equal(nullSummary.isError, true);
  assert.match(nullSummary.content[0].text, /preencha proposed_process_summary/);
  assert.equal(submitted, false);

  const accepted = await invoke(tool, {
    proposed_process_title: "Processo novo", proposed_process_summary: "Aplicar a regra geral ensinada pelo analista.",
    change_summary: "Adicionar processo.", idempotency_key: proposalId,
    changes: [{ operation: "add_item", item_kind: "rule", content: "Regra geral.", classification: "shareable" }],
  });
  assert.equal(accepted.isError, undefined);
  assert.equal(submitted, true);
});

test("work_process_submit_proposal does not write without knowledge:write", async () => {
  let submitted = false;
  const tools = setup({ submit: async () => { submitted = true; return proposalId; } }, async () => readAuthorization, async () => insufficientScope);
  const result = await invoke(tools.get("work_process_submit_proposal")!, {
    proposed_process_title: "Processo novo", proposed_process_summary: "Aplicar a regra geral ensinada pelo analista.", change_summary: "Adicionar processo.", idempotency_key: proposalId,
    changes: [{ operation: "add_item", item_kind: "rule", content: "Regra geral.", classification: "shareable" }],
  });
  assert.equal(result.isError, true);
  assert.ok(result._meta["mcp/www_authenticate"][0].match(/scope="([^"]+)"/)?.[1].split(" ").includes("knowledge:write"));
  assert.equal(submitted, false);
});

test("work_process_submit_proposal refuses missing authenticated user identity", async () => {
  let submitted = false;
  const noUserId: OAuthPrincipalAuthorization = { authorized: true, principal: { email: "analista@example.com", role: "support" } };
  const tools = setup({ submit: async () => { submitted = true; return proposalId; } }, async () => readAuthorization, async () => noUserId);
  const result = await invoke(tools.get("work_process_submit_proposal")!, {
    proposed_process_title: "Processo novo", proposed_process_summary: "Aplicar a regra geral ensinada pelo analista.", change_summary: "Adicionar processo.", idempotency_key: proposalId,
    changes: [{ operation: "add_item", item_kind: "rule", content: "Regra geral.", classification: "shareable" }],
  });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /identidade da conta/);
  assert.equal(submitted, false);
});

test("work_process_submit_proposal reports an oversized payload without leaking backend details", async () => {
  const tools = setup({ submit: async () => { throw new WorkProcessStoreError("payload_too_large"); } });
  const result = await invoke(tools.get("work_process_submit_proposal")!, {
    proposed_process_title: "Processo novo", proposed_process_summary: "Aplicar a regra geral ensinada pelo analista.", change_summary: "Adicionar processo.", idempotency_key: proposalId,
    changes: [{ operation: "add_item", item_kind: "rule", content: "Regra geral.", classification: "shareable" }],
  });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /excede o limite seguro/);
  assert.doesNotMatch(result.content[0].text, /payload_too_large/);
});

test("work_process_get reports an absent process as a complete successful lookup", async () => {
  const tool = setup({ getProcess: async () => null }).get("work_process_get")!;
  const result = await invoke(tool, { processId });
  assert.equal(result.isError, undefined);
  assert.deepEqual(result.structuredContent, {
    found: false, process: null, items: [], relations: [], returned: 0,
    hasMore: false, nextCursor: null, complete: true,
  });
});


test("client scope survives read, proposal and simulated approval without leaking to another client", async () => {
  const key = "vacme";
  let pending: WorkProcessProposalInput | undefined;
  const approved: Array<{ key: string | null; content: string }> = [];
  const tools = setup({
    getProcess: async () => ({
      processId, title: "Processo sintético", summary: "Resumo", status: "active",
      updatedAt: "2026-12-10T12:00:00Z", relations: [], hasMoreItems: false, nextItemCursor: null,
      items: [{ itemId, itemKind: "rule", revisionNumber: 1, content: "Regra anterior",
        classification: "internal", clientScopeKey: key, approvedAt: "2026-12-10T12:00:00Z", lastConfirmedAt: null }],
    }),
    submit: async (input) => { pending = input; return proposalId; },
    search: async (_query, scope) => approved.filter((item) => item.key === null || item.key === scope).map((item) => ({
      processId, processTitle: "Processo sintético", processSummary: "Resumo", matchedIn: ["content"],
      itemId, itemKind: "rule", revisionNumber: 2, content: item.content, classification: "internal",
      clientSpecific: item.key !== null, approvedAt: "2026-12-10T12:00:00Z",
    })),
  });
  const read = await invoke(tools.get("work_process_get")!, { processId, client: "Acme" });
  const readKey = (read.structuredContent!.items as Array<{ clientScopeKey: string }>)[0].clientScopeKey;
  assert.equal(readKey, key);
  const submitted = await invoke(tools.get("work_process_submit_proposal")!, {
    target_process_id: processId, change_summary: "Ajuste sintético", idempotency_key: proposalId,
    changes: [{ operation: "add_item", item_kind: "rule", content: "Regra sintética",
      classification: "internal", client_scope_key: readKey }],
  });
  assert.equal(submitted.isError, undefined);
  assert.ok(pending);
  // The approval RPC copies the proposed scope to the current revision.
  approved.push({ key: pending.changes[0].client_scope_key ?? null, content: pending.changes[0].content! });
  assert.equal(approved[0].key, key);
  const search = tools.get("work_process_search")!;
  const same = await invoke(search, { query: "regra sintética", client: "Acme" });
  const other = await invoke(search, { query: "regra sintética", client: "Outro" });
  const unscoped = await invoke(search, { query: "regra sintética" });
  assert.equal((same.structuredContent!.results as unknown[]).length, 1);
  assert.equal((other.structuredContent!.results as unknown[]).length, 0);
  assert.equal((unscoped.structuredContent!.results as unknown[]).length, 0);
});

test("proposal scopes accept names, canonical keys and explicitly marked legacy keys", async () => {
  const scopes: Array<string | null | undefined> = [];
  const tools = setup({ submit: async (input) => { scopes.push(input.changes[0].client_scope_key); return proposalId; } });
  const submit = tools.get("work_process_submit_proposal")!;
  const cases = [
    { value: "Thyssenkrupp do Brasil", expected: "vthyssenkrupp-s-vdo-s-vbrasil" },
    { value: "vacme", expected: "vacme" },
    { value: "vfoo-s-vbar", expected: "vfoo-s-vbar" },
    { value: "acme-brasil", format: "key", expected: "acme-brasil" },
    { value: "vacme", format: "name", expected: "vvacme" },
    { value: "acme", format: "name", expected: "vacme" },
  ];
  for (const entry of cases) {
    const result = await invoke(submit, {
      target_process_id: processId, change_summary: "Ajuste sintético", idempotency_key: proposalId,
      changes: [{ operation: "update_item", target_item_id: itemId, base_revision_number: 1,
        content: "Regra sintética", classification: "internal", client_scope_key: entry.value,
        ...(entry.format ? { client_scope_key_format: entry.format } : {}) }],
    });
    assert.equal(result.isError, undefined);
    assert.equal(scopes.at(-1), entry.expected);
  }
  const invalid = await invoke(submit, {
    target_process_id: processId, change_summary: "Ajuste sintético", idempotency_key: proposalId,
    changes: [{ operation: "add_item", item_kind: "rule", content: "Regra sintética",
      classification: "internal", client_scope_key: "Invalid Key", client_scope_key_format: "key" }],
  });
  assert.equal(invalid.isError, true);
  assert.equal(scopes.length, cases.length);
});
