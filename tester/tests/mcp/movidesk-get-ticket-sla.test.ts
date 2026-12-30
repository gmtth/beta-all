import assert from "node:assert/strict";
import { test } from "node:test";
import { registerMovideskTools, type MovideskReader } from "../../../mcp/movidesk/worker/mcp-tools";

async function readTicket(ticket: Record<string, unknown>) {
  let handler!: (args: unknown) => Promise<unknown>;
  registerMovideskTools({ registerTool(name: string, _config: unknown, fn: typeof handler) {
    if (name === "movidesk_get_ticket") handler = fn;
  } }, { getTicket: async () => [ticket] } as unknown as MovideskReader, "synthetic");
  const result = await handler({ ticket_id: "123" }) as { structuredContent: { ticket: Record<string, unknown> } };
  return result.structuredContent.ticket;
}

test("consulta preserva os valores de SLA sem converter horário", async () => {
  const fields = { slaSolutionDate: "2026-12-07T16:46:48.1234567", slaSolutionDateIsPaused: false, slaSolutionChangedByUser: true };
  const result = await readTicket({ id: 123, protocol: "456", ...fields });
  for (const [key, value] of Object.entries(fields)) assert.equal(result[key], value);
});

test("consulta distingue SLA nulo de campo ausente", async () => {
  const result = await readTicket({ id: 123, protocol: "456", slaSolutionDate: null, slaSolutionDateIsPaused: null });
  assert.equal(result.slaSolutionDate, null);
  assert.equal(result.slaSolutionDateIsPaused, null);
  assert.equal(Object.hasOwn(result, "slaSolutionChangedByUser"), false);
});
