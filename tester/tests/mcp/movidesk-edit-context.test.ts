import assert from "node:assert/strict";
import { test } from "node:test";
import { registerMovideskTools, type MovideskReader } from "../../../mcp/movidesk/worker/mcp-tools";
import { agentTeamsSchema, agentTeamsOutput, personAssetsOutput, ticketCustomFieldsOutput } from "../../../mcp/movidesk/worker/movidesk-edit-context";

type Tool = { config: { inputSchema: { safeParse(value: unknown): { success: boolean } }; securitySchemes: Array<{ scopes: string[] }>; annotations: { readOnlyHint: boolean } }; handler: (args: unknown) => Promise<{ isError?: boolean; structuredContent: unknown }> };
function setup(client: Partial<MovideskReader>) {
  const tools = new Map<string, Tool>();
  registerMovideskTools({ registerTool(name: string, config: Tool["config"], handler: Tool["handler"]) { tools.set(name, { config, handler }); } }, client as MovideskReader, "synthetic-token");
  return tools;
}
test("new read tools declare read authorization and reject missing input", () => {
  const tools = setup({});
  for (const name of ["movidesk_get_agent_teams", "movidesk_get_person_assets", "movidesk_get_ticket_custom_fields"]) {
    const tool = tools.get(name)!;
    assert.equal(tool.config.annotations.readOnlyHint, true);
    assert.deepEqual(tool.config.securitySchemes[0].scopes, ["movidesk:read"]);
    assert.equal(tool.config.inputSchema.safeParse({}).success, false);
  }
  assert.equal(agentTeamsSchema.safeParse({ person_id: " " }).success, false);
});
test("agent teams preserves membership and limits source lookup to the requested person", async () => {
  const calls: unknown[] = [];
  const tools = setup({ searchPeople: async (params) => {
    calls.push(params);
    return [{ id: "p1", isActive: true, profileType: 1, teams: ["Suporte"], email: "private@example.invalid" }];
  } });
  const result = await tools.get("movidesk_get_agent_teams")!.handler({ person_id: "p1" });
  assert.deepEqual(calls, [{ id: "p1", select: "id,isActive,profileType,teams", top: 2 }]);
  assert.deepEqual(agentTeamsOutput.parse(result.structuredContent), { found: true, personId: "p1", isActive: true, profileType: 1, teams: ["Suporte"], coverage: "person_memberships_only" });
});
test("assets distinguish missing data from empty links and do not expose person details", async () => {
  for (const [source, expected] of [
    [[{ id: "p1", atAssets: [{ id: "a1", name: "Máquina", label: "A" }], email: "private@example.invalid" }], [{ id: "a1", name: "Máquina", label: "A" }]],
    [[{ id: "p1", atAssets: [{ Id: "a2", name: "Ativo", label: "B" }] }], [{ id: "a2", name: "Ativo", label: "B" }]],
    [[{ id: "p1", atAssets: [] }], []],
    [[{ id: "p1" }], null],
  ] as const) {
    const tools = setup({ searchPeople: async () => source });
    const result = await tools.get("movidesk_get_person_assets")!.handler({ person_id: "p1" });
    assert.deepEqual(personAssetsOutput.parse(result.structuredContent).assets, expected);
    assert.doesNotMatch(JSON.stringify(result.structuredContent), /private@example/);
  }
});
test("ticket fields preserve rule, line and selected items without treating them as catalog", async () => {
  const tools = setup({ getTicket: async (id) => ({ id, customFieldValues: [{ customFieldId: 1, customFieldRuleId: 2, line: 1, value: null, items: [{ customFieldItem: "A" }] }] }) });
  const result = await tools.get("movidesk_get_ticket_custom_fields")!.handler({ ticket_id: "123" });
  assert.deepEqual(ticketCustomFieldsOutput.parse(result.structuredContent), { ticketId: "123", values: [{ customFieldId: 1, customFieldRuleId: 2, line: 1, value: null, items: [{ customFieldItem: "A" }] }], coverage: "ticket_values_only" });
});
test("missing people, malformed responses and upstream failures stay distinct", async () => {
  const empty = await setup({ searchPeople: async () => [] }).get("movidesk_get_agent_teams")!.handler({ person_id: "p1" });
  assert.equal(agentTeamsOutput.parse(empty.structuredContent).found, false);
  for (const response of [[{ id: "other" }], [{ id: "p1", teams: "invalid" }], null]) {
    const result = await setup({ searchPeople: async () => response }).get("movidesk_get_agent_teams")!.handler({ person_id: "p1" });
    assert.equal(result.isError, true);
  }
  const failed = await setup({ getTicket: async () => { throw new Error("HTTP 429"); } }).get("movidesk_get_ticket_custom_fields")!.handler({ ticket_id: "123" });
  assert.equal(failed.isError, true);
});
