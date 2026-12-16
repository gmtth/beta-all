import { InvalidMovideskResponseError, readMovideskCollection } from "./movidesk-response";

export type TicketMetric = "created" | "resolved" | "closed" | "pending";
export type TicketMetricDimension = "none" | "analyst" | "team" | "client" | "category" | "service" | "urgency";
export type TicketMetricParams = {
  metric: TicketMetric;
  groupBy: TicketMetricDimension;
  fromDate?: string;
  toDate?: string;
  top: number;
  currentSkip: number;
  historicalSkip: number;
};

const metricDateField: Record<Exclude<TicketMetric, "pending">, string> = {
  created: "createdDate",
  resolved: "resolvedIn",
  closed: "closedIn",
};
export const MAX_METRIC_SKIP = 10_000;

export function metricPageSize(top: number, skip: number) {
  return Math.min(top, Math.max(1, MAX_METRIC_SKIP - skip));
}

export function validateTicketMetricDates(metric: TicketMetric, fromDate?: string, toDate?: string) {
  if (metric === "pending") {
    if (fromDate || toDate) throw new Error("A métrica pending é uma carteira atual; não informe datas.");
    return;
  }
  if (!isIsoCalendarDate(fromDate) || !isIsoCalendarDate(toDate)) throw new Error("Informe from_date e to_date como datas válidas YYYY-MM-DD para esta métrica.");
  if (fromDate > toDate) throw new Error("to_date deve ser igual ou posterior a from_date.");
}

function isIsoCalendarDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && Number(value.slice(0, 4)) < 9999;
}

function nextUtcDay(date: string) {
  return new Date(Date.parse(`${date}T00:00:00.000Z`) + 86_400_000).toISOString().slice(0, 10);
}

export function ticketMetricRequest(params: TicketMetricParams, includePast: boolean) {
  const skip = includePast ? params.historicalSkip : params.currentSkip;
  const field = params.metric === "pending" ? undefined : metricDateField[params.metric];
  const filter = params.metric === "pending"
    ? "baseStatus ne 'Resolved' and baseStatus ne 'Closed' and baseStatus ne 'Canceled'"
    : `${field} ge ${params.fromDate}T00:00:00Z and ${field} lt ${nextUtcDay(params.toDate!) }T00:00:00Z`;
  const select = ["id", "baseStatus", "ownerTeam", "category", "serviceFirstLevel", "urgency", "createdDate", "resolvedIn", "closedIn"];
  let expand: string | undefined;
  if (params.groupBy === "analyst") {
    select.push("owner");
    expand = "owner($select=id,businessName)";
  } else if (params.groupBy === "client") {
    select.push("clients");
    expand = "clients($select=id,businessName)";
  }
  return {
    filter,
    orderby: "id desc",
    select: select.join(","),
    expand,
    top: metricPageSize(params.top, skip),
    skip,
    include_past: includePast,
  };
}

type Group = { value: string; label: string; count: number };
function dimensionValues(ticket: Record<string, unknown>, dimension: TicketMetricDimension): Array<{ value: string; label: string }> {
  if (dimension === "none") return [{ value: "all", label: "Todos" }];
  if (dimension === "analyst") {
    const owner = ticket.owner && typeof ticket.owner === "object" && !Array.isArray(ticket.owner) ? ticket.owner as Record<string, unknown> : {};
    const id = typeof owner.id === "string" || typeof owner.id === "number" ? String(owner.id) : "unassigned";
    return [{ value: id, label: typeof owner.businessName === "string" && owner.businessName.trim() ? owner.businessName.trim() : id === "unassigned" ? "Sem responsável" : id }];
  }
  if (dimension === "client") {
    const clients = Array.isArray(ticket.clients) ? ticket.clients : [];
    const values = clients.flatMap((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
      const client = entry as Record<string, unknown>;
      const id = typeof client.id === "string" || typeof client.id === "number" ? String(client.id) : "";
      if (!id) return [];
      return [{ value: id, label: typeof client.businessName === "string" && client.businessName.trim() ? client.businessName.trim() : id }];
    });
    const unique = [...new Map(values.map((value) => [value.value, value])).values()];
    return unique.length ? unique : [{ value: "unassigned", label: "Sem cliente" }];
  }
  const field: Record<Exclude<TicketMetricDimension, "none" | "analyst" | "client">, string> = {
    team: "ownerTeam", category: "category", service: "serviceFirstLevel", urgency: "urgency",
  };
  const raw = ticket[field[dimension as keyof typeof field]];
  const text = typeof raw === "string" ? raw.trim() : "";
  return [{ value: text || "unassigned", label: text || ({ team: "Sem equipe", category: "Sem categoria", service: "Sem serviço", urgency: "Sem urgência" } as const)[dimension as "team" | "category" | "service" | "urgency"] }];
}

