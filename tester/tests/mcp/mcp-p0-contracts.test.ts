import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import { registerMovideskTools, type MovideskReader } from "../../../mcp/movidesk/worker/mcp-tools";
import { InvalidMovideskResponseError, mcpTicketError, MovideskProxyError } from "../../../mcp/movidesk/worker/movidesk-response";
import { registerKnowledgeTools, type KnowledgeStore } from "../../../mcp/movidesk/worker/knowledge-tools";
import { InvalidKnowledgeResponseError, KnowledgeBackendError, knowledgeBackendErrorForStatus } from "../../../mcp/movidesk/worker/knowledge-response-errors";
import { registerWorkProcessTools } from "../../../mcp/movidesk/worker/work-process-tools";
import { WorkProcessStoreError, type SupabaseWorkProcessStore } from "../../../mcp/movidesk/worker/supabase-work-processes";

type WireTool = { name: string; inputSchema: Parameters<AjvJsonSchemaValidator["getValidator"]>[0]; outputSchema: Parameters<AjvJsonSchemaValidator["getValidator"]>[0]; transportMatches: boolean };
type Result = { isError?: boolean; structuredContent: Record<string, any> };

function register(client: Partial<MovideskReader>) {
  const handlers = new Map<string, (args: unknown) => Promise<unknown>>();
  registerMovideskTools({ registerTool(name, _config, handler) { handlers.set(name, handler as (args: unknown) => Promise<unknown>); } }, client as MovideskReader, "synthetic");
  return async (name: string, args: unknown) => await handlers.get(name)!(args) as Result;
}

test("Movidesk maps upstream failures without exposing upstream messages", () => {
  const cases = [
    [400, "INVALID_ARGUMENT", false], [401, "UNAUTHENTICATED", false],
    [403, "PERMISSION_DENIED", false], [404, "NOT_FOUND", false],
    [409, "INTERNAL_ERROR", false], [429, "RATE_LIMITED", true],
    [503, "UPSTREAM_UNAVAILABLE", true], [504, "TIMEOUT", true],
  ] as const;
  for (const [status, code, retryable] of cases) {
    const error = mcpTicketError(new MovideskProxyError("upstream_catalog_error", 502, "movidesk_proxy", 30, { stage: "upstream_http", upstreamHttpStatus: status }));
    assert.equal(error.code, code);
    assert.equal(error.status, status);
    assert.equal(error.retryable, retryable);
    assert.equal(error.retryAfterSeconds, 30);
    assert.equal(error.origin, "movidesk_proxy");
    assert.match(error.traceId, /^[0-9a-f-]{36}$/i);
    assert.equal(error.sideEffectsOccurred, false);
  }
  const invalid = mcpTicketError(new InvalidMovideskResponseError());
  assert.equal(invalid.code, "INTERNAL_ERROR");
  assert.equal(invalid.retryable, false);
  assert.equal(invalid.details.stage, "invalid_response");
  assert.doesNotMatch(mcpTicketError(new Error("secret upstream payload")).message, /secret/);
});

test("backlog follows each source independently, reports duplicates and respects the offset ceiling", async () => {
  const calls: Array<Record<string, unknown>> = [];
  const read = register({ searchTickets: async (params) => {
    calls.push(params);
    return params.include_past ? [{ id: "1" }] : [{ id: "1" }, { id: "2" }];
  } });
  const first = await read("movidesk_get_backlog", { top: 2, current_skip: 0, historical_skip: 0, current_done: false, historical_done: false });
  assert.equal(first.structuredContent.cross_source_duplicate_count, 1);
  assert.equal(first.structuredContent.page_coverage.current.state, "more_possible");
  assert.equal(first.structuredContent.page_coverage.historical.state, "end_observed");
  assert.deepEqual(first.structuredContent.next, { current_skip: 2, historical_skip: 1, current_done: false, historical_done: true });
  calls.length = 0;
  const second = await read("movidesk_get_backlog", { top: 2, ...first.structuredContent.next });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].include_past, false);
  assert.equal(second.structuredContent.page_coverage.historical.state, "skipped_done");
  const limit = await read("movidesk_get_backlog", { top: 2, current_skip: 10000, historical_skip: 0, current_done: false, historical_done: true });
  assert.equal(limit.structuredContent.page_coverage.current.state, "limit_reached");
  assert.equal(limit.structuredContent.next, null);
});

test("empty pages succeed and malformed or failed sources do not become empty success", async () => {
  const args = { top: 2, current_skip: 0, historical_skip: 0, current_done: false, historical_done: false };
  const empty = await register({ searchTickets: async () => [] })("movidesk_get_backlog", args);
  assert.equal(empty.structuredContent.complete, true);
  assert.equal(empty.structuredContent.page_coverage.current.state, "end_observed");
  const malformed = await register({ searchTickets: async () => null as never })("movidesk_get_backlog", args);
  assert.equal(malformed.isError, true);
  assert.equal(malformed.structuredContent.error.code, "INTERNAL_ERROR");
  const failed = await register({ searchTickets: async () => { throw new MovideskProxyError("upstream", 429); } })("movidesk_get_backlog", args);
  assert.equal(failed.isError, true);
  assert.equal(failed.structuredContent.error.code, "RATE_LIMITED");
  assert.equal(failed.structuredContent.current, undefined);
});

