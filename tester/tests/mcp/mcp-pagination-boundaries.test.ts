import assert from "node:assert/strict";
import { test } from "node:test";
import { registerMovideskTools, type MovideskReader } from "../../../mcp/movidesk/worker/mcp-tools";
import { catalogPage, catalogPageInput, catalogSourcePage } from "../../../mcp/movidesk/worker/movidesk-catalogs";

type AttachmentResult = {
  isError?: boolean;
  structuredContent: { hasMore: boolean; nextCursor: string | null; attachments: Array<{ attachmentId: string | null }> };
};

test("attachment cursors reject changed source data and a different limit", async () => {
  const ticketId = "20261127000000454";
  let files = [
    { fileName: "a.pdf", path: "HASH_A" },
    { fileName: "b.pdf", path: "HASH_B" },
    { fileName: "c.pdf", path: "HASH_C" },
  ];
  const tools = new Map<string, (args: unknown) => Promise<AttachmentResult>>();
  registerMovideskTools({ registerTool(name: string, _config: unknown, handler: (args: unknown) => Promise<unknown>) { tools.set(name, handler as (args: unknown) => Promise<AttachmentResult>); } },
    { getTicket: async () => ({ id: ticketId, actions: [{ id: 1, attachments: files }] }) } as unknown as MovideskReader, "synthetic");
  const list = tools.get("movidesk_list_ticket_attachments")!;
  const args = { ticket_id: ticketId, include_past: false, limit: 1 };
  const first = await list(args);
  assert.equal(first.structuredContent.hasMore, true);
  const cursor = first.structuredContent.nextCursor;
  const second = await list({ ...args, cursor });
  assert.equal(second.structuredContent.attachments[0].attachmentId, "HASH_B");
  const wrongLimit = await list({ ...args, limit: 2, cursor });
  assert.equal(wrongLimit.isError, true);
  files = [{ fileName: "new.pdf", path: "HASH_NEW" }, ...files];
  const changed = await list({ ...args, cursor });
  assert.equal(changed.isError, true);
  const restarted = await list(args);
  assert.equal(restarted.structuredContent.attachments[0].attachmentId, "HASH_NEW");
});

test("catalog pages describe only the observed source when records change between calls", () => {
  const page = (rows: unknown[], skip: number) => {
    const args = catalogPageInput.parse({ top: 2, skip, order_by_id: true });
    const source = catalogSourcePage(rows, args);
    return catalogPage({ results: source.rows, sourceCount: source.total }, args);
  };
  const rows = [1, 2, 3, 4].map(id => ({ id, name: String(id) }));
  const first = page(rows, 0);
  const second = page([{ id: 0, name: "Novo" }, ...rows], first.nextSkip!);
  assert.deepEqual(first.results.map(row => row.id), ["1", "2"]);
  assert.deepEqual(second.results.map(row => row.id), ["2", "3"]);
  assert.equal(first.coverage, "page_only");
  assert.equal(second.coverage, "page_only");
  assert.equal(first.sourceCount, 4);
  assert.equal(second.sourceCount, 5);
  assert.throws(() => page([...rows, rows[0]], 0));
  const end = page(rows, 4);
  assert.deepEqual(end.results, []);
  assert.equal(end.nextSkip, null);
});
