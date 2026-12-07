import assert from "node:assert/strict";
import { test } from "node:test";
import { registerFeedbackTools } from "../worker/feedback-tools";
import type { OAuthPrincipalAuthorization } from "../app/oauth/_lib";
import { FeedbackStoreError, type SupabaseFeedbackStore } from "../worker/supabase-feedback";

type ToolResult = {
  isError?: boolean;
  content?: { text: string }[];
  structuredContent?: { recorded: boolean; duplicate: boolean };
  _meta?: Record<string, string[]>;
};
type RegisteredTool = {
  config: { securitySchemes: unknown; annotations: { readOnlyHint: boolean } };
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
  toolName = "record_feedback",
) {
  const tools = new Map<string, RegisteredTool>();
  const server = {
    registerTool(name: string, config: RegisteredTool["config"], handler: RegisteredTool["handler"]) { tools.set(name, { config, handler }); },
  } as unknown as Parameters<typeof registerFeedbackTools>[0];
  registerFeedbackTools(server, { record } as SupabaseFeedbackStore, { resource: "https://iris.example/mcp/", authorizeWrite });
  assert.equal(tools.has("record_feedback"), true);
  assert.equal(tools.has("beta_record_feedback"), true);
  return tools.get(toolName)!;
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
    assert.deepEqual(result.structuredContent, { recorded: true, duplicate: false });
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

test("beta_record_feedback remains a compatible alias with the same scope and write behavior", async () => {
  const previous = process.env.FEEDBACK_CAPTURE_ENABLED;
  process.env.FEEDBACK_CAPTURE_ENABLED = "true";
  let writes = 0;
  try {
    const legacyTool = setup(async (_event, userId, email) => {
      writes += 1;
      assert.equal(userId, "user-123");
      assert.equal(email, "analista@example.com");
      return { eventId: "legacy-event", inserted: true };
    }, async () => authorized, "beta_record_feedback");
    assert.deepEqual(legacyTool.config.securitySchemes, [{ type: "oauth2", scopes: ["feedback:write"] }]);
    const result = await legacyTool.handler(validEvent());
    assert.deepEqual(result.structuredContent, { recorded: true, duplicate: false });
    assert.equal(writes, 1);
  } finally {
    if (previous === undefined) delete process.env.FEEDBACK_CAPTURE_ENABLED;
    else process.env.FEEDBACK_CAPTURE_ENABLED = previous;
  }
});

test("record_feedback rejects unconfirmed or non-user feedback before authorization and storage", async () => {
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

test("record_feedback challenges a caller without feedback:write and does not write", async () => {
  let writes = 0;
  const tool = setup(async () => { writes += 1; return { eventId: "event-1", inserted: true }; }, async () => invalidScope);
  const result = await tool.handler(validEvent());
  assert.equal(result.isError, true);
  assert.ok(result._meta["mcp/www_authenticate"][0].includes('error="insufficient_scope"'));
  assert.ok(result._meta["mcp/www_authenticate"][0].includes('scope="feedback:write"'));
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
    assert.deepEqual((await duplicateTool.handler(validEvent())).structuredContent, { recorded: true, duplicate: true });
    const failingTool = setup(async () => { throw new FeedbackStoreError("unavailable"); });
    const failed = await failingTool.handler(validEvent());
    assert.equal(failed.isError, true);
    assert.match(failed.content[0].text, /Nenhum sucesso de gravação foi confirmado/);
    assert.match(failed.content[0].text, /diagnóstico: unavailable/);
  } finally {
    if (previous === undefined) delete process.env.FEEDBACK_CAPTURE_ENABLED;
    else process.env.FEEDBACK_CAPTURE_ENABLED = previous;
  }
});
