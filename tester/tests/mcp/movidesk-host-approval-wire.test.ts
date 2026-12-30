import assert from "node:assert/strict";
import { test } from "node:test";
import { McpServer as LegacyServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createMcpHandler, fromJsonSchema, McpServer } from "@modelcontextprotocol/server";
import { registerTicketEditTool } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-tool";

test("modern MCP advertises write hints and executes one edit without elicitation", async () => {
  let writes = 0;
  let ticket = { id: 123, subject: "Antes" };
  const client = {
    getTicket: async () => ({ ...ticket }),
    patchTicket: async (_id: string, fields: { subject: string }) => {
      writes++;
      ticket = { ...ticket, ...fields };
      return { outcome: "accepted" };
    },
  } as unknown as Parameters<typeof registerTicketEditTool>[1];
  const registry = new LegacyServer({ name: "fixture", version: "1" });
  registerTicketEditTool(registry, client, { token: "fixture", authorize: async () => {} });
  const tool = (registry as unknown as {
    _registeredTools: Record<string, {
      annotations: { readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean };
      handler: (args: unknown, extra: unknown) => Promise<unknown>;
    }>;
  })._registeredTools.movidesk_update_ticket;
  const handler = createMcpHandler(async () => {
    const server = new McpServer({ name: "fixture", version: "1" });
    server.registerTool("movidesk_update_ticket", {
      inputSchema: fromJsonSchema({ type: "object" }), annotations: tool.annotations,
    }, async (args, extra) => await tool.handler(args, extra) as never);
    return server;
  }, { legacy: "reject" });
  let sequence = 0;
  async function request(method: string, params: Record<string, unknown>) {
    const response = await handler.fetch(new Request("https://fixture.invalid/mcp", {
      method: "POST", headers: {
        Authorization: "Bearer fixture", "Content-Type": "application/json",
        "mcp-protocol-version": "2026-07-28", "mcp-method": method,
        ...(method === "tools/call" ? { "mcp-name": "movidesk_update_ticket" } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++sequence, method, params: {
        ...params, _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientInfo": { name: "fixture", version: "1" },
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      } }),
    }));
    return await response.json() as {
      result?: { tools?: Array<{ name: string; annotations: typeof tool.annotations }>;
        structuredContent?: { outcome: string }; resultType?: string };
      error?: unknown;
    };
  }
  const list = await request("tools/list", {});
  const advertised = list.result?.tools?.find(item => item.name === "movidesk_update_ticket");
  assert.ok(advertised, JSON.stringify(list));
  assert.equal(advertised.annotations.readOnlyHint, false);
  assert.equal(advertised.annotations.destructiveHint, true);
  assert.equal(advertised.annotations.idempotentHint, false);
  const result = await request("tools/call", {
    name: "movidesk_update_ticket", arguments: { ticket_id: "123", changes: { subject: "Depois" } },
  });
  assert.equal(result.result?.structuredContent?.outcome, "verified", JSON.stringify(result));
  assert.equal(result.result?.resultType, "complete");
  assert.equal(writes, 1);
  assert.equal(ticket.subject, "Depois");
});