function readMetricRows(value: unknown) {
  const rows = readMovideskCollection(value, false);
  const seen = new Set<string>();
  const unique: Record<string, unknown>[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new InvalidMovideskResponseError();
    const ticket = row as Record<string, unknown>;
    if (typeof ticket.id !== "string" && typeof ticket.id !== "number") throw new InvalidMovideskResponseError();
    const id = String(ticket.id);
    if (seen.has(id)) continue;
    seen.add(id);
    unique.push(ticket);
  }
  return { rows: unique, duplicateCount: rows.length - unique.length, totalCount: rows.length };
}

export function summarizeTicketMetricPages(params: TicketMetricParams, currentValue: unknown, historicalValue: unknown, asOf = new Date().toISOString()) {
  const currentPage = readMetricRows(currentValue);
  const historicalPage = readMetricRows(historicalValue);
  const currentIds = new Set(currentPage.rows.map((ticket) => String(ticket.id)));
  const historicalRows = historicalPage.rows.filter((ticket) => !currentIds.has(String(ticket.id)));
  const duplicateCount = currentPage.duplicateCount + historicalPage.duplicateCount + historicalPage.rows.length - historicalRows.length;
  const allRows = [...currentPage.rows, ...historicalRows];
  const counts = new Map<string, Group>();
  for (const ticket of allRows) {
    for (const group of dimensionValues(ticket, params.groupBy)) {
      const existing = counts.get(group.value);
      counts.set(group.value, { ...group, count: (existing?.count ?? 0) + 1 });
    }
  }
  const groups = [...counts.values()].sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, "pt-BR"));
  const currentPageSize = metricPageSize(params.top, params.currentSkip);
  const historicalPageSize = metricPageSize(params.top, params.historicalSkip);
  const currentTruncated = currentPage.totalCount >= currentPageSize;
  const historicalTruncated = historicalPage.totalCount >= historicalPageSize;
  const currentSkip = params.currentSkip + currentPage.totalCount;
  const historicalSkip = params.historicalSkip + historicalPage.totalCount;
  const currentLimitReached = currentTruncated && currentSkip > MAX_METRIC_SKIP;
  const historicalLimitReached = historicalTruncated && historicalSkip > MAX_METRIC_SKIP;
  return {
    metric: params.metric,
    group_by: params.groupBy,
    definition: params.metric === "created" ? "Tickets cujo createdDate está no intervalo; status é o estado atual." : params.metric === "resolved" ? "Tickets cujo resolvedIn está no intervalo; a data representa a última indicação de resolução, não o histórico completo de transições." : params.metric === "closed" ? "Tickets cujo closedIn está no intervalo." : "Tickets em estados base não terminais no momento da consulta, sem filtro de data.",
    dimension_basis: "As dimensões refletem os valores atuais retornados pelo ticket, não necessariamente os valores que estavam vigentes na data do evento.",
    period: params.metric === "pending" ? null : { from_date: params.fromDate, to_date: params.toDate, time_zone: "UTC", calendar_days_inclusive: true },
    as_of: params.metric === "pending" ? asOf : null,
    current_count: currentPage.rows.length,
    historical_count: historicalRows.length,
    duplicate_tickets_excluded: duplicateCount,
    groups,
    groups_truncated: false,
    current_truncated: currentTruncated,
    historical_truncated: historicalTruncated,
    current_next_skip: currentTruncated && !currentLimitReached ? currentSkip : null,
    historical_next_skip: historicalTruncated && !historicalLimitReached ? historicalSkip : null,
    current_limit_reached: currentLimitReached,
    historical_limit_reached: historicalLimitReached,
    complete: !currentTruncated && !historicalTruncated,
    aggregation_scope: "somente os tickets únicos retornados nas páginas current e historical desta chamada; as fontes independentes não formam snapshot transacional e páginas obtidas em chamadas distintas podem mudar durante a paginação; quando complete=false, estes valores não são totais do universo consultado",
    client_dimension_note: params.groupBy === "client" ? "Um ticket associado a mais de um cliente conta uma vez em cada grupo de cliente; a soma pode exceder a quantidade de tickets." : null,
  };
}

