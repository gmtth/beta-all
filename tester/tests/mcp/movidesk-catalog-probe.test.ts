import test from "node:test";
import assert from "node:assert/strict";
import { catalogProbeMaxBytes, catalogProbeOrigin, probeCatalog, registerCatalogProbe } from "../../../mcp/movidesk/worker/movidesk-catalog-probe";

const reply = (body: unknown, status = 200) => {
  const response = new Response(null, { status });
  const bytes = new TextEncoder().encode(JSON.stringify(body));
  return Promise.resolve({ response, bytes });
};

test("fixed read-only catalog request and bounded sanitized sample", async () => {
  const result = await probeCatalog("statuses", "secret-token", async (url) => {
    assert.equal(url.origin, "https://api.movidesk.com");
    assert.equal(url.pathname, "/public/v1/statuses");
    assert.equal(url.searchParams.get("token"), "secret-token");
    assert.equal(url.searchParams.get("$top"), "5");
    return reply(Array.from({ length: 8 }, (_, id) => ({ id, name: "secret-token\nExample", password: "hidden", statuses: ["open"] })));
  });
  assert.equal(result.outcome, "ok");
  assert.equal(result.returnedCount, 8);
  assert.equal(result.sample.length, 5);
  assert.deepEqual(result.sample[0], { id: 0, name: "[redacted] Example", statuses: ["open"] });
  assert.equal(result.coverage, "diagnostic_sample_only");
});

test("wrapped and empty responses remain distinguishable", async () => {
  const wrapped = await probeCatalog("categories", "token", () => reply({ data: [{ name: "A" }] }));
  assert.equal(wrapped.shape, "wrapped_array");
  assert.equal(wrapped.returnedCount, 1);
  const empty = await probeCatalog("urgencies", "token", () => reply([]));
  assert.equal(empty.shape, "array");
  assert.equal(empty.returnedCount, 0);
});

test("failures never expose upstream payload or credentials", async () => {
  const denied = await probeCatalog("services", "secret", () => reply({ message: "secret" }, 401));
  assert.equal(denied.httpStatus, 401);
  assert.equal(denied.outcome, "http_error");
  assert.equal(JSON.stringify(denied).includes("secret"), false);
  const invalid = await probeCatalog("services", "secret", async () => ({ response: new Response(null), bytes: new TextEncoder().encode("not json") }));
  assert.equal(invalid.outcome, "invalid_response");
  const large = await probeCatalog("services", "secret", async () => ({ response: new Response(null), bytes: new Uint8Array(catalogProbeMaxBytes + 1) }));
  assert.equal(large.outcome, "response_too_large");
  const unavailable = await probeCatalog("services", "secret", async () => { throw new Error("secret"); });
  assert.equal(unavailable.outcome, "unavailable");
  assert.equal(JSON.stringify(unavailable).includes("secret"), false);
  let called = false;
  await probeCatalog("services", undefined, async () => { called = true; return reply([]); });
  assert.equal(called, false);
});

test("registration is restricted to the exact homolog origin", () => {
  const names: string[] = [];
  const server = { registerTool: (name: string) => { names.push(name); } };
  const fetcher = () => reply([]);
  registerCatalogProbe(server, "https://beta-mcp.thngrns.chatgpt.site", fetcher);
  registerCatalogProbe(server, "https://beta-mcp-homolog.thngrns.chatgpt.site.evil.example", fetcher);
  assert.deepEqual(names, []);
  registerCatalogProbe(server, catalogProbeOrigin, fetcher);
  assert.deepEqual(names, ["movidesk_probe_catalog"]);
});
