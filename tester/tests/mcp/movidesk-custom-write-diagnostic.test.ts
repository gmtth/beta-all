import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyWriteDiagnostic, readWriteDiagnostic, writeDiagnosticLabel } from "../../../mcp/movidesk/worker/movidesk-write-diagnostic";
import { patchMovideskTicket } from "../../../mcp/movidesk/worker/movidesk-ticket-write";

test("custom field errors return fixed area labels without provider text", async () => {
  const secret = "private-fixture-token";
  const cases = [
    ["customFieldValues inválido", "custom_fields"],
    ["customFieldRuleId inválido", "custom_field_rule"],
    ["customFieldValues: personId inválido", "custom_field_person"],
    ["customFieldValues.items inválido", "custom_field_items"],
    ["valor do campo personalizado inválido", "custom_field_value"],
  ] as const;
  for (const [message, expected] of cases) {
    const result = await readWriteDiagnostic(Response.json({ errors: [{ message: message + " " + secret }] }));
    assert.equal(result, expected);
    assert.ok(!writeDiagnosticLabel(expected).includes(secret));
  }
  assert.equal(await readWriteDiagnostic(new Response("customFieldValues inválido " + secret)), "custom_fields");
  assert.equal(await readWriteDiagnostic(new Response("customFieldValues " + "x".repeat(5000))), undefined);
  assert.equal(classifyWriteDiagnostic({ arbitrary: secret }), undefined);
});

test("ticket PATCH sends the exact synthetic JSON once and classifies a provider rejection", async () => {
  const fields = { customFieldValues: [
    { customFieldId: 10, customFieldRuleId: 20, line: 1, value: null, items: [{ personId: "123" }] },
    { customFieldId: 11, customFieldRuleId: 20, line: 1, value: "Depois", items: [] },
  ] };
  let calls = 0;
  const fetchBinary = async (input: RequestInfo | URL, init?: RequestInit) => {
    calls++;
    const url = new URL(String(input));
    assert.equal(url.origin + url.pathname, "https://api.movidesk.com/public/v1/tickets");
    assert.equal(url.searchParams.get("id"), "123");
    assert.equal(url.searchParams.get("token"), "synthetic");
    assert.equal(init?.method, "PATCH");
    assert.equal(init?.body, JSON.stringify(fields));
    return { response: Response.json({ message: "customFieldValues: personId inválido private-fixture-token" }, { status: 400 }), bytes: null };
  };
  assert.deepEqual(await patchMovideskTicket("123", fields, "synthetic", fetchBinary),
    { outcome: "rejected", status: 400, diagnostic: "custom_field_person" });
  assert.equal(calls, 1);
  assert.deepEqual(await patchMovideskTicket("123", fields, undefined, fetchBinary), { outcome: "rejected" });
  assert.equal(calls, 1);
});
