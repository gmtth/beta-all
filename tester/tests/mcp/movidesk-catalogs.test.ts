import test from "node:test";
import assert from "node:assert/strict";
import { catalogPage, catalogPageInput, catalogSourcePage } from "../../../mcp/movidesk/worker/movidesk-catalogs";
import { registerMovideskTools, type MovideskReader } from "../../../mcp/movidesk/worker/mcp-tools";
import { MovideskProxyError } from "../../../mcp/movidesk/worker/movidesk-response";
import { probeCatalog } from "../../../mcp/movidesk/worker/movidesk-catalog-probe";

test("catalog pages preserve recognized relationships and report bounded coverage", () => {
  const args = catalogPageInput.parse({ top: 2, skip: 4, order_by_id: true });
  const result = catalogPage([{ id: 10, name: "A", isActive: true, statusId: 3, justifications: [{ id: 2, name: "J", secret: "x" }], secret: "x" }, { id: "11", name: "B" }], args);
  assert.deepEqual(result.results[0], { id: "10", name: "A", attributes: { isActive: true, statusId: 3, justifications: [{ id: 2, name: "J" }] } });
  assert.equal(result.nextSkip, 6);
  assert.equal(result.coverage, "page_only");
  assert.equal(result.orderByIdRequested, true);
  assert.equal(catalogPage([], args).nextSkip, null);
  assert.equal(catalogPage([{ id: 1, name: "A" }], args).mayHaveMore, false);
  assert.equal(catalogPage([{ id: 1, name: "A" }], { ...args, top: 1, skip: 10000 }).nextSkip, null);
  assert.throws(() => catalogPage([{ id: 1 }], args));
  assert.throws(() => catalogPage([{}, {}, {}], args));
  assert.throws(() => catalogPage({ error: "bad" }, args));
  assert.equal(catalogPageInput.safeParse({ top: 51 }).success, false);
  assert.equal(catalogPageInput.safeParse({ skip: -1 }).success, false);
});

test("each catalog tool uses the fixed route and read scope", async () => {
  const tools = new Map<string, { config: any; handler: (args: any) => Promise<any> }>();
  const calls: unknown[] = [];
  const client = { listCatalog: async (params: unknown, token: string) => { calls.push([params, token]); return [{ id: 1, name: "A" }]; } } as unknown as MovideskReader;
  registerMovideskTools({ registerTool: (name: string, config: any, handler: any) => tools.set(name, { config, handler }) }, client, "synthetic");
  for (const route of ["statuses", "urgencies", "categories"]) {
    const tool = tools.get("movidesk_list_" + route)!;
    assert.deepEqual(tool.config.securitySchemes, [{ type: "oauth2", scopes: ["movidesk:read"] }]);
    assert.equal(tool.config.annotations.readOnlyHint, true);
    const result = await tool.handler({ top: 2, skip: 2, order_by_id: true });
    assert.equal(result.structuredContent.results[0].id, "1");
    assert.deepEqual(calls.at(-1), [{ catalog: route, top: 2, skip: 2, order_by_id: true }, "synthetic"]);
  }
});

test("diagnostic pagination and candidate justification path use fixed parameters", async () => {
  const result = await probeCatalog("justifications", "synthetic", async url => {
    assert.equal(url.pathname, "/public/v1/justifications");
    assert.equal(url.searchParams.get("$top"), "2");
    assert.equal(url.searchParams.get("$skip"), "2");
    assert.equal(url.searchParams.get("$orderby"), "id asc");
    return { response: new Response(null), bytes: new TextEncoder().encode("[]") };
  }, { top: 2, skip: 2, order_by_id: true });
  assert.equal(result.outcome, "ok");
  assert.equal(result.coverage, "diagnostic_sample_only");
});

test("catalog errors identify safe failure stages without exposing provider bodies", async () => {
  for (const [stage, status, upstreamHttpStatus, expected] of [
    ["upstream_http", 400, 400, "Movidesk HTTP 400"],
    ["invalid_response", 502, 200, "invalid_response"],
    ["response_too_large", 502, null, "response_too_large"],
    ["connection_failed", 502, null, "connection_failed"],
  ] as const) {
    let handler: any;
    const client = { listCatalog: async () => { throw new MovideskProxyError("synthetic_error", status, "movidesk_proxy", null, { stage, upstreamHttpStatus }); } } as unknown as MovideskReader;
    registerMovideskTools({ registerTool: (name: string, _config: unknown, fn: unknown) => { if (name === "movidesk_list_statuses") handler = fn; } }, client, "synthetic");
    const result = await handler(catalogPageInput.parse({}));
    assert.equal(result.isError, true);
    assert.ok(result.content[0].text.includes(expected));
    assert.equal(JSON.stringify(result).includes("synthetic"), false);
  }
});

test("locally pages an oversized source response without repeating or losing records", () => {
  const raw = [5, 3, 1, 4, 2].map(id => ({ id, name: "Status " + id }));
  const pages = [0, 2, 4].map(skip => {
    const args = catalogPageInput.parse({ top: 2, skip, order_by_id: true });
    const source = catalogSourcePage(raw, args);
    return catalogPage({ results: source.rows, sourceCount: source.total }, args);
  });
  assert.deepEqual(pages.flatMap(p => p.results.map(r => r.id)), ["1", "2", "3", "4", "5"]);
  assert.deepEqual(pages.map(p => p.nextSkip), [2, 4, null]);
  assert.deepEqual(pages.map(p => p.sourceCount), [5, 5, 5]);
  assert.equal(pages[2].mayHaveMore, false);
  assert.throws(() => catalogSourcePage([...raw, raw[0]], catalogPageInput.parse({})));
});
