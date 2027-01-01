import assert from "node:assert/strict";
import { test } from "node:test";
import { registerPersonTool } from "../../../mcp/movidesk/worker/movidesk-person-tool";
import { writeMovideskPerson } from "../../../mcp/movidesk/worker/movidesk-person-write";

const person = { id: "123", businessName: "Pessoa sintética", isActive: true, personType: 1, profileType: 2, changedDate: "v1", emails: [] };
function fixture(rows: Record<string, unknown>[][], outcome = "accepted") {
  let handler: (args: any) => Promise<any>, writes: any[] = [];
  registerPersonTool({ registerTool(_name: string, _config: unknown, cb: typeof handler) { handler = cb; } } as never, {
    searchPeople: async () => rows.shift() ?? [],
    writePerson: async (...args: any[]) => { writes.push(args); return { outcome, id: "123" }; },
  } as never, { token: "synthetic", authorize: async () => {} });
  return { call: (args: unknown) => handler!(args), writes };
}

test("creates only with required fields and verifies readback", async () => {
  const f = fixture([[person]]);
  assert.equal((await f.call({ operation: "create", fields: { businessName: person.businessName, isActive: true, personType: 1, profileType: 2 } })).structuredContent.outcome, "verified");
  assert.equal(f.writes.length, 1);
  const invalid = fixture([]);
  assert.equal((await invalid.call({ operation: "create", fields: { businessName: "Pessoa" } })).structuredContent.outcome, "blocked");
  assert.equal(invalid.writes.length, 0);
});

test("updates only requested fields and blocks changes made during preparation", async () => {
  const changed = { ...person, businessName: "Novo nome" };
  const f = fixture([[person], [person], [changed]]);
  assert.equal((await f.call({ operation: "update", person_id: "123", fields: { businessName: "Novo nome" } })).structuredContent.outcome, "verified");
  assert.deepEqual(f.writes, [["update", "123", { businessName: "Novo nome" }]]);
  const race = fixture([[person], [{ ...person, changedDate: "v2" }]]);
  assert.equal((await race.call({ operation: "update", person_id: "123", fields: { businessName: "Novo nome" } })).structuredContent.outcome, "blocked");
  assert.equal(race.writes.length, 0);
});

test("blocks missing current fields and never retries uncertain writes", async () => {
  const missing = fixture([[person]]);
  assert.equal((await missing.call({ operation: "update", person_id: "123", fields: { teams: ["Equipe"] } })).structuredContent.outcome, "blocked");
  assert.equal(missing.writes.length, 0);
  const uncertain = fixture([], "uncertain");
  assert.equal((await uncertain.call({ operation: "create", fields: { businessName: "Pessoa", isActive: true, personType: 1, profileType: 2 } })).structuredContent.outcome, "uncertain");
  assert.equal(uncertain.writes.length, 1);
});

test("uses POST and PATCH on persons without retrying transport errors", async () => {
  for (const operation of ["create", "update"] as const) {
    let method = "", url = "";
    const result = await writeMovideskPerson(operation, operation === "update" ? "123" : undefined, { businessName: "Pessoa" }, "synthetic",
      (async (target: URL, init: RequestInit) => {
        method = init.method!; url = target.toString();
        return { response: new Response("123"), bytes: new TextEncoder().encode("123") };
      }) as never);
    assert.equal(method, operation === "create" ? "POST" : "PATCH");
    assert.equal(new URL(url).pathname, "/public/v1/persons");
    assert.equal(result.outcome, "accepted");
  }
  assert.equal((await writeMovideskPerson("create", undefined, {}, "synthetic", (async () => { throw new Error("timeout"); }) as never)).outcome, "uncertain");
});
