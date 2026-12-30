import assert from "node:assert/strict";
import { test } from "node:test";
import { withToolExecutionTrace } from "../../../mcp/movidesk/worker/mcp-tool-trace";
import { mcpAuthorizationError } from "../../../mcp/movidesk/worker/oauth-auth-challenge";

test("OAuth failures retain the challenge and expose the trace without structured content", () => {
  const original = mcpAuthorizationError("insufficient_scope", "https://example.com/mcp/", ["movidesk:write"]);
  const traced = withToolExecutionTrace(original, "fixture-trace");
  assert.deepEqual(traced._meta["mcp/www_authenticate"], original._meta["mcp/www_authenticate"]);
  assert.equal((traced._meta as Record<string, unknown>)["iris/traceId"], "fixture-trace");
  assert.deepEqual(traced.content[0], original.content[0]);
  assert.equal(traced.content[1].text, "Identificador de rastreamento: fixture-trace");
});

test("structured errors retain their payload and pending requests remain unchanged", () => {
  const error = { isError: true, content: [{ type: "text", text: "Falha" }], structuredContent: { error: { code: "fixture" } } };
  assert.deepEqual(withToolExecutionTrace(error, "fixture-trace").structuredContent, error.structuredContent);
  const pending = { resultType: "input_required", content: [], structuredContent: {}, requestState: "signed-fixture" };
  assert.equal(withToolExecutionTrace(pending, "fixture-trace"), pending);
});
