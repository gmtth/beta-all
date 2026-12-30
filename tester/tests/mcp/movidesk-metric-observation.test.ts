import assert from "node:assert/strict";
import { test } from "node:test";
import { applyMetricResponse, emptyMetricObservation, metricUpstreamHeaders } from "../../../mcp/movidesk/worker/movidesk-metric-observation";

test("metric observations expose only bounded numeric upstream headers", () => {
  const upstream = new Response(null, { status: 429, headers: {
    "x-ratelimit-limit": "100", "x-ratelimit-remaining": "0",
    "authorization": "secret", "x-private": "private",
  } });
  const headers = metricUpstreamHeaders(upstream, 45);
  assert.deepEqual([...headers.keys()].sort(), [
    "x-iris-metric-limit", "x-iris-metric-remaining", "x-iris-metric-requests",
    "x-iris-metric-retry-after", "x-iris-metric-status",
  ].sort());
  const observation = emptyMetricObservation("unknown");
  applyMetricResponse(observation, new Response(null, { status: 429, headers }));
  assert.deepEqual(observation, { state: "queried", requestCount: 1, httpStatus: 429, proxyStatus: 429,
    latencyMs: null, rateLimit: { limit: 100, remaining: 0, retryAfterSeconds: 45 } });
});

test("missing and malformed rate limits remain unknown", () => {
  const headers = metricUpstreamHeaders(new Response(null, { headers: {
    "x-ratelimit-limit": "-1", "x-ratelimit-remaining": "9999999999",
  } }), -1);
  const observation = emptyMetricObservation("unknown");
  applyMetricResponse(observation, new Response(null, { headers }));
  assert.equal(observation.rateLimit, null);
  const beforeUpstream = emptyMetricObservation("unknown");
  applyMetricResponse(beforeUpstream, new Response(null, { status: 401 }));
  assert.equal(beforeUpstream.state, "failed_before_upstream");
  assert.equal(beforeUpstream.requestCount, 0);
  assert.equal(beforeUpstream.httpStatus, null);
});