// Both upstream collections are ordered by descending numeric ticket ID. Consume
// only the shared frontier so an ID cannot be counted on two different pages.
export function mergeTicketMetricPages(
  params: TicketMetricParams, currentValue: unknown, historicalValue: unknown,
  done: { current: boolean; historical: boolean }, asOf = new Date().toISOString(),
) {
  function orderedRows(value: unknown) {
    const rows = readMovideskCollection(value, false);
    let previous: bigint | undefined;
    return rows.map((row) => {
      if (!row || typeof row !== "object" || Array.isArray(row)) throw new InvalidMovideskResponseError();
      const ticket = row as Record<string, unknown>;
      if ((typeof ticket.id !== "string" && typeof ticket.id !== "number") || !/^\d+$/.test(String(ticket.id))) throw new InvalidMovideskResponseError();
      const id = BigInt(String(ticket.id));
      if (previous !== undefined && id >= previous) throw new InvalidMovideskResponseError();
      previous = id;
      return { ticket, id };
    });
  }
  const current = done.current ? [] : orderedRows(currentValue);
  const historical = done.historical ? [] : orderedRows(historicalValue);
  const currentSize = metricPageSize(params.top, params.currentSkip);
  const historicalSize = metricPageSize(params.top, params.historicalSkip);
  if (current.length > currentSize || historical.length > historicalSize) throw new InvalidMovideskResponseError();
  const boundaries = [
    ...(!done.current && current.length === currentSize ? [current[current.length - 1].id] : []),
    ...(!done.historical && historical.length === historicalSize ? [historical[historical.length - 1].id] : []),
  ];
  const frontier = boundaries.length ? boundaries.reduce((a, b) => a > b ? a : b) : undefined;
  const consumed = (rows: typeof current) => frontier === undefined ? rows : rows.filter((row) => row.id >= frontier);
  const currentRows = consumed(current);
  const historicalRows = consumed(historical);
  const currentTruncated = !done.current && (currentRows.length < current.length || current.length === currentSize);
  const historicalTruncated = !done.historical && (historicalRows.length < historical.length || historical.length === historicalSize);
  const currentNext = params.currentSkip + currentRows.length;
  const historicalNext = params.historicalSkip + historicalRows.length;
  const currentLimit = currentTruncated && currentNext > MAX_METRIC_SKIP;
  const historicalLimit = historicalTruncated && historicalNext > MAX_METRIC_SKIP;
  const result = summarizeTicketMetricPages(params, currentRows.map((row) => row.ticket), historicalRows.map((row) => row.ticket), asOf);
  const complete = !currentTruncated && !historicalTruncated;
  return {
    ...result,
    current_truncated: currentTruncated,
    historical_truncated: historicalTruncated,
    current_limit_reached: currentLimit,
    historical_limit_reached: historicalLimit,
    current_next_skip: currentTruncated && !currentLimit ? currentNext : null,
    historical_next_skip: historicalTruncated && !historicalLimit ? historicalNext : null,
    complete,
    next: complete || currentLimit || historicalLimit ? null : {
      current_skip: currentNext, historical_skip: historicalNext,
      current_done: !currentTruncated, historical_done: !historicalTruncated,
    },
    aggregation_scope: "Somente esta página combinada por ID descendente; continue com next inteiro. Fontes e chamadas não formam snapshot transacional e podem mudar durante a paginação. Quando complete=false, os grupos são parciais.",
  };
}
