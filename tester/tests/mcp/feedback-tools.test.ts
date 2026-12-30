import assert from "node:assert/strict";
import { test } from "node:test";
import { registerFeedbackTools } from "../../../mcp/movidesk/worker/feedback-tools";
import type { OAuthPrincipalAuthorization } from "../../../mcp/movidesk/app/oauth/_lib";
import { FeedbackStoreError, type SupabaseFeedbackStore } from "../../../mcp/movidesk/worker/supabase-feedback";

type ToolResult = {
  isError?: boolean;
  content?: { text: string }[];
  structuredContent?: { recorded: boolean; duplicate: boolean; cluster_suggestion_status?: string };
  _meta?: Record<string, string[]>;
};
type RegisteredTool = {
  config: { securitySchemes: unknown; annotations: { readOnlyHint: boolean }; description: string };
  handler: (args: unknown) => Promise<ToolResult>;
};

const authorized: OAuthPrincipalAuthorization = {
  authorized: true,
  principal: { email: "analista@example.com", userId: "user-123", role: "support" },
};
const invalidScope: OAuthPrincipalAuthorization = { authorized: false, error: "insufficient_scope" };

function setup(
  record: SupabaseFeedbackStore["record"],
  authorizeWrite: () => Promise<OAuthPrincipalAuthorization> = async () => authorized,
  suggestEventCluster: SupabaseFeedbackStore["suggestEventCluster"] = async () => ({ clusterId: "cluster-1", status: "suggested", inserted: true }),
) {
  const tools = new Map<string, RegisteredTool>();
  const server = {
    registerTool(name: string, config: RegisteredTool["config"], handler: RegisteredTool["handler"]) { tools.set(name, { config, handler }); },
  } as unknown as Parameters<typeof registerFeedbackTools>[0];
  registerFeedbackTools(server, { record, suggestEventCluster } as SupabaseFeedbackStore, { resource: "https://iris.example/mcp/", authorizeWrite });
  assert.equal(tools.has("record_feedback"), true);
  return tools.get("record_feedback")!;
}

function validEvent(overrides: Record<string, unknown> = {}) {
  return {
    idempotency_key: "b53ab14b-d580-4e43-8d92-2a24dbbc8d5c",
    event_type: "feedback",
    category: "answer_quality",
    signal_source: "explicit_user",
    feedback_polarity: "negative",
    friction_level: 1,
    context: {
      goal_summary: "Resolver chamado para cliente@example.com",
      observed_outcome: "A resposta foi incompleta",
      identified_gap: "https://example.com/private",
      evidence_refs: ["movidesk:123"],
    },
    ...overrides,
  };
}

test("record_feedback requires feedback:write and records sanitized context as the OAuth actor", async () => {
  const previous = process.env.FEEDBACK_CAPTURE_ENABLED;
  process.env.FEEDBACK_CAPTURE_ENABLED = "true";
  let stored: unknown;
  let actor: unknown[] = [];
  try {
    const tool = setup(async (event, userId, email) => {
      stored = event;
      actor = [userId, email];
      return { eventId: "event-1", inserted: true };
    });
    assert.deepEqual(tool.config.securitySchemes, [{ type: "oauth2", scopes: ["feedback:write"] }]);
    assert.equal(tool.config.annotations.readOnlyHint, false);
    const result = await tool.handler(validEvent());
    assert.deepEqual(result.structuredContent, { recorded: true, duplicate: false, cluster_suggestion_status: "not_requested" });
    assert.deepEqual(actor, ["user-123", "analista@example.com"]);
    const persisted = stored as { context: { goal_summary: string; identified_gap: string; evidence_refs: string[] } };
    assert.equal(persisted.context.goal_summary, "Resolver chamado para [removido]");
    assert.equal(persisted.context.identified_gap, "[removido]");
    assert.deepEqual(persisted.context.evidence_refs, ["movidesk:123"]);
  } finally {
    if (previous === undefined) delete process.env.FEEDBACK_CAPTURE_ENABLED;
    else process.env.FEEDBACK_CAPTURE_ENABLED = previous;
  }
});

