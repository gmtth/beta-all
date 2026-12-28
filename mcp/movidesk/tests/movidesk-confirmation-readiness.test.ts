import assert from "node:assert/strict";
import { test } from "node:test";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CLIENT_CAPABILITIES_META_KEY } from "@modelcontextprotocol/server";
import { createTicketEditApprovalCodec, resolveMcpSigningSecret } from "../worker/movidesk-ticket-edit-approval";
import { registerTicketEditTool } from "../worker/movidesk-ticket-edit-tool";

test("native confirmation distinguishes server configuration from client capability failures", async () => {
  let reads = 0, writes = 0;
  const client = {
    getTicket: async () => { reads++; return { id: 123, subject: "Antes" }; },
    patchTicket: async () => { writes++; return { outcome: "accepted" }; },
  } as unknown as Parameters<typeof registerTicketEditTool>[1];
  const codec = createTicketEditApprovalCodec("synthetic-signing-key-at-least-32-bytes");
  assert.ok(codec);
  function handler(signing: typeof codec | null) {
    const server = new McpServer({ name: "fixture", version: "1" });
    registerTicketEditTool(server, client, { token: "fixture", codec: signing, authorize: async () => {},
      claimApproval: async () => true });
    return (server as unknown as { _registeredTools: Record<string, {
      handler: (args: unknown, extra: unknown) => Promise<{ structuredContent: { outcome: string; message: string } }>;
    }> })._registeredTools.movidesk_update_ticket.handler;
  }
  const args = { ticket_id: "123", changes: { subject: "Depois" } };
  const missingContext = await handler(codec)(args, {});
  assert.match(missingContext.structuredContent.message, /confirmation_context_unavailable/);
  const missingSigner = await handler(null)(args, { mcpReq: {} });
  assert.match(missingSigner.structuredContent.message, /confirmation_signer_unavailable/);
  for (const capabilities of [{}, { elicitation: { form: null } }, { elicitation: { url: {} } }]) {
    const response = await handler(codec)(args, { mcpReq: { envelope: { [CLIENT_CAPABILITIES_META_KEY]: capabilities } } });
    assert.equal(response.structuredContent.outcome, "blocked");
    assert.match(response.structuredContent.message, /client_form_unavailable/);
  }
  assert.equal(reads, 0);
  assert.equal(writes, 0);
});

test("signing configuration uses the Worker binding or the existing server environment", () => {
  assert.equal(resolveMcpSigningSecret("binding-fixture", "environment-fixture"), "binding-fixture");
  assert.equal(resolveMcpSigningSecret(undefined, "environment-fixture"), "environment-fixture");
  assert.equal(resolveMcpSigningSecret("", undefined), "");
  assert.equal(createTicketEditApprovalCodec(resolveMcpSigningSecret(undefined, undefined)), null);
});
