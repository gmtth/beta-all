import assert from "node:assert/strict";
import { test } from "node:test";
import { checkMovideskConnection, checkSupabaseConnection } from "../../../mcp/movidesk/app/integration-status";

test("Movidesk health check probes an impossible ticket ID and never requests person/ticket data", async () => {
  const previousToken = process.env.MOVIDESK_TOKEN;
  const previousFetch = globalThis.fetch;
  let requestUrl: URL | undefined;
  process.env.MOVIDESK_TOKEN = "movidesk-health-test-token";
  globalThis.fetch = async (input) => {
    requestUrl = new URL(String(input));
    return Response.json([]);
  };

  try {
    const result = await checkMovideskConnection();
    assert.equal(requestUrl?.pathname, "/public/v1/tickets");
    assert.equal(requestUrl?.searchParams.get("$filter"), "id lt 0");
    assert.equal(requestUrl?.searchParams.get("$select"), "id");
    assert.equal(requestUrl?.searchParams.get("$top"), "1");
    assert.equal(result.status, "online");
    assert.equal(result.diagnostic, "available");
    assert.equal(JSON.stringify(result).includes("health-test-token"), false);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousToken === undefined) delete process.env.MOVIDESK_TOKEN;
    else process.env.MOVIDESK_TOKEN = previousToken;
  }
});

test("Movidesk health check classifies missing credentials without making a request", async () => {
  const previousToken = process.env.MOVIDESK_TOKEN;
  const previousFetch = globalThis.fetch;
  delete process.env.MOVIDESK_TOKEN;
  let fetched = false;
  globalThis.fetch = async () => { fetched = true; return Response.json([]); };
  try {
    const result = await checkMovideskConnection();
    assert.deepEqual(result, { status: "offline", configured: false, latencyMs: null, diagnostic: "configuration_missing" });
    assert.equal(fetched, false);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousToken === undefined) delete process.env.MOVIDESK_TOKEN;
    else process.env.MOVIDESK_TOKEN = previousToken;
  }
});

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
    assert.equal(requestUrl?.searchParams.get("limit"), "0");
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
