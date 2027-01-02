import { registerTicketCreateTool } from "../../../mcp/movidesk/worker/movidesk-ticket-create-tool";
import { registerPersonTool } from "../../../mcp/movidesk/worker/movidesk-person-tool";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import { z } from "zod";
import { registerMovideskTools, type MovideskReader } from "../../../mcp/movidesk/worker/mcp-tools";
import { registerKnowledgeTools, type KnowledgeStore } from "../../../mcp/movidesk/worker/knowledge-tools";
import { registerWorkProcessTools } from "../../../mcp/movidesk/worker/work-process-tools";
import { registerFeedbackTools } from "../../../mcp/movidesk/worker/feedback-tools";
import { registerTicketEditTool } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-tool";
import { registerTicketRelationTool } from "../../../mcp/movidesk/worker/movidesk-ticket-relation-tool";
import { registerHealthTools } from "../../../mcp/movidesk/worker/health-tools";
import type { SupabaseWorkProcessStore } from "../../../mcp/movidesk/worker/supabase-work-processes";
import type { SupabaseFeedbackStore } from "../../../mcp/movidesk/worker/supabase-feedback";

const ticketId = "20261127000000454";
const uuid = "33333333-3333-4333-8333-333333333333";
const hash = "A1B2C3D4E5F60718";
const ticket = { id: ticketId, protocol: ticketId, subject: "Falha sintética de máquina",
  description: "Sensor sintético indisponível.", createdDate: "2026-12-01T10:00:00Z",
  status: "Novo", actions: [{ id: 17, createdDate: "2026-12-01T10:00:00Z",
    description: "Verificação sintética.", attachments: [{ fileName: "fixture.pdf", path: hash }] }] };
const date = "2026-12-01T10:00:00.000Z";
const processRow = { processId: uuid, title: "Processo sintético", summary: "Resumo sintético", status: "active", updatedAt: date };
const proposalRow = { proposalId: uuid, targetProcessId: null, processTitle: "Processo sintético", processSummary: "Resumo sintético",
  changeSummary: "Adicionar regra", status: "pending", createdByEmail: "test@example.invalid", createdAt: date,
  decidedByEmail: null, decidedAt: null, decisionNote: null, changes: [] };
const record = { recordId: "1", externalId: ticketId, protocol: ticketId, recordType: "ticket", title: "Falha sintética",
  status: "open", classification: "internal", sourceName: "Movidesk", sourceCreatedAt: date, sourceUpdatedAt: date, importedAt: date };
const authorized = async () => ({ authorized: true as const, principal: { email: "test@example.invalid", userId: "synthetic-user", role: "support" as const } });
type ToolConfig = { inputSchema: z.ZodType | z.ZodRawShape };
type ToolResult = { isError?: boolean; structuredContent?: unknown; content?: unknown[] };
type Handler = (args: unknown, extra?: unknown) => Promise<ToolResult>;
type WireTool = { name: string; transportMatches: boolean; outputSchema: Parameters<AjvJsonSchemaValidator["getValidator"]>[0]; inputSchema: Parameters<AjvJsonSchemaValidator["getValidator"]>[0] };

