import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyTicketCreateDiagnostic, createMovideskTicket } from "../../../mcp/movidesk/worker/movidesk-ticket-write";
import { createTicketPayload } from "../../../mcp/movidesk/worker/movidesk-ticket-create-tool";
import { registerTicketCreateTool } from "../../../mcp/movidesk/worker/movidesk-ticket-create-tool";
import { z } from "zod";
import { readTicketCreateObservation } from "../../../mcp/movidesk/worker/movidesk-ticket-create-diagnostic";

const payload = { subject: "Synthetic", type: 1, createdBy: { id: "123" }, actions: [{ type: 1, description: "Synthetic" }] };

test("published creation schema requires an explicit nonempty client list", () => {
  let schema: z.ZodRawShape | undefined;
  registerTicketCreateTool({ registerTool(_name: string, config: { inputSchema: z.ZodRawShape }) {
    schema = config.inputSchema;
  } } as never, {} as never, { token: "synthetic", authorize: async () => "test@example.invalid" });
  assert.ok(schema);
  const input = z.object(schema);
  const base = { subject: "Synthetic", description: "Synthetic", type: 1 };
  assert.equal(input.safeParse(base).success, false);
  assert.equal(input.safeParse({ ...base, clients: [] }).success, false);
  assert.equal(input.safeParse({ ...base, clients: [{ id: "123" }] }).success, true);
});

test("creation accepts a documented scalar ID or an object ID, never inventing an absent ID", async () => {
  for (const [body, id] of [["123", "123"], ['{"id":123}', "123"], ["{}", undefined], ["", undefined]] as const) {
    const result = await createMovideskTicket(payload as never, "synthetic", (async () => ({
      response: new Response(body), bytes: new TextEncoder().encode(body),
    })) as never);
    assert.equal(result.outcome, "accepted");
    assert.equal(result.id, id);
  }
});

test("ticket validation diagnostics identify fields without interpreting email addresses or generic error types", () => {
  assert.equal(classifyTicketCreateDiagnostic({ message: "Cannot contact actions@example.invalid" }), undefined);
  assert.equal(classifyTicketCreateDiagnostic({ type: "invalid_request", message: "Bad request" }), undefined);
  assert.equal(classifyTicketCreateDiagnostic({ Message: "Invalid", ModelState: { "ticket.createdBy": ["Required"] } }), "ticket_creator");
  assert.equal(classifyTicketCreateDiagnostic({ errors: { "ticket.type": ["Required"] } }), "ticket_type");
  assert.equal(classifyTicketCreateDiagnostic({ errors: { actions: ["Required"] } }), "ticket_action");
  assert.equal(classifyTicketCreateDiagnostic({ errors: { clients: ["Required"] } }), "clients");
});

test("internal ticket can explicitly include the authenticated client in its POST payload", async () => {
  const input = { subject: "Synthetic", description: "Synthetic", type: 1 as const, clients: [{ id: "123" }] };
  const body = createTicketPayload(input, "123");
  assert.ok(body);
  assert.deepEqual(body.clients, [{ id: "123" }]);
  assert.deepEqual(body.createdBy, { id: "123" });
  assert.equal(body.actions[0].type, 1);
  let calls = 0;
  await createMovideskTicket(body, "synthetic", (async (_url: URL, init: RequestInit) => {
    calls++;
    assert.equal(init.method, "POST");
    assert.deepEqual(JSON.parse(String(init.body)), body);
    return { response: new Response("123"), bytes: new TextEncoder().encode("123") };
  }) as never);
  assert.equal(calls, 1);
});

test("ticket rejection distinguishes missing, non-JSON and unrecognized provider bodies without exposing them", async () => {
  for (const [body, state] of [
    ["", "ticket_body_empty"],
    ["<html>private@example.invalid</html>", "ticket_body_non_json"],
    ['{"message":"Bad request private@example.invalid"}', "ticket_body_unrecognized"],
    ["x".repeat(4097), "ticket_body_oversized"],
  ] as const) {
    let calls = 0;
    const result = await createMovideskTicket(payload as never, "synthetic", (async () => {
      calls++;
      return { response: new Response(body, { status: 400 }), bytes: null };
    }) as never);
    assert.deepEqual(result, { outcome: "rejected", status: 400, diagnosticState: state });
    assert.equal(calls, 1);
  }
});

test("ticket rejection preserves fixed diagnostic labels without returning provider text", async () => {
  const result = await createMovideskTicket(payload as never, "synthetic", (async () => ({
    response: Response.json({ message: "createdBy invalid private@example.invalid" }, { status: 400 }), bytes: null,
  })) as never);
  assert.deepEqual(result, { outcome: "rejected", status: 400, diagnostic: "ticket_creator" });
});

test("unreadable ticket error body is classified without throwing", async () => {
  const body = new ReadableStream({ start(controller) { controller.error(new Error("private")); } });
  assert.deepEqual(await readTicketCreateObservation(new Response(body), () => undefined),
    { diagnosticState: "ticket_body_unreadable" });
});

test("stalled ticket error body times out without exposing it", async () => {
  const body = new ReadableStream({ start() {} });
  assert.deepEqual(await readTicketCreateObservation(new Response(body), () => undefined),
    { diagnosticState: "ticket_body_timeout" });
});
