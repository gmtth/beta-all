import assert from "node:assert/strict";
import { test } from "node:test";
import { withToolExecutionTrace } from "../../../mcp/movidesk/worker/mcp-tool-trace";

test("write results expose the same trace in text and metadata without changing the result schema", () => {
  const original = { content: [{ type: "text", text: "Resultado" }], structuredContent: { outcome: "verified" }, _meta: { existing: true } };
  const traced = withToolExecutionTrace(original, "fixture-trace");
  assert.deepEqual(traced.structuredContent, original.structuredContent);
  assert.deepEqual(traced._meta, { existing: true, "iris/traceId": "fixture-trace" });
  assert.deepEqual(traced.content, [...original.content, { type: "text", text: "Identificador de rastreamento: fixture-trace" }]);
  assert.equal(original.content.length, 1);
});

test("pending confirmation responses are preserved unchanged", () => {
  const pending = { resultType: "input_required", requestState: "signed-fixture" };
  assert.equal(withToolExecutionTrace(pending, "fixture-trace"), pending);
});
