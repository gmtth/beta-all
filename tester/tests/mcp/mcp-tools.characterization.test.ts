import assert from "node:assert/strict";
import { test } from "node:test";
import { registerMovideskTools, type MovideskReader } from "../../../mcp/movidesk/worker/mcp-tools";

type RegisteredTool = { config: unknown; handler: (args: unknown) => Promise<unknown> };

function setup(client: Partial<MovideskReader>) {
  const tools = new Map<string, RegisteredTool>();
  const server = { registerTool(name: string, config: unknown, handler: (args: unknown) => Promise<unknown>) { tools.set(name, { config, handler }); } };
  registerMovideskTools(server, client as MovideskReader, "temporary-token");
  return tools;
}

async function recurrenceResult(client: Partial<MovideskReader>, args: Record<string, unknown>) {
  const tools = setup(client);
  return (await tools.get("movidesk_detect_recurrent_issues")!.handler({ min_occurrences: 2, top: 10, skip: 0, ...args })) as { structuredContent: { groups: Array<Record<string, any>>; total: number; returned: number; top: number; skip: number; hasMore: boolean; meta?: Record<string, any> } };
}

test("detect_recurrent_issues derives rising, falling and stable trends from delta", async () => {
  const rows = [
    { id: "r1", subject: "Sensoralpha offline", description: "Sensoralpha offline", createdDate: "2026-01-01" },
    { id: "r2", subject: "Sensoralpha offline", description: "Sensoralpha offline", createdDate: "2026-02-01" },
    { id: "r3", subject: "Sensoralpha offline", description: "Sensoralpha offline", createdDate: "2026-02-02" },
    { id: "f1", subject: "Access denied", description: "Access denied", createdDate: "2026-01-01" },
    { id: "f2", subject: "Access denied", description: "Access denied", createdDate: "2026-01-02" },
    { id: "f3", subject: "Access denied", description: "Access denied", createdDate: "2026-02-01" },
    { id: "s1", subject: "Printergamma jammed", description: "Printergamma jammed", createdDate: "2026-01-01" },
    { id: "s2", subject: "Printergamma jammed", description: "Printergamma jammed", createdDate: "2026-02-01" },
  ];
  const result = await recurrenceResult({ searchTickets: async () => rows.map(({ id, subject, createdDate }) => ({ id, subject, createdDate })), getTicket: async (id) => rows.find((row) => row.id === id) }, {});
  const byKey = Object.fromEntries(result.structuredContent.groups.map((group) => [String(group.key), group]));
  const rising = Object.values(byKey).find((group) => String(group.key).includes("sensoralpha"))!;
  const falling = Object.values(byKey).find((group) => String(group.key).includes("access"))!;
  const stable = Object.values(byKey).find((group) => String(group.key).includes("printergamma"))!;
  for (const group of [rising, falling, stable]) {
    const trend = group.trend;
    assert.equal(trend.direction, trend.deltaPercentage > 0 ? "rising" : trend.deltaPercentage < 0 ? "falling" : "stable");
    assert.equal(group.trendDirection, trend.direction);
    assert.equal(trend.lastCount > trend.firstCount, trend.direction === "rising");
    assert.equal(trend.lastCount < trend.firstCount, trend.direction === "falling");
  }
  assert.equal(rising.trend.deltaPercentage, 100);
  assert.equal(rising.trend.direction, "rising");
  assert.equal(falling.trend.deltaPercentage, -50);
  assert.equal(falling.trend.direction, "falling");
  assert.equal(stable.trend.deltaPercentage, 0);
  assert.equal(stable.trend.direction, "stable");
});

test("detect_recurrent_issues paginates historical candidates and enriches them from the archive", async () => {
  let search: Record<string, unknown> | undefined;
  const archiveFlags: boolean[] = [];
  const rows = ["1", "2", "3"].map((id) => ({ id, subject: "Archive scanner offline", description: "Archive scanner offline", createdDate: "2025-01-01" }));
  const result = await recurrenceResult({
    searchTickets: async (params) => { search = params; return rows.map(({ id, subject, createdDate }) => ({ id, subject, createdDate })); },
    getTicket: async (id, _token, _signal, includePast) => { archiveFlags.push(Boolean(includePast)); return rows.find((row) => row.id === id); },
  }, { candidate_source: "historical", candidate_top: 3, candidate_skip: 6, min_occurrences: 2 });
  assert.equal(search?.include_past, true);
  assert.equal(search?.skip, 6);
  assert.ok(archiveFlags.every(Boolean));
  assert.equal(result.structuredContent.meta?.candidateSource, "historical");
  assert.equal(result.structuredContent.meta?.candidateSkip, 6);
  assert.equal(result.structuredContent.meta?.candidateNextSkip, 9);
});

test("detect_recurrent_issues marks trends with fewer than two months as insufficient", async () => {
  const rows = [
    { id: "i1", subject: "Queueomega delayed", description: "Queueomega delayed", createdDate: "2026-01-03" },
    { id: "i2", subject: "Queueomega delayed", description: "Queueomega delayed", createdDate: "2026-01-04" },
    { id: "i3", subject: "", description: "", createdDate: "2026-01-05" },
  ];
  const result = await recurrenceResult({ searchTickets: async () => rows, getTicket: async (id) => rows.find((row) => row.id === id) }, {});
  assert.equal(result.structuredContent.groups[0]?.trend.direction, "insufficient_data");
  assert.equal(result.structuredContent.groups[0]?.trend.deltaPercentage, null);
  assert.equal(result.structuredContent.meta?.eligibleTicketCount, 2);
  assert.equal(result.structuredContent.meta?.excludedNoProblemTerms, 1);
});

test("detect_recurrent_issues preserves filtering, pagination, truncation and partial enrichment metadata", async () => {
  const rows = Array.from({ length: 100 }, (_, index) => ({ id: String(index + 1), subject: "Falha paginada", description: "Falha paginada", createdDate: `2026-${String((index % 3) + 1).padStart(2, "0")}-01` }));
  let received: Record<string, unknown> | undefined;
  const result = await recurrenceResult({
    searchTickets: async (params) => { received = params; return rows.map(({ id, subject, createdDate }) => ({ id, subject, createdDate })); },
    getTicket: async (id) => id === "2" ? Promise.reject(new Error("HTTP 502")) : rows.find((row) => row.id === id),
  }, { from_date: "2026-01-01", to_date: "2026-03-31", date_field: "createdDate", min_occurrences: 2, top: 2, skip: 1 });
  assert.equal(received?.from_date, "2026-01-01");
  assert.equal(received?.to_date, "2026-03-31");
  assert.equal(received?.date_field, "createdDate");
  assert.equal(received?.top, 8);
  assert.equal(result.structuredContent.top, 2);
  assert.equal(result.structuredContent.skip, 1);
  assert.equal(result.structuredContent.returned, result.structuredContent.groups.length);
  assert.equal(result.structuredContent.meta?.candidateCount, 8);
  assert.equal(result.structuredContent.meta?.enrichmentFailures, 1);
  assert.equal(result.structuredContent.meta?.enrichedCount, 7);
  assert.equal(result.structuredContent.meta?.partial, true);
  assert.match(String(result.structuredContent.meta?.partialReason), /somente os registros enriquecidos/);
  assert.equal(result.structuredContent.meta?.maxCandidates, 8);
  assert.equal(result.structuredContent.meta?.candidateTruncated, true);
  assert.equal(result.structuredContent.meta?.candidateNextSkip, 8);
  assert.equal(result.structuredContent.meta?.eligibleTicketCount, 7);
  assert.equal(result.structuredContent.meta?.excludedNoProblemTerms, 0);
  assert.match(String(result.structuredContent.meta?.candidateCoverageNote), /analisada isoladamente/);
});

test("detect_recurrent_issues applies min_occurrences before pagination and handles empty results", async () => {
  const rows = [
    { id: "1", subject: "Falha recorrente", description: "Falha recorrente", createdDate: "2026-01-01" },
    { id: "2", subject: "Falha recorrente", description: "Falha recorrente", createdDate: "2026-02-01" },
    { id: "3", subject: "Caso isolado", description: "Caso isolado", createdDate: "2026-03-01" },
  ];
  const result = await recurrenceResult({ searchTickets: async () => rows, getTicket: async (id) => rows.find((row) => row.id === id) }, { min_occurrences: 2, top: 1, skip: 1 });
  assert.equal(result.structuredContent.total, 1);
  assert.equal(result.structuredContent.returned, 0);
  const empty = await recurrenceResult({ searchTickets: async () => [], getTicket: async () => undefined }, { min_occurrences: 2 });
  assert.deepEqual(empty.structuredContent.groups, []);
  assert.equal(empty.structuredContent.total, 0);
  assert.equal(empty.structuredContent.returned, 0);
  assert.equal(empty.structuredContent.hasMore, false);
});

