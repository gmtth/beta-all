import assert from "node:assert/strict";
import { test } from "node:test";
import { McpServer as LegacyServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createMcpHandler, fromJsonSchema, McpServer } from "@modelcontextprotocol/server";
import { createTicketEditApprovalCodec } from "../worker/movidesk-ticket-edit-approval";
import { registerTicketEditTool } from "../worker/movidesk-ticket-edit-tool";

test("native confirmation preserves the empty form and rejects malformed or cancelled responses", async () => {
  const codec = createTicketEditApprovalCodec("synthetic-regression-secret-at-least-32-bytes")!;
  let writes = 0;
  const claimed = new Set<string>();
  let ticket = { id: 123, subject: "Antes" };
  const client = {
    getTicket: async () => ({ ...ticket }),
    patchTicket: async (_id: string, patch: { subject: string }) => {
      writes++; ticket = { ...ticket, ...patch }; return { outcome: "accepted" };
    },
  } as unknown as Parameters<typeof registerTicketEditTool>[1];
  const handler = createMcpHandler(async () => {
    const registry = new LegacyServer({ name: "fixture", version: "1" });
    registerTicketEditTool(registry, client, { token: "fixture", codec, authorize: async () => {},
      claimApproval: async id => { if (claimed.has(id)) return false; claimed.add(id); return true; } });
    const tool = (registry as unknown as { _registeredTools: Record<string, { handler: (a: unknown, e: unknown) => Promise<unknown> }> })
      ._registeredTools.movidesk_update_ticket;
    const server = new McpServer({ name: "fixture", version: "1" }, { requestState: { verify: codec.verify } });
    server.registerTool("movidesk_update_ticket", { inputSchema: fromJsonSchema({ type: "object" }) },
      async (args, extra) => await tool.handler(args, extra) as never);
    return server;
  }, { legacy: "reject" });
  let id = 0;
  async function call(state?: string, response?: unknown, supportsForm = true, subject = "Depois") {
    const result = await handler.fetch(new Request("https://fixture.invalid/mcp", {
      method: "POST", headers: { Authorization: "Bearer fixture", "Content-Type": "application/json",
        "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/call", "mcp-name": "movidesk_update_ticket" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method: "tools/call", params: {
        name: "movidesk_update_ticket", arguments: { ticket_id: "123", changes: { subject } },
        ...(state ? { requestState: state, inputResponses: { movidesk_ticket_edit_approval: response } } : {}),
        _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientInfo": { name: "fixture", version: "1" },
          "io.modelcontextprotocol/clientCapabilities": supportsForm ? { elicitation: { form: {} } } : {} },
      } }),
    }));
    return await result.json() as { result?: { requestState?: string;
      inputRequests?: Record<string, { params?: { requestedSchema?: { properties?: Record<string, unknown>; required?: string[] } } }>;
      structuredContent?: { outcome?: string } } };
  }
  assert.equal((await call(undefined, undefined, false)).result?.structuredContent?.outcome, "blocked");
  assert.equal(writes, 0);
  const proposal = await call();
  const schema = proposal.result?.inputRequests?.movidesk_ticket_edit_approval?.params?.requestedSchema;
  assert.deepEqual(schema?.properties, {});
  assert.equal(schema?.required, undefined);
  const state = proposal.result?.requestState;
  assert.ok(state);
  assert.notEqual((await call(state + "tampered", { action: "accept", content: {} })).result?.structuredContent?.outcome, "verified");
  assert.equal(writes, 0);
  assert.equal((await call(state, { action: "cancel" })).result?.structuredContent?.outcome, "cancelled");
  assert.equal((await call(state, { action: "accept", content: { unexpected: true } })).result?.structuredContent?.outcome, "blocked");
  assert.notEqual((await call(state, { action: "accept", content: {} }, true, "Outra proposta")).result?.structuredContent?.outcome, "verified");
  assert.equal(writes, 0);
  assert.equal((await call(state, { action: "accept", content: {} })).result?.structuredContent?.outcome, "verified");
  assert.notEqual((await call(state, { action: "accept", content: {} })).result?.structuredContent?.outcome, "verified");
  assert.equal(writes, 1);
});
