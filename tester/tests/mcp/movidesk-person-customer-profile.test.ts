import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { registerPersonTool } from "../../../mcp/movidesk/worker/movidesk-person-tool";

function fixture() {
  let handler: (args: unknown) => Promise<any>, writes = 0;
  let person: Record<string, unknown> = { id: "123", businessName: "Synthetic", isActive: true, personType: 1, profileType: 2, observations: "Original" };
  registerPersonTool({ registerTool(_name: string, _config: unknown, h: typeof handler) { handler = h; } } as never, {
    async searchPeople() { return [{ ...person }]; },
    async writePerson(_operation: string, _id: string, fields: Record<string, unknown>) {
      writes++;
      person = { ...person, ...fields };
      return { outcome: "accepted", id: "123" };
    },
  } as never, { token: "synthetic", authorize: async () => {} });
  return { call: (args: unknown) => handler!(args), writes: () => writes };
}

test("person creation permits customer profile and blocks agent or mixed profiles", async () => {
  for (const profileType of [1, 3]) {
    const f = fixture();
    const result = await f.call({ operation: "create", fields: { businessName: "Synthetic", isActive: true, personType: 1, profileType } });
    assert.equal(result.structuredContent.outcome, "blocked");
    assert.equal(f.writes(), 0);
  }
  const customer = fixture();
  assert.equal((await customer.call({ operation: "create", fields: { businessName: "Synthetic", isActive: true, personType: 1, profileType: 2 } })).structuredContent.outcome, "verified");
  assert.equal(customer.writes(), 1);
});

test("person updates cannot escalate to agent profiles and still permit innocuous edits", async () => {
  for (const profileType of [1, 3]) {
    const f = fixture();
    assert.equal((await f.call({ operation: "update", person_id: "123", fields: { profileType } })).structuredContent.outcome, "blocked");
    assert.equal(f.writes(), 0);
  }
  const customer = fixture();
  assert.equal((await customer.call({ operation: "update", person_id: "123", fields: { observations: "Updated" } })).structuredContent.outcome, "verified");
  assert.equal(customer.writes(), 1);
});

test("person update expands only the requested email collection", async () => {
  for (const [fields, expand] of [
    [{ observations: "Updated" }, undefined],
    [{ emails: [{ email: "new@example.invalid", emailType: "Pessoal", isDefault: true }] }, "emails"],
  ] as const) {
    let handler: (args: unknown) => Promise<any>, person: Record<string, unknown> = {
      id: "123", observations: "Original", emails: [{ email: "old@example.invalid", emailType: "Pessoal", isDefault: true }],
    };
    const reads: Array<Record<string, unknown>> = [];
    registerPersonTool({ registerTool(_name: string, _config: unknown, h: typeof handler) { handler = h; } } as never, {
      async searchPeople(params: Record<string, unknown>) { reads.push(params); return [{ ...person }]; },
      async writePerson(_operation: string, _id: string, changes: Record<string, unknown>) {
        person = { ...person, ...changes };
        return { outcome: "accepted", id: "123" };
      },
    } as never, { token: "synthetic", authorize: async () => {} });
    const result = await handler!({ operation: "update", person_id: "123", fields });
    assert.equal(result.structuredContent.outcome, "verified");
    assert.equal(reads.length, 3);
    for (const read of reads) {
      assert.equal(read.id, "123");
      assert.equal(read.expand, expand);
      assert.equal(Object.hasOwn(read, "expand"), expand !== undefined);
    }
  }
});

test("person tool schema excludes agent profile assignments", () => {
  let schema: z.ZodType;
  registerPersonTool({ registerTool(_name: string, config: any) { schema = z.object(config.inputSchema); } } as never,
    {} as never, { token: "synthetic", authorize: async () => {} });
  for (const operation of ["create", "update"]) {
    for (const fields of [{ profileType: 1 }, { profileType: 3 }]) {
      assert.equal(schema!.safeParse({ operation, fields }).success, false);
    }
    assert.equal(schema!.safeParse({ operation, fields: { profileType: 2 } }).success, true);
  }
});

test("privilege fields require an existing agent and cannot promote or demote customers", async () => {
  for (const fields of [{ accessProfile: "admin" }, { teams: ["admin"] }]) {
    for (const operation of ["create", "update"]) {
      const f = fixture();
      const args = operation === "create"
        ? { operation, fields: { businessName: "Synthetic", isActive: true, personType: 1, profileType: 2, ...fields } }
        : { operation, person_id: "123", fields };
      assert.equal((await f.call(args)).structuredContent.outcome, "blocked");
      assert.equal(f.writes(), 0);
    }
  }
  let handler: (args: unknown) => Promise<any>, writes = 0;
  const agent = { id: "123", profileType: 1, accessProfile: "Agent", teams: ["Support"], observations: "Original" };
  registerPersonTool({ registerTool(_name: string, _config: unknown, h: typeof handler) { handler = h; } } as never, {
    async searchPeople() { return [agent]; },
    async writePerson() { writes++; return { outcome: "accepted", id: "123" }; },
  } as never, { token: "synthetic", authorize: async () => {} });
  assert.equal((await handler!({ operation: "update", person_id: "123", fields: { profileType: 2 } })).structuredContent.outcome, "blocked");
  assert.equal(writes, 0);
});

test("person update blocks a concurrent profile change even without changedDate", async () => {
  let handler: (args: unknown) => Promise<any>, reads = 0, writes = 0;
  registerPersonTool({ registerTool(_name: string, _config: unknown, h: typeof handler) { handler = h; } } as never, {
    async searchPeople() {
      reads++;
      return [{ id: "123", profileType: reads === 1 ? 1 : 2, accessProfile: "Agent" }];
    },
    async writePerson() { writes++; return { outcome: "accepted", id: "123" }; },
  } as never, { token: "synthetic", authorize: async () => {} });
  const result = await handler!({ operation: "update", person_id: "123", fields: { accessProfile: "Other" } });
  assert.equal(result.structuredContent.outcome, "blocked");
  assert.equal(reads, 2);
  assert.equal(writes, 0);
});