test("detect_recurrent_issues signals when another group remains after the requested page", async () => {
  const rows = [
    { id: "a1", subject: "Sensoralpha offline", description: "Sensoralpha offline" },
    { id: "a2", subject: "Sensoralpha offline", description: "Sensoralpha offline" },
    { id: "b1", subject: "Printergamma jammed", description: "Printergamma jammed" },
    { id: "b2", subject: "Printergamma jammed", description: "Printergamma jammed" },
  ];
  const result = await recurrenceResult({ searchTickets: async () => rows, getTicket: async (id) => rows.find((row) => row.id === id) }, { min_occurrences: 2, top: 1, skip: 0 });
  assert.equal(result.structuredContent.total, 2);
  assert.equal(result.structuredContent.returned, 1);
  assert.equal(result.structuredContent.hasMore, true);
});

test("detect_recurrent_issues rejects malformed provider collections and sanitizes upstream errors", async () => {
  for (const searchTickets of [async () => ({ results: "provider-secret" }), async () => { throw new Error("HTTP 502 provider-secret"); }]) {
    const tools = setup({ searchTickets });
    const result = await tools.get("movidesk_detect_recurrent_issues")!.handler({ min_occurrences: 2, top: 10, skip: 0 }) as { isError: boolean; structuredContent: { error: { code: string; status?: number } } };
    assert.equal(result.isError, true);
    assert.ok(["INTERNAL_ERROR", "UPSTREAM_UNAVAILABLE"].includes(result.structuredContent.error.code));
    assert.doesNotMatch(JSON.stringify(result), /provider-secret/);
    if (result.structuredContent.error.code === "UPSTREAM_UNAVAILABLE") assert.equal(result.structuredContent.error.status, 502);
  }
});

test("detect_recurrent_issues rejects rows without a ticket identity instead of reporting empty groups", async () => {
  for (const row of [null, { subject: "Falha recorrente sem protocolo" }]) {
    const tools = setup({ searchTickets: async () => [row] });
    const result = await tools.get("movidesk_detect_recurrent_issues")!.handler({ min_occurrences: 2, top: 10, skip: 0 }) as { isError: boolean; structuredContent: { error: { code: string } } };
    assert.equal(result.isError, true);
    assert.equal(result.structuredContent.error.code, "INTERNAL_ERROR");
  }
});

test("characterization: stable Movidesk tools remain registered", () => {
  const tools = setup({});
  for (const name of [
    "movidesk_get_ticket",
    "movidesk_search_tickets",
    "movidesk_get_backlog",
    "movidesk_get_ticket_metrics",
    "movidesk_list_open_tickets",
    "movidesk_search_ticket_content",
    "movidesk_find_similar_tickets",
    "movidesk_detect_recurrent_issues",
    "movidesk_search_people",
    "movidesk_list_services",
    "movidesk_list_metadata",
  ]) assert.equal(tools.has(name), true, name);
  assert.equal(tools.has("movidesk_get_ticket_timeline"), true);
  assert.equal(tools.has("movidesk_list_ticket_attachments"), true);
  assert.equal(tools.has("movidesk_get_attachment"), true);
});

test("every Movidesk MCP tool declares its required OAuth scope", () => {
  const tools = setup({});
  for (const name of [
    "movidesk_get_ticket",
    "movidesk_get_ticket_timeline",
    "movidesk_list_ticket_attachments",
    "movidesk_get_attachment",
    "movidesk_summarize_ticket",
    "movidesk_classify_ticket_issue",
    "movidesk_search_tickets",
    "movidesk_get_backlog",
    "movidesk_get_ticket_metrics",
    "movidesk_list_open_tickets",
    "movidesk_search_ticket_content",
    "movidesk_find_similar_tickets",
    "movidesk_detect_recurrent_issues",
    "movidesk_search_people",
    "movidesk_list_services",
    "movidesk_list_metadata",
  ]) {
    const config = tools.get(name)?.config as { securitySchemes?: unknown } | undefined;
    assert.deepEqual(config?.securitySchemes, [{ type: "oauth2", scopes: ["movidesk:read"] }], name);
  }
});

test("get_backlog queries current and historical open tickets with independent pagination", async () => {
  const calls: Array<Record<string, unknown>> = [];
  const tools = setup({ searchTickets: async (params) => {
    calls.push(params);
    return params.include_past
      ? [{ id: "old-open", baseStatus: "Stopped" }]
      : [{ id: "current-1", baseStatus: "New" }, { id: "current-2", baseStatus: "InAttendance" }];
  } });
  const result = await tools.get("movidesk_get_backlog")!.handler({ top: 2, current_skip: 4, historical_skip: 8 }) as {
    structuredContent: { current: unknown[]; historical: unknown[]; current_truncated: boolean; historical_truncated: boolean; current_next_skip: number | null; historical_next_skip: number | null; complete: boolean };
  };
  assert.deepEqual(calls, [
    { filter: "baseStatus ne 'Resolved' and baseStatus ne 'Closed' and baseStatus ne 'Canceled'", orderby: "createdDate desc", top: 2, skip: 4, include_past: false },
    { filter: "baseStatus ne 'Resolved' and baseStatus ne 'Closed' and baseStatus ne 'Canceled'", orderby: "createdDate desc", top: 2, skip: 8, include_past: true },
  ]);
  assert.deepEqual(result.structuredContent.current, [{ id: "current-1", baseStatus: "New" }, { id: "current-2", baseStatus: "InAttendance" }]);
  assert.deepEqual(result.structuredContent.historical, [{ id: "old-open", baseStatus: "Stopped" }]);
  assert.equal(result.structuredContent.current_truncated, true);
  assert.equal(result.structuredContent.historical_truncated, false);
  assert.equal(result.structuredContent.current_next_skip, 6);
  assert.equal(result.structuredContent.historical_next_skip, null);
  assert.equal(result.structuredContent.complete, false);
});

test("get_backlog reports overlap across sources without changing either page", async () => {
  const currentPage = [{ id: 123, baseStatus: "New" }, { id: "current-only", baseStatus: "Stopped" }];
  const historicalPage = [{ id: "123", baseStatus: "InAttendance" }, { id: 123, baseStatus: "Stopped" }, { id: "past-only", baseStatus: "New" }];
  const tools = setup({ searchTickets: async (params) => params.include_past ? historicalPage : currentPage });
  const result = await tools.get("movidesk_get_backlog")!.handler({ top: 10, current_skip: 0, historical_skip: 0 }) as {
    content: Array<{ text: string }>;
    structuredContent: { current: unknown[]; historical: unknown[]; cross_source_duplicate_count: number };
  };
  assert.deepEqual(result.structuredContent.current, currentPage);
  assert.deepEqual(result.structuredContent.historical, historicalPage);
  assert.equal(result.structuredContent.cross_source_duplicate_count, 1);
  assert.match(result.content[0].text, /1 ID\(s\) aparecem nas duas fontes/);
});

test("get_backlog fails closed when either source is malformed or unavailable", async () => {
  const malformed = setup({ searchTickets: async (params) => params.include_past ? { invalid: true } : [] });
  const invalid = await malformed.get("movidesk_get_backlog")!.handler({ top: 25, current_skip: 0, historical_skip: 0 }) as { isError?: boolean; content?: Array<{ text: string }>; structuredContent?: { error?: { code?: string; origin?: string } } };
  assert.equal(invalid.isError, true);
  assert.equal(invalid.structuredContent?.error?.code, "INTERNAL_ERROR");
  assert.equal(invalid.structuredContent?.error?.origin, "movidesk_api");

  const unavailable = setup({ searchTickets: async (params) => {
    if (params.include_past) throw new Error("HTTP 503");
    return [];
  } });
  const failed = await unavailable.get("movidesk_get_backlog")!.handler({ top: 25, current_skip: 0, historical_skip: 0 }) as { isError?: boolean; content?: Array<{ text: string }>; structuredContent?: { error?: { code?: string; status?: number; retryable?: boolean } } };
  assert.equal(failed.isError, true);
  assert.equal(failed.structuredContent?.error?.code, "UPSTREAM_UNAVAILABLE");
  assert.equal(failed.structuredContent?.error?.status, 503);
  assert.equal(failed.structuredContent?.error?.retryable, true);
});