test("knowledge and process reads preserve domain error categories and sanitize failures", async () => {
  const authorized = async () => ({ authorized: true as const, principal: { email: "test@example.com", userId: "test-user", role: "support" as const } });
  const cases = [
    [401, "UNAUTHENTICATED"], [403, "PERMISSION_DENIED"], [404, "UPSTREAM_UNAVAILABLE"],
    [429, "RATE_LIMITED"], [503, "UPSTREAM_UNAVAILABLE"],
  ] as const;
  for (const [status, code] of cases) {
    const handlers = new Map<string, (args: unknown) => Promise<any>>();
    const server = { registerTool(name: string, _config: unknown, handler: (args: unknown) => Promise<any>) { handlers.set(name, handler); } };
    registerKnowledgeTools(server as never, {
      searchRecords: async () => { throw knowledgeBackendErrorForStatus(status, "30"); },
    } as unknown as KnowledgeStore, { resource: "https://iris.example/mcp/", authorizeRead: authorized, authorizeImport: authorized, getMovideskTicket: async () => null });
    const result = await handlers.get("knowledge_search")!({ query: "falha sintética" });
    assert.equal(result.isError, true);
    assert.equal(result.structuredContent.error.code, code);
    assert.equal(result.structuredContent.error.status, status);
    assert.equal(result.structuredContent.results, undefined);
  }
  for (const [failure, code] of [
    [new InvalidKnowledgeResponseError(), "INTERNAL_ERROR"],
    [new KnowledgeBackendError("timeout"), "TIMEOUT"],
  ] as const) {
    const handlers = new Map<string, (args: unknown) => Promise<any>>();
    const server = { registerTool(name: string, _config: unknown, handler: (args: unknown) => Promise<any>) { handlers.set(name, handler); } };
    registerKnowledgeTools(server as never, { searchRecords: async () => { throw failure; } } as unknown as KnowledgeStore,
      { resource: "https://iris.example/mcp/", authorizeRead: authorized, authorizeImport: authorized, getMovideskTicket: async () => null });
    const result = await handlers.get("knowledge_search")!({ query: "falha sintética" });
    assert.equal(result.structuredContent.error.code, code);
    assert.equal(result.isError, true);
  }
  const handlers = new Map<string, (args: unknown) => Promise<any>>();
  const server = { registerTool(name: string, _config: unknown, handler: (args: unknown) => Promise<any>) { handlers.set(name, handler); } };
  registerWorkProcessTools(server as never, {
    search: async () => { throw new WorkProcessStoreError("rate_limited", 429, 30); },
    submit: async () => { throw new WorkProcessStoreError("timeout", 504); },
  } as unknown as SupabaseWorkProcessStore, { resource: "https://iris.example/mcp/", authorizeRead: authorized, authorizeWrite: authorized });
  const read = await handlers.get("work_process_search")!({ query: "falha sintética" });
  assert.equal(read.structuredContent.error.code, "RATE_LIMITED");
  assert.equal(read.structuredContent.error.retryAfterSeconds, 30);
  const write = await handlers.get("work_process_submit_proposal")!({
    proposed_process_title: "Processo sintético", proposed_process_summary: "Resumo sintético.",
    change_summary: "Adicionar regra.", idempotency_key: "33333333-3333-4333-8333-333333333333",
    changes: [{ operation: "add_item", item_kind: "rule", content: "Regra sintética.", classification: "shareable" }],
  });
  assert.equal(write.structuredContent.error.code, "TIMEOUT");
  assert.equal(write.structuredContent.error.sideEffectsOccurred, true);
  assert.equal(write.structuredContent.error.retryable, false);
});

test("serialized MCP schemas enforce conditional inputs and accept real backlog output", async () => {
  const inventory = JSON.parse(execFileSync(process.execPath, ["scripts/inventory-mcp-contracts.mjs", "--schemas"], { encoding: "utf8", maxBuffer: 30 * 1024 * 1024 })) as WireTool[];
  assert.ok(inventory.every(tool => tool.transportMatches));
  assert.ok(inventory.some(tool => tool.name === "movidesk_update_ticket"), "modern-only edit tool must remain available");
  const validator = new AjvJsonSchemaValidator();
  function check(name: string, valid: unknown[], invalid: unknown[]) {
    const tool = inventory.find(item => item.name === name);
    assert.ok(tool, name);
    const validate = validator.getValidator(tool.inputSchema);
    for (const value of valid) assert.equal(validate(value).valid, true, name + " valid input");
    for (const value of invalid) assert.equal(validate(value).valid, false, name + " invalid input");
  }
  check("movidesk_get_ticket_timeline", [{ ticket_id: "123" }, { protocol: "123" }], [{}, { ticket_id: "123", protocol: "123" }]);
  check("movidesk_search_people", [{ name: "Ana" }], [{}, { name: "   " }]);
  check("movidesk_get_ticket_metrics", [{ metric: "pending" }, { metric: "created", from_date: "2026-01-01", to_date: "2026-01-31" }], [{ metric: "created" }, { metric: "pending", from_date: "2026-01-01" }]);
  const backlog = inventory.find(item => item.name === "movidesk_get_backlog")!;
  const result = await register({ searchTickets: async () => [] })("movidesk_get_backlog", { top: 2, current_skip: 0, historical_skip: 0, current_done: false, historical_done: false });
  const validated = validator.getValidator(backlog.outputSchema)(result.structuredContent);
  assert.equal(validated.valid, true, validated.errorMessage);
});
