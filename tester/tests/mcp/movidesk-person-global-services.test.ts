import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { registerPersonTool } from "../../../mcp/movidesk/worker/movidesk-person-tool";
import { writeMovideskPerson } from "../../../mcp/movidesk/worker/movidesk-person-write";

const link = {
  id: "org-test", forceChildrenToHaveSomeAgreement: false, allowAllServices: true,
  includeInParents: false, loadChildOrganizations: false, services: [],
};
const fields = { businessName: "Synthetic", isActive: true, personType: 1, profileType: 2, relationships: [link] };

function fixture() {
  let handler: (args: any) => Promise<any>, config: any, writes = 0, payload: unknown;
  registerPersonTool({ registerTool(_name: string, c: unknown, h: typeof handler) { config = c; handler = h; } } as never, {
    async writePerson(_operation: string, _id: string, data: unknown) { writes++; payload = data; return { outcome: "accepted", id: "123" }; },
    async searchPeople() { return [{ id: "123", ...fields }]; },
  } as never, { token: "synthetic", authorize: async () => {} });
  return { call: (args: unknown) => handler!(args), schema: () => z.object(config.inputSchema), counts: () => ({ writes, payload }) };
}

test("global service access is explicit, non-propagating and preserved in the POST", async () => {
  const f = fixture();
  const args = { operation: "create", fields };
  assert.equal(f.schema().safeParse(args).success, true);
  const json = z.toJSONSchema(f.schema()) as any;
  assert.ok(JSON.stringify(json.properties.fields.properties.relationships).includes('"maxItems":0'));
  assert.equal((await f.call(args)).structuredContent.outcome, "verified");
  assert.deepEqual(f.counts(), { writes: 1, payload: fields });
  let sent: unknown;
  await writeMovideskPerson("create", undefined, fields, "synthetic", (async (_url: URL, init: RequestInit) => {
    assert.equal(init.method, "POST");
    sent = JSON.parse(String(init.body));
    return { response: new Response("123"), bytes: new TextEncoder().encode('"123"') };
  }) as never);
  assert.deepEqual(sent, fields);
});

test("global access cannot propagate or mix with explicit services; restricted access requires services", async () => {
  for (const invalid of [
    { ...link, includeInParents: true }, { ...link, loadChildOrganizations: true },
    { ...link, forceChildrenToHaveSomeAgreement: true },
    { ...link, services: [{ id: 1, copyToChildren: false }] },
    { ...link, allowAllServices: false },
  ]) {
    const f = fixture();
    assert.equal((await f.call({ operation: "create", fields: { ...fields, relationships: [invalid] } })).structuredContent.outcome, "blocked");
    assert.equal(f.counts().writes, 0);
  }
});