test("get_backlog reports the upstream skip ceiling instead of inventing a continuation", async () => {
  const calls: Array<Record<string, unknown>> = [];
  const tools = setup({ searchTickets: async (params) => {
    calls.push(params);
    return [{ id: String(params.include_past ? "old" : "current") }];
  } });
  const result = await tools.get("movidesk_get_backlog")!.handler({ top: 50, current_skip: 10000, historical_skip: 10000 }) as {
    structuredContent: { current_truncated: boolean; historical_truncated: boolean; current_next_skip: number | null; historical_next_skip: number | null; current_limit_reached: boolean; historical_limit_reached: boolean; complete: boolean };
  };
  assert.deepEqual(calls.map(({ top }) => top), [1, 1]);
  assert.equal(result.structuredContent.current_truncated, true);
  assert.equal(result.structuredContent.historical_truncated, true);
  assert.equal(result.structuredContent.current_next_skip, null);
  assert.equal(result.structuredContent.historical_next_skip, null);
  assert.equal(result.structuredContent.current_limit_reached, true);
  assert.equal(result.structuredContent.historical_limit_reached, true);
  assert.equal(result.structuredContent.complete, false);
});

test("list_metadata returns a bounded service catalog and labels unavailable metadata explicitly", async () => {
  let received: Record<string, unknown> | undefined;
  const tools = setup({ listServices: async (params) => {
    received = params;
    return [{ id: 42, name: "Atendimento", parentServiceId: null, isActive: true, allowAllCategories: false, categories: ["Problema"], defaultCategory: "Problema", defaultUrgency: "Alta", description: "must not leak", automationMacro: "must not leak" }];
  } });
  const result = await tools.get("movidesk_list_metadata")!.handler({ top: 10, skip: 20 }) as { structuredContent: { services: Array<Record<string, unknown>>; baseStatuses: string[]; coverage: Record<string, string>; truncated: boolean; complete: boolean } };
  assert.deepEqual(received, { catalog: true, select: "id,name,parentServiceId,isActive,allowAllCategories,categories,defaultCategory,defaultUrgency", orderby: "id asc", top: 10, skip: 20 });
  assert.deepEqual(result.structuredContent.services[0], { id: "42", name: "Atendimento", parentServiceId: null, isActive: true, allowAllCategories: false, categories: ["Problema"], defaultCategory: "Problema", defaultUrgency: "Alta" });
  assert.deepEqual(result.structuredContent.baseStatuses, ["New", "InAttendance", "Stopped", "Resolved", "Closed", "Canceled"]);
  assert.equal(result.structuredContent.coverage.customStatuses, "not_exposed_by_services_api");
  assert.equal(result.structuredContent.coverage.urgencyCatalog, "only_service_default");
  assert.equal(result.structuredContent.truncated, false);
  assert.equal(result.structuredContent.complete, true);
  assert.doesNotMatch(JSON.stringify(result), /must not leak/);
});

test("list_metadata marks a full page as possibly truncated and rejects malformed catalogs", async () => {
  const fullPage = setup({ listServices: async () => Array.from({ length: 2 }, (_, index) => ({ id: index + 1, name: `Service ${index + 1}`, isActive: true })) });
  const paged = await fullPage.get("movidesk_list_metadata")!.handler({ top: 2, skip: 0 }) as { structuredContent: { truncated: boolean; complete: boolean; services: unknown[] } };
  assert.equal(paged.structuredContent.truncated, true);
  assert.equal(paged.structuredContent.complete, false);
  assert.equal(paged.structuredContent.services.length, 2);
  const malformed = setup({ listServices: async () => [{ id: 1, name: "Missing isActive" }] });
  const rejected = await malformed.get("movidesk_list_metadata")!.handler({ top: 25, skip: 0 }) as { isError?: boolean; content?: Array<{ text: string }>; structuredContent?: { error?: { code: string; origin: string; traceId: string } } };
  assert.equal(rejected.isError, true);
  assert.match(rejected.content?.[0]?.text ?? "", /invalid_upstream_response/);
  assert.equal(rejected.structuredContent?.error?.code, "INTERNAL_ERROR");
  assert.equal(rejected.structuredContent?.error?.origin, "movidesk_api");
  assert.ok(rejected.structuredContent?.error?.traceId);
});

test("list_ticket_attachments returns interaction-linked metadata and paginates a stable ticket snapshot", async () => {
  let ticketReads = 0;
  const tools = setup({ getTicket: async (id, _token, _signal, includePast) => {
    ticketReads += 1;
    assert.equal(includePast, false);
    return { id, protocol: `P-${id}`, actions: [
      { id: 10, createdDate: "2026-12-01T10:00:00Z", attachments: [{ fileName: "manual.pdf", path: "A1B2C3D4E5F60718", createdDate: "2026-12-01T10:01:00Z" }] },
      { id: 11, createdDate: "2026-12-02T10:00:00Z", attachments: [{ fileName: "log.txt", path: "1122334455667788", createdDate: "2026-12-02T10:01:00Z" }] },
    ] };
  } });
  const tool = tools.get("movidesk_list_ticket_attachments")!;
  const first = await tool.handler({ ticket_id: "6280", include_past: false, limit: 1 }) as { structuredContent: { attachments: Array<Record<string, unknown>>; total: number; hasMore: boolean; nextCursor: string; complete: boolean; metadataAvailability: Record<string, unknown> } };
  assert.equal(first.structuredContent.total, 2);
  assert.equal(first.structuredContent.complete, true);
  assert.equal(first.structuredContent.attachments[0].attachmentId, "A1B2C3D4E5F60718");
  assert.equal(first.structuredContent.attachments[0].interactionId, "10");
  assert.equal(first.structuredContent.attachments[0].sizeBytes, null);
  assert.equal(first.structuredContent.attachments[0].mimeType, null);
  assert.equal(first.structuredContent.metadataAvailability.sizeBytes, "not_provided_by_ticket_api");
  assert.ok(first.structuredContent.hasMore && first.structuredContent.nextCursor);
  const second = await tool.handler({ ticket_id: "6280", include_past: false, limit: 1, cursor: first.structuredContent.nextCursor }) as { structuredContent: { attachments: Array<Record<string, unknown>>; hasMore: boolean } };
  assert.equal(second.structuredContent.attachments[0].interactionId, "11");
  assert.equal(second.structuredContent.hasMore, false);
  assert.equal(ticketReads, 2, "each page revalidates the ticket and cursor snapshot");
  const stale = await tool.handler({ ticket_id: "6281", include_past: false, limit: 1, cursor: first.structuredContent.nextCursor }) as { isError?: boolean; content?: Array<{ text: string }> };
  assert.equal(stale.isError, true);
  assert.match(stale.content?.[0]?.text ?? "", /cursor é inválido/);
});

test("list_ticket_attachments distinguishes no attachments from unavailable or malformed attachment metadata", async () => {
  const noAttachments = setup({ getTicket: async () => ({ id: 1, actions: [] }) });
  const empty = await noAttachments.get("movidesk_list_ticket_attachments")!.handler({ ticket_id: "1", include_past: false, limit: 50 }) as { structuredContent: { attachments: unknown[]; total: number; complete: boolean } };
  assert.deepEqual(empty.structuredContent.attachments, []);
  assert.equal(empty.structuredContent.total, 0);
  assert.equal(empty.structuredContent.complete, true);

  const malformed = setup({ getTicket: async () => ({ id: 1 }) });
  const failed = await malformed.get("movidesk_list_ticket_attachments")!.handler({ ticket_id: "1", include_past: false, limit: 50 }) as { isError?: boolean; content?: Array<{ text: string }>; structuredContent?: { error?: { code: string } } };
  assert.equal(failed.isError, true);
  assert.match(failed.content?.[0]?.text ?? "", /invalid_upstream_response/);
  assert.equal(failed.structuredContent?.error?.code, "INTERNAL_ERROR");

  const partial = setup({ getTicket: async () => ({ id: 1, actions: [{ id: 2, attachments: [{ fileName: "no-hash.bin" }] }] }) });
  const incomplete = await partial.get("movidesk_list_ticket_attachments")!.handler({ ticket_id: "1", include_past: false, limit: 50 }) as { structuredContent: { complete: boolean; warnings: string[]; attachments: Array<{ attachmentId: string | null }> } };
  assert.equal(incomplete.structuredContent.complete, false);
  assert.deepEqual(incomplete.structuredContent.warnings, ["incomplete_attachment_metadata"]);
  assert.equal(incomplete.structuredContent.attachments[0].attachmentId, null);
});

