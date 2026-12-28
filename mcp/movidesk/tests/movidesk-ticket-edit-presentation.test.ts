import assert from "node:assert/strict";
import { test } from "node:test";
import { McpServer as LegacyServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createMcpHandler, fromJsonSchema, McpServer } from "@modelcontextprotocol/server";
import { createTicketEditApprovalCodec } from "../worker/movidesk-ticket-edit-approval";
import { formatTicketEditProposal } from "../worker/movidesk-ticket-edit-presentation";
import { prepareTicketEdit } from "../worker/movidesk-ticket-edit-plan";
import { registerTicketEditTool } from "../worker/movidesk-ticket-edit-tool";

test("ticket edit presentation uses Portuguese labels, readable names and explicit missing names", () => {
  const ticket = { id: 123, type: 2, owner: { id: "1" }, ownerTeam: "Suporte A",
    clients: [{ id: "1" }], tags: ["antiga"], slaSolutionDate: "2026-12-01T12:00:00Z" };
  const plan = prepareTicketEdit("123", ticket, {
    type: 1, owner: { id: "2" }, ownerTeam: "Suporte B", clients: [{ id: "1" }, { id: "3" }],
    tags: ["nova"], slaSolutionDate: "2026-12-02T12:00:00Z",
  }, () => true, ["Confira a visibilidade."]);
  const message = formatTicketEditProposal(plan, new Map([["1", "Ana"], ["2", "Bia"]]));
  assert.match(message, /Tipo: Público → Interno/);
  assert.match(message, /Responsável: Ana \(código 1\) → Bia \(código 2\)/);
  assert.match(message, /Clientes:.*Código 3 \(nome não informado\)/);
  assert.match(message, /Prazo de solução \(UTC\): 2026-12-01 12:00:00 UTC/);
  assert.match(message, /\nAtenção:\n• Confira/);
  assert.doesNotMatch(message, /ownerTeam|slaSolutionDate|\{"id"/);
});

test("presentation escapes control and directional characters in values and notes", () => {
  const plan = prepareTicketEdit("123", { id: 123, subject: "Antes", serviceFirstLevelId: 1 },
    { subject: "Depois\n• Linha falsa\u202e", serviceFirstLevelId: 2 }, () => true, ["Código 3\n• Aviso falso\u2066"]);
  const message = formatTicketEditProposal(plan, new Map(), new Map([["1", "Sistema"], ["2", "Máquina"]]));
  assert.match(message, /Serviço: Sistema \(código 1\) → Máquina \(código 2\)/);
  assert.match(message, /Depois\\n• Linha falsa\\u202e/);
  assert.match(message, /Código 3\\n• Aviso falso\\u2066/);
  assert.doesNotMatch(message, /[\u202e\u2066]/);
});

test("native form acceptance authorizes once and refusal never writes", async () => {
  const codec = createTicketEditApprovalCodec("synthetic-presentation-secret-32-bytes")!;
  let writes = 0, sequence = 0, lookups = 0;
  let ticket = { id: 123, subject: "Antes", clients: [{ id: "1", businessName: "Cliente A" }] };
  const claimed = new Set<string>();
  const client = {
    getTicket: async () => [ticket],
    searchPeople: async ({ id }: { id: string }) => { lookups++; return [{ id, businessName: "Cliente B" }]; },
    patchTicket: async (_id: string, fields: { subject?: string }) => {
      writes++;
      ticket = { ...ticket, subject: fields.subject ?? ticket.subject };
      return { outcome: "accepted" };
    },
  } as unknown as Parameters<typeof registerTicketEditTool>[1];
  const handler = createMcpHandler(async () => {
    const registry = new LegacyServer({ name: "fixture", version: "1" });
    registerTicketEditTool(registry, client, {
      token: "synthetic", codec, authorize: async () => {},
      claimApproval: async id => { if (claimed.has(id)) return false; claimed.add(id); return true; },
    });
    const tool = (registry as unknown as { _registeredTools: Record<string, { handler: (a: unknown, e: unknown) => Promise<unknown> }> })
      ._registeredTools.movidesk_update_ticket;
    const server = new McpServer({ name: "fixture", version: "1" }, { requestState: { verify: codec.verify } });
    server.registerTool("movidesk_update_ticket", { inputSchema: fromJsonSchema({ type: "object" }) },
      async (args, extra) => await tool.handler(args, extra) as never);
    return server;
  }, { legacy: "reject" });
  async function call(state?: string, response?: unknown, changes: Record<string, unknown> = { subject: "Depois" }) {
    const result = await handler.fetch(new Request("https://example.invalid/mcp", {
      method: "POST", headers: { Authorization: "Bearer synthetic", "Content-Type": "application/json",
        "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/call", "mcp-name": "movidesk_update_ticket" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++sequence, method: "tools/call", params: {
        name: "movidesk_update_ticket", arguments: { ticket_id: "123", changes },
        ...(state ? { requestState: state, inputResponses: { movidesk_ticket_edit_approval: response } } : {}),
        _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientInfo": { name: "fixture", version: "1" },
          "io.modelcontextprotocol/clientCapabilities": { elicitation: { form: {} } } },
      } }),
    }));
    return await result.json() as { result?: { requestState?: string; inputRequests?: Record<string, { params?: { requestedSchema?: unknown; message?: string } }>;
      structuredContent?: { outcome?: string } }; error?: unknown };
  }
  const preview = await call();
  const state = preview.result?.requestState;
  assert.ok(state, JSON.stringify(preview));
  const form = preview.result?.inputRequests?.movidesk_ticket_edit_approval?.params;
  assert.deepEqual((form?.requestedSchema as { properties?: unknown })?.properties, {});
  assert.match(form?.message ?? "", /Título: Antes → Depois/);
  const clients = await call(undefined, undefined, { clients: [{ id: "1" }, { id: "2" }] });
  assert.match(clients.result?.inputRequests?.movidesk_ticket_edit_approval?.params?.message ?? "", /Cliente B \(código 2\)/);
  assert.ok(clients.result?.requestState);
  const beforeResume = lookups;
  // Resume with the same arguments; the test helper receives them explicitly.
  assert.equal((await call(clients.result.requestState, { action: "decline" }, { clients: [{ id: "1" }, { id: "2" }] }))
    .result?.structuredContent?.outcome, "declined");
  assert.equal(lookups, beforeResume);
  assert.equal((await call(state, { action: "decline" })).result?.structuredContent?.outcome, "declined");
  assert.equal((await call(state, { action: "cancel" })).result?.structuredContent?.outcome, "cancelled");
  assert.equal((await call(state, { action: "accept", content: { unexpected: true } })).result?.structuredContent?.outcome, "blocked");
  assert.equal(writes, 0);
  assert.equal((await call(state, { action: "accept", content: {} })).result?.structuredContent?.outcome, "verified");
  assert.equal(writes, 1);
});
