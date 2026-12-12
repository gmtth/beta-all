import assert from "node:assert/strict";
import { test } from "node:test";
import { SupabaseFeedbackStore } from "../worker/supabase-feedback";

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