test("list_ticket_attachments resolves protocol and preserves the current versus archived lookup", async () => {
  const calls: unknown[] = [];
  const tools = setup({
    searchTickets: async (params) => { calls.push(["search", params]); return [{ id: 42 }]; },
    getTicket: async (id, _token, _signal, includePast) => { calls.push(["get", id, includePast]); return { id: Number(id), protocol: "P-42", actions: [] }; },
  });
  const result = await tools.get("movidesk_list_ticket_attachments")!.handler({ protocol: "P-42", include_past: true }) as { structuredContent: { includePast: boolean; complete: boolean } };
  assert.equal(result.structuredContent.includePast, true);
  assert.equal(result.structuredContent.complete, true);
  assert.deepEqual(calls, [["search", { protocol: "P-42", include_past: true, top: 1, skip: 0 }], ["get", "42", true]]);
});

test("get_attachment returns the original bytes as an embedded resource only after ticket association is verified", async () => {
  const expectedBytes = new Uint8Array([0, 255, 13, 10, 128, 42]);
  let downloads = 0;
  const tools = setup({
    getTicket: async (id) => ({ id, protocol: `P-${id}`, actions: [{ id: 20, attachments: [{ fileName: "fixture.pdf", path: "A1B2C3D4E5F60718" }] }] }),
    getAttachment: async (id) => { downloads += 1; assert.equal(id, "A1B2C3D4E5F60718"); return { bytes: expectedBytes, mimeType: "application/pdf" }; },
  });
  const result = await tools.get("movidesk_get_attachment")!.handler({ ticket_id: "6280", attachment_id: "A1B2C3D4E5F60718", include_past: false }) as {
    content: Array<{ type: string; resource?: { mimeType?: string; blob?: string } }>;
    structuredContent: { sizeBytes: number; fileName: string; interactionId: string; contentUntrusted: true };
  };
  assert.equal(downloads, 1);
  assert.equal(result.structuredContent.sizeBytes, expectedBytes.byteLength);
  assert.equal(result.structuredContent.fileName, "fixture.pdf");
  assert.equal(result.structuredContent.interactionId, "20");
  assert.equal(result.structuredContent.contentUntrusted, true);
  const resource = result.content.find((item) => item.type === "resource")?.resource;
  assert.equal(resource?.mimeType, "application/pdf");
  assert.deepEqual(Buffer.from(resource?.blob ?? "", "base64"), Buffer.from(expectedBytes));
});

test("get_attachment does not download an unlinked hash and preserves rate-limit retry guidance", async () => {
  let downloads = 0;
  const unlinked = setup({
    getTicket: async () => ({ id: 6280, actions: [] }),
    getAttachment: async () => { downloads += 1; return { bytes: new Uint8Array(), mimeType: "application/octet-stream" }; },
  });
  const missing = await unlinked.get("movidesk_get_attachment")!.handler({ ticket_id: "6280", attachment_id: "A1B2C3D4E5F60718" }) as { isError: boolean; structuredContent: { error: { code: string; origin: string; status: number; retryable: boolean; traceId: string } } };
  assert.equal(missing.isError, true);
  assert.equal(missing.structuredContent.error.code, "NOT_FOUND");
  assert.equal(missing.structuredContent.error.origin, "mcp_tool");
  assert.equal(missing.structuredContent.error.status, 404);
  assert.equal(missing.structuredContent.error.retryable, false);
  assert.ok(missing.structuredContent.error.traceId);
  assert.equal(downloads, 0);

  const limited = setup({
    getTicket: async () => ({ id: 6280, actions: [{ id: 20, attachments: [{ fileName: "fixture.pdf", path: "A1B2C3D4E5F60718" }] }] }),
    getAttachment: async () => { throw Object.assign(new Error("HTTP 429"), { code: "rate_limited", status: 429, retryAfterSeconds: 60 }); },
  });
  const failed = await limited.get("movidesk_get_attachment")!.handler({ ticket_id: "6280", attachment_id: "A1B2C3D4E5F60718" }) as { isError: boolean; structuredContent: { error: { code: string; origin: string; status: number; retryable: boolean; retryAfterSeconds: number; traceId: string } } };
  assert.equal(failed.isError, true);
  assert.equal(failed.structuredContent.error.code, "RATE_LIMITED");
  assert.equal(failed.structuredContent.error.origin, "movidesk_api");
  assert.equal(failed.structuredContent.error.status, 429);
  assert.equal(failed.structuredContent.error.retryable, true);
  assert.equal(failed.structuredContent.error.retryAfterSeconds, 60);
  assert.ok(failed.structuredContent.error.traceId);
});

test("get_attachment reports a missing ticket as not found and never attempts a download", async () => {
  let downloads = 0;
  const tools = setup({
    getTicket: async () => { throw new Error("Movidesk request failed with HTTP 404"); },
    getAttachment: async () => { downloads += 1; return { bytes: new Uint8Array(), mimeType: "application/octet-stream" }; },
  });
  const result = await tools.get("movidesk_get_attachment")!.handler({ ticket_id: "nonexistent-test-id", attachment_id: "synthetic-test-hash" }) as {
    isError: boolean;
    content: Array<{ text?: string }>;
    structuredContent: { error: { code: string; status: number; retryable: boolean } };
  };
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, "NOT_FOUND");
  assert.equal(result.structuredContent.error.status, 404);
  assert.equal(result.structuredContent.error.retryable, false);
  assert.match(result.content[0]?.text ?? "", /Ticket não encontrado/);
  assert.equal(downloads, 0);
});

test("detect_recurrent_issues groups problem terms with trend, status and client counts", async () => {
  const data = new Map<string, unknown>([
    ["1", { id: 1, protocol: "p1", subject: "Sensor offline", description: "Sensor da gaveta offline", status: "Resolvido", clientId: "A", createdDate: "2026-08-01" }],
    ["2", { id: 2, protocol: "p2", subject: "Sensor offline", description: "Sensor da gaveta offline", status: "Fechado", clientId: "B", createdDate: "2026-08-02" }],
    ["3", { id: 3, protocol: "p3", subject: "Sensor offline", description: "Sensor da gaveta offline", status: "Aguardando", clientId: "A", createdDate: "2026-09-01" }],
    ["4", { id: 4, protocol: "p4", subject: "Relatório vencido", description: "Relatório obrigatório vencido", status: "Resolvido", clientId: "C", createdDate: "2026-09-02" }],
  ]);
  const tools = setup({ searchTickets: async (params) => { assert.equal(params.top, 8); return [...data.values()].map(({ id, subject, createdDate, status, clientId }) => ({ id, subject, createdDate, status, clientId })); }, getTicket: async (id) => data.get(id) });
  const result = await tools.get("movidesk_detect_recurrent_issues")!.handler({ from_date: "2026-01-01", to_date: "2026-09-16", min_occurrences: 3, top: 10, skip: 0 }) as { structuredContent: { groups: Array<{ issue: string; occurrences: number; uniqueClients: number; sameClientDominant: boolean; trendByMonth: Record<string, number>; trendDirection: string; trend: { deltaPercentage: number | null }; statusCounts: Record<string, number>; signalDetails: Array<{ term: string; fields: Record<string, number>; examples: string[] }>; confidence: string }> } };
  const group = result.structuredContent.groups[0];
  assert.match(group.issue, /sensor|offline/);
  assert.equal(group.occurrences, 3);
  assert.equal(group.uniqueClients, 2);
  assert.deepEqual(group.trendByMonth, { "2026-08": 2, "2026-09": 1 });
  assert.equal(group.trendDirection, "falling");
  assert.equal(group.trend.deltaPercentage, -50);
  assert.equal(group.statusCounts.Resolvido, 1);
  assert.equal(group.sameClientDominant, true);
  assert.ok(group.signalDetails.some((signal) => signal.fields.subject >= 3 && signal.examples.length === 3));
});

test("detect_recurrent_issues preserves HTTP error codes as meaningful problem terms", async () => {
  const data = new Map<string, unknown>([
    ["1", { id: 1, subject: "Erro 500 no relatório", description: "Falha ao gerar relatório", createdDate: "2026-09-01" }],
    ["2", { id: 2, subject: "Erro 500 no sistema", description: "Erro ao abrir relatório", createdDate: "2026-09-02" }],
    ["3", { id: 3, subject: "Erro 500 recorrente", description: "Falha no relatório", createdDate: "2026-09-03" }],
  ]);
  const tools = setup({ searchTickets: async () => [...data.values()].map(({ id, subject, createdDate }) => ({ id, subject, createdDate })), getTicket: async (id) => data.get(id) });
  const result = await tools.get("movidesk_detect_recurrent_issues")!.handler({ min_occurrences: 3, top: 10, skip: 0 }) as { structuredContent: { groups: Array<{ issue: string; occurrences: number }> } };
  assert.equal(result.structuredContent.groups[0].occurrences, 3);
  assert.match(result.structuredContent.groups[0].issue, /erro 500/);
});

