import { classifyWriteDiagnostic, readWriteDiagnostic } from "../worker/movidesk-write-diagnostic";
import assert from "node:assert/strict";
import { test } from "node:test";
import { McpServer as Legacy } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createMcpHandler, fromJsonSchema, McpServer } from "@modelcontextprotocol/server";
import { createTicketEditApprovalCodec } from "../worker/movidesk-ticket-edit-approval";
import { registerTicketEditTool } from "../worker/movidesk-ticket-edit-tool";
import { assertTicketEditUnchanged, normalizeTicketTimestamp, prepareTicketEdit } from "../worker/movidesk-ticket-edit-plan";

function fixture(mode: "partial" | "unchanged" | "unreadable", statusJustifications?: string[]) {
  let ticket: Record<string, unknown> = { id: 123, subject: "Teste", type: 2, category: "A", urgency: "Low",
    status: "Open", justification: "Reason", actions: [{ id: 1, type: 2 }], lastUpdate: "2026-12-24T10:00:00Z" };
  let writes = 0, sequence = 0;
  const claimed = new Set<string>();
  const codec = createTicketEditApprovalCodec("synthetic-reconciliation-secret-32-bytes")!;
  const client = {
    getTicket: async () => {
      if (mode === "unreadable" && writes) throw new Error("synthetic read failure");
      return structuredClone(ticket);
    },
    listCatalog: async ({ catalog }: { catalog: string }) => (catalog === "categories" ? ["A"] : catalog === "urgencies" ? ["Low"] : ["Open", "In progress"]).map(name => ({ name, ...(catalog === "statuses" && statusJustifications ? { justifications: statusJustifications } : {}) })),
    patchTicket: async () => {
      writes++;
      if (mode === "partial") ticket = { ...ticket, type: 1, actions: [{ id: 1, type: 1 }], lastUpdate: "2026-12-24T10:01:00Z" };
      return { outcome: "rejected", status: 400 };
    },
  } as unknown as Parameters<typeof registerTicketEditTool>[1];
  const handler = createMcpHandler(async () => {
    const registry = new Legacy({ name: "fixture", version: "1" });
    registerTicketEditTool(registry, client, { token: "synthetic", codec, authorize: async () => {},
      claimApproval: async id => { if (claimed.has(id)) return false; claimed.add(id); return true; } });
    const tool = (registry as unknown as { _registeredTools: Record<string, { handler: (args: unknown, extra: unknown) => Promise<unknown> }> })._registeredTools.movidesk_update_ticket;
    const server = new McpServer({ name: "fixture", version: "1" }, { requestState: { verify: codec.verify } });
    server.registerTool("movidesk_update_ticket", { inputSchema: fromJsonSchema({ type: "object" }) },
      async (args, extra) => await tool.handler(args, extra) as never);
    return server;
  }, { legacy: "reject" });
  async function call(changes: unknown, state?: string) {
    const response = await handler.fetch(new Request("https://example.invalid/mcp", { method: "POST", headers: {
      Authorization: "Bearer synthetic", "Content-Type": "application/json", "mcp-protocol-version": "2026-07-28",
      "mcp-method": "tools/call", "mcp-name": "movidesk_update_ticket"
    }, body: JSON.stringify({ jsonrpc: "2.0", id: ++sequence, method: "tools/call", params: {
      name: "movidesk_update_ticket", arguments: { ticket_id: "123", changes },
      ...(state ? { requestState: state, inputResponses: { movidesk_ticket_edit_approval: { action: "accept", content: { decision: "confirm" } } } } : {}),
      _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientInfo": { name: "fixture", version: "1" },
        "io.modelcontextprotocol/clientCapabilities": { elicitation: { form: {} } } }
    } }) }));
    return await response.json() as { result?: { resultType?: string; requestState?: string; structuredContent?: { outcome?: string; message?: string } }; error?: unknown };
  }
  return { call, writes: () => writes };
}

