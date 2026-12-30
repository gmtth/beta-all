import assert from "node:assert/strict";
import { test } from "node:test";
import { paginateMcpCatalog } from "../../../mcp/movidesk/worker/mcp-catalog-pagination";

test("catalog pagination covers every entry once in stable pages and leaves the current tool catalog whole", async () => {
  const catalog = Array.from({ length: 237 }, (_, index) => ({ name: `tool_${String(index).padStart(3, "0")}` }));
  const seen: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await paginateMcpCatalog(catalog, cursor, 100);
    seen.push(...page.items.map(({ name }) => name));
    cursor = page.nextCursor;
  } while (cursor);
  assert.deepEqual(seen, catalog.map(({ name }) => name));

  const current = await paginateMcpCatalog(Array.from({ length: 19 }, (_, index) => ({ name: `tool_${index}` })));
  assert.equal(current.items.length, 19);
  assert.equal(current.nextCursor, undefined);
});

test("catalog pagination rejects malformed, stale, and tampered cursors", async () => {
  const catalog = Array.from({ length: 120 }, (_, index) => ({ name: `tool_${index}`, description: `Tool ${index}` }));
  const firstPage = await paginateMcpCatalog(catalog);
  assert.ok(firstPage.nextCursor);
  await assert.rejects(paginateMcpCatalog(catalog, "%%%"), /Invalid or expired catalog cursor/);
  await assert.rejects(paginateMcpCatalog([...catalog, { name: "new_tool", description: "New tool" }], firstPage.nextCursor), /Invalid or expired catalog cursor/);
  await assert.rejects(paginateMcpCatalog(catalog.map((item, index) => index === 0 ? { ...item, description: "Updated metadata" } : item), firstPage.nextCursor), /Invalid or expired catalog cursor/);
  await assert.rejects(paginateMcpCatalog(catalog, `${firstPage.nextCursor}x`), /Invalid or expired catalog cursor/);
});
