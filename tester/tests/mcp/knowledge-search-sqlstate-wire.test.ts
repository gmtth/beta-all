import assert from "node:assert/strict";
import { test } from "node:test";
import { registerKnowledgeTools } from "../../../mcp/movidesk/worker/knowledge-tools";
import { SupabaseKnowledgeStore } from "../../../mcp/movidesk/worker/supabase-knowledge";

test("knowledge search returns only an allowlisted upstream SQLSTATE with its trace", async () => {
  const oldUrl = process.env.SUPABASE_URL;
  const oldKey = process.env.SUPABASE_SECRET_KEY;
  const oldFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://fixture.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_fixture";
  let response = { code: "57014", message: "private message", details: "private details", hint: "private hint" };
  globalThis.fetch = async () => Response.json(response, { status: 500 });
  try {
    const handlers = new Map<string, (args: unknown) => Promise<any>>();
    const principal = { authorized: true as const, principal: { email: "fixture@example.invalid", role: "support" as const } };
    registerKnowledgeTools({ registerTool(name: string, _config: unknown, handler: (args: unknown) => Promise<any>) {
      handlers.set(name, handler);
    } }, new SupabaseKnowledgeStore(), {
      resource: "https://fixture.invalid/mcp/", authorizeRead: async () => principal,
      authorizeImport: async () => ({ authorized: false, error: "invalid_token" }),
      getMovideskTicket: async () => null,
    });
    const result = await handlers.get("knowledge_search")!({ query: "synthetic query" });
    assert.equal(result.isError, true);
    assert.equal(result.structuredContent.error.code, "UPSTREAM_UNAVAILABLE");
    assert.equal(result.structuredContent.error.details.upstreamSqlState, "57014");
    assert.match(result.structuredContent.error.traceId, /^[0-9a-f-]{36}$/i);
    assert.doesNotMatch(JSON.stringify(result), /private message|private details|private hint/);
    response = { ...response, code: "PRIVATE_SECRET" };
    const unknown = await handlers.get("knowledge_search")!({ query: "synthetic query" });
    assert.equal(unknown.structuredContent.error.details.upstreamSqlState, undefined);
    assert.doesNotMatch(JSON.stringify(unknown), /PRIVATE_SECRET|private message/);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.SUPABASE_SECRET_KEY; else process.env.SUPABASE_SECRET_KEY = oldKey;
  }
});
