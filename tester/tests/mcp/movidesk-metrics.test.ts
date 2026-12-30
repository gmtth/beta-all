import assert from "node:assert/strict";
import { test } from "node:test";
import { registerMovideskTools, type MovideskReader } from "../../../mcp/movidesk/worker/mcp-tools";
import { mergeTicketMetricPages, summarizeTicketMetricPages, ticketMetricRequest, validateTicketMetricDates, type TicketMetricParams } from "../../../mcp/movidesk/worker/movidesk-metrics";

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
    select: "id,baseStatus,ownerTeam,category,serviceFirstLevel,urgency,createdDate,resolvedIn,closedIn,owner",
    expand: "owner($select=id,businessName)", top: 2, skip: 200, include_past: true,
  });
  assert.equal(ticketMetricRequest({ ...base, metric: "closed", groupBy: "client" }, false).expand, "clients($select=id,businessName)");
  assert.match(ticketMetricRequest({ ...base, groupBy: "client" }, false).select, /,clients$/);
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
      : [{ id: "3", ownerTeam: "Equipe atual" }, { id: "1", ownerTeam: "Equipe atual" }];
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

test("metric continuation merges ordered sources without repeating finished pages or counting cross-page overlaps", async () => {
  const calls: Array<{ past: boolean; skip: number }> = [];
  const current = [100, 90, 80, 60, 40];
  const historical = [95, 90, 85, 80, 70];
  const tools = setup({ searchTickets: async (params) => {
    const past = Boolean(params.include_past);
    const skip = Number(params.skip);
    calls.push({ past, skip });
    return (past ? historical : current).slice(skip, skip + Number(params.top)).map((id) => ({ id, ownerTeam: "Equipe" }));
  } });
  const handler = tools.get("movidesk_get_ticket_metrics")!.handler;
  let args: Record<string, unknown> = { metric: "created", from_date: "2026-11-01", to_date: "2026-11-30", group_by: "team", top: 2, current_skip: 0, historical_skip: 0 };
  let count = 0;
  let pages = 0;
  while (true) {
    const response = await handler(args) as { isError?: boolean; structuredContent: { groups: Array<{ count: number }>; next: null | Record<string, unknown>; complete: boolean } };
    assert.notEqual(response.isError, true);
    const page = response.structuredContent;
    count += page.groups.reduce((sum, group) => sum + group.count, 0);
    assert.ok(++pages < 12, "pagination must make progress");
    if (!page.next) { assert.equal(page.complete, true); break; }
    const next = page.next;
    const before = calls.length;
    args = { ...args, ...next };
    const following = await handler(args) as typeof response;
    assert.ok(calls.slice(before).every((call) => !(call.past ? next.historical_done : next.current_done)));
    assert.notEqual(following.isError, true);
    count += following.structuredContent.groups.reduce((sum, group) => sum + group.count, 0);
    assert.ok(++pages < 12);
    if (!following.structuredContent.next) { assert.equal(following.structuredContent.complete, true); break; }
    args = { ...args, ...following.structuredContent.next };
  }
  assert.equal(count, 8, "union of both ID sets");
});

test("metrics reject upstream results that violate the requested ID order", async () => {
  const tools = setup({ searchTickets: async (params) => params.include_past ? [] : [{ id: 1 }, { id: 2 }] });
  const result = await tools.get("movidesk_get_ticket_metrics")!.handler({ metric: "pending", group_by: "none", top: 2, current_skip: 0, historical_skip: 0 }) as { isError?: boolean };
  assert.equal(result.isError, true);
});

test("combined metric pages match the union for varied source sizes and overlaps", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const ids = Array.from({ length: 24 }, (_, i) => 24 - i);
    const current = ids.filter((id) => (id * 7 + seed) % 5 < 3);
    const historical = ids.filter((id) => (id * 11 + seed) % 7 < 4);
    const expected = new Set([...current, ...historical]).size;
    for (let top = 1; top <= 5; top++) {
      let state = { current_skip: 0, historical_skip: 0, current_done: false, historical_done: false };
      let count = 0;
      for (let page = 0; ; page++) {
        assert.ok(page < 50, "continuation must terminate");
        const rows = (source: number[], skip: number, done: boolean) => done ? [] : source.slice(skip, skip + top).map((id) => ({ id }));
        const result = mergeTicketMetricPages(
          { ...base, top, currentSkip: state.current_skip, historicalSkip: state.historical_skip },
          rows(current, state.current_skip, state.current_done),
          rows(historical, state.historical_skip, state.historical_done),
          { current: state.current_done, historical: state.historical_done },
        );
        count += result.groups.reduce((sum, group) => sum + group.count, 0);
        if (!result.next) { assert.equal(result.complete, true); break; }
        state = result.next;
      }
      assert.equal(count, expected, `seed ${seed}, top ${top}`);
    }
  }
});

test("completed sources never call upstream and offset limits never imply completeness", async () => {
  let calls = 0;
  const tools = setup({ searchTickets: async () => { calls++; return [{ id: 1 }]; } });
  const result = await tools.get("movidesk_get_ticket_metrics")!.handler({
    metric: "pending", current_done: true, historical_done: true,
  }) as { structuredContent: { complete: boolean; next: unknown; diagnostics: { current: { state: string }; historical: { state: string } } } };
  assert.equal(calls, 0);
  assert.equal(result.structuredContent.complete, true);
  assert.equal(result.structuredContent.next, null);
  assert.equal(result.structuredContent.diagnostics.current.state, "skipped_done");
  assert.equal(result.structuredContent.diagnostics.historical.state, "skipped_done");
  const limit = mergeTicketMetricPages({ ...base, top: 2, currentSkip: 10000 }, [{ id: 1 }], [], { current: false, historical: true });
  assert.equal(limit.complete, false);
  assert.equal(limit.current_limit_reached, true);
  assert.equal(limit.next, null);
});
