import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { registerHealthTools } from "../../../mcp/movidesk/worker/health-tools";
import type { OAuthPrincipalAuthorization } from "../../../mcp/movidesk/app/oauth/_lib";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

type HealthToolResult = {
  structuredContent: {
    status: string;
    traceId: string;
    authentication: { effectiveScopes: string[]; permissionCheck: string };
    runtime: { environment: string };
    protocol: { supportedVersions: string[] };
    modules: { knowledge: { status: string; probe: string }; workProcesses: { status: string; probe: string }; feedback: { captureEnabled: boolean } };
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
  const prior = { movidesk: process.env.MOVIDESK_TOKEN, url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SECRET_KEY, nodeEnv: process.env.NODE_ENV, deploymentEnv: process.env.IRIS_DEPLOYMENT_ENV, capture: process.env.FEEDBACK_CAPTURE_ENABLED };
  const previousFetch = globalThis.fetch;
  process.env.MOVIDESK_TOKEN = "movidesk-secret-test-only";
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_health-test-only";
  process.env.NODE_ENV = "production";
  process.env.IRIS_DEPLOYMENT_ENV = "homologation";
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
    assert.equal(result.structuredContent.runtime.environment, "homologation");
    assert.deepEqual(result.structuredContent.protocol.supportedVersions, ["2026-07-28", "legacy"]);
    assert.equal(result.structuredContent.modules.knowledge.probe, "rpc_validation");
    assert.equal(result.structuredContent.modules.feedback.captureEnabled, false);
    assert.equal(z.object(tool.config.outputSchema as z.ZodRawShape).safeParse(result.structuredContent).success, true);
    assert.ok(calls.includes("knowledge:write") && calls.includes("feedback:write"));
    assert.ok(requests.some((url) => url.pathname === "/public/v1/tickets" && url.searchParams.get("$filter") === "id lt 0"));
    assert.ok(requests.some((url) => url.pathname === "/rest/v1/source_system" && url.searchParams.get("limit") === "0"));
    assert.equal(JSON.stringify(result).includes("movidesk-secret-test-only"), false);
    assert.equal(JSON.stringify(result).includes("sb_secret_health-test-only"), false);
  } finally {
    globalThis.fetch = previousFetch;
    for (const [key, value] of [["MOVIDESK_TOKEN", prior.movidesk], ["SUPABASE_URL", prior.url], ["SUPABASE_SECRET_KEY", prior.key], ["NODE_ENV", prior.nodeEnv], ["IRIS_DEPLOYMENT_ENV", prior.deploymentEnv], ["FEEDBACK_CAPTURE_ENABLED", prior.capture]] as const) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("health check never infers the deployment environment from NODE_ENV", async () => {
  const previous = { nodeEnv: process.env.NODE_ENV, deploymentEnv: process.env.IRIS_DEPLOYMENT_ENV };
  const previousFetch = globalThis.fetch;
  process.env.NODE_ENV = "production";
  delete process.env.IRIS_DEPLOYMENT_ENV;
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.pathname.startsWith("/rest/v1/rpc/")) return Response.json({ code: "22023" }, { status: 400 });
    return url.pathname === "/public/v1/tickets" ? Response.json([]) : Response.json([]);
  };
  try {
    const { tools } = setup();
    const result = await tools.get("iris_health_check")!.handler({ depth: "basic" }, {}) as HealthToolResult;
    assert.equal(result.structuredContent.runtime.environment, "unknown");
  } finally {
    globalThis.fetch = previousFetch;
    if (previous.nodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previous.nodeEnv;
    if (previous.deploymentEnv === undefined) delete process.env.IRIS_DEPLOYMENT_ENV; else process.env.IRIS_DEPLOYMENT_ENV = previous.deploymentEnv;
  }
});

test("deep health check detects a missing RPC while the Supabase REST endpoint remains online", async () => {
  const previous = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SECRET_KEY, token: process.env.MOVIDESK_TOKEN };
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_health-test-only";
  process.env.MOVIDESK_TOKEN = "movidesk-secret-test-only";
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.pathname === "/rest/v1/rpc/list_knowledge_sources_v1") return Response.json({ code: "PGRST202" }, { status: 404 });
    if (url.pathname.startsWith("/rest/v1/rpc/")) return Response.json({ code: "22023" }, { status: 400 });
    return Response.json([]);
  };
  try {
    const { tools } = setup();
    const result = await tools.get("iris_health_check")!.handler({}, {}) as HealthToolResult;
    assert.equal(result.structuredContent.status, "degraded");
    assert.equal(result.structuredContent.modules.knowledge.status, "degraded");
    assert.ok(JSON.stringify(result).includes("rpc_not_found"));
    assert.equal(JSON.stringify(result).includes("sb_secret_health-test-only"), false);
  } finally {
    globalThis.fetch = previousFetch;
    for (const [key, value] of [["SUPABASE_URL", previous.url], ["SUPABASE_SECRET_KEY", previous.key], ["MOVIDESK_TOKEN", previous.token]] as const) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("deep health check probes proposal RPC with an invalid UUID rejected before reading rows", async () => {
  const previous = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SECRET_KEY, token: process.env.MOVIDESK_TOKEN };
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_health-test-only";
  process.env.MOVIDESK_TOKEN = "movidesk-secret-test-only";
  let proposalProbe: unknown;
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname === "/rest/v1/rpc/get_work_process_proposal_v1") {
      proposalProbe = JSON.parse(String(init?.body));
      return Response.json({ code: "22P02" }, { status: 400 });
    }
    if (url.pathname.startsWith("/rest/v1/rpc/")) return Response.json({ code: "22023" }, { status: 400 });
    return Response.json([]);
  };
  try {
    const result = await setup().tools.get("iris_health_check")!.handler({}, {}) as HealthToolResult;
    assert.deepEqual(proposalProbe, { p_proposal_id: "__iris_health_invalid_uuid__" });
    assert.equal(result.structuredContent.modules.workProcesses.status, "online");
  } finally {
    globalThis.fetch = previousFetch;
    for (const [key, value] of [["SUPABASE_URL", previous.url], ["SUPABASE_SECRET_KEY", previous.key], ["MOVIDESK_TOKEN", previous.token]] as const) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("basic health check reports only connectivity and never claims full health", async () => {
  const previous = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SECRET_KEY, token: process.env.MOVIDESK_TOKEN };
  const previousFetch = globalThis.fetch;
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_health-test-only";
  process.env.MOVIDESK_TOKEN = "movidesk-secret-test-only";
  const paths: string[] = [];
  globalThis.fetch = async (input) => { paths.push(new URL(String(input)).pathname); return Response.json([]); };
  try {
    const result = await setup().tools.get("iris_health_check")!.handler({ depth: "basic" }, {}) as HealthToolResult;
    assert.equal(result.structuredContent.status, "healthy");
    assert.equal(result.structuredContent.modules.knowledge.probe, "supabase_connection_only");
    assert.equal(result.structuredContent.modules.knowledge.status, "dependency_available");
    assert.deepEqual(paths.sort(), ["/public/v1/tickets", "/rest/v1/source_system"].sort());
  } finally {
    globalThis.fetch = previousFetch;
    for (const [key, value] of [["SUPABASE_URL", previous.url], ["SUPABASE_SECRET_KEY", previous.key], ["MOVIDESK_TOKEN", previous.token]] as const) {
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
