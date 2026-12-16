export type MetricRateLimit = { limit: number | null; remaining: number | null; retryAfterSeconds: number | null };
export type MetricSourceObservation = {
  state: "queried" | "skipped_done" | "not_requested" | "failed_before_upstream" | "unknown";
  requestCount: number;
  httpStatus: number | null;
  proxyStatus: number | null;
  latencyMs: number | null;
  rateLimit: MetricRateLimit | null;
};
export type MetricSourceRead = { data?: unknown; error?: unknown; observation: MetricSourceObservation };

export function emptyMetricObservation(state: MetricSourceObservation["state"]): MetricSourceObservation {
  return { state, requestCount: 0, httpStatus: null, proxyStatus: null, latencyMs: null, rateLimit: null };
}

function boundedInteger(value: string | null, max: number): number | null {
  if (value === null || !/^\d{1,10}$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed <= max ? parsed : null;
}

// Forward only bounded numeric values from the upstream response.
export function metricUpstreamHeaders(upstream: Response, retryAfter: number | null): Headers {
  const headers = new Headers({ "x-iris-metric-requests": "1", "x-iris-metric-status": String(upstream.status) });
  for (const [out, names] of [
    ["x-iris-metric-limit", ["ratelimit-limit", "x-ratelimit-limit", "x-rate-limit-limit"]],
    ["x-iris-metric-remaining", ["ratelimit-remaining", "x-ratelimit-remaining", "x-rate-limit-remaining"]],
  ] as const) {
    const value = names.map((name) => boundedInteger(upstream.headers.get(name), 1_000_000_000)).find((n) => n !== null);
    if (value !== undefined && value !== null) headers.set(out, String(value));
  }
  if (retryAfter !== null && Number.isInteger(retryAfter) && retryAfter >= 0 && retryAfter <= 3600) headers.set("x-iris-metric-retry-after", String(retryAfter));
  return headers;
}

export function applyMetricResponse(observation: MetricSourceObservation, response: Response) {
  const h = response.headers;
  observation.proxyStatus = response.status;
  observation.requestCount = boundedInteger(h.get("x-iris-metric-requests"), 1) ?? 0;
  observation.httpStatus = boundedInteger(h.get("x-iris-metric-status"), 599);
  observation.state = observation.requestCount ? "queried" : "failed_before_upstream";
  const limit = boundedInteger(h.get("x-iris-metric-limit"), 1_000_000_000);
  const remaining = boundedInteger(h.get("x-iris-metric-remaining"), 1_000_000_000);
  const retryAfterSeconds = boundedInteger(h.get("x-iris-metric-retry-after"), 3600);
  observation.rateLimit = limit === null && remaining === null && retryAfterSeconds === null
    ? null : { limit, remaining, retryAfterSeconds };
}
