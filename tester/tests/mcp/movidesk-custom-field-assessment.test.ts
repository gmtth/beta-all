import assert from "node:assert/strict";
import { test } from "node:test";
import { ticketCustomFieldsDiagnostic } from "../../../mcp/movidesk/worker/movidesk-edit-context";
import { registerMovideskTools } from "../../../mcp/movidesk/worker/mcp-tools";

test("diagnostic distinguishes absent, null and empty without claiming a complete catalog", () => {
  for (const [ticket, expected] of [
    [{ id: 123 }, "ausente"], [{ id: 123, customFieldValues: null }, "nulo"],
    [{ id: 123, customFieldValues: [] }, "lista"],
  ] as const) {
    const message = ticketCustomFieldsDiagnostic(ticket, "123");
    assert.ok(message.includes("Conjunto de valores: " + expected));
    assert.ok(message.includes("edição permanece bloqueada"));
  }
});

test("diagnostic counts incomplete and duplicate field-rule-line identities", () => {
  const entry = { customFieldId: 10, customFieldRuleId: 20, line: 1, value: "Sintético" };
  const message = ticketCustomFieldsDiagnostic({ id: 123, customFieldValues: [
    entry, entry, { ...entry, line: 2 }, { customFieldId: 11 },
  ] }, "123");
  assert.ok(message.includes("registros visíveis: 4"));
  assert.ok(message.includes("identidades incompletas: 1"));
  assert.ok(message.includes("identidades repetidas: 1"));
  assert.ok(!message.includes("Sintético"));
});

test("read tool includes diagnostic without additional provider calls", async () => {
  let reads = 0;
  let requested: unknown[] = [];
  let handler!: (args: unknown) => Promise<{ content: Array<{ text: string }>; structuredContent: { coverage: string } }>;
  const server = { registerTool(name: string, _config: unknown, fn: typeof handler) {
    if (name === "movidesk_get_ticket_custom_fields") handler = fn;
  } };
  registerMovideskTools(server, { getTicket: async (...args: unknown[]) => { reads++; requested = args; return { id: 123, customFieldValues: [] }; } } as never, "synthetic");
  const result = await handler({ ticket_id: "123" });
  assert.equal(result.structuredContent.coverage, "ticket_values_only");
  assert.ok(result.content[0].text.includes("somente leitura"));
  assert.equal(reads, 1);
  assert.deepEqual(requested, ["123", "synthetic", undefined, false, true]);
});