test("all registered tools return synthetic results matching the published MCP schemas", async (t) => {
  const inventory = JSON.parse(execFileSync(process.execPath, ["scripts/inventory-mcp-contracts.mjs", "--schemas"], { encoding: "utf8", maxBuffer: 30 * 1024 * 1024 })) as WireTool[];
  const tools = new Map<string, { config: ToolConfig; handler: Handler }>();
  const server = { registerTool(name: string, config: ToolConfig, handler: Handler) { tools.set(name, { config, handler }); } };
  let fail = false;
  function source<T>(value: T): T {
    if (fail) throw new Error("Synthetic source unavailable");
    return value;
  }
  const movidesk: Partial<MovideskReader> = {
    getTicket: async () => source(ticket), getAttachment: async () => source({ bytes: new Uint8Array([1, 2, 3]), mimeType: "application/pdf" }),
    searchTickets: async () => source([ticket]), searchPeople: async () => source([{ id: "person-1", isActive: true, teams: ["Suporte"], atAssets: [] }]),
    listCatalog: async () => source([{ id: 1, name: "Item sintético", isActive: true }]),
    listServices: async () => source([{ id: 1, name: "Serviço sintético", isActive: true }]),
  };
  registerMovideskTools(server, movidesk as MovideskReader, "synthetic");
  // Denied authorization must block a write before reaching the provider.
  registerTicketCreateTool(server as never, movidesk as never, {
    token: "synthetic", authorize: async () => { throw new Error("denied"); },
  });
  registerTicketEditTool(server as never, movidesk as never, {
    token: "synthetic", authorize: async () => { throw new Error("denied"); },
  });
  registerTicketRelationTool(server as never, movidesk as never, {
    token: "synthetic", authorize: async () => { throw new Error("denied"); },
  });
  registerPersonTool(server as never, movidesk as never, {
    token: "synthetic", authorize: async () => { throw new Error("denied"); },
  });
  registerKnowledgeTools(server, {
    listSources: async () => source([{ id: "1", name: "Fonte sintética" }]),
    searchRecords: async () => source([{ recordId: "1", externalId: ticketId, protocol: ticketId, recordType: "ticket",
      title: "Falha sintética", sourceId: "1", sourceName: "Movidesk", sourceCreatedAt: date, sourceUpdatedAt: date,
      importedAt: date, sectionTitle: "Descrição", chunkOrdinal: 0, excerpt: "Sensor sintético.", relevance: 0.8 }]),
    getRecord: async () => source({ found: true, record, chunks: [{ ordinal: 0, sectionTitle: "Descrição", content: "Sensor sintético." }], hasIndexedChunks: true, hasMore: false }),
    importMovideskTicket: async () => source({ recordId: "1", chunkCount: 1, outcome: "created" }),
  } as unknown as KnowledgeStore, { resource: "https://iris.example/mcp/", authorizeRead: authorized, authorizeImport: authorized, getMovideskTicket: async () => source(ticket) });
  registerWorkProcessTools(server as never, {
    getProcess: async () => source({ ...processRow, items: [{ itemId: uuid, itemKind: "rule", revisionNumber: 1,
      content: "Regra sintética.", classification: "internal", clientScopeKey: null, approvedAt: date, lastConfirmedAt: null }],
      relations: [], hasMoreItems: false, nextItemCursor: null }),
    listProcesses: async () => source([processRow]),
    search: async () => source([{ processId: uuid, processTitle: processRow.title, processSummary: processRow.summary,
      matchedIn: ["title"], itemId: uuid, itemKind: "rule", revisionNumber: 1, content: "Regra sintética.",
      classification: "internal", clientSpecific: false, approvedAt: date }]),
    getProposal: async () => source(proposalRow), listProposalsPage: async () => source([proposalRow]), submit: async () => source(uuid),
  } as unknown as SupabaseWorkProcessStore, { resource: "https://iris.example/mcp/", authorizeRead: authorized, authorizeWrite: authorized });
  registerFeedbackTools(server as never, { record: async () => source({ eventId: uuid, inserted: true }) } as unknown as SupabaseFeedbackStore,
    { resource: "https://iris.example/mcp/", authorizeWrite: authorized });
  registerHealthTools(server as never, { resource: "https://iris.example/mcp/", authorize: authorized });
  const cases: Record<string, Record<string, unknown>> = {
    movidesk_manage_person: { operation: "create", fields: { businessName: "Pessoa sintética", isActive: true, personType: 1, profileType: 2 } },
    movidesk_create_ticket: { subject: "Sintético", description: "Descrição", type: 1, clients: [{ id: "person-1" }] },
    movidesk_update_ticket: { ticket_id: ticketId, changes: { subject: "Depois" } },
    movidesk_get_ticket: { ticket_id: ticketId }, movidesk_get_ticket_timeline: { ticket_id: ticketId },
    movidesk_list_ticket_attachments: { ticket_id: ticketId }, movidesk_get_attachment: { ticket_id: ticketId, attachment_id: hash },
    movidesk_summarize_ticket: { ticket_id: ticketId }, movidesk_classify_ticket_issue: { ticket_id: ticketId },
    movidesk_search_tickets: { id: ticketId }, movidesk_get_backlog: {}, movidesk_get_ticket_metrics: { metric: "pending" },
    movidesk_list_open_tickets: { created_date: "2026-12-01" }, movidesk_search_ticket_content: { keyword: "sensor", status: "Novo" },
    movidesk_find_similar_tickets: { keyword: "sensor" }, movidesk_detect_recurrent_issues: {},
    movidesk_search_people: { id: "person-1" }, movidesk_list_services: { id: "1" },
    movidesk_list_statuses: {}, movidesk_list_urgencies: {}, movidesk_list_categories: {},
    movidesk_get_agent_teams: { person_id: "person-1" }, movidesk_get_person_assets: { person_id: "person-1" },
    movidesk_update_ticket_relation: { ticket_id: "123", related_ticket_id: "456", relation: "child", operation: "add" },
    movidesk_get_ticket_custom_fields: { ticket_id: ticketId }, movidesk_list_metadata: {},
    knowledge_list_sources: {}, knowledge_get_record: { recordId: "1" }, knowledge_search: { query: "sensor" },
    knowledge_import_movidesk_ticket: { ticket_id: ticketId },
    work_process_get: { processId: uuid }, work_process_list: {}, work_process_get_proposal: { proposalId: uuid },
    work_process_list_proposals: {}, work_process_search: { query: "sensor" },
    work_process_submit_proposal: { proposed_process_title: "Processo sintético", proposed_process_summary: "Resumo sintético.",
      change_summary: "Adicionar regra.", idempotency_key: uuid, changes: [{ operation: "add_item", item_kind: "rule", content: "Regra sintética.", classification: "shareable" }] },
    record_feedback: { idempotency_key: uuid, event_type: "feedback", category: "answer_quality", signal_source: "explicit_user",
      feedback_polarity: "negative", friction_level: 1, context: { goal_summary: "Teste sintético", observed_outcome: "Resposta incompleta", identified_gap: "Falta detalhe", evidence_refs: [] } },
    iris_health_check: { depth: "basic" },
  };
  assert.deepEqual([...tools.keys()].sort(), Object.keys(cases).sort(), "every registered tool needs a fixture");
  assert.deepEqual(inventory.map(x => x.name).sort(), Object.keys(cases).sort(), "every wire tool needs a fixture");
  const previousFlag = process.env.FEEDBACK_CAPTURE_ENABLED;
  const originalFetch = globalThis.fetch;
  process.env.FEEDBACK_CAPTURE_ENABLED = "true";
  // No fixture is allowed to reach an external service, including health probes.
  globalThis.fetch = async () => { throw new Error("External fetch forbidden in synthetic contract test"); };
  try {
    const validator = new AjvJsonSchemaValidator();
    for (const wire of inventory) await t.test(wire.name, async () => {
      assert.equal(wire.transportMatches, true);
      const tool = tools.get(wire.name)!;
      const raw = cases[wire.name];
      const input = validator.getValidator(wire.inputSchema)(raw);
      assert.equal(input.valid, true, input.errorMessage);
      const schema = tool.config.inputSchema;
      const parsed = (schema instanceof z.ZodType ? schema : z.object(schema)).parse(raw);
      const result = await tool.handler(parsed, { traceId: uuid });
      if (wire.name === "movidesk_create_ticket" || wire.name === "movidesk_update_ticket" || wire.name === "movidesk_update_ticket_relation" || wire.name === "movidesk_manage_person") {
        assert.equal(result.isError, true);
        assert.equal((result.structuredContent as { outcome: string }).outcome, "blocked");
        const output = validator.getValidator(wire.outputSchema)(JSON.parse(JSON.stringify(result.structuredContent)));
        assert.equal(output.valid, true, output.errorMessage);
        return;
      }
      assert.notEqual(result.isError, true, JSON.stringify(result.content));
      assert.ok(result.structuredContent, "successful result must include structuredContent");
      const output = validator.getValidator(wire.outputSchema)(JSON.parse(JSON.stringify(result.structuredContent)));
      assert.equal(output.valid, true, output.errorMessage);
      if (wire.outputSchema.properties?.error) {
        const validateOutput = validator.getValidator(wire.outputSchema);
        assert.equal(validateOutput({}).valid, false, "empty output must not pass as success or error");
        assert.equal(validateOutput({ error: {} }).valid, false, "error details must follow their schema");
      }
      if (wire.name !== "iris_health_check") {
        fail = true;
        try {
          const failure = await tool.handler(parsed, { traceId: uuid });
          assert.equal(failure.isError, true, "source failure must not become success");
          if (failure.structuredContent) {
            const errorOutput = validator.getValidator(wire.outputSchema)(JSON.parse(JSON.stringify(failure.structuredContent)));
            assert.equal(errorOutput.valid, true, errorOutput.errorMessage);
          }
        } finally { fail = false; }
      }
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (previousFlag === undefined) delete process.env.FEEDBACK_CAPTURE_ENABLED;
    else process.env.FEEDBACK_CAPTURE_ENABLED = previousFlag;
  }
});