test("find_similar_tickets compares full content and exposes explainable signals", async () => {
  const tickets = new Map<string, unknown>([
    ["6280", { id: 6280, protocol: "P-6280", subject: "Máquina inoperante", category: "Hardware", service: "Suporte", ownerTeam: "N1", actions: [{ description: "Máquina não liga" }] }],
    ["6290", { id: 6290, protocol: "P-6290", subject: "Máquina parada", category: "Hardware", service: "Suporte", ownerTeam: "N1", actions: [{ description: "Equipamento inoperante e sem energia" }] }],
    ["6291", { id: 6291, protocol: "P-6291", subject: "Máquina parada", category: "Financeiro", service: "Faturamento", actions: [{ description: "Boleto vencido" }] }],
  ]);
  const searchParams: Record<string, unknown>[] = [];
  const tools = setup({
    getTicket: async (id) => tickets.get(id),
    searchTickets: async (params) => { searchParams.push(params); return [{ id: 6290 }, { id: 6291 }, { id: 6280 }]; },
  });
  const result = await tools.get("movidesk_find_similar_tickets")!.handler({ ticket_id: "6280", top: 10, skip: 0 }) as { structuredContent: { results: Array<{ id: number; similarityScore: number; matchedSignals: string[] }> } };
  assert.ok(searchParams.length >= 1);
  assert.ok(searchParams.every((params) => String(params.keyword).length <= 180));
  assert.equal(result.structuredContent.results[0].id, 6290);
  assert.ok(result.structuredContent.results[0].similarityScore > 0.2);
  assert.ok(result.structuredContent.results[0].matchedSignals.some((signal) => signal.includes("termos do subject")));
});

test("find_similar_tickets does not send a full transcript and structures upstream errors", async () => {
  const huge = "ação extensa ".repeat(5000);
  let query = "";
  const tools = setup({
    getTicket: async () => ({ id: 5871, protocol: "5871", subject: "Redefinição de senha", actions: [{ description: huge }] }),
    searchTickets: async (params) => { query = String(params.keyword); throw new Error("HTTP 414: Movidesk returned a non-JSON response"); },
  });
  const result = await tools.get("movidesk_find_similar_tickets")!.handler({ ticket_id: "5871", top: 5, skip: 0 }) as { structuredContent: { results: unknown[]; error?: { code: string }; returned: number; top: number; skip: number } };
  assert.ok(query.length <= 180);
  assert.deepEqual(result.structuredContent.results, []);
  assert.equal(result.structuredContent.error?.code, "INTERNAL_ERROR");
  assert.equal(result.structuredContent.returned, 0);
  assert.equal(result.structuredContent.top, 5);
  assert.equal(result.structuredContent.skip, 0);
});

test("find_similar_tickets maps invalid input and preserves normalized rate-limit metadata", async () => {
  const missingReference = setup({});
  const invalid = await missingReference.get("movidesk_find_similar_tickets")!.handler({ top: 5, skip: 0 }) as { isError: boolean; structuredContent: { error: { code: string } } };
  assert.equal(invalid.isError, true);
  assert.equal(invalid.structuredContent.error.code, "INVALID_ARGUMENT");

  const limited = setup({ searchTickets: async () => { throw Object.assign(new Error("HTTP 429"), { retryAfterSeconds: 45 }); } });
  const failed = await limited.get("movidesk_find_similar_tickets")!.handler({ keyword: "impressora", top: 5, skip: 0 }) as { isError: boolean; structuredContent: { error: { code: string; status: number; retryable: boolean; retryAfterSeconds: number } } };
  assert.equal(failed.isError, true);
  assert.equal(failed.structuredContent.error.code, "RATE_LIMITED");
  assert.equal(failed.structuredContent.error.status, 429);
  assert.equal(failed.structuredContent.error.retryable, true);
  assert.equal(failed.structuredContent.error.retryAfterSeconds, 45);
});

test("find_similar_tickets rejects malformed collections and sanitizes provider errors", async () => {
  for (const searchTickets of [async () => ({ results: "provider-secret" }), async () => { throw new Error("HTTP 502 provider-secret"); }]) {
    const tools = setup({ searchTickets });
    const result = await tools.get("movidesk_find_similar_tickets")!.handler({ keyword: "máquina" }) as { isError: boolean; structuredContent: { error: { code: string; status?: number } } };
    assert.equal(result.isError, true);
    assert.ok(["INTERNAL_ERROR", "UPSTREAM_UNAVAILABLE"].includes(result.structuredContent.error.code));
    assert.doesNotMatch(JSON.stringify(result), /provider-secret/);
    if (result.structuredContent.error.code === "UPSTREAM_UNAVAILABLE") assert.equal(result.structuredContent.error.status, 502);
  }
});

test("find_similar_tickets fails clearly when the reference ticket is empty", async () => {
  const tools = setup({ getTicket: async () => null });
  const result = await tools.get("movidesk_find_similar_tickets")!.handler({ ticket_id: "6280", top: 5, skip: 0 }) as { isError: boolean; structuredContent: { error: { code: string } } };
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, "INTERNAL_ERROR");
});

test("find_similar_tickets does not replace a failed candidate lookup with the summary", async () => {
  const tools = setup({
    getTicket: async (id) => id === "6280" ? { id: 6280, subject: "sensor offline", category: "Falha" } : Promise.reject(new Error("HTTP 502 provider-secret")),
    searchTickets: async () => [{ id: 6290, subject: "sensor offline", category: "Falha" }],
  });
  const result = await tools.get("movidesk_find_similar_tickets")!.handler({ ticket_id: "6280", top: 5, skip: 0 }) as { isError: boolean; structuredContent: { error: { code: string; status: number } } };
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, "UPSTREAM_UNAVAILABLE");
  assert.equal(result.structuredContent.error.status, 502);
  assert.doesNotMatch(JSON.stringify(result), /provider-secret/);
});

test("find_similar_tickets accepts text-only references and preserves scope", async () => {
  let received: Record<string, unknown> | undefined;
  const tools = setup({ searchTickets: async (params) => { received = params; return [{ id: 7001 }]; }, getTicket: async () => ({ id: 7001, subject: "Erro de login", description: "Erro de login no sistema" }) });
  const result = await tools.get("movidesk_find_similar_tickets")!.handler({ keyword: "erro de login", from_date: "2026-08-01", to_date: "2026-08-16", top: 5, skip: 2 }) as { structuredContent: { reference: string; results: unknown[] } };
  assert.equal(received?.from_date, "2026-08-01");
  assert.equal(received?.to_date, "2026-08-16");
  assert.equal(received?.skip, 2);
  assert.equal(result.structuredContent.reference, "erro de login");
  assert.equal(result.structuredContent.results.length, 1);
});

test("find_similar_tickets uses relevant terms from an ID reference", async () => {
  const origin = { id: 5871, protocol: "20260704000000052", subject: "Redefinição de senha", description: "Usuário não consegue acessar" };
  const similar = { id: 6069, protocol: "20260706000000069", subject: "Redefinição senha", description: "Solicitação de redefinição de senha" };
  const queries: string[] = [];
  const tools = setup({
    getTicket: async (id) => id === "5871" ? origin : similar,
    searchTickets: async (params) => { queries.push(String(params.keyword)); return params.keyword === "senha" ? [{ id: 6069 }] : []; },
  });
  const result = await tools.get("movidesk_find_similar_tickets")!.handler({ ticket_id: "5871", top: 5, skip: 0 }) as { structuredContent: { results: Array<{ id: number }> } };
  assert.ok(queries.includes("senha"));
  assert.deepEqual(result.structuredContent.results.map((item) => item.id), [6069]);
});

test("find_similar_tickets ranks problem terms above institutional metadata", async () => {
  const origin = { id: 5871, subject: "Redefinição de senha", description: "Usuário precisa redefinir senha do sistema" };
  const password = { id: 6069, subject: "Redefinição senha", description: "Redefinição de senha para acesso" };
  const machine = { id: 6316, subject: "Problemas de máquina", description: "Máquina fechada CenciHUB em 2026" };
  const tools = setup({ getTicket: async (id) => id === "5871" ? origin : id === "6069" ? password : machine, searchTickets: async () => [{ id: 6069 }, { id: 6316 }] });
  const result = await tools.get("movidesk_find_similar_tickets")!.handler({ ticket_id: "5871", top: 5, skip: 0 }) as { structuredContent: { results: Array<{ id: number; matchedSignals: string[] }> } };
  assert.equal(result.structuredContent.results[0].id, 6069);
  assert.ok(result.structuredContent.results[0].matchedSignals.every((signal) => !/2026|cencihub|fechado|closed/i.test(signal)));
});

