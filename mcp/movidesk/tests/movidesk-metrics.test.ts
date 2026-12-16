import assert from "node:assert/strict";
import { test } from "node:test";
import { registerMovideskTools, type MovideskReader } from "../worker/mcp-tools";
import { summarizeTicketMetricPages, ticketMetricRequest, validateTicketMetricDates, type TicketMetricParams } from "../worker/movidesk-metrics";

const base: TicketMetricParams = { metric: "created", groupBy: "none", fromDate: "2026-11-01", toDate: "2026-11-30", top: 2, currentSkip: 0, historicalSkip: 0 };

function setup(client: Partial<MovideskReader>) {
  const tools = new Map<string, { config: unknown; handler: (args: unknown) => Promise<unknown> }>();
  const server = { registerTool(name: string, config: unknown, handler: (args: unknown) => Promise<unknown>) { tools.set(name, { config, handler }); } };
  registerMovideskTools(server, client as MovideskReader, "synthetic-access-token");
  return tools;
}

test("ticket metric requests use exact UTC calendar bounds, selected fields and independent source offsets", () => {
  const request = ticketMetricRequest({ ...base, metric: "resolved", groupBy: "analyst", currentSkip: 100, historicalSkip: 200 }, true);
  assert.deepEqual(request, {
    filter: "resolvedIn ge 2026-11-01T00:00:00Z and resolvedIn lt 2026-12-01T00:00:00Z",
    orderby: "id desc",
    select: "id,baseStatus,ownerTeam,category,serviceFirstLevel,urgency,createdDate,resolvedIn,closedIn,owner/id,owner/businessName",
    expand: "owner($select=id,businessName)", top: 2, skip: 200, include_past: true,
  });
  assert.equal(ticketMetricRequest({ ...base, metric: "closed", groupBy: "client" }, false).expand, "clients($select=id,businessName)");
  assert.equal(ticketMetricRequest({ ...base, metric: "pending", fromDate: undefined, toDate: undefined }, false).filter, "baseStatus ne 'Resolved' and baseStatus ne 'Closed' and baseStatus ne 'Canceled'");
  assert.equal(ticketMetricRequest({ ...base, currentSkip: 10000 }, false).top, 1);
});

test("metric date validation requires real, ordered UTC calendar dates and rejects period for pending", () => {
  validateTicketMetricDates("created", "2026-02-01", "2026-02-28");
  assert.throws(() => validateTicketMetricDates("created", "2026-02-30", "2026-03-01"), /datas válidas/);
  assert.throws(() => validateTicketMetricDates("resolved", "2026-03-02", "2026-03-01"), /posterior/);
  assert.throws(() => validateTicketMetricDates("closed", "2026-01-01"), /datas válidas/);
  assert.throws(() => validateTicketMetricDates("pending", "2026-01-01"), /não informe datas/);
});

test("metric pages aggregate group dimensions, deduplicate IDs and report independent completion", () => {
  const result = summarizeTicketMetricPages({ ...base, groupBy: "client", top: 2 }, [
    { id: 1, clients: [{ id: "c1", businessName: "Cliente A" }, { id: "c2", businessName: "Cliente B" }] },
    { id: 2, clients: [{ id: "c1", businessName: "Cliente A" }] },
  ], [
    { id: 2, clients: [{ id: "c1", businessName: "Cliente A" }] },
    { id: 3, clients: [{ id: "c3", businessName: "Cliente C", email: "private@example.test" }] },
  ], "2026-12-15T12:00:00.000Z");
  assert.equal(result.current_count, 2);
  assert.equal(result.historical_count, 1);
  assert.equal(result.duplicate_tickets_excluded, 1);
  assert.equal(result.current_truncated, true);
  assert.equal(result.historical_truncated, true);
  assert.equal(result.current_next_skip, 2);
  assert.equal(result.historical_next_skip, 2);
  assert.equal(result.complete, false);
  assert.deepEqual(result.groups, [
    { value: "c1", label: "Cliente A", count: 2 },
    { value: "c2", label: "Cliente B", count: 1 },
    { value: "c3", label: "Cliente C", count: 1 },
  ]);
  assert.match(result.client_dimension_note ?? "", /mais de um cliente/);
  assert.doesNotMatch(JSON.stringify(result), /private@example.test/);

  const complete = summarizeTicketMetricPages({ ...base, top: 2, currentSkip: 2, historicalSkip: 2 }, [], [], "2026-12-15T12:00:00.000Z");
  assert.equal(complete.complete, true);
  assert.match(complete.aggregation_scope, /não formam snapshot transacional/);
  assert.equal(complete.current_next_skip, null);
  assert.equal(complete.historical_next_skip, null);
  const ceiling = summarizeTicketMetricPages({ ...base, currentSkip: 10000, historicalSkip: 10000 }, [{ id: "c" }], [{ id: "h" }]);
  assert.equal(ceiling.current_limit_reached, true);
  assert.equal(ceiling.historical_limit_reached, true);
  assert.equal(ceiling.current_next_skip, null);
  assert.equal(ceiling.complete, false);
});