test("HTTP 400 with partial changes is reconciled without retry", async () => {
  const f = fixture("partial");
  const changes = { subject: "Novo", type: 1 };
  const preview = await f.call(changes);
  assert.equal(preview.result?.resultType, "input_required");
  assert.ok(preview.result?.requestState);
  assert.equal(f.writes(), 0);
  const result = await f.call(changes, preview.result.requestState);
  assert.equal(result.result?.structuredContent?.outcome, "uncertain", JSON.stringify(result));
  assert.match(result.result?.structuredContent?.message ?? "", /type/);
  assert.match(result.result?.structuredContent?.message ?? "", /actions/);
  assert.equal(f.writes(), 1);
  await f.call(changes, preview.result.requestState);
  assert.equal(f.writes(), 1);
});

test("HTTP 400 distinguishes unchanged observable state from failed reconciliation", async () => {
  for (const [mode, expected] of [["unchanged", "rejected"], ["unreadable", "uncertain"]] as const) {
    const f = fixture(mode);
    const preview = await f.call({ subject: "Novo" });
    assert.ok(preview.result?.requestState);
    const result = await f.call({ subject: "Novo" }, preview.result.requestState);
    assert.equal(result.result?.structuredContent?.outcome, expected);
    assert.equal(f.writes(), 1);
  }
});

test("unverified catalog values block before confirmation and write", async () => {
  const f = fixture("unchanged");
  const result = await f.call({ category: "Unknown" });
  assert.equal(result.result?.structuredContent?.outcome, "blocked");
  assert.equal(f.writes(), 0);
});

test("equivalent UTC timestamps are unchanged while fractional differences remain visible", () => {
  const ticket = { id: 123, slaSolutionDate: "2026-12-28T18:00:00.0000000" };
  assert.equal(normalizeTicketTimestamp("2026-12-28T15:00:00-03:00"), "2026-12-28T18:00:00Z");
  assert.deepEqual(prepareTicketEdit("123", ticket, { slaSolutionDate: "2026-12-28T18:00:00Z" }, () => true).patch, {});
  const plan = prepareTicketEdit("123", { ...ticket, subject: "Antes" }, { subject: "Depois" }, () => true);
  assert.doesNotThrow(() => assertTicketEditUnchanged(plan, { ...ticket, subject: "Antes", slaSolutionDate: "2026-12-28T18:00:00Z" }));
  assert.notEqual(normalizeTicketTimestamp("2026-12-28T18:00:00.0000001"), normalizeTicketTimestamp("2026-12-28T18:00:00Z"));
});

test("empty clients is blocked before confirmation or PATCH", async () => {
  const f = fixture("unchanged");
  const result = await f.call({ clients: [] });
  assert.equal(result.result?.structuredContent?.outcome, "blocked");
  assert.equal(f.writes(), 0);
  assert.throws(() => prepareTicketEdit("123", { id: 123, clients: [{ id: "c1" }] }, { clients: [] }, () => true));
});

test("status and justification are checked against an explicit catalog relationship", async () => {
  const f = fixture("unchanged", ["Allowed"]);
  const result = await f.call({ status: "In progress", justification: "Other" });
  assert.equal(result.result?.structuredContent?.outcome, "blocked");
  assert.equal(f.writes(), 0);
  const allowed = await f.call({ status: "In progress", justification: "Allowed" });
  assert.equal(allowed.result?.resultType, "input_required");
  assert.equal(f.writes(), 0);
});

test("provider diagnostics expose fixed labels only and reject oversized or invalid bodies", async () => {
  const secret = "token=secret@example.test";
  assert.equal(classifyWriteDiagnostic({ errors: [{ message: "Justificativa inválida " + secret }] }), "status_justification");
  assert.equal(await readWriteDiagnostic(Response.json({ message: "Invalid clients " + secret })), "clients");
  assert.equal(await readWriteDiagnostic(Response.json({ message: "x".repeat(5000) })), undefined);
  assert.equal(await readWriteDiagnostic(new Response("not json")), undefined);
  assert.equal(classifyWriteDiagnostic({ arbitrary: secret }), undefined);
});