test("record_feedback rejects unconfirmed inferred frustration and non-user feedback events", async () => {
  let authorizationCalls = 0;
  let writes = 0;
  const tool = setup(async () => { writes += 1; return { eventId: "event-1", inserted: true }; }, async () => {
    authorizationCalls += 1;
    return authorized;
  });
  const missingConfirmation = await tool.handler(validEvent({ signal_source: "user_confirmed_inference" }));
  const agentOrigin = await tool.handler(validEvent({ signal_source: "agent_self_report" }));
  assert.equal(missingConfirmation.isError, true);
  assert.equal(agentOrigin.isError, true);
  assert.equal(authorizationCalls, 0);
  assert.equal(writes, 0);
});

test("record_feedback accepts observed self-diagnosis without user confirmation and keeps frustration unset", async () => {
  const previous = process.env.FEEDBACK_CAPTURE_ENABLED;
  process.env.FEEDBACK_CAPTURE_ENABLED = "true";
  let stored: unknown;
  try {
    const tool = setup(async (event) => { stored = event; return { eventId: "event-self-diagnosis", inserted: true }; });
    assert.match(tool.config.description, /automaticamente para um único autodiagnóstico/);
    assert.match(tool.config.description, /score sozinho não é evidência/);
    const result = await tool.handler(validEvent({
      idempotency_key: "96ff2e6e-16c6-4ce5-8788-109eaa5cb21b",
      event_type: "self_diagnosis",
      category: "knowledge_coverage",
      signal_source: "agent_self_report",
      feedback_polarity: undefined,
      friction_level: 0,
      frustration_evidence: "none",
      context: {
        goal_summary: "Orientar uma tarefa com base no processo aprovado",
        observed_outcome: "O item consultado não continha a condição necessária",
        identified_gap: "Faltava uma condição de processo que poderia alterar a orientação",
        evidence_refs: [],
      },
      reason_category: "missing_information",
    }));
    assert.deepEqual(result.structuredContent, { recorded: true, duplicate: false, cluster_suggestion_status: "not_requested" });
    const persisted = stored as { event_type: string; signal_source: string; frustration_evidence: string; user_confirmed: boolean | null; friction_level: number };
    assert.equal(persisted.event_type, "self_diagnosis");
    assert.equal(persisted.signal_source, "agent_self_report");
    assert.equal(persisted.frustration_evidence, "none");
    assert.equal(persisted.user_confirmed, null);
    assert.equal(persisted.friction_level, 0);
  } finally {
    if (previous === undefined) delete process.env.FEEDBACK_CAPTURE_ENABLED;
    else process.env.FEEDBACK_CAPTURE_ENABLED = previous;
  }
});

test("record_feedback challenges a caller without feedback:write and does not write", async () => {
  let writes = 0;
  const tool = setup(async () => { writes += 1; return { eventId: "event-1", inserted: true }; }, async () => invalidScope);
  const result = await tool.handler(validEvent());
  assert.equal(result.isError, true);
  assert.ok(result._meta["mcp/www_authenticate"][0].includes('error="insufficient_scope"'));
  assert.ok(result._meta["mcp/www_authenticate"][0].match(/scope="([^"]+)"/)?.[1].split(" ").includes("feedback:write"));
  assert.equal(writes, 0);
});

test("record_feedback remains disabled without its server-side feature flag", async () => {
  const previous = process.env.FEEDBACK_CAPTURE_ENABLED;
  delete process.env.FEEDBACK_CAPTURE_ENABLED;
  let writes = 0;
  try {
    const tool = setup(async () => { writes += 1; return { eventId: "event-1", inserted: true }; });
    const result = await tool.handler(validEvent());
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /ainda não está habilitado/);
    assert.equal(writes, 0);
  } finally {
    if (previous === undefined) delete process.env.FEEDBACK_CAPTURE_ENABLED;
    else process.env.FEEDBACK_CAPTURE_ENABLED = previous;
  }
});

test("record_feedback reports duplicate writes and fails safely on storage errors", async () => {
  const previous = process.env.FEEDBACK_CAPTURE_ENABLED;
  process.env.FEEDBACK_CAPTURE_ENABLED = "true";
  try {
    const duplicateTool = setup(async () => ({ eventId: "event-1", inserted: false }));
    assert.deepEqual((await duplicateTool.handler(validEvent())).structuredContent, { recorded: true, duplicate: true, cluster_suggestion_status: "not_requested" });
    const failingTool = setup(async () => { throw new FeedbackStoreError("unavailable"); });
    const failed = await failingTool.handler(validEvent());
    assert.equal(failed.isError, true);
    assert.match(failed.content[0].text, /Nenhum sucesso de gravação foi confirmado/);
    assert.match(failed.content[0].text, /diagnóstico: unavailable/);
    assert.equal(failed.structuredContent.error.code, "UPSTREAM_UNAVAILABLE");
    assert.equal(failed.structuredContent.error.details.diagnostic, "unavailable");
  } finally {
    if (previous === undefined) delete process.env.FEEDBACK_CAPTURE_ENABLED;
    else process.env.FEEDBACK_CAPTURE_ENABLED = previous;
  }
});

