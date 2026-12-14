import assert from "node:assert/strict";
import { test } from "node:test";
import type { OAuthPrincipalAuthorization } from "../app/oauth/_lib";
import { WorkProcessStoreError, type SupabaseWorkProcessStore, type WorkProcessProposalInput } from "../worker/supabase-work-processes";
import { registerWorkProcessTools } from "../worker/work-process-tools";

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
  let received: { query: string; clientScopeKey: string | null; limit: number } | undefined;
  const tools = setup({ search: async (query, clientScopeKey, limit) => {
    received = { query, clientScopeKey, limit };
    return [{
      processId, processTitle: "Processo de trabalho", itemId, itemKind: "exception", revisionNumber: 2,
      content: "Exceção específica do cliente.", classification: "internal", clientSpecific: true,
      approvedAt: "2026-12-03T12:00:00.000Z",
    }];
  } });
  const tool = tools.get("work_process_search")!;
  assert.deepEqual(tool.config.securitySchemes, [{ type: "oauth2", scopes: ["knowledge:read"] }]);
  assert.equal(tool.config.annotations.readOnlyHint, true);
  assert.match(String(tool.config.description), /Títulos de processos não são pesquisados nem retornados/);
  assert.doesNotMatch(JSON.stringify(tool.config.outputSchema), /processTitle/);

  const result = await invoke(tool, { query: "  fluxo de entrega  ", client: "Thyssenkrupp do Brasil", limit: 3 });
  assert.deepEqual(received, { query: "fluxo de entrega", clientScopeKey: "vthyssenkrupp-s-vdo-s-vbrasil", limit: 4 });
  assert.deepEqual(result.structuredContent, {
    results: [{
      processId, itemId, itemKind: "exception", revisionNumber: 2,
      content: "Exceção específica do cliente.", classification: "internal", clientSpecific: true,
      approvedAt: "2026-12-03T12:00:00.000Z",
    }],
    returned: 1,
    hasMore: false,
  });
  assert.equal("processTitle" in (result.structuredContent.results as Array<Record<string, unknown>>)[0], false);
});

test("work_process_search returns only the requested limit and signals when approved results continue", async () => {
  let fetchedLimit = 0;
  const tools = setup({ search: async (_query, _clientScopeKey, limit) => {
    fetchedLimit = limit;
    return Array.from({ length: limit }, (_, index) => ({
      processId, processTitle: "Processo de trabalho", itemId: `${index}`.padStart(36, "2"), itemKind: "step", revisionNumber: 1,
      content: `Etapa ${index + 1}.`, classification: "internal" as const, clientSpecific: false,
      approvedAt: "2026-12-03T12:00:00.000Z",
    }));
  } });
  const result = await invoke(tools.get("work_process_search")!, { query: "processo geral", limit: 2 });
  assert.equal(fetchedLimit, 3);
  assert.equal(result.structuredContent.results.length, 2);
  assert.equal(result.structuredContent.returned, 2);
  assert.equal(result.structuredContent.hasMore, true);
  assert.match(result.content[0].text, /há mais resultados/);
});

test("work_process_search reports no more results for empty, shorter, or exact-limit pages", async () => {
  const oneResult = {
    processId, processTitle: "Processo de trabalho", itemId, itemKind: "step", revisionNumber: 1,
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
  assert.ok(result._meta["mcp/www_authenticate"][0].includes('scope="knowledge:read"'));
  assert.equal(searched, false);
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
  assert.match(String(tool.config.description), /proposed_process_summary[\s\S]*síntese curta e fiel[\s\S]*não invente regras/);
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
  assert.ok(result._meta["mcp/www_authenticate"][0].includes('scope="knowledge:write"'));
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
