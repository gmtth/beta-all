import assert from "node:assert/strict";
import { test } from "node:test";
import { createMovideskTicket } from "../../../mcp/movidesk/worker/movidesk-ticket-write";

const payload = { subject: "Synthetic", type: 1, createdBy: { id: "123" }, actions: [{ type: 1, description: "Synthetic" }] };

test("ticket creation errors expose fixed diagnostic labels without provider data or retry", async () => {
  for (const [message, diagnostic] of [
    ["createdBy invalid private@example.invalid", "ticket_creator"],
    ["ticket.type is required private@example.invalid", "ticket_type"],
    ["actions invalid private@example.invalid", "ticket_action"],
    ["Bad request private@example.invalid", undefined],
    ["type is required private@example.invalid", undefined],
  ] as const) {
    let calls = 0;
    const result = await createMovideskTicket(payload as never, "synthetic", (async (_url: URL, init: RequestInit) => {
      calls++;
      assert.equal(init.method, "POST");
      return { response: Response.json({ message }, { status: 400 }), bytes: null };
    }) as never);
    assert.equal(result.outcome, "rejected");
    assert.equal(result.status, 400);
    assert.equal(result.diagnostic, diagnostic);
    assert.equal(JSON.stringify(result).includes("private@example.invalid"), false);
    assert.equal(calls, 1);
  }
});

test("uncertain ticket creation is not retried or classified as a validation error", async () => {
  let calls = 0;
  const result = await createMovideskTicket(payload as never, "synthetic", (async () => {
    calls++;
    return { response: Response.json({ message: "createdBy invalid" }, { status: 408 }), bytes: null };
  }) as never);
  assert.equal(result.outcome, "uncertain");
  assert.equal(result.diagnostic, undefined);
  assert.equal(calls, 1);
});
