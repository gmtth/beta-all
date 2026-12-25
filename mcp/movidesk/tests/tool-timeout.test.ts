import assert from "node:assert/strict";
import { test } from "node:test";
import { CenciClient } from "../worker/cenci-client";
import { SupabaseKnowledgeStore } from "../worker/supabase-knowledge";
import { SupabaseWorkProcessStore } from "../worker/supabase-work-processes";
import { SupabaseFeedbackStore } from "../worker/supabase-feedback";
import { checkSupabaseRpc } from "../app/integration-status";
import { TOOL_UPSTREAM_TIMEOUT_MS } from "../worker/tool-timeout";

test("tool integrations use the common 60-second upstream timeout", async (t) => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  process.env.SUPABASE_URL = "https://fixture.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "synthetic-key";
  t.after(() => {
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  });
  const durations: number[] = [];
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal, "timeout", (ms: number) => {
    durations.push(ms);
    return timeout(ms);
  });
  t.mock.method(globalThis, "fetch", async (input: URL | RequestInfo) => Response.json(String(input).includes("get_feedback_summary") ? {} : []));
  const cenci = new CenciClient(async () => Response.json({ status: true, data: [] }));
  await cenci.get("/maquina", {}, "synthetic-token");
  await new SupabaseKnowledgeStore().listSources();
  await new SupabaseWorkProcessStore().search("fixture", null, 1);
  await new SupabaseFeedbackStore().getSummary(1);
  await checkSupabaseRpc("fixture", {});
  assert.equal(TOOL_UPSTREAM_TIMEOUT_MS, 60_000);
  assert.deepEqual(durations, Array(5).fill(60_000));
});