test("find_similar_tickets never emits object-conversion tokens or broad fallback errors", async () => {
  const calls: Array<Record<string, unknown>> = [];
  const tools = setup({
    searchTickets: async (params) => { calls.push(params); return params.keyword ? [] : [{ id: 7100 }]; },
    getTicket: async (id) => id === "7100" ? { id: 7100, subject: "Máquina inoperante", actions: [{ description: "Falha de máquina" }] } : undefined,
  });
  const result = await tools.get("movidesk_find_similar_tickets")!.handler({ keyword: "máquina", top: 5, skip: 0 }) as { structuredContent: { results: Array<{ matchedSignals: string[] }>; error?: unknown } };
  assert.ok(calls.every((params) => params.keyword !== undefined));
  assert.equal(result.structuredContent.error, undefined);
});

test("find_similar_tickets keeps technical action terms and removes contact/signature noise", async () => {
  const tools = setup({
    searchTickets: async () => [{ id: 7200 }],
    getTicket: async (id) => id === "7200"
      ? { id: 7200, subject: "Falha de autenticação", actions: [{ description: "Validar biometria do usuário. https://example.invalid contato service25@cencicia.com.br\nAtenciosamente, Cenci" }] }
      : { id: 7199, subject: "Falha de autenticação", actions: [{ description: "Validar biometria do usuário. telefone 5511999999999" }] },
  });
  const result = await tools.get("movidesk_find_similar_tickets")!.handler({ ticket_id: "7199", top: 5, skip: 0 }) as { structuredContent: { results: Array<{ signalDetails: Array<{ term: string; field: string }> }> } };
  const details = result.structuredContent.results[0].signalDetails;
  assert.ok(details.some((signal) => signal.term === "biometria" && signal.field === "actions.technical"));
  assert.ok(details.every((signal) => !/example|cencicia|service|telefone|atenciosamente/i.test(signal.term)));
});

test("find_similar_tickets ignores operational actions for scoring", async () => {
  const tools = setup({
    searchTickets: async () => [{ id: 7300 }],
    getTicket: async (id) => id === "7300"
      ? { id: 7300, subject: "Outro assunto", actions: [{ description: "Olá, favor informe seus dados. Estamos à disposição." }] }
      : { id: 7299, subject: "Falha técnica", actions: [{ description: "Olá, favor informe seus dados. Estamos à disposição." }] },
  });
  const result = await tools.get("movidesk_find_similar_tickets")!.handler({ ticket_id: "7299", top: 5, skip: 0 }) as { structuredContent: { results: unknown[] } };
  assert.deepEqual(result.structuredContent.results, []);
});

test("find_similar_tickets excludes generic dialogue and names from technical action signals", async () => {
  const tools = setup({
    searchTickets: async () => [{ id: 7400 }],
    getTicket: async (id) => id === "7400"
      ? { id: 7400, subject: "Sensor offline", actions: [{ description: "Sensor offline após reiniciando o equipamento. Você pode falar com Eric Ribeiro e os analistas." }] }
      : { id: 7399, subject: "Sensor offline", actions: [{ description: "Sensor offline após reiniciando o equipamento. Você pode falar com Eric Ribeiro e os analistas." }] },
  });
  const result = await tools.get("movidesk_find_similar_tickets")!.handler({ ticket_id: "7399", top: 5, skip: 0 }) as { structuredContent: { results: Array<{ signalDetails: Array<{ term: string; field: string }> }> } };
  const terms = result.structuredContent.results[0].signalDetails.map((signal) => signal.term);
  assert.ok(terms.includes("sensor"));
  assert.ok(terms.includes("offline"));
  assert.ok(!terms.some((term) => /voce|sera|pode|precisa|junto|essa|eric|ribeiro|analistas/.test(term)));
});

test("new timeline tool preserves event order and returns analysis fields", async () => {
  const tools = setup({ getTicket: async () => ({ status: "Aguardando", actions: [
    { createdDate: "2026-08-16T10:00:00Z", origin: "team", description: "resposta" },
    { createdDate: "2026-08-15T10:00:00Z", origin: "client", description: "problema" },
  ] }) });
  const result = await tools.get("movidesk_get_ticket_timeline")!.handler({ ticket_id: "6280" }) as { structuredContent: { events: Array<{ summary: string | null }> } };
  assert.deepEqual(result.structuredContent.events.map((event) => event.summary), ["problema", "resposta"]);
});

test("timeline, summary, and classification can load archived tickets by ID or protocol", async () => {
  const ticketReads: Array<{ id: string; includePast: boolean | undefined }> = [];
  const searches: Record<string, unknown>[] = [];
  const tools = setup({
    getTicket: async (id, _token, _signal, includePast) => {
      ticketReads.push({ id, includePast });
      return { id: Number(id), protocol: "ARCHIVE-6280", subject: "Falha arquivada", actions: [{ createdDate: "2026-01-01", origin: "client", description: "Falha observada" }] };
    },
    searchTickets: async (params) => { searches.push(params); return [{ id: 6281, protocol: "ARCHIVE-6281" }]; },
  });

  for (const name of ["movidesk_get_ticket_timeline", "movidesk_summarize_ticket", "movidesk_classify_ticket_issue"]) {
    await tools.get(name)!.handler({ ticket_id: "6280", include_past: true });
  }
  await tools.get("movidesk_get_ticket_timeline")!.handler({ protocol: "ARCHIVE-6281", include_past: true });

  assert.deepEqual(ticketReads, [
    { id: "6280", includePast: true },
    { id: "6280", includePast: true },
    { id: "6280", includePast: true },
    { id: "6281", includePast: true },
  ]);
  assert.equal(searches[0].protocol, "ARCHIVE-6281");
  assert.equal(searches[0].include_past, true);
});

test("characterization: search_tickets preserves filters and collection envelope", async () => {
  let received: Record<string, unknown> | undefined;
  const tools = setup({ searchTickets: async (params) => { received = params; return [{ id: 6280 }]; } });
  const result = await tools.get("movidesk_search_tickets")!.handler({ keyword: "VPN", from_date: "2026-08-01", owner_team: "Suporte N1", top: 10, skip: 5 }) as { structuredContent: unknown };
  assert.equal(received?.keyword, "VPN");
  assert.equal(received?.from_date, "2026-08-01");
  assert.equal(received?.owner_team, "Suporte N1");
  assert.equal(received?.top, 10);
  assert.equal(received?.skip, 5);
  assert.deepEqual(result.structuredContent, { results: [{ id: 6280 }], truncated: false });
});

test("search_tickets forwards both inclusive bounds, selected date field and archive mode", async () => {
  let received: Record<string, unknown> | undefined;
  const tools = setup({ searchTickets: async (params) => { received = params; return []; } });
  await tools.get("movidesk_search_tickets")!.handler({ from_date: "2026-01-01", to_date: "2026-03-31", date_field: "lastUpdate", include_past: true });
  assert.equal(received?.from_date, "2026-01-01");
  assert.equal(received?.to_date, "2026-03-31");
  assert.equal(received?.date_field, "lastUpdate");
  assert.equal(received?.include_past, true);
});

test("search_tickets treats legacy last_update as a single-day lastUpdate filter", async () => {
  let received: Record<string, unknown> | undefined;
  const tools = setup({ searchTickets: async (params) => { received = params; return []; } });
  await tools.get("movidesk_search_tickets")!.handler({ last_update: "2026-03-31" });
  assert.equal(received?.from_date, "2026-03-31");
  assert.equal(received?.to_date, "2026-03-31");
  assert.equal(received?.date_field, "lastUpdate");
});

test("search_tickets documents that include_past selects only the archive endpoint", () => {
  const tools = setup({ searchTickets: async () => [] });
  const description = tools.get("movidesk_search_tickets")!.config.description;
  assert.match(String(description), /from_date e to_date/);
  assert.match(String(description), /date_field/);
  assert.match(String(description), /somente \/tickets\/past/);
  assert.match(String(description), /período atravessar esses conjuntos/);
});

test("search_tickets documents exact status matching and preserves an omitted or supplied status", async () => {
  let received: Record<string, unknown> | undefined;
  const tools = setup({ searchTickets: async (params) => { received = params; return []; } });
  const description = String(tools.get("movidesk_search_tickets")!.config.description);
  assert.match(description, /igualdade exata com um nome de status configurado/);
  assert.match(description, /'Aberto' não é alias/);
  assert.match(description, /Omitir status retorna tickets de todos os status/);

  await tools.get("movidesk_search_tickets")!.handler({ status: "Em atendimento" });
  assert.equal(received?.status, "Em atendimento");
  await tools.get("movidesk_search_tickets")!.handler({ status: "Aberto" });
  assert.equal(received?.status, "Aberto", "the server forwards literal status values without mapping aliases");
  await tools.get("movidesk_search_tickets")!.handler({});
  assert.equal(received?.status, undefined, "omitting status must not add a status filter");
});

