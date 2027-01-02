import assert from "node:assert/strict";
import { test } from "node:test";
import { registerPersonTool } from "../../../mcp/movidesk/worker/movidesk-person-tool";
import { writeMovideskPerson } from "../../../mcp/movidesk/worker/movidesk-person-write";
import { classifyPersonWriteDiagnostic } from "../../../mcp/movidesk/worker/movidesk-person-write-diagnostic";

const link = {
  id: "org-1", forceChildrenToHaveSomeAgreement: false, allowAllServices: false,
  includeInParents: false, loadChildOrganizations: false, services: [{ id: 12, copyToChildren: false }],
};
const fields = { businessName: "Pessoa sintÃ©tica", isActive: true, personType: 1, profileType: 2, relationships: [link] };

function fixture() {
  let handler: (args: unknown) => Promise<any>, writes = 0, reads = 0;
  let payload: unknown;
  registerPersonTool({ registerTool(_name: string, _config: unknown, callback: typeof handler) { handler = callback; } } as never, {
    async writePerson(_op: string, _id: string | undefined, value: unknown) { writes++; payload = value; return { outcome: "accepted", id: "123" }; },
    async searchPeople(params: unknown) { reads++; assert.deepEqual(params, { id: "123", expand: "emails,teams,relationships($expand=services)", top: 2 }); return [{ id: "123", ...fields }]; },
  } as never, { token: "synthetic", authorize: async () => {} });
  return { call: (args: unknown) => handler!(args), counts: () => ({ writes, reads, payload }) };
}

test("explicit bounded organization link is sent once and verified", async () => {
  const f = fixture();
  assert.equal((await f.call({ operation: "create", fields })).structuredContent.outcome, "verified");
  assert.deepEqual(f.counts(), { writes: 1, reads: 1, payload: fields });
});

test("invalid or expansive organization links cannot be written", async () => {
  for (const relationship of [
    { ...link, allowAllServices: true }, { ...link, services: [] },
    { ...link, includeInParents: true }, { ...link, loadChildOrganizations: true },
    { ...link, forceChildrenToHaveSomeAgreement: true },
    { ...link, services: [{ id: 12, copyToChildren: true }] },
    { ...link, services: [{ id: 12, copyToChildren: false }, { id: 12, copyToChildren: false }] },
    { ...link, id: "" },
  ]) {
    const f = fixture();
    assert.equal((await f.call({ operation: "create", fields: { ...fields, relationships: [relationship] } })).structuredContent.outcome, "blocked");
    assert.equal(f.counts().writes, 0);
  }
  const duplicate = fixture();
  assert.equal((await duplicate.call({ operation: "create", fields: { ...fields, relationships: [link, link] } })).structuredContent.outcome, "blocked");
  const update = fixture();
  assert.equal((await update.call({ operation: "update", person_id: "123", fields: { relationships: [link] } })).structuredContent.outcome, "blocked");
  assert.equal(update.counts().writes, 0);
});

test("provider errors expose only a fixed area and do not retry", async () => {
  let calls = 0;
  const result = await writeMovideskPerson("create", undefined, fields, "synthetic", (async () => {
    calls++;
    return { response: Response.json({ message: "relationships required for private@example.invalid" }, { status: 400 }), bytes: null };
  }) as never);
  assert.equal(result.outcome, "rejected");
  assert.equal(result.diagnostic, "person_relationships");
  assert.equal(calls, 1);
  assert.equal(classifyPersonWriteDiagnostic({ message: "Bad request" }), undefined);
  assert.equal(classifyPersonWriteDiagnostic({ message: "emailType invalid" }), "person_email");
});
