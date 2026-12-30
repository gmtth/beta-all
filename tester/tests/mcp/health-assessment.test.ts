import assert from "node:assert/strict";
import { test } from "node:test";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { registerHealthTools } from "../../../mcp/movidesk/worker/health-tools";

test("assessment distinguishes basic coverage, RPC failures and partial permissions without private data", async () => {
  const previous = { ...process.env }, originalFetch = globalThis.fetch;
  process.env.MOVIDESK_TOKEN = "private-token";
  process.env.SUPABASE_URL = "https://example-project.supabase.co";
  process.env.SUPABASE_SECRET_KEY = "sb_secret_private";
  let rpcCalls = 0, failRpc = false, failScope = false, offline = false;
  globalThis.fetch = async input => {
    const path = new URL(String(input)).pathname;
    if (path.includes("/rpc/")) {
      rpcCalls++;
      return Response.json({ code: failRpc ? "XX000" : path.includes("proposal") ? "22P02" : "22023", message: "private data" }, { status: 400 });
    }
    return Response.json([], { status: offline && path.includes("tickets") ? 520 : 200 });
  };
  let handler!: (args: unknown, extra: unknown) => Promise<any>;
  let config!: { outputSchema: Record<string, z.ZodType> };
  const server = { registerTool: (_: string, c: typeof config, h: typeof handler) => { config = c; handler = h; } };
  registerHealthTools(server as unknown as McpServer, {
    resource: "https://example.invalid/mcp/",
    authorize: async scope => {
      if (failScope && scope !== "movidesk:read") throw new Error("private identity");
      return { authorized: true, principal: { email: "private@example.invalid", role: "support", userId: "private" } };
    }
  });
  try {
    const basic = await handler({ depth: "basic" }, {});
    z.object(config.outputSchema).parse(basic.structuredContent);
    const assessment = (r: any) => r.structuredContent.assessment;
    assert.equal(assessment(basic).result, "checks_passed");
    assert.equal(basic.structuredContent.status, "healthy");
    assert.equal(rpcCalls, 0);
    assert.ok(assessment(basic).reasons.includes("rpc_not_checked"));
    assert.doesNotMatch(JSON.stringify(basic), /private-token|private@example|sb_secret_private/);
    failRpc = true;
    assert.equal(assessment(await handler({ depth: "deep" }, {})).result, "failed");
    failRpc = false; failScope = true;
    assert.equal(assessment(await handler({ depth: "basic" }, {})).result, "inconclusive");
    failScope = false; offline = true;
    assert.equal(assessment(await handler({ depth: "basic" }, {})).result, "failed");
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of ["MOVIDESK_TOKEN", "SUPABASE_URL", "SUPABASE_SECRET_KEY"]) {
      if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key];
    }
  }
});
