import { canonicalResource, getAuthorizedOAuthPrincipal, json, OAUTH_SCOPE } from "../../oauth/_lib";
import { fetchMovideskText, MovideskTimeoutError } from "../_movidesk";
import { metricUpstreamHeaders } from "../../../worker/movidesk-metric-observation";

export async function GET(request: Request) {
  const access = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!access) return json({ error: "unauthorized" }, { status: 401 });
  const requestUrl = new URL(request.url);
  const principal = await getAuthorizedOAuthPrincipal(access, [OAUTH_SCOPE], canonicalResource(requestUrl.origin));
  if (!principal) return json({ error: "invalid_token" }, { status: 401 });
  const token = process.env.MOVIDESK_TOKEN;
  if (!token) return json({ error: "Proxy não configurado." }, { status: 503 });
  const incoming = new URL(request.url);
  const id = incoming.searchParams.get("id")?.trim() ?? "";
  const protocol = incoming.searchParams.get("protocol")?.trim() ?? "";
  if (id && !/^\d{1,30}$/.test(id)) return json({ error: "invalid_ticket_id" }, { status: 400 });
  if (protocol && !/^[A-Za-z0-9_-]{1,30}$/.test(protocol)) return json({ error: "invalid_ticket_protocol" }, { status: 400 });
  if (id && protocol) return json({ error: "multiple_ticket_identifiers" }, { status: 400 });
  const top = Number(incoming.searchParams.get("top") ?? "25");
  const skip = Number(incoming.searchParams.get("skip") ?? "0");
  if (!Number.isInteger(top) || top < 1 || top > 100 || !Number.isInteger(skip) || skip < 0 || skip > 10000) return json({ error: "invalid_pagination" }, { status: 400 });
  const allowedDateFields = new Set(["createdDate", "lastUpdate", "resolvedIn", "closedIn"]);
  const dateField = incoming.searchParams.get("date_field") ?? "createdDate";
  if (!allowedDateFields.has(dateField)) return json({ error: "invalid_date_field" }, { status: 400 });
  const from = normalizeDate(incoming.searchParams.get("from_date"), false);
  const to = normalizeDate(incoming.searchParams.get("to_date"), true);
  if ((incoming.searchParams.get("from_date") && !from) || (incoming.searchParams.get("to_date") && !to)) return json({ error: "invalid_date" }, { status: 400 });
  const rawFilter = incoming.searchParams.get("filter")?.trim() ?? "";
  if (rawFilter.length > 1000 || /[;\r\n]/.test(rawFilter)) return json({ error: "invalid_filter" }, { status: 400 });
  const filters = [
    from ? `${dateField} ge ${from}` : "",
    to ? `${dateField} le ${to}` : "",
    keywordFilter(incoming.searchParams.get("keyword")),
    textFilter("owner/id", incoming.searchParams.get("responsible_id")),
    textFilter("owner/email", incoming.searchParams.get("responsible_email")),
    textFilter("ownerTeam", incoming.searchParams.get("owner_team")),
    textFilter("status", incoming.searchParams.get("status")),
    textFilter("baseStatus", incoming.searchParams.get("base_status")),
    textFilter("urgency", incoming.searchParams.get("urgency")),
    textFilter("category", incoming.searchParams.get("category")),
    textFilter("serviceFirstLevel", incoming.searchParams.get("service")),
    incoming.searchParams.get("client_id")?.trim() ? `clients/any(c: c/id eq '${escapeOData(incoming.searchParams.get("client_id")!.trim())}')` : "",
    rawFilter ? `(${rawFilter})` : "",
  ].filter(Boolean);
  const individual = Boolean(id || protocol);
  if (!individual && !filters.length) return json({ error: "search_criteria_required", message: "Informe ao menos um filtro para pesquisar tickets." }, { status: 400 });
  const target = new URL(`https://api.movidesk.com/public/v1/${incoming.searchParams.get("include_past") === "true" ? "tickets/past" : "tickets"}`);
  // Individual ticket lookups use the API's direct id/protocol parameters.
  // OData $filter is only for collection searches.
  if (id) target.searchParams.set("id", id);
  else if (protocol) target.searchParams.set("protocol", protocol);
  else target.searchParams.set("$filter", filters.join(" and "));
  if (!individual) {
    const select = incoming.searchParams.get("select")?.trim() || "id,protocol,type,subject,category,urgency,status,baseStatus,createdDate,lastUpdate,ownerTeam";
    target.searchParams.set("$select", select);
  }
  for (const key of ["expand", "orderby"]) { const value = incoming.searchParams.get(key); if (value) target.searchParams.set(`$${key}`, value); }
  if (!individual) { target.searchParams.set("$top", String(top)); target.searchParams.set("$skip", String(skip)); }
  target.searchParams.set("token", token);
  const metricDiagnostics = incoming.searchParams.get("metric_diagnostics") === "true";
  try {
    const { response: upstream, text } = await fetchMovideskText(target, { headers: { Accept: "application/json" } }, request.signal);
    let data: unknown;
    try { data = text ? JSON.parse(text) : null; } catch { data = { error: "Movidesk returned a non-JSON response." }; }
    const retryAfter = upstream.status === 429 ? safeRetryAfter(upstream.headers.get("retry-after")) : null;
    const headers = metricDiagnostics ? metricUpstreamHeaders(upstream, safeRetryAfter(upstream.headers.get("retry-after"))) : new Headers();
    // Keep an upstream credential failure distinct from this proxy's OAuth
    // invalid_token response; the MCP client must not start the wrong reauth flow.
    if (upstream.status === 401) return json({ error: "movidesk_unauthenticated" }, { status: 401, headers });
    if (upstream.status === 404 || (individual && upstream.ok && Array.isArray(data) && data.length === 0) || (individual && upstream.ok && data === null)) return json({ error: "ticket_not_found" }, { status: 404, headers });
    if (upstream.status === 429) return json({ error: "movidesk_rate_limited" }, { status: 429, headers: (() => { if (retryAfter !== null) headers.set("retry-after", String(retryAfter)); return headers; })() });
    return json(data, { status: upstream.status, headers: (() => { if (retryAfter !== null) headers.set("retry-after", String(retryAfter)); return headers; })() });
  } catch (error) {
    if (error instanceof MovideskTimeoutError) return json({ error: "Movidesk indisponível." }, { status: 504, ...(metricDiagnostics ? { headers: { "x-iris-metric-requests": "1" } } : {}) });
    return json({ error: "Movidesk indisponível." }, { status: 502, ...(metricDiagnostics ? { headers: { "x-iris-metric-requests": "1" } } : {}) });
  }
}

