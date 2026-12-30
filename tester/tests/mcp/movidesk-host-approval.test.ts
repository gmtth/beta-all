import assert from "node:assert/strict";
import { test } from "node:test";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerTicketEditTool } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-tool";

test("host-approved tool executes without MCP elicitation and rechecks authorization", async () => {
  let writes = 0;
  let authorized = true;
  let ticket = { id: 123, subject: "Antes" };
  const client = {
    getTicket: async () => ({ ...ticket }),
    patchTicket: async (_id: string, fields: { subject: string }) => {
      writes++;
      ticket = { ...ticket, ...fields };
      return { outcome: "accepted" };
    },
  } as unknown as Parameters<typeof registerTicketEditTool>[1];
  const server = new McpServer({ name: "fixture", version: "1" });
  registerTicketEditTool(server, client, {
    token: "fixture",
    authorize: async () => { if (!authorized) throw new Error("denied"); },
  });
  const registered = (server as unknown as {
    _registeredTools: Record<string, { handler: (args: unknown, extra: unknown) => Promise<{
      structuredContent: { outcome: string };
    }> }>;
  })._registeredTools.movidesk_update_ticket;
  const args = { ticket_id: "123", changes: { subject: "Depois" } };
  authorized = false;
  assert.equal((await registered.handler(args, {})).structuredContent.outcome, "blocked");
  assert.equal(writes, 0);
  authorized = true;
  assert.equal((await registered.handler(args, {})).structuredContent.outcome, "verified");
  assert.equal(writes, 1);
  assert.equal((await registered.handler(args, {})).structuredContent.outcome, "unchanged");
  assert.equal(writes, 1);
});

test("changes during execution and revoked permission block the write", async () => {
  for (const mode of ["concurrent", "revoked"] as const) {
    let reads = 0, authorizations = 0, writes = 0;
    const client = {
      getTicket: async () => ({ id: 123, subject: ++reads > 1 && mode === "concurrent" ? "Alterado" : "Antes" }),
      patchTicket: async () => { writes++; return { outcome: "accepted" }; },
    } as unknown as Parameters<typeof registerTicketEditTool>[1];
    const server = new McpServer({ name: "fixture", version: "1" });
    registerTicketEditTool(server, client, {
      token: "fixture",
      authorize: async () => { if (++authorizations === 2 && mode === "revoked") throw new Error("denied"); },
    });
    const tool = (server as unknown as {
      _registeredTools: Record<string, { handler: (args: unknown, extra: unknown) => Promise<{ structuredContent: { outcome: string } }> }>;
    })._registeredTools.movidesk_update_ticket;
    assert.equal((await tool.handler({ ticket_id: "123", changes: { subject: "Depois" } }, {})).structuredContent.outcome, "blocked");
    assert.equal(writes, 0);
  }
});

