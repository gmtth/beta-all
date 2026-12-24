import assert from "node:assert/strict";
import { test } from "node:test";
import { McpServer as LegacyServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { createMcpHandler, fromJsonSchema, McpServer } from "@modelcontextprotocol/server";
import { createTicketEditApprovalCodec } from "../worker/movidesk-ticket-edit-approval";
import { registerTicketEditTool } from "../worker/movidesk-ticket-edit-tool";

test("ticket edits require a bound confirmation and never retry an uncertain write", async () => {
  const codec = createTicketEditApprovalCodec("synthetic-test-secret-at-least-32-bytes")!;
  let ticket = { id: 123, subject: "Antes", lastUpdate: "2026-12-24T10:00:00Z",
    clients: [{ id: "1", businessName: "Cliente A" }, { id: "2", businessName: "Cliente B" }], tags: ["antiga"] };
  let writes = 0;
  const claimed = new Set<string>();
  let authorized = true;
  let uncertain = false;
  let failReadAfterWrite = false;
  let readUnavailable = false;
  const client = {
    getTicket: async () => { if (readUnavailable) throw new Error("unavailable"); return { ...ticket }; },
    patchTicket: async (_id: string, fields: { subject?: string }) => {
      writes++;
      if (uncertain) return { outcome: "uncertain" };
      ticket = { ...ticket, subject: fields.subject ?? ticket.subject, lastUpdate: "2026-12-24T10:01:00Z" };
      if (failReadAfterWrite) readUnavailable = true;
      return { outcome: "accepted" };
    },
  } as unknown as Parameters<typeof registerTicketEditTool>[1];
  const handler = createMcpHandler(async () => {
    const registry = new LegacyServer({ name: "synthetic", version: "1" });
    registerTicketEditTool(registry, client, {
      token: "synthetic", codec,
      claimApproval: async (id) => { if (claimed.has(id)) return false; claimed.add(id); return true; },
      authorize: async () => { if (!authorized) throw new Error("denied"); },
    });
    const tool = (registry as unknown as { _registeredTools: Record<string, { handler: (args: unknown, extra: unknown) => Promise<unknown> }> })
      ._registeredTools.movidesk_update_ticket;
    const server = new McpServer({ name: "synthetic", version: "1" }, { requestState: { verify: codec.verify } });
    server.registerTool("movidesk_update_ticket", { inputSchema: fromJsonSchema({ type: "object" }) },
      async (args, extra) => await tool.handler(args, extra) as never);
    return server;
  }, { legacy: "reject" });
  let sequence = 0;
  const call = async (options: { state?: string; decision?: string; action?: "decline" | "cancel"; subject?: string; changes?: Record<string, unknown>; capability?: boolean; bearer?: string } = {}) => {
    const response = await handler.fetch(new Request("https://example.invalid/mcp", {
      method: "POST",
      headers: { Authorization: `Bearer ${options.bearer ?? "synthetic"}`, "Content-Type": "application/json",
        "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/call", "mcp-name": "movidesk_update_ticket" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++sequence, method: "tools/call", params: {
        name: "movidesk_update_ticket", arguments: { ticket_id: "123", changes: options.changes ?? { subject: options.subject ?? "Depois" } },
        ...(options.state ? { requestState: options.state } : {}),
        ...(options.action ? { inputResponses: { movidesk_ticket_edit_approval: { action: options.action } } }
          : options.decision ? { inputResponses: { movidesk_ticket_edit_approval: { action: "accept", content: { decision: options.decision } } } } : {}),
        _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientInfo": { name: "synthetic", version: "1" },
          "io.modelcontextprotocol/clientCapabilities": options.capability === false ? {} : { elicitation: { form: {} } } },
      } }),
    }));
    return await response.json() as { result?: { resultType?: string; requestState?: string; inputRequests?: Record<string, { params?: { message?: string } }>; structuredContent?: { outcome?: string } }; error?: unknown };
  };
  const lists = await call({ changes: { clients: [{ id: "2" }, { id: "3" }], tags: ["nova"] } });
  assert.equal(lists.result?.resultType, "input_required", JSON.stringify(lists));
  const listMessage = lists.result?.inputRequests?.movidesk_ticket_edit_approval?.params?.message ?? "";
  assert.match(listMessage, /Cliente A/);
  assert.match(listMessage, /Cliente B/);
  assert.match(listMessage, /inclusões:.*3/);
  assert.match(listMessage, /remoções:.*1/);
  assert.match(listMessage, /inclusões:.*nova/);
  assert.equal(writes, 0);
  const pending = await call();
  assert.equal(pending.result?.resultType, "input_required", JSON.stringify(pending));
  const state = pending.result?.requestState;
  assert.ok(state);
  assert.equal(writes, 0);
  assert.equal((await call({ state, decision: "cancel" })).result?.structuredContent?.outcome, "declined");
  assert.equal((await call({ state, action: "decline" })).result?.structuredContent?.outcome, "declined");
  assert.equal((await call({ state, action: "cancel" })).result?.structuredContent?.outcome, "cancelled");
  assert.equal((await call({ state, decision: "confirm", subject: "Outro" })).result?.structuredContent?.outcome, "blocked");
  const tampered = await call({ state: state + "x", decision: "confirm" });
  assert.ok(tampered.error || tampered.result?.structuredContent?.outcome === "blocked");
  const otherBearer = await call({ state, decision: "confirm", bearer: "other" });
  assert.ok(otherBearer.error || otherBearer.result?.structuredContent?.outcome === "blocked");
  assert.equal((await call({ capability: false })).result?.structuredContent?.outcome, "blocked");
  authorized = false;
  assert.equal((await call({ state, decision: "confirm" })).result?.structuredContent?.outcome, "blocked");
  assert.equal(writes, 0);
  authorized = true;
  assert.equal((await call({ state, decision: "confirm" })).result?.structuredContent?.outcome, "verified");
  assert.equal(writes, 1);
  assert.equal((await call({ state, decision: "confirm" })).result?.structuredContent?.outcome, "unchanged");
  assert.equal(writes, 1);
  const next = await call({ subject: "Terceiro" });
  assert.ok(next.result?.requestState);
  ticket = { ...ticket, subject: "Alterado por outra pessoa", lastUpdate: "2026-12-24T10:02:00Z" };
  assert.equal((await call({ state: next.result.requestState, decision: "confirm", subject: "Terceiro" })).result?.structuredContent?.outcome, "blocked");
  assert.equal(writes, 1);
  const fresh = await call({ subject: "Terceiro" });
  assert.ok(fresh.result?.requestState);
  uncertain = true;
  assert.equal((await call({ state: fresh.result.requestState, decision: "confirm", subject: "Terceiro" })).result?.structuredContent?.outcome, "uncertain");
  assert.equal(writes, 2);
  assert.equal((await call({ state: fresh.result.requestState, decision: "confirm", subject: "Terceiro" })).result?.structuredContent?.outcome, "blocked");
  assert.equal(writes, 2);
  uncertain = false;
  failReadAfterWrite = true;
  const final = await call({ subject: "Quarto" });
  assert.ok(final.result?.requestState);
  assert.equal((await call({ state: final.result.requestState, decision: "confirm", subject: "Quarto" })).result?.structuredContent?.outcome, "accepted_pending");
  assert.equal(writes, 3);
});
