import { QUERY_UPSTREAM_TIMEOUT_MS } from "../../../worker/query-timeout";
import { authorizeMovidesk, fetchMovideskBinary, movideskProxyFailure, MovideskPayloadTooLargeError, MovideskTimeoutError } from "../_movidesk";
import { json } from "../../oauth/_lib";
import { catalogPage, catalogRoutes, catalogSourcePage } from "../../../worker/movidesk-catalogs";

export async function GET(request: Request) {
  const auth = await authorizeMovidesk(request);
  if ("response" in auth) return auth.response;
  const params = new URL(request.url).searchParams;
  const route = params.get("catalog");
  const top = Number(params.get("top") ?? "25");
  const skip = Number(params.get("skip") ?? "0");
  const order = params.get("order_by_id") ?? "false";
  if (!catalogRoutes.includes(route as typeof catalogRoutes[number]) || !Number.isInteger(top) || top < 1 || top > 50
    || !Number.isInteger(skip) || skip < 0 || skip > 10000 || !["true", "false"].includes(order)) {
    return json({ error: "invalid_catalog_parameters" }, { status: 400 });
  }
  const target = new URL("https://api.movidesk.com/public/v1/" + route);
  target.searchParams.set("token", auth.token);
  // Catalog routes may ignore OData pagination. Page the bounded source collection locally.
  try {
    const { response, bytes } = await fetchMovideskBinary(target, { headers: { Accept: "application/json" } }, 128 * 1024, request.signal, QUERY_UPSTREAM_TIMEOUT_MS);
    if (!response.ok) {
      const retry = response.headers.get("retry-after");
      const headers = retry && /^\d{1,4}$/.test(retry) ? { "retry-after": retry } : undefined;
      return movideskProxyFailure("upstream_http", response.status, response.status, headers, "upstream_catalog_error");
    }
    if (!bytes) return movideskProxyFailure("invalid_response", 502, response.status);
    let data: unknown;
    try { data = JSON.parse(new TextDecoder().decode(bytes)); }
    catch { return movideskProxyFailure("invalid_json", 502, response.status); }
    try {
      const args = { top, skip, order_by_id: order === "true" };
      const source = catalogSourcePage(data, args);
      const page = catalogPage(source.rows, args);
      const redact = (value: unknown): unknown => {
        if (typeof value === "string") return value.replaceAll(auth.token, "[redacted]").replace(/[\u0000-\u001f]/g, " ").slice(0, 160);
        if (Array.isArray(value)) return value.map(redact);
        if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redact(item)]));
        return value;
      };
      return json({ results: page.results.map(({ id, name, attributes }) => redact({ id, name, ...attributes })), sourceCount: source.total });
    } catch { return movideskProxyFailure("invalid_response", 502, response.status); }
  } catch (error) {
    if (error instanceof MovideskPayloadTooLargeError) return movideskProxyFailure("response_too_large", 502);
    if (error instanceof MovideskTimeoutError) return movideskProxyFailure("timeout", 504);
    return movideskProxyFailure("connection_failed", 502);
  }
}