test("search_tickets wraps an identified direct ticket lookup in the stable results envelope", async () => {
  const tools = setup({ searchTickets: async () => ({ id: 6280, protocol: "20260702000000016", subject: "Ticket encontrado" }) });
  const result = await tools.get("movidesk_search_tickets")!.handler({ id: "6280" }) as { structuredContent: unknown };
  assert.deepEqual(result.structuredContent, { results: [{ id: 6280, protocol: "20260702000000016", subject: "Ticket encontrado" }], truncated: false });
});

test("search_tickets rejects combining internal ID and protocol before calling Movidesk", async () => {
  let calls = 0;
  const tools = setup({ searchTickets: async () => { calls++; return []; } });
  const result = await tools.get("movidesk_search_tickets")!.handler({ id: "6280", protocol: "20260702000000016" }) as {
    isError?: boolean;
    content: Array<{ text: string }>;
    structuredContent: { error: { code: string } };
  };

  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /Informe exatamente um entre ticket_id e protocol/);
  assert.equal(result.structuredContent.error.code, "INVALID_ARGUMENT");
  assert.equal(calls, 0);
});

test("search_tickets rejects a direct lookup object without a ticket identity", async () => {
  const tools = setup({ searchTickets: async () => ({ subject: "Ticket sem identidade" }) });
  const result = await tools.get("movidesk_search_tickets")!.handler({ id: "6280" }) as { isError: boolean; content: Array<{ text: string }> };
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /invalid_upstream_response/);
});

test("characterization: get_ticket preserves the ticket envelope", async () => {
  let receivedId = "";
  const tools = setup({ getTicket: async (id) => { receivedId = id; return [{ id: 6280, protocol: "20260702000000016", subject: "Assunto", status: "Aguardando" }]; } });
  const result = await tools.get("movidesk_get_ticket")!.handler({ ticket_id: "6280" }) as { structuredContent: unknown };
  assert.equal(receivedId, "6280");
  assert.deepEqual(result.structuredContent, { ticket: { id: 6280, protocol: "20260702000000016", subject: "Assunto", status: "Aguardando" } });
});

test("get_ticket preserves edit fields and distinguishes null from absent without exposing unrelated fields", async () => {
  const tools = setup({ getTicket: async () => ({
    id: "123", protocol: "synthetic", subject: "Teste", category: "Categoria",
    urgency: "Baixa", status: "Aguardando", justification: "Motivo",
    type: 2, serviceFirstLevelId: null, unrelated: "não retornar",
  }) });
  const result = await tools.get("movidesk_get_ticket")!.handler({ ticket_id: "123" }) as { structuredContent: { ticket: Record<string, unknown> } };
  assert.deepEqual(result.structuredContent.ticket, {
    id: "123", protocol: "synthetic", subject: "Teste", category: "Categoria",
    urgency: "Baixa", status: "Aguardando", justification: "Motivo",
    type: 2, serviceFirstLevelId: null,
  });
  const missing = setup({ getTicket: async () => ({ id: "123", subject: "Teste" }) });
  const absent = await missing.get("movidesk_get_ticket")!.handler({ ticket_id: "123" }) as { structuredContent: { ticket: Record<string, unknown> } };
  assert.equal(Object.hasOwn(absent.structuredContent.ticket, "serviceFirstLevelId"), false);
  assert.equal(Object.hasOwn(absent.structuredContent.ticket, "category"), false);
});

test("ticket tools return a sanitized error for an empty provider response", async () => {
  const tools = setup({ getTicket: async () => null });
  for (const [name, args] of [
    ["movidesk_get_ticket", { ticket_id: "6280" }],
    ["movidesk_get_ticket_timeline", { ticket_id: "6280" }],
    ["movidesk_summarize_ticket", { ticket_id: "6280" }],
    ["movidesk_classify_ticket_issue", { ticket_id: "6280" }],
  ] as const) {
    const result = await tools.get(name)!.handler(args) as { isError: boolean; content: Array<{ text: string }> };
    assert.equal(result.isError, true, name);
    assert.match(result.content[0].text, /invalid_upstream_response/, name);
    assert.doesNotMatch(result.content[0].text, /empty or invalid ticket response/i, name);
  }
});

test("characterization: list_open_tickets always returns a results object", async () => {
  let received: Record<string, unknown> | undefined;
  const tools = setup({ searchTickets: async (params) => { received = params; return []; } });
  const result = await tools.get("movidesk_list_open_tickets")!.handler({ created_date: "2026-08-16", top: 20, skip: 0 }) as { structuredContent: unknown };
  assert.equal(received?.from_date, "2026-08-16");
  assert.equal(received?.to_date, "2026-08-16");
  assert.equal(received?.top, 20);
  assert.equal(received?.skip, 0);
  assert.deepEqual(result.structuredContent, { results: [], truncated: false });
});

test("characterization: search_ticket_content finds subject and action text", async () => {
  const tools = setup({
    searchTickets: async () => [{ id: 6280, subject: "Máquina inoperante" }],
    getTicket: async () => [{ id: 6280, subject: "Máquina inoperante", actions: [{ id: 1, description: "Reinício da máquina realizado" }] }],
  });
  const result = await tools.get("movidesk_search_ticket_content")!.handler({ keyword: "máquina", from_date: "2026-08-10", case_sensitive: false, top: 20, skip: 0 }) as { structuredContent: { total: number; results: Array<{ matchedIn: string[] }>; candidateCount: number; candidateSkip: number; candidatePageIsolated: boolean } };
  assert.equal(result.structuredContent.total, 1);
  assert.deepEqual(result.structuredContent.results[0].matchedIn, ["subject", "initialDescription"]);
  assert.equal(result.structuredContent.candidateCount, 1);
  assert.equal(result.structuredContent.candidateSkip, 0);
  assert.equal(result.structuredContent.candidatePageIsolated, true);
});

test("search_ticket_content accepts the individual-ticket object returned by id lookups", async () => {
  const ticket = { id: 6246, subject: "Senha incorreta", actions: [{ id: 1, description: "consta senha incorreta" }] };
  const tools = setup({
    searchTickets: async (params) => params.id ? ticket : { results: [] },
    getTicket: async () => ticket,
  });
  const result = await tools.get("movidesk_search_ticket_content")!.handler({ id: "6246", keyword: "senha" }) as { structuredContent: { total: number; results: Array<{ id: number }> } };
  assert.equal(result.structuredContent.total, 1);
  assert.equal(result.structuredContent.results[0].id, 6246);
});

test("search_ticket_content reports later action matches as interactions", async () => {
  const ticket = { id: 6246, subject: "Senha", actions: [{ id: 1, description: "manifestação inicial" }, { id: 2, description: "Verificar zeros à esquerda" }] };
  const tools = setup({ searchTickets: async (params) => params.id ? ticket : { results: [] }, getTicket: async () => ticket });
  const result = await tools.get("movidesk_search_ticket_content")!.handler({ id: "6246", keyword: "zeros" }) as { structuredContent: { results: Array<{ matchedIn: string[] }> } };
  assert.deepEqual(result.structuredContent.results[0].matchedIn, ["interactions"]);
});

test("search_ticket_content sanitizes candidate rows without a ticket identifier", async () => {
  const tools = setup({ searchTickets: async () => [{}] });
  const result = await tools.get("movidesk_search_ticket_content")!.handler({ keyword: "senha", id: "6280" }) as { isError: boolean; content: Array<{ text: string }>; structuredContent: { error: { code: string; origin: string; traceId: string } } };
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /invalid_upstream_response/);
  assert.equal(result.structuredContent.error.code, "INTERNAL_ERROR");
  assert.equal(result.structuredContent.error.origin, "movidesk_api");
  assert.ok(result.structuredContent.error.traceId);
  assert.doesNotMatch(result.content[0].text, /invalid collection response/i);
});

test("search_ticket_content turns upstream rate limits into structured errors with retry guidance", async () => {
  const tools = setup({ searchTickets: async () => { throw Object.assign(new Error("HTTP 429"), { retryAfterSeconds: 30 }); } });
  const result = await tools.get("movidesk_search_ticket_content")!.handler({ keyword: "senha", id: "6280" }) as { isError: boolean; structuredContent: { error: { code: string; status: number; retryable: boolean; retryAfterSeconds: number } } };
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error.code, "RATE_LIMITED");
  assert.equal(result.structuredContent.error.status, 429);
  assert.equal(result.structuredContent.error.retryable, true);
  assert.equal(result.structuredContent.error.retryAfterSeconds, 30);
});

