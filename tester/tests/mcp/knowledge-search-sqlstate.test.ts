import { test } from "node:test";
import assert from "node:assert/strict";
import { readKnowledgeSearchSqlState } from "../../../mcp/movidesk/worker/knowledge-search-sqlstate";

test("only allowlisted SQLSTATE codes escape the response", async () => {
  for (const code of ["57014", "53300", "53400", "53100", "55P03", "XX000", "42883", "42P01", "22P02"]) {
    assert.equal(await readKnowledgeSearchSqlState(Response.json({ code, message: "secret", details: "private" })), code);
  }
  for (const body of [{ code: "SECRET" }, { code: "57014 secret" }, { code: 57014 }, ["57014"], null, { message: "57014" }]) {
    assert.equal(await readKnowledgeSearchSqlState(Response.json(body)), null);
  }
});

test("rejects invalid, oversized and malformed streams", async () => {
  assert.equal(await readKnowledgeSearchSqlState(new Response("not json")), null);
  assert.equal(await readKnowledgeSearchSqlState(new Response(new Uint8Array([0xff]))), null);
  assert.equal(await readKnowledgeSearchSqlState(new Response(JSON.stringify({ code: "57014", message: "x".repeat(2048) }))), null);
  assert.equal(await readKnowledgeSearchSqlState(new Response('{"code":"57014"}', { headers: { "content-length": "2049" } })), null);
  assert.equal(await readKnowledgeSearchSqlState(new Response(new ReadableStream({ start(c) { c.error(new Error("private")); } }))), null);
  assert.equal(await readKnowledgeSearchSqlState(new Response(null)), null);
});

test("bounds stalled reads and cancels the stream", async () => {
  let cancelled = false;
  const stream = new ReadableStream({ cancel() { cancelled = true; } });
  assert.equal(await readKnowledgeSearchSqlState(new Response(stream)), null);
  assert.equal(cancelled, true);
});

test("accepts bounded JSON split across chunks", async () => {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({ start(c) {
    c.enqueue(encoder.encode('{"code":'));
    c.enqueue(encoder.encode('"57014","message":"private"}'));
    c.close();
  } });
  assert.equal(await readKnowledgeSearchSqlState(new Response(stream)), "57014");
});


test("rejects locked response bodies safely", async () => {
  const response = new Response('{"code":"57014"}');
  const reader = response.body!.getReader();
  try {
    assert.equal(await readKnowledgeSearchSqlState(response), null);
  } finally {
    reader.releaseLock();
  }
});

test("bounds repeated empty chunks", async () => {
  let count = 0;
  let cancelled = false;
  const stream = new ReadableStream({
    pull(controller) {
      if (++count > 10000) controller.close();
      else controller.enqueue(new Uint8Array(0));
    },
    cancel() { cancelled = true; },
  });
  assert.equal(await readKnowledgeSearchSqlState(new Response(stream)), null);
  assert.equal(cancelled, true);
  assert.ok(count < 10000);
});
