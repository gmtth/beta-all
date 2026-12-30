import assert from "node:assert/strict";
import { test } from "node:test";
import { registerMovideskTools, type MovideskReader } from "../../../mcp/movidesk/worker/mcp-tools";

test("collection tools enforce the requested page size when the provider returns too many rows", async () => {
  const handlers = new Map<string, (args: unknown) => Promise<unknown>>();
  const rows = [{ id: "1" }, { id: "2" }, { id: "3" }];
  const client = {
    searchTickets: async () => rows,
    searchPeople: async () => rows,
    listServices: async () => rows,
  };
  registerMovideskTools({
    registerTool(name: string, _config: unknown, handler: (args: unknown) => Promise<unknown>) {
      handlers.set(name, handler);
    },
  }, client as unknown as MovideskReader, "synthetic");

  for (const [name, args] of [
    ["movidesk_search_tickets", { top: 2 }],
    ["movidesk_search_people", { id: "1", top: 2 }],
    ["movidesk_list_services", { id: "1", top: 2 }],
    ["movidesk_list_open_tickets", { created_date: "2026-12-01", top: 2 }],
  ] as const) {
    const result = await handlers.get(name)!(args) as { structuredContent: { results: unknown[]; truncated: boolean } };
    assert.deepEqual(result.structuredContent.results, rows.slice(0, 2), name);
    assert.equal(result.structuredContent.truncated, true, name);
  }
});

test("malformed collection rows are reported as source failures, not successful results", async () => {
  let handler: ((args: unknown) => Promise<unknown>) | undefined;
  const client = { searchTickets: async () => [{ id: "1" }, null] };
  registerMovideskTools({
    registerTool(name: string, _config: unknown, fn: (args: unknown) => Promise<unknown>) {
      if (name === "movidesk_search_tickets") handler = fn;
    },
  }, client as unknown as MovideskReader, "synthetic");
  assert.ok(handler);
  const result = await handler({ top: 2 }) as { isError?: boolean; structuredContent: { error: { code: string } } };
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, "INTERNAL_ERROR");
});

test("service page offsets beyond the provider limit fail before the provider is called", async () => {
  const calls: Array<Record<string, unknown>> = [];
  let handler: ((args: unknown) => Promise<unknown>) | undefined;
  const client = { listServices: async (args: Record<string, unknown>) => { calls.push(args); return []; } };
  registerMovideskTools({
    registerTool(name: string, _config: unknown, fn: (args: unknown) => Promise<unknown>) {
      if (name === "movidesk_list_services") handler = fn;
    },
  }, client as unknown as MovideskReader, "synthetic");
  assert.ok(handler);
  await handler({ id: "1", page: 101, page_size: 100 });
  assert.equal(calls[0].skip, 10000);
  const result = await handler({ id: "1", page: 102, page_size: 100 }) as { isError?: boolean; structuredContent: { error: { code: string } } };
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, "INVALID_ARGUMENT");
  assert.equal(calls.length, 1);
});