test("metric pages reject malformed records rather than counting them", () => {
  assert.throws(() => summarizeTicketMetricPages(base, [{ subject: "missing ID" }], []), /invalid collection/i);
  assert.throws(() => summarizeTicketMetricPages(base, { results: "invalid" }, []), /invalid collection/i);
});

test("ticket metrics tool preserves metric, dimensions, pagination, authorization and fail-closed behavior", async () => {
  const calls: Array<Record<string, unknown>> = [];
  const tools = setup({ searchTickets: async (params) => {
    calls.push(params);
    return params.include_past
      ? [{ id: "2", ownerTeam: "Equipe histórica" }]
      : [{ id: "1", ownerTeam: "Equipe atual" }, { id: "3", ownerTeam: "Equipe atual" }];
  } });
  const tool = tools.get("movidesk_get_ticket_metrics")!;
  assert.deepEqual((tool.config as { securitySchemes: unknown }).securitySchemes, [{ type: "oauth2", scopes: ["movidesk:read"] }]);
  const response = await tool.handler({ metric: "created", from_date: "2026-11-01", to_date: "2026-11-30", group_by: "team", top: 2, current_skip: 0, historical_skip: 5 }) as {
    structuredContent: { groups: unknown[]; current_truncated: boolean; historical_truncated: boolean; complete: boolean };
  };
  assert.equal(calls.length, 2);
  assert.equal(calls[0].include_past, false);
  assert.equal(calls[0].skip, 0);
  assert.equal(calls[1].include_past, true);
  assert.equal(calls[1].skip, 5);
  assert.equal(response.structuredContent.current_truncated, true);
  assert.equal(response.structuredContent.historical_truncated, false);
  assert.equal(response.structuredContent.complete, false);
  assert.deepEqual(response.structuredContent.groups, [
    { value: "Equipe atual", label: "Equipe atual", count: 2 },
    { value: "Equipe histórica", label: "Equipe histórica", count: 1 },
  ]);

  const beforeInvalid = calls.length;
  const invalid = await tool.handler({ metric: "created", from_date: "2026-02-30", to_date: "2026-03-01" }) as { isError?: boolean; structuredContent?: { error?: { code?: string } } };
  assert.equal(invalid.isError, true);
  assert.equal(invalid.structuredContent?.error?.code, "INVALID_ARGUMENT");
  assert.equal(calls.length, beforeInvalid, "invalid range is rejected before either upstream endpoint");

  const unavailable = setup({ searchTickets: async (params) => {
    if (params.include_past) throw new Error("HTTP 429 private response");
    return [];
  } });
  const failed = await unavailable.get("movidesk_get_ticket_metrics")!.handler({ metric: "pending" }) as { isError?: boolean; content?: Array<{ text: string }>; structuredContent?: { error?: { code?: string; status?: number; retryable?: boolean } } };
  assert.equal(failed.isError, true);
  assert.equal(failed.structuredContent?.error?.code, "RATE_LIMITED");
  assert.equal(failed.structuredContent?.error?.status, 429);
  assert.equal(failed.structuredContent?.error?.retryable, true);
  assert.doesNotMatch(JSON.stringify(failed), /private response/);
});
