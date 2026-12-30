import assert from "node:assert/strict";
import { test } from "node:test";
import { registerTicketCreateTool } from "../../../mcp/movidesk/worker/movidesk-ticket-create-tool";

test("explains identity lookup failures without creating or exposing personal data", async () => {
  const cases = [
    { rows: [], message: "Nenhum cadastro" },
    { rows: [{}, {}], message: "Mais de um cadastro" },
    { rows: [{ id: "1", emails: [{ email: "other@example.invalid" }], isActive: true }], message: "não confirmou o e-mail" },
    { rows: [{ id: "1", emails: [{ email: "analyst@example.invalid" }], isActive: false }], message: "atividade e código" },
  ];
  for (const item of cases) {
    let handler: (args: any) => Promise<any>, writes = 0;
    registerTicketCreateTool({ registerTool(_name: string, _config: unknown, cb: typeof handler) { handler = cb; } } as never,
      { searchPeople: async () => item.rows, createTicket: async () => { writes++; } } as never,
      { token: "synthetic", authorize: async () => "analyst@example.invalid" });
    const result = await handler!({ subject: "Teste", description: "Teste", type: 1 });
    assert.equal(result.structuredContent.outcome, "blocked");
    assert.ok(result.structuredContent.message.includes(item.message));
    assert.ok(!result.structuredContent.message.includes("@"));
    assert.equal(writes, 0);
  }
});

test("explains a failed identity lookup without sending a creation", async () => {
  let handler: (args: any) => Promise<any>, writes = 0;
  registerTicketCreateTool({ registerTool(_name: string, _config: unknown, cb: typeof handler) { handler = cb; } } as never,
    { searchPeople: async () => { throw new Error("private detail"); }, createTicket: async () => { writes++; } } as never,
    { token: "synthetic", authorize: async () => "analyst@example.invalid" });
  const result = await handler!({ subject: "Teste", description: "Teste", type: 1 });
  assert.match(result.structuredContent.message, /consulta.*falhou/);
  assert.ok(!result.structuredContent.message.includes("private detail"));
  assert.equal(writes, 0);
});
