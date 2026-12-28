import assert from "node:assert/strict";
import { test } from "node:test";
import { McpServer as LegacyServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createMcpHandler, fromJsonSchema, McpServer } from "@modelcontextprotocol/server";
import { createTicketEditApprovalCodec } from "../worker/movidesk-ticket-edit-approval";
import { registerTicketEditTool } from "../worker/movidesk-ticket-edit-tool";

// Exercise the published tool through the MCP transport with synthetic sources.
function fixture() {
  const codec = createTicketEditApprovalCodec("synthetic-test-secret-at-least-32-bytes")!;
  let ticket: Record<string, unknown> = {
    id: 123, subject: "Antes", category: "Categoria A", urgency: "Normal", status: "Novo",
    justification: "Inicial", type: 2, serviceFirstLevelId: 10, owner: { id: "1" },
    ownerTeam: "Equipe A", clients: [{ id: "1" }], tags: ["antiga"], sequence: 1,
    slaSolutionDate: "2026-12-28T10:00:00Z", lastUpdate: "2026-12-28T09:00:00Z",
  };
  let writes = 0;
  const claimed = new Set<string>();
  const client = {
    getTicket: async () => ({ ...ticket }),
    listCatalog: async ({ catalog }: { catalog: string }) => ({
      categories: [{ name: "Categoria A" }, { name: "Categoria B" }],
      urgencies: [{ name: "Normal" }, { name: "Alta" }],
      statuses: [{ name: "Novo" }, { name: "Resolvido", justifications: ["Concluído"] }],
    }[catalog] ?? []),
    listServices: async () => [{ id: 10, name: "Serviço A", isActive: true, allowAllCategories: true },
      { id: 20, name: "Serviço B", isActive: true, allowAllCategories: true }],
    searchPeople: async ({ id }: { id: string }) => [{ id, isActive: true, teams: ["Equipe B"] }],
    patchTicket: async (_id: string, fields: Record<string, unknown>) => {
      writes++;
      ticket = { ...ticket, ...fields };
      return { outcome: "accepted" };
    },
  } as unknown as Parameters<typeof registerTicketEditTool>[1];
  const handler = createMcpHandler(async () => {
    const registry = new LegacyServer({ name: "fixture", version: "1" });
    registerTicketEditTool(registry, client, { token: "fixture", codec, authorize: async () => {},
      claimApproval: async id => { if (claimed.has(id)) return false; claimed.add(id); return true; } });
    const tool = (registry as unknown as { _registeredTools: Record<string, { handler: (args: unknown, extra: unknown) => Promise<unknown> }> })
      ._registeredTools.movidesk_update_ticket;
    const server = new McpServer({ name: "fixture", version: "1" }, { requestState: { verify: codec.verify } });
    server.registerTool("movidesk_update_ticket", { inputSchema: fromJsonSchema({ type: "object" }) },
      async (args, extra) => await tool.handler(args, extra) as never);
    return server;
  }, { legacy: "reject" });
  let sequence = 0;
  async function call(changes: Record<string, unknown>, state?: string, action?: "accept" | "decline") {
    const response = await handler.fetch(new Request("https://fixture.invalid/mcp", {
      method: "POST", headers: { Authorization: "Bearer fixture", "Content-Type": "application/json",
        "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/call", "mcp-name": "movidesk_update_ticket" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++sequence, method: "tools/call", params: {
        name: "movidesk_update_ticket", arguments: { ticket_id: "123", changes },
        ...(state ? { requestState: state, inputResponses: { movidesk_ticket_edit_approval: { action } } } : {}),
        _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientInfo": { name: "fixture", version: "1" },
          "io.modelcontextprotocol/clientCapabilities": { elicitation: { form: {} } } },
      } }),
    }));
    return await response.json() as { result?: { resultType?: string; requestState?: string;
      structuredContent?: { outcome?: string; changes?: Array<{ field: string }> } }; error?: unknown };
  }
  return { call, writes: () => writes, ticket: () => ticket };
}

for (const changes of [
  { subject: "Depois" }, { category: "Categoria B" }, { urgency: "Alta" },
  { status: "Resolvido", justification: "Concluído" }, { type: 1 },
  { serviceFirstLevelId: 20 }, { owner: { id: "2" }, ownerTeam: "Equipe B" },
  { clients: [{ id: "2" }] }, { tags: ["nova"] }, { sequence: 2 },
  { slaSolutionDate: "2026-12-28T11:00:00Z" },
]) {
  test(`synthetic edit confirms and verifies ${Object.keys(changes).join(" + ")}`, async () => {
    const f = fixture();
    const proposal = await f.call(changes);
    assert.equal(proposal.result?.resultType, "input_required", JSON.stringify(proposal));
    const state = proposal.result?.requestState;
    assert.ok(state);
    assert.equal(f.writes(), 0);
    assert.equal((await f.call(changes, state, "decline")).result?.structuredContent?.outcome, "declined");
    assert.equal(f.writes(), 0);
    const accepted = await f.call(changes, state, "accept");
    assert.equal(accepted.result?.structuredContent?.outcome, "verified", JSON.stringify(accepted));
    assert.equal(f.writes(), 1);
    for (const [key, value] of Object.entries(changes)) assert.deepEqual(f.ticket()[key], value);
  });
}

for (const changes of [{ status: "Resolvido" }, { status: "Resolvido", justification: "Inválida" },
  { owner: { id: "2" } }, { owner: { id: "2" }, ownerTeam: "Equipe inválida" },
  { category: "Inexistente" }, { serviceFirstLevelId: 999 }, { clients: [] },
  { clients: [{ id: "2" }, { id: "2" }] }, { tags: ["nova", "nova"] }, { actions: [] }]) {
  test(`synthetic edit blocks invalid ${JSON.stringify(changes)}`, async () => {
    const f = fixture();
    assert.equal((await f.call(changes)).result?.structuredContent?.outcome, "blocked");
    assert.equal(f.writes(), 0);
  });
}

test("missing current values block edits before confirmation or writing", async () => {
  const f = fixture();
  delete f.ticket().slaSolutionDate;
  assert.equal((await f.call({ slaSolutionDate: "2026-12-28T11:00:00Z" })).result?.structuredContent?.outcome, "blocked");
  assert.equal(f.writes(), 0);
});

test("clearing tags requires confirmation while unchanged values do not write", async () => {
  const f = fixture();
  assert.equal((await f.call({ subject: "Antes" })).result?.structuredContent?.outcome, "unchanged");
  const proposal = await f.call({ tags: [] });
  assert.equal(proposal.result?.resultType, "input_required");
  assert.ok(proposal.result?.requestState);
  assert.equal(f.writes(), 0);
  assert.equal((await f.call({ tags: [] }, proposal.result.requestState, "accept")).result?.structuredContent?.outcome, "verified");
  assert.deepEqual(f.ticket().tags, []);
  assert.equal(f.writes(), 1);
});
