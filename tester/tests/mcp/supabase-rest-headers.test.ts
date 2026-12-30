import assert from "node:assert/strict";
import { test } from "node:test";
import { supabaseRestApiKeyHeaders } from "../../../mcp/movidesk/worker/supabase-rest-headers";

test("Supabase secret API keys use apikey without an Authorization bearer", () => {
  assert.deepEqual(supabaseRestApiKeyHeaders("sb_secret_test-only"), {
    apikey: "sb_secret_test-only",
  });
});

test("legacy Supabase JWT keys retain apikey and Authorization bearer headers", () => {
  assert.deepEqual(supabaseRestApiKeyHeaders("legacy-jwt-test-only"), {
    apikey: "legacy-jwt-test-only",
    Authorization: "Bearer legacy-jwt-test-only",
  });
});