function escapeOData(value: string) { return value.replace(/'/g, "''"); }
function safeRetryAfter(value: string | null) {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isInteger(seconds) && seconds >= 0 && seconds <= 3600) return seconds;
  const date = Date.parse(value);
  if (Number.isNaN(date)) return null;
  const remaining = Math.ceil((date - Date.now()) / 1000);
  return remaining >= 0 && remaining <= 3600 ? remaining : null;
}
function textFilter(field: string, value: string | null) { const text = value?.trim(); return text ? `${field} eq '${escapeOData(text)}'` : ""; }
function keywordFilter(value: string | null) { const text = value?.trim(); return text ? `(contains(subject, '${escapeOData(text)}') or contains(category, '${escapeOData(text)}'))` : ""; }
function utcODataLiteral(date: string, endOfDay: boolean) { return `${date}T${endOfDay ? "23:59:59" : "00:00:00"}Z`; }
function normalizeDate(value: string | null, endOfDay: boolean) {
  if (!value) return "";
  const text = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return utcODataLiteral(text, endOfDay);
  const brazilian = /^(\d{2})\/(\d{2})(?:\/(\d{4}))?$/.exec(text);
  if (brazilian) {
    const year = brazilian[3] ?? String(new Date().getUTCFullYear());
    const month = Number(brazilian[2]);
    const day = Number(brazilian[1]);
    const candidate = new Date(Date.UTC(Number(year), month - 1, day));
    if (candidate.getUTCFullYear() !== Number(year) || candidate.getUTCMonth() !== month - 1 || candidate.getUTCDate() !== day) return "";
    return utcODataLiteral(`${year}-${brazilian[2]}-${brazilian[1]}`, endOfDay);
  }
  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? "" : utcODataLiteral(new Date(parsed).toISOString().slice(0, 10), endOfDay);
}