test("record_feedback marks timeout writes as retryable with possible side effects", async () => {
  const previous = process.env.FEEDBACK_CAPTURE_ENABLED;
  process.env.FEEDBACK_CAPTURE_ENABLED = "true";
  try {
    const tool = setup(async () => { throw new FeedbackStoreError("timeout"); });
    const result = await tool.handler(validEvent());
    assert.equal(result.isError, true);
    assert.equal(result.structuredContent.error.code, "TIMEOUT");
    assert.equal(result.structuredContent.error.retryable, true);
    assert.equal(result.structuredContent.error.sideEffectsOccurred, true);
    assert.match(result.content[0].text, /resultado pode ser incerto/);
  } finally {
    if (previous === undefined) delete process.env.FEEDBACK_CAPTURE_ENABLED;
    else process.env.FEEDBACK_CAPTURE_ENABLED = previous;
  }
});

test("record_feedback suggests a reusable cluster after saving without making grouping failure fatal", async () => {
  const previous = process.env.FEEDBACK_CAPTURE_ENABLED;
  process.env.FEEDBACK_CAPTURE_ENABLED = "true";
  let persisted = 0;
  let linkedEventId = "";
  try {
    const event = validEvent({
      cluster_suggestion: {
        cluster_key: "missing_process_condition",
        label: "Falta condição do processo",
        summary: "A orientação depende de uma condição de processo ainda não documentada.",
        confidence: 0.86,
      },
    });
    const tool = setup(
      async () => { persisted += 1; return { eventId: "event-cluster", inserted: true }; },
      async () => authorized,
      async (eventId, actorId, suggestion) => {
        linkedEventId = eventId;
        assert.equal(actorId, "user-123");
        assert.equal(suggestion.clusterKey, "missing_process_condition");
        return { clusterId: "cluster-1", status: "suggested", inserted: true };
      },
    );
    const result = await tool.handler(event);
    assert.deepEqual(result.structuredContent, { recorded: true, duplicate: false, cluster_suggestion_status: "suggested" });
    assert.equal(persisted, 1);
    assert.equal(linkedEventId, "event-cluster");

    const failedGrouping = setup(
      async () => ({ eventId: "event-kept", inserted: true }),
      async () => authorized,
      async () => { throw new FeedbackStoreError("unavailable"); },
    );
    const fallback = await failedGrouping.handler(event);
    assert.equal(fallback.isError, undefined);
    assert.equal(fallback.structuredContent?.recorded, true);
    assert.equal(fallback.structuredContent?.cluster_suggestion_status, "not_saved");
  } finally {
    if (previous === undefined) delete process.env.FEEDBACK_CAPTURE_ENABLED;
    else process.env.FEEDBACK_CAPTURE_ENABLED = previous;
  }
});

test("a duplicate feedback idempotency key never changes an existing cluster assignment", async () => {
  const previous = process.env.FEEDBACK_CAPTURE_ENABLED;
  process.env.FEEDBACK_CAPTURE_ENABLED = "true";
  let suggestions = 0;
  try {
    const tool = setup(
      async () => ({ eventId: "event-existing", inserted: false }),
      async () => authorized,
      async () => { suggestions += 1; return { clusterId: "cluster-new", status: "suggested", inserted: true }; },
    );
    const result = await tool.handler(validEvent({
      cluster_suggestion: { cluster_key: "different_new_problem", label: "Outro problema", summary: "Outro resumo", confidence: 0.9 },
    }));
    assert.equal(result.structuredContent?.duplicate, true);
    assert.equal(result.structuredContent?.cluster_suggestion_status, "skipped_duplicate");
    assert.equal(suggestions, 0);
  } finally {
    if (previous === undefined) delete process.env.FEEDBACK_CAPTURE_ENABLED;
    else process.env.FEEDBACK_CAPTURE_ENABLED = previous;
  }
});
