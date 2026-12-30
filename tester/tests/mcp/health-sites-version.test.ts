import assert from "node:assert/strict";
import { test } from "node:test";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerHealthTools, sitesReleaseVersion } from "../../../mcp/movidesk/worker/health-tools";
import { MCP_SERVER_INFO } from "../../../mcp/movidesk/worker/mcp-identity";

test("Sites release numbers are displayed independently of the MCP protocol version", async () => {
  assert.equal(sitesReleaseVersion("159"), "v159");
  for (const value of [undefined, "", "0", "-1", "1.1.0", "invalid", "9007199254740992"]) {
    assert.equal(sitesReleaseVersion(value), "unknown");
  }
  let handler: ((args: unknown, extra?: unknown) => Promise<unknown>) | undefined;
  const server = { registerTool: (name: string, _config: unknown, callback: typeof handler) => {
    if (name === "iris_health_check") handler = callback;
  } };
  registerHealthTools(server as unknown as McpServer, {
    resource: "https://iris.example/mcp/",
    authorize: async () => ({ authorized: true, principal: { email: "analyst@example.invalid", role: "support", userId: "user-1" } }),
  });
  const previous = process.env.IRIS_SITES_VERSION;
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json([]);
  try {
    process.env.IRIS_SITES_VERSION = "159";
    const result = await handler!({ depth: "basic" }) as { structuredContent: { runtime: { version: string } }; content: Array<{ text: string }> };
    assert.equal(result.structuredContent.runtime.version, "v159");
    assert.equal(JSON.parse(result.content[0].text).runtime.version, "v159");
    assert.equal(MCP_SERVER_INFO.version, "1.1.0");
    delete process.env.IRIS_SITES_VERSION;
    const missing = await handler!({ depth: "basic" }) as typeof result;
    assert.equal(missing.structuredContent.runtime.version, "unknown");
  } finally {
    globalThis.fetch = previousFetch;
    if (previous === undefined) delete process.env.IRIS_SITES_VERSION;
    else process.env.IRIS_SITES_VERSION = previous;
  }
});
