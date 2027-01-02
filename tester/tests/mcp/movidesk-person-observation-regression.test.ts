import assert from "node:assert/strict";
import { test } from "node:test";
import { readPersonWriteObservation } from "../../../mcp/movidesk/worker/movidesk-person-write-diagnostic";
import { writeMovideskPerson } from "../../../mcp/movidesk/worker/movidesk-person-write";
import { registerPersonTool } from "../../../mcp/movidesk/worker/movidesk-person-tool";

test("person rejection distinguishes empty, non-JSON, unknown and oversized bodies", async () => {
  const cases = [
    [new Response(null, { status: 400 }), "person_body_empty"],
    [new Response("<html>private@example.invalid</html>", { status: 400 }), "person_body_non_json"],
    [Response.json({ message: "Bad request", secret: "private@example.invalid" }, { status: 400 }), "person_body_unrecognized"],
    [new Response("x".repeat(4097), { status: 400 }), "person_body_oversized"],
    [new Response(new ReadableStream({ start(controller) { controller.error(new Error("private")); } }), { status: 400 }), "person_body_unreadable"],
  ] as const;
  for (const [response, state] of cases) {
    const observation = await readPersonWriteObservation(response);
    assert.deepEqual(observation, { diagnosticState: state });
    assert.doesNotMatch(JSON.stringify(observation), /private|example/);
  }
});

test("bounded provider validation formats expose only fixed field labels", async () => {
  for (const body of [
    { Message: "The request is invalid.", ModelState: { relationships: ["Required for private@example.invalid"] } },
    { Message: "Bad request", ExceptionMessage: "emailType invalid for private@example.invalid" },
    { errors: [{ detail: "profileType invalid" }] },
  ]) {
    const observation = await readPersonWriteObservation(Response.json(body, { status: 400 }));
    assert.ok(["person_relationships", "person_email", "person_profile"].includes(observation.diagnostic ?? ""));
    assert.doesNotMatch(JSON.stringify(observation), /private|example/);
  }
});

test("a rejected create sends exactly once and exposes the fixed diagnostic to the caller", async () => {
  let count = 0;
  const write = await writeMovideskPerson("create", undefined, { businessName: "Synthetic" }, "synthetic", (async () => {
    count++;
    return { response: Response.json({ message: "Bad request" }, { status: 400 }), bytes: null };
  }) as never);
  assert.equal(count, 1);
  assert.deepEqual(write, { outcome: "rejected", status: 400, diagnosticState: "person_body_unrecognized" });
  let handler: (args: unknown) => Promise<any>;
  registerPersonTool({ registerTool(_name: string, _config: unknown, callback: typeof handler) { handler = callback; } } as never, {
    async writePerson() { return write; },
  } as never, { token: "synthetic", authorize: async () => {} });
  const result = await handler!({ operation: "create", fields: { businessName: "Synthetic", isActive: true, personType: 1, profileType: 2 } });
  assert.match(result.structuredContent.message, /diagnóstico: person_body_unrecognized/);
  assert.doesNotMatch(JSON.stringify(result), /private|example/);
});
