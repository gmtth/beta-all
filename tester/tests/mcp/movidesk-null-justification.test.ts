import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { ticketEditFields } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-plan";
import { registerTicketEditTool } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-tool";

test("justification schema distinguishes null, omitted and invalid text", () => {
  assert.equal(ticketEditFields.safeParse({ status: "Novo", justification: null }).success, true);
  assert.equal(ticketEditFields.safeParse({ status: "Novo" }).success, true);
  assert.equal(ticketEditFields.safeParse({ justification: "" }).success, false);
  const schema = z.toJSONSchema(ticketEditFields);
  const justification = (schema.properties as Record<string, { anyOf?: Array<{ type?: string }> }>).justification;
  assert.ok(justification.anyOf?.some(option => option.type === "null"));
});

function fixture(required: boolean) {
  let ticket: Record<string, unknown> = { id: 123, status: "Aguardando", justification: "DEV" };
  const patches: unknown[] = [];
  const client = {
    getTicket: async () => ({ ...ticket }),
    listCatalog: async () => [
      { name: "Novo", attributes: { requireJustification: required } },
      { name: "Aguardando" },
    ],
    patchTicket: async (_id: string, fields: Record<string, unknown>) => {
      patches.push(JSON.parse(JSON.stringify(fields)));
      ticket = { ...ticket, ...fields };
      return { outcome: "accepted" };
    },
  } as unknown as Parameters<typeof registerTicketEditTool>[1];
  const server = new McpServer({ name: "fixture", version: "1" });
  registerTicketEditTool(server, client, { token: "fixture", authorize: async () => {} });
  const tool = (server as unknown as {
    _registeredTools: Record<string, { handler: (args: unknown, extra: unknown) => Promise<{ structuredContent: { outcome: string } }> }>;
  })._registeredTools.movidesk_update_ticket;
  return { call: (changes: unknown) => tool.handler({ ticket_id: "123", changes }, {}), patches };
}

test("explicit null is sent and verified with the status", async () => {
  const f = fixture(false);
  assert.equal((await f.call({ status: "Novo", justification: null })).structuredContent.outcome, "verified");
  assert.deepEqual(f.patches, [{ status: "Novo", justification: null }]);
});

test("clearing justification includes the current status", async () => {
  const f = fixture(false);
  assert.equal((await f.call({ justification: null })).structuredContent.outcome, "verified");
  assert.deepEqual(f.patches, [{ status: "Aguardando", justification: null }]);
});

test("required justification and omitted status pairing remain protected", async () => {
  const f = fixture(true);
  assert.equal((await f.call({ status: "Novo", justification: null })).structuredContent.outcome, "blocked");
  assert.equal((await f.call({ status: "Novo" })).structuredContent.outcome, "blocked");
  assert.deepEqual(f.patches, []);
});

test("published MCP JSON schema accepts explicit null and preserves optionality", () => {
  const inventory = JSON.parse(execFileSync(process.execPath, ["scripts/inventory-mcp-contracts.mjs", "--schemas"], { encoding: "utf8", maxBuffer: 30 * 1024 * 1024 }));
  const changes = inventory.find((tool: { name: string }) => tool.name === "movidesk_update_ticket").inputSchema.properties.changes;
  assert.ok(changes.properties.justification.anyOf.some((option: { type: string }) => option.type === "null"));
  assert.ok(!(changes.required ?? []).includes("justification"));
});
