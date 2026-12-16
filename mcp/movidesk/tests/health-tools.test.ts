import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHealthTools } from "../worker/health-tools";
import type { OAuthPrincipalAuthorization } from "../app/oauth/_lib";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

type HealthToolResult = {
  structuredContent: {
    status: string;
    traceId: string;
    authentication: { effectiveScopes: string[]; permissionCheck: string };
    runtime: { environment: string };
    protocol: { supportedVersions: string[] };
    modules: { knowledge: { probe: string }; feedback: { captureEnabled: boolean } };
  };
};

function setup(authorizeScopes = new Set(["movidesk:read", "knowledge:read"]), failedScopes = new Set<string>()) {
  const tools = new Map<string, { config: Record<string, unknown>; handler: (args: unknown, extra?: unknown) => Promise<unknown> }>();
  const server = { registerTool: (name: string, config: Record<string, unknown>, handler: (args: unknown, extra?: unknown) => Promise<unknown>) => { tools.set(name, { config, handler }); } };
  const calls: string[] = [];
  const principal: OAuthPrincipalAuthorization = { authorized: true, principal: { email: "analyst@example.invalid", role: "support", userId: "user-1" } };
  registerHealthTools(server as unknown as McpServer, {
    resource: "https://iris.example/mcp/",
    authorize: async (scope) => {
      calls.push(scope);
      if (failedScopes.has(scope)) throw new Error("private D1 error");
      return authorizeScopes.has(scope) ? principal : { authorized: false, error: "insufficient_scope" };
    },
  });
  return { tools, calls };
}

test("iris_health_check reports sanitized environment, dependencies, capabilities, and effective token scopes", async () => {
  const prior = { movidesk: process.env.MOVIDESK_TOKEN, url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SECRET_KEY, nodeEnv: process.env.NODE_ENV, capture: process.env.FEEDBACK_CAPTURE_ENABLED };
  const previousFetch = globalThis.fetch;
  process.env.MOVIDESK_TOKEN = "movidesk-secret-test-only";
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_health-test-only";
  process.env.NODE_ENV = "production";
  process.env.FEEDBACK_CAPTURE_ENABLED = "false";
  const requests: URL[] = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    requests.push(url);
    return Response.json([]);
  };
  try {
    const { tools, calls } = setup();
    const tool = tools.get("iris_health_check")!;
    const traceId = "672a4e91-4139-4888-a12d-030bc445cd5c";
    const result = await tool.handler({}, { traceId }) as HealthToolResult;
    assert.deepEqual(tool.config.securitySchemes, [{ type: "oauth2", scopes: ["movidesk:read"] }]);
    assert.equal(tool.config.annotations.readOnlyHint, true);
    assert.equal(result.structuredContent.status, "healthy");
    assert.equal(result.structuredContent.traceId, traceId);
    assert.deepEqual(result.structuredContent.authentication.effectiveScopes, ["movidesk:read", "knowledge:read"]);
    assert.equal(result.structuredContent.authentication.permissionCheck, "complete");
    assert.equal(result.structuredContent.runtime.environment, "production");
    assert.deepEqual(result.structuredContent.protocol.supportedVersions, ["2026-07-28", "legacy"]);
    assert.equal(result.structuredContent.modules.knowledge.probe, "supabase_connection_only");
    assert.equal(result.structuredContent.modules.feedback.captureEnabled, false);
    assert.ok(calls.includes("knowledge:write") && calls.includes("feedback:write"));
    assert.ok(requests.some((url) => url.pathname === "/public/v1/tickets" && url.searchParams.get("$filter") === "id lt 0"));
    assert.ok(requests.some((url) => url.pathname === "/rest/v1/source_system" && url.searchParams.get("limit") === "0"));
    assert.equal(JSON.stringify(result).includes("movidesk-secret-test-only"), false);
    assert.equal(JSON.stringify(result).includes("sb_secret_health-test-only"), false);
  } finally {
    globalThis.fetch = previousFetch;
    for (const [key, value] of [["MOVIDESK_TOKEN", prior.movidesk], ["SUPABASE_URL", prior.url], ["SUPABASE_SECRET_KEY", prior.key], ["NODE_ENV", prior.nodeEnv], ["FEEDBACK_CAPTURE_ENABLED", prior.capture]] as const) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("iris_health_check reports partial permissions without exposing identity or auth errors", async () => {
  const previousUrl = process.env.SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SECRET_KEY;
  const previousFetch = globalThis.fetch;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SECRET_KEY;
  globalThis.fetch = async () => { throw new Error("unexpected network request"); };
  try {
    const { tools } = setup(new Set(["movidesk:read"]), new Set(["feedback:write"]));
    const result = await tools.get("iris_health_check")!.handler({}, {}) as HealthToolResult;
    assert.equal(result.structuredContent.authentication.permissionCheck, "partial");
    assert.deepEqual(result.structuredContent.authentication.effectiveScopes, ["movidesk:read"]);
    assert.equal(result.structuredContent.status, "degraded");
    assert.doesNotMatch(JSON.stringify(result), /analyst@example.invalid|private D1 error|invalid_token/);
    assert.match(result.structuredContent.traceId, /^[0-9a-f-]{36}$/);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SECRET_KEY; else process.env.SUPABASE_SECRET_KEY = previousKey;
  }
});
