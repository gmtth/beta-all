import assert from "node:assert/strict";
import { test } from "node:test";
import type { z } from "zod";
import { registerMovideskTools, type MovideskReader } from "../../../mcp/movidesk/worker/mcp-tools";

function tools() {
  const registered = new Map<string, {
    config: { inputSchema: z.ZodType; securitySchemes: unknown };
    handler: (args: unknown) => Promise<unknown>;
  }>();
  const calls: Array<{ method: string; params: Record<string, unknown> }> = [];
  const client = {
    async searchPeople(params: Record<string, unknown>) { calls.push({ method: "people", params }); return []; },
    async listServices(params: Record<string, unknown>) { calls.push({ method: "services", params }); return []; },
    async searchTickets(params: Record<string, unknown>) { calls.push({ method: "tickets", params }); return []; },
  } as unknown as MovideskReader;
  registerMovideskTools({ registerTool(name: string, config: never, handler: never) {
    registered.set(name, { config, handler });
  } }, client, "synthetic-token");
  return { registered, calls };
}

test("all Movidesk read tools advertise only the read scope", () => {
  const { registered } = tools();
  assert.ok(registered.size > 15);
  for (const [name, tool] of registered) {
    assert.ok(name.startsWith("movidesk_"));
    assert.deepEqual(tool.config.securitySchemes, [{ type: "oauth2", scopes: ["movidesk:read"] }], name);
  }
});

test("false remains false and non-boolean inputs are rejected by Movidesk read handlers", async () => {
  const { registered, calls } = tools();
  for (const [name, input, field] of [
    ["movidesk_search_people", { id: "person-1", active: false }, "isActive"],
    ["movidesk_list_services", { id: "42", active: false }, "isActive"],
    ["movidesk_search_tickets", { id: "123", include_past: false }, "include_past"],
  ] as const) {
    const tool = registered.get(name)!;
    const parsed = tool.config.inputSchema.parse(input);
    await tool.handler(parsed);
    assert.equal(calls.at(-1)?.params[field], false, name);
    assert.equal(tool.config.inputSchema.safeParse({ ...input, [field === "isActive" ? "active" : field]: true }).success, true);
  }
  const people = registered.get("movidesk_search_people")!.config.inputSchema;
  assert.equal((people.parse({ id: "person-1", active: true }) as { active: boolean }).active, true);
  assert.equal(people.safeParse({ id: "person-1", active: "false" }).success, false);
  assert.equal(people.safeParse({ id: "person-1", active: "true" }).success, false);
  assert.equal(people.safeParse({ id: "person-1", active: "no" }).success, false);
  assert.equal(people.safeParse({ id: "person-1", active: null }).success, false);
});