test("characterization: people and services pass only filters supported by their REST routes", async () => {
  const calls: Record<string, Record<string, unknown>> = {};
  const peopleCalls: Record<string, unknown>[] = [];
  const tools = setup({
    searchPeople: async (params) => { peopleCalls.push(params); return [{ id: 1 }]; },
    listServices: async (params) => { calls.services = params; return [{ id: 2 }]; },
  });
  await tools.get("movidesk_search_people")!.handler({ id: "1", active: true, filter: "id eq 1" });
  await tools.get("movidesk_search_people")!.handler({ name: "O'Brien", filter: "profileType eq 2" });
  await tools.get("movidesk_search_people")!.handler({ name: "Maria" });
  await tools.get("movidesk_list_services")!.handler({ name: "Instalação", active: false, filter: "name eq 'Instalação'", page: 2, page_size: 10 });
  assert.equal(peopleCalls[0].id, "1");
  assert.equal(peopleCalls[0].isActive, true);
  assert.equal(peopleCalls[0].filter, "id eq 1");
  assert.equal(peopleCalls[1].filter, "(businessName eq 'O''Brien' or corporateName eq 'O''Brien') and (profileType eq 2)");
  assert.equal(peopleCalls[2].filter, "(businessName eq 'Maria' or corporateName eq 'Maria')");
  assert.equal(calls.services.name, "Instalação");
  assert.equal(calls.services.isActive, false);
  assert.equal(calls.services.filter, "name eq 'Instalação'");
  assert.equal(calls.services.top, 10);
  assert.equal(calls.services.skip, 10);
});

test("people and service tools reject broad searches before calling Movidesk", async () => {
  let peopleCalls = 0;
  let serviceCalls = 0;
  const tools = setup({
    searchPeople: async () => { peopleCalls++; return []; },
    listServices: async () => { serviceCalls++; return []; },
  });

  for (const args of [{}, { active: true }, { active: false, id: "  " }, { filter: "   " }]) {
    const result = await tools.get("movidesk_search_people")!.handler(args) as { isError?: boolean; content: Array<{ text: string }> };
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /search_criteria_required/);
  }
  for (const args of [{}, { active: true }, { active: false, name: "  " }, { filter: "   " }]) {
    const result = await tools.get("movidesk_list_services")!.handler(args) as { isError?: boolean; content: Array<{ text: string }> };
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /search_criteria_required/);
  }

  assert.equal(peopleCalls, 0);
  assert.equal(serviceCalls, 0);
});

test("people search rejects a combined OData filter over the Movidesk limit", async () => {
  let peopleCalls = 0;
  const tools = setup({ searchPeople: async () => { peopleCalls++; return []; } });
  const result = await tools.get("movidesk_search_people")!.handler({ name: "Maria", filter: "x".repeat(1000) }) as {
    isError?: boolean;
    content: Array<{ text: string }>;
    structuredContent: { error: { code: string } };
  };

  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /filtro combinado excede/);
  assert.equal(result.structuredContent.error.code, "INVALID_ARGUMENT");
  assert.equal(peopleCalls, 0);
});

test("collection tools distinguish valid empty results from malformed provider responses", async () => {
  const emptyArrayTools = setup({ searchTickets: async () => [], searchPeople: async () => ({ results: [] }), listServices: async () => [] });
  for (const [name, args] of [["movidesk_search_tickets", {}], ["movidesk_list_open_tickets", { created_date: "2026-08-16" }], ["movidesk_search_people", { id: "synthetic" }], ["movidesk_list_services", { name: "synthetic" }]] as const) {
    const result = await emptyArrayTools.get(name)!.handler(args) as { isError?: boolean; structuredContent: { results: unknown[]; truncated: boolean } };
    assert.notEqual(result.isError, true, `${name} should preserve a valid empty collection`);
    assert.deepEqual(result.structuredContent.results, []);
    assert.equal(result.structuredContent.truncated, false);
  }

  const malformedTools = setup({ searchTickets: async () => ({ results: "provider-secret" }), searchPeople: async () => null, listServices: async () => ({ error: "provider-secret" }) });
  for (const [name, args] of [["movidesk_search_tickets", {}], ["movidesk_list_open_tickets", { created_date: "2026-08-16" }], ["movidesk_search_people", { id: "synthetic" }], ["movidesk_list_services", { name: "synthetic" }]] as const) {
    const result = await malformedTools.get(name)!.handler(args) as { isError: boolean; content: Array<{ text: string }> };
    assert.equal(result.isError, true, `${name} should mark malformed provider data as an error`);
    assert.match(result.content[0].text, /invalid_upstream_response/);
    assert.doesNotMatch(result.content[0].text, /provider-secret/);
  }
});

test("collection tools signal when each collection reaches its requested limit", async () => {
  const tools = setup({
    searchTickets: async () => [{ id: 1 }, { id: 2 }],
    searchPeople: async () => ({ results: [{ id: 1 }, { id: 2 }] }),
    listServices: async () => [{ id: 1 }, { id: 2 }],
  });
  for (const [name, args] of [
    ["movidesk_search_tickets", { top: 2, skip: 0 }],
    ["movidesk_list_open_tickets", { created_date: "2026-08-16", top: 2, skip: 0 }],
    ["movidesk_search_people", { id: "synthetic-person", top: 2, skip: 0 }],
    ["movidesk_list_services", { name: "synthetic-service", page_size: 2 }],
  ] as const) {
    const result = await tools.get(name)!.handler(args) as { structuredContent: { truncated: boolean }; content: Array<{ text: string }> };
    assert.equal(result.structuredContent.truncated, true, `${name} should flag a full page`);
    assert.match(result.content[0].text, /página atingiu o limite/i, name);
  }
});

test("content search signals that its candidate page reached the requested limit", async () => {
  const tools = setup({ searchTickets: async () => [{ id: 1 }], getTicket: async () => ({ id: 1, subject: "Sem relação" }) });
  const result = await tools.get("movidesk_search_ticket_content")!.handler({ keyword: "falha", id: "1", top: 1 }) as { structuredContent: { results: unknown[]; truncated: boolean; candidateCount: number; candidatePageSize: number; candidateTruncated: boolean } };
  assert.deepEqual(result.structuredContent.results, []);
  assert.equal(result.structuredContent.truncated, true);
  assert.equal(result.structuredContent.candidateCount, 1);
  assert.equal(result.structuredContent.candidatePageSize, 1);
  assert.equal(result.structuredContent.candidateTruncated, true);
});

test("content search signals when a matched excerpt is truncated", async () => {
  const tools = setup({ searchTickets: async () => [{ id: 1 }], getTicket: async () => ({ id: 1, actions: [{ description: `falha ${"detalhe ".repeat(100)}` }] }) });
  const result = await tools.get("movidesk_search_ticket_content")!.handler({ keyword: "falha", id: "1", top: 5 }) as { structuredContent: { results: Array<{ matchedText: string; matchedTextTruncated: boolean }> } };
  assert.equal(result.structuredContent.results.length, 1);
  assert.equal(result.structuredContent.results[0].matchedText.length, 500);
  assert.equal(result.structuredContent.results[0].matchedTextTruncated, true);
});

test("similar-ticket search signals when its candidate page reaches the lookahead limit", async () => {
  const ticket = (id: number) => ({ id, protocol: String(id), subject: "Falha recorrente no sensor", description: "Equipamento para ao iniciar" });
  let candidateSkip: number | undefined;
  const tools = setup({ searchTickets: async (params) => { candidateSkip = Number(params.skip); return [{ id: 6069 }, { id: 6070 }]; }, getTicket: async (id) => ticket(Number(id)) });
  const result = await tools.get("movidesk_find_similar_tickets")!.handler({ ticket_id: "5871", top: 1, skip: 5 }) as { structuredContent: { results: unknown[]; truncated: boolean; candidateCount: number; candidateSkip: number; candidatePageSize: number; candidateTruncated: boolean; candidatePageIsolated: boolean } };
  assert.equal(result.structuredContent.results.length, 1);
  assert.equal(result.structuredContent.truncated, true);
  assert.equal(candidateSkip, 5);
  assert.equal(result.structuredContent.candidateCount, 2);
  assert.equal(result.structuredContent.candidateSkip, 5);
  assert.equal(result.structuredContent.candidatePageSize, 2);
  assert.equal(result.structuredContent.candidateTruncated, true);
  assert.equal(result.structuredContent.candidatePageIsolated, true);
});
