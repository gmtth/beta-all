import assert from "node:assert/strict";
import { test } from "node:test";
import { SupabaseFeedbackStore } from "../../../mcp/movidesk/worker/supabase-feedback";

test("feedback RPC sends a Supabase secret API key only through apikey", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  let requestUrl: URL | undefined;
  let requestMethod: string | undefined;
  let requestHeaders: Headers | undefined;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_feedback-test-only";
  globalThis.fetch = async (input, init) => {
    requestUrl = new URL(String(input));
    requestMethod = init?.method;
    requestHeaders = new Headers(init?.headers);
    return Response.json({ event_id: "event-test-only", inserted: true });
  };

  try {
    const result = await new SupabaseFeedbackStore().record({ event_type: "feedback" }, "user-test-only", "analyst@example.test");
    assert.deepEqual(result, { eventId: "event-test-only", inserted: true });
    assert.equal(requestUrl?.pathname, "/rest/v1/rpc/record_feedback_event");
    assert.equal(requestMethod, "POST");
    assert.equal(requestHeaders?.get("apikey"), "sb_secret_feedback-test-only");
    assert.equal(requestHeaders?.get("Authorization"), null);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

test("profanity context RPC receives only the selected bounded row dimensions", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SECRET_KEY;
  process.env.SUPABASE_URL = "https://project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_feedback-test-only";
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (_input, init) => {
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response("[]", { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    const rows = await new SupabaseFeedbackStore().listProfanityEvents({ normalizedTerm: "palavra", target: "beta", actorUserId: "analyst-1", actorIdentified: true, reasonCategory: "slow_response", months: 1, limit: 25, offset: 0 });
    assert.deepEqual(rows, []);
    assert.deepEqual(requestBody, {
      p_normalized_term: "palavra", p_target: "beta", p_actor_user_id: "analyst-1", p_actor_identified: true, p_reason_category: "slow_response",
      p_months: 1, p_limit: 25, p_offset: 0,
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_SECRET_KEY; else process.env.SUPABASE_SECRET_KEY = originalKey;
  }
});

test("cluster suggestion RPC links only the event and actor provided by the authorized caller", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SECRET_KEY;
  process.env.SUPABASE_URL = "https://project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_feedback-test-only";
  let requestUrl: URL | undefined;
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (input, init) => {
    requestUrl = new URL(String(input));
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return Response.json({ cluster_id: "cluster-test", status: "suggested", inserted: true });
  };
  try {
    const result = await new SupabaseFeedbackStore().suggestEventCluster("event-test", "actor-test", {
      clusterKey: "missing_process_condition", label: "Falta condição", summary: "Descrição curta", confidence: 0.86,
    });
    assert.deepEqual(result, { clusterId: "cluster-test", status: "suggested", inserted: true });
    assert.equal(requestUrl?.pathname, "/rest/v1/rpc/suggest_feedback_event_cluster");
    assert.deepEqual(requestBody, {
      p_event_id: "event-test", p_actor_user_id: "actor-test", p_cluster_key: "missing_process_condition",
      p_label: "Falta condição", p_summary: "Descrição curta", p_confidence: 0.86, p_grouping_version: "iris-cluster-key-v1",
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_SECRET_KEY; else process.env.SUPABASE_SECRET_KEY = originalKey;
  }
});

test("cluster merge RPC receives explicit source, destination, and master identity", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SECRET_KEY;
  process.env.SUPABASE_URL = "https://project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_feedback-test-only";
  let requestUrl: URL | undefined;
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (input, init) => {
    requestUrl = new URL(String(input));
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return Response.json(true);
  };
  try {
    const merged = await new SupabaseFeedbackStore().mergeClusters("source-cluster", "target-cluster", "master-id", "master@example.test");
    assert.equal(merged, true);
    assert.equal(requestUrl?.pathname, "/rest/v1/rpc/merge_feedback_clusters");
    assert.deepEqual(requestBody, {
      p_source_cluster_id: "source-cluster", p_target_cluster_id: "target-cluster",
      p_actor_user_id: "master-id", p_actor_email: "master@example.test",
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_SECRET_KEY; else process.env.SUPABASE_SECRET_KEY = originalKey;
  }
});

test("cluster separation RPC receives event, expected cluster, and master identity", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SECRET_KEY;
  process.env.SUPABASE_URL = "https://project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_feedback-test-only";
  let requestUrl: URL | undefined;
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (input, init) => {
    requestUrl = new URL(String(input));
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return Response.json(true);
  };
  try {
    const separated = await new SupabaseFeedbackStore().separateClusterEvent("event-test", "cluster-test", "master-id", "master@example.test");
    assert.equal(separated, true);
    assert.equal(requestUrl?.pathname, "/rest/v1/rpc/separate_feedback_cluster_event");
    assert.deepEqual(requestBody, {
      p_event_id: "event-test", p_expected_cluster_id: "cluster-test",
      p_actor_user_id: "master-id", p_actor_email: "master@example.test",
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_SECRET_KEY; else process.env.SUPABASE_SECRET_KEY = originalKey;
  }
});
