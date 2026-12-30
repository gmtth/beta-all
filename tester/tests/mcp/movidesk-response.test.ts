import assert from "node:assert/strict";
import { test } from "node:test";
import { InvalidMovideskResponseError, mcpTicketError, MovideskProxyError, parseMovideskProxyBody, readMovideskDiagnostic } from "../../../mcp/movidesk/worker/movidesk-response";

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

test("shared diagnostics preserve safe stages and distinguish proxy from upstream status", () => {
  assert.equal(readMovideskDiagnostic({ stage: "secret", upstreamHttpStatus: 500 }), undefined);
  assert.deepEqual(readMovideskDiagnostic({ stage: "upstream_http", upstreamHttpStatus: 429, token: "secret" }), { stage: "upstream_http", upstreamHttpStatus: 429 });
  assert.deepEqual(readMovideskDiagnostic({ stage: "invalid_json", upstreamHttpStatus: "200" }), { stage: "invalid_json", upstreamHttpStatus: null });
  for (const [stage, expected, retryable] of [
    ["upstream_http", "UPSTREAM_UNAVAILABLE", true],
    ["connection_failed", "UPSTREAM_UNAVAILABLE", true],
    ["timeout", "TIMEOUT", true],
    ["invalid_json", "INTERNAL_ERROR", false],
    ["invalid_response", "INTERNAL_ERROR", false],
    ["configuration", "INTERNAL_ERROR", false],
    ["response_too_large", "RESOURCE_EXHAUSTED", false],
  ] as const) {
    const upstreamHttpStatus = stage === "upstream_http" ? 503 : null;
    const failure = mcpTicketError(new MovideskProxyError("safe", 502, "movidesk_proxy", null, { stage, upstreamHttpStatus }));
    assert.equal(failure.code, expected);
    assert.equal(failure.retryable, retryable);
    assert.deepEqual(failure.details, { stage, upstreamHttpStatus, proxyHttpStatus: 502 });
  }
});
