import assert from "node:assert/strict";
import { test } from "node:test";
import { writeMovideskPerson } from "../../../mcp/movidesk/worker/movidesk-person-write";
import { registerPersonTool } from "../../../mcp/movidesk/worker/movidesk-person-tool";

const id = "12345678-1234-4234-8234-123456789abc";

async function write(body: string, operation: "create" | "update" = "create") {
  let calls = 0;
  const result = await writeMovideskPerson(operation, operation === "update" ? "123" : undefined,
    { businessName: "Synthetic" }, "synthetic", (async (_url: URL, init: RequestInit) => {
      calls++;
      assert.equal(init.method, operation === "create" ? "POST" : "PATCH");
      return { response: new Response(body, { status: 200 }), bytes: new TextEncoder().encode(body) };
    }) as never);
  return { result, calls };
}

test("person creation extracts documented scalar IDs and bounded alternate representations", async () => {
  for (const [body, expected] of [
    [JSON.stringify(id), id], ["123", "123"], [id, id],
    [JSON.stringify({ id }), id], [JSON.stringify("123"), "123"],
  ]) {
    const { result, calls } = await write(body);
    assert.equal(result.outcome, "accepted");
    assert.equal(result.id, expected);
    assert.equal(calls, 1);
  }
});

test("unrecognized or unsafe create responses do not invent an ID or retry", async () => {
  for (const body of ["", "null", "true", "not an id", '{"message":"accepted"}', '{"id":"../other"}', JSON.stringify([id])]) {
    const { result, calls } = await write(body);
    assert.equal(result.outcome, "accepted");
    assert.equal(result.id, undefined);
    assert.equal(calls, 1);
  }
});

test("person update retains the requested ID and sends one PATCH", async () => {
  const { result, calls } = await write(JSON.stringify({ id }), "update");
  assert.equal(result.outcome, "accepted");
  assert.equal(result.id, "123");
  assert.equal(calls, 1);
});

test("accepted person creation reports mismatched relationship fields without values or retries", async () => {
  let handler: (args: unknown) => Promise<any>, writes = 0;
  const relationship = { id: "org-test", forceChildrenToHaveSomeAgreement: false,
    allowAllServices: true, includeInParents: false, loadChildOrganizations: false, services: [] };
  const fields = { businessName: "Synthetic", isActive: true, personType: 1, profileType: 2, relationships: [relationship] };
  registerPersonTool({ registerTool(_name: string, _config: unknown, h: typeof handler) { handler = h; } } as never, {
    async writePerson() { writes++; return { outcome: "accepted", id }; },
    async searchPeople() { return [{ id, ...fields, relationships: [{ ...relationship,
      forceChildrenToHaveSomeAgreement: true, includeInParents: null }] }]; },
  } as never, { token: "synthetic", authorize: async () => {} });
  const result = await handler!({ operation: "create", fields });
  assert.equal(result.structuredContent.outcome, "accepted_pending");
  assert.match(result.structuredContent.message, /forceChildrenToHaveSomeAgreement/);
  assert.match(result.structuredContent.message, /includeInParents/);
  assert.equal(writes, 1);
});
