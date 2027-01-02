import assert from "node:assert/strict";
import { test } from "node:test";
import { registerPersonTool } from "../../../mcp/movidesk/worker/movidesk-person-tool";
import { registerMovideskTools } from "../../../mcp/movidesk/worker/mcp-tools";

test("customer team edits are blocked before requesting the unsupported teams expansion", async () => {
  let handler!: (args: unknown) => Promise<any>;
  const reads: Record<string, unknown>[] = [];
  let writes = 0;
  registerPersonTool({ registerTool(_n: string, _c: unknown, h: typeof handler) { handler = h; } } as never, {
    async searchPeople(params: Record<string, unknown>) {
      reads.push(params);
      if (params.expand) throw new Error("synthetic unsupported customer expansion");
      return [{ id: "person-1", profileType: 2 }];
    },
    async writePerson() { writes++; return { outcome: "accepted" }; },
  } as never, { token: "synthetic", authorize: async () => {} });
  const result = await handler({ operation: "update", person_id: "person-1", fields: { teams: [] } });
  assert.equal(result.structuredContent.outcome, "blocked");
  assert.equal(reads.length, 1);
  assert.equal(reads[0].expand, undefined);
  assert.equal(writes, 0);
});

test("missing attachment on an existing ticket does not reveal or download unrelated files", async () => {
  const handlers = new Map<string, (args: unknown) => Promise<any>>();
  let downloads = 0;
  registerMovideskTools({ registerTool(name: string, _config: unknown, h: (args: unknown) => Promise<any>) {
    handlers.set(name, h);
  } }, {
    async getTicket() { return { id: "123", actions: [{ id: 1, attachments: [] }] }; },
    async getAttachment() { downloads++; return { bytes: new Uint8Array(), mimeType: "application/octet-stream" }; },
  } as never, "synthetic");
  const result = await handlers.get("movidesk_get_attachment")!({ ticket_id: "123", attachment_id: "missing" });
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, "NOT_FOUND");
  assert.match(result.structuredContent.error.message, /anexo.*chamado/i);
  assert.equal(downloads, 0);
});

test("existing agent teams remain editable after the profile preflight", async () => {
  let handler!: (args: unknown) => Promise<any>;
  let teams = ["Original"], writes = 0;
  const expansions: unknown[] = [];
  registerPersonTool({ registerTool(_n: string, _c: unknown, h: typeof handler) { handler = h; } } as never, {
    async searchPeople(params: Record<string, unknown>) {
      expansions.push(params.expand);
      return [{ id: "agent-1", profileType: 1, teams: [...teams] }];
    },
    async writePerson(_op: string, _id: string, fields: { teams: string[] }) {
      writes++; teams = fields.teams; return { outcome: "accepted", id: "agent-1" };
    },
  } as never, { token: "synthetic", authorize: async () => {} });
  const result = await handler({ operation: "update", person_id: "agent-1", fields: { teams: ["Support"] } });
  assert.equal(result.structuredContent.outcome, "verified");
  assert.deepEqual(expansions, [undefined, "teams", "teams", "teams"]);
  assert.equal(writes, 1);
});

test("linked attachment is downloaded once after ticket membership validation", async () => {
  let handler!: (args: unknown) => Promise<any>;
  let downloads = 0;
  registerMovideskTools({ registerTool(name: string, _c: unknown, h: typeof handler) {
    if (name === "movidesk_get_attachment") handler = h;
  } }, {
    async getTicket() { return { id: "123", actions: [{ id: 1, attachments: [{ path: "linked", fileName: "sample.txt" }] }] }; },
    async getAttachment() { downloads++; return { bytes: new Uint8Array([65]), mimeType: "text/plain" }; },
  } as never, "synthetic");
  const result = await handler({ ticket_id: "123", attachment_id: "linked" });
  assert.equal(result.structuredContent.attachmentId, "linked");
  assert.equal(result.structuredContent.sizeBytes, 1);
  assert.equal(downloads, 1);
});

test("unknown superior reference is rejected before a person write", async () => {
  let handler!: (args: unknown) => Promise<any>;
  let writes = 0;
  registerPersonTool({ registerTool(_n: string, _c: unknown, h: typeof handler) { handler = h; } } as never, {
    async searchPeople() { return []; },
    async writePerson() { writes++; return { outcome: "accepted" }; },
  } as never, { token: "synthetic", authorize: async () => {} });
  const result = await handler({ operation: "create", fields: {
    businessName: "Synthetic", isActive: true, personType: 1, profileType: 2, bossId: "missing",
  } });
  assert.equal(result.structuredContent.outcome, "blocked");
  assert.match(result.structuredContent.message, /validar o ID do superior/);
  assert.equal(writes, 0);
});
