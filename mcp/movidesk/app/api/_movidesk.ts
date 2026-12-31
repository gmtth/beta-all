import { QUERY_UPSTREAM_TIMEOUT_MS } from "../../worker/query-timeout";
import type { MovideskFailureStage } from "../../worker/movidesk-response";
import { formatMovideskQueryFilter } from "./movidesk-odata";
import { authorizeOAuthPrincipal, canonicalResource, json, OAUTH_SCOPE } from "../oauth/_lib";
import { bearerAuthenticateChallenge } from "../../worker/oauth-auth-challenge";

const UPSTREAM_TIMEOUT_MS = 15_000;

export function movideskProxyFailure(stage: MovideskFailureStage, status: number, upstreamHttpStatus: number | null = null, headers?: HeadersInit, code = "movidesk_proxy_failure") {
  return json({ error: code, diagnostic: { stage, upstreamHttpStatus } }, { status, headers });
}

export class MovideskTimeoutError extends Error {
  constructor() {
    super("Movidesk request timed out.");
    this.name = "MovideskTimeoutError";
  }
}

export class MovideskPayloadTooLargeError extends Error {
  constructor() {
    super("Movidesk attachment exceeds the configured response limit.");
    this.name = "MovideskPayloadTooLargeError";
  }
}

export async function fetchMovideskText(input: RequestInfo | URL, init: RequestInit = {}, operationSignal?: AbortSignal, timeoutMs = UPSTREAM_TIMEOUT_MS) {
  const controller = new AbortController();
  let upstreamTimedOut = false;
  const abortWithOperation = () => controller.abort(operationSignal?.reason);
  if (operationSignal?.aborted) abortWithOperation();
  else operationSignal?.addEventListener("abort", abortWithOperation, { once: true });
  const timeout = setTimeout(() => {
    upstreamTimedOut = true;
    controller.abort(new DOMException("Movidesk request timed out.", "TimeoutError"));
  }, timeoutMs);

  try {
    const response = await fetch(input, { ...init, signal: controller.signal });
    const text = await response.text();
    return { response, text };
  } catch (error) {
    if (upstreamTimedOut || operationSignal?.aborted) throw new MovideskTimeoutError();
    throw error;
  } finally {
    clearTimeout(timeout);
    operationSignal?.removeEventListener("abort", abortWithOperation);
  }
}

export async function fetchMovideskBinary(input: RequestInfo | URL, init: RequestInit = {}, maxBytes: number, operationSignal?: AbortSignal, timeoutMs = UPSTREAM_TIMEOUT_MS) {
  const controller = new AbortController();
  let upstreamTimedOut = false;
  const abortWithOperation = () => controller.abort(operationSignal?.reason);
  if (operationSignal?.aborted) abortWithOperation();
  else operationSignal?.addEventListener("abort", abortWithOperation, { once: true });
  const timeout = setTimeout(() => {
    upstreamTimedOut = true;
    controller.abort(new DOMException("Movidesk request timed out.", "TimeoutError"));
  }, timeoutMs);

  try {
    const response = await fetch(input, { ...init, signal: controller.signal });
    if (!response.ok || !response.body) return { response, bytes: null };
    const declaredLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      await response.body.cancel();
      throw new MovideskPayloadTooLargeError();
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new MovideskPayloadTooLargeError();
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return { response, bytes };
  } catch (error) {
    if (error instanceof MovideskPayloadTooLargeError) throw error;
    if (upstreamTimedOut || operationSignal?.aborted) throw new MovideskTimeoutError();
    throw error;
  } finally {
    clearTimeout(timeout);
    operationSignal?.removeEventListener("abort", abortWithOperation);
  }
}

export async function authorizeMovidesk(request: Request) {
  const access = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!access) return { response: json({ error: "unauthorized" }, { status: 401 }) } as const;
  const requestUrl = new URL(request.url);
  const resource = canonicalResource(requestUrl.origin);
  const authorization = await authorizeOAuthPrincipal(access, [OAUTH_SCOPE], resource);
  if (!authorization.authorized) {
    const error = authorization.error === "terms_not_accepted" ? "invalid_token" : authorization.error;
    return { response: json({ error }, {
      status: error === "insufficient_scope" ? 403 : 401,
      headers: { "WWW-Authenticate": bearerAuthenticateChallenge(authorization.error, resource, [OAUTH_SCOPE]) },
    }) } as const;
  }
  const token = process.env.MOVIDESK_TOKEN;
  if (!token) return { response: movideskProxyFailure("configuration", 503) } as const;
  return { access, token } as const;
}

export async function fetchMovidesk(resource: string, request: Request, token: string, filterFields: string[], options: { allowUnfiltered?: boolean } = {}) {
  const incoming = new URL(request.url);
  const target = new URL(`https://api.movidesk.com/public/v1/${resource}`);
  const filters = filterFields
    .map((field) => {
      const value = incoming.searchParams.get(field);
      return value?.trim() ? formatMovideskQueryFilter(resource, field, value) : "";
    })
    .filter(Boolean);
  const rawFilter = incoming.searchParams.get("filter")?.trim() ?? "";
  if (rawFilter.length > 1000 || /[;\r\n]/.test(rawFilter)) return json({ error: "invalid_filter" }, { status: 400 });
  if (rawFilter) filters.push(`(${rawFilter})`);
  if (!filters.length && !options.allowUnfiltered) return json({ error: "search_criteria_required", message: "Informe ao menos um filtro para pesquisar." }, { status: 400 });
  if (filters.length) target.searchParams.set("$filter", filters.join(" and "));
  for (const key of ["select", "expand", "orderby"]) {
    const value = incoming.searchParams.get(key);
    if (value) target.searchParams.set(`$${key}`, value);
  }
  const top = Number(incoming.searchParams.get("top") ?? "25");
  const skip = Number(incoming.searchParams.get("skip") ?? "0");
  if (!Number.isInteger(top) || top < 1 || top > 100 || !Number.isInteger(skip) || skip < 0 || skip > 10000) return json({ error: "invalid_pagination" }, { status: 400 });
  target.searchParams.set("$top", String(top));
  target.searchParams.set("$skip", String(skip));
  target.searchParams.set("token", token);
  try {
    const { response: upstream, text } = await fetchMovideskText(target, { headers: { Accept: "application/json" } }, request.signal, QUERY_UPSTREAM_TIMEOUT_MS);
    if (!upstream.ok) {
      const retry = upstream.headers.get("retry-after");
      const headers = retry && /^\d{1,4}$/.test(retry) && Number(retry) <= 3600 ? { "retry-after": retry } : undefined;
      return movideskProxyFailure("upstream_http", upstream.status, upstream.status, headers);
    }
    let data: unknown;
    try { data = text ? JSON.parse(text) : null; }
    catch { return movideskProxyFailure("invalid_json", 502, upstream.status); }
    return json(data);
  } catch (error) {
    if (error instanceof MovideskTimeoutError) return movideskProxyFailure("timeout", 504);
    return movideskProxyFailure("connection_failed", 502);
  }
}
