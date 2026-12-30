import assert from "node:assert/strict";
import { test } from "node:test";
import { InMemoryServerEventBus } from "@modelcontextprotocol/server";
import { ResourceChangeTracker } from "../../../mcp/movidesk/worker/mcp-resource-change-tracker";

test("resource updates notify only when observed content changes and never include the content", async () => {
  const tracker = new ResourceChangeTracker();
  const events: unknown[] = [];
  const publish = (event: unknown) => events.push(event);
  const uri = "iris://work-processes/search/calibracao";

  assert.equal(await tracker.observe(uri, { results: [{ title: "Antes" }] }, publish, 1_000), false);
  assert.equal(await tracker.observe(uri, { results: [{ title: "Antes" }] }, publish, 2_000), false);
  assert.equal(await tracker.observe(uri, { results: [{ title: "Depois" }] }, publish, 3_000), true);

  assert.deepEqual(events, [{ kind: "resource_updated", uri }]);
  assert.equal(JSON.stringify(events).includes("Depois"), false);
});

test("expired fingerprints establish a new baseline without a stale notification", async () => {
  const tracker = new ResourceChangeTracker();
  const events: unknown[] = [];
  const uri = "iris://work-processes/search/calibracao";

  await tracker.observe(uri, { revision: 1 }, (event) => events.push(event), 1_000);
  assert.equal(await tracker.observe(uri, { revision: 2 }, (event) => events.push(event), 302_001), false);
  assert.deepEqual(events, []);
});

test("resource change fingerprint is delivered through the MCP event bus", async () => {
  const tracker = new ResourceChangeTracker();
  const bus = new InMemoryServerEventBus();
  const events: unknown[] = [];
  const unsubscribe = bus.subscribe((event) => events.push(event));
  const uri = "iris://work-processes/search/calibracao";

  await tracker.observe(uri, { revision: 1 }, (event) => bus.publish(event), 1_000);
  await tracker.observe(uri, { revision: 2 }, (event) => bus.publish(event), 2_000);
  unsubscribe();

  assert.deepEqual(events, [{ kind: "resource_updated", uri }]);
});
