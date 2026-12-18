import assert from "node:assert/strict";
import { test } from "node:test";
import { InvalidMovideskResponseError, mcpTicketError, MovideskProxyError, parseMovideskProxyBody } from "../worker/movidesk-response";

test("non-JSON proxy errors retain HTTP classification without exposing the body", () => {
  assert.deepEqual(parseMovideskProxyBody("[]", true), []);
  assert.throws(() => parseMovideskProxyBody("<html>private</html>", true), InvalidMovideskResponseError);
  assert.equal(parseMovideskProxyBody("<html>private</html>", false), null);
  for (const [status, code, retryable] of [
    [400, "INVALID_ARGUMENT", false],
    [429, "RATE_LIMITED", true],
    [520, "UPSTREAM_UNAVAILABLE", true],
  ] as const) {
    const error = mcpTicketError(new MovideskProxyError("UPSTREAM_HTTP_ERROR", status, "movidesk_api", status === 429 ? 45 : null));
    assert.equal(error.code, code);
    assert.equal(error.status, status);
    assert.equal(error.retryable, retryable);
    assert.equal(error.retryAfterSeconds, status === 429 ? 45 : null);
    assert.match(error.traceId, /^[0-9a-f-]{36}$/i);
  }
});
