import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSupabaseConnection } from "../app/integration-status";

test("Supabase health check sends a secret API key only through apikey", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  let requestUrl: URL | undefined;
  let requestHeaders: Headers | undefined;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_health-test-only";
  globalThis.fetch = async (input, init) => {
    requestUrl = new URL(String(input));
    requestHeaders = new Headers(init?.headers);
    return Response.json([]);
  };

  try {
    const result = await checkSupabaseConnection();
    assert.equal(requestUrl?.pathname, "/rest/v1/source_system");
    assert.equal(requestUrl?.searchParams.get("select"), "id");
    assert.equal(requestUrl?.searchParams.get("limit"), "1");
    assert.equal(requestHeaders?.get("apikey"), "sb_secret_health-test-only");
    assert.equal(requestHeaders?.get("Accept-Profile"), "beta");
    assert.equal(requestHeaders?.get("Authorization"), null);
    assert.equal(result.status, "online");
    assert.equal(result.configured, true);
    assert.equal(result.diagnostic, "available");
    assert.equal(typeof result.latencyMs, "number");
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});

for (const [status, diagnostic] of [[401, "invalid_credentials"], [403, "permission_denied"]] as const) {
  test(`Supabase health check classifies HTTP ${status} as ${diagnostic}`, async () => {
    const previousUrl = process.env.SUPABASE_URL;
    const previousKey = process.env.SUPABASE_SECRET_KEY;
    const previousFetch = globalThis.fetch;
    process.env.SUPABASE_URL = "https://example-project.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "sb_secret_health-test-only";
    globalThis.fetch = async () => new Response(null, { status });

    try {
      const result = await checkSupabaseConnection();
      assert.equal(result.status, "offline");
      assert.equal(result.diagnostic, diagnostic);
    } finally {
      globalThis.fetch = previousFetch;
      if (previousUrl === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = previousUrl;
      if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
      else process.env.SUPABASE_SECRET_KEY = previousKey;
    }
  });
}
