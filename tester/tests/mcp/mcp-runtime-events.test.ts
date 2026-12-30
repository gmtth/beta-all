import assert from "node:assert/strict";
import { test } from "node:test";
import { createTestMiniflare } from "./miniflare-v4-compat";
import { D1ResourceChangeTracker, D1ServerEventBus, ensureMcpRuntimeSchema, workProcessResourceSubscriptionsFromRpc } from "../../../mcp/movidesk/worker/mcp-runtime-events";

test("resource changes persist only fingerprints and cross-isolate notifications contain only a URI", async () => {
  const miniflare = createTestMiniflare({ modules: true, script: "export default { fetch() { return new Response('ok') } }", compatibilityDate: "2026-01-01", d1Databases: { DB: "mcp-runtime-events" } });
  try {
    const db = await miniflare.getD1Database("DB");
    await ensureMcpRuntimeSchema(db);
    const secret = "synthetic-test-key";
    const listenerBus = new D1ServerEventBus(db, secret);
    const publisherBus = new D1ServerEventBus(db, secret);
    const delivered: unknown[] = [];
    const uri = "iris://work-processes/search/cliente%20confidencial%20problema";
    const subscriptions = workProcessResourceSubscriptionsFromRpc({ method: "subscriptions/listen", params: { notifications: { resourceSubscriptions: [uri, "iris://unsupported/resource"] } } });
    assert.deepEqual(subscriptions, [uri]);
    await listenerBus.rememberSubscribedUris(subscriptions);
    const unsubscribe = listenerBus.subscribe((event) => delivered.push(event));
    try {
      await new Promise((resolve) => setTimeout(resolve, 50));

      const tracker = new D1ResourceChangeTracker(db, secret);
      assert.equal(await tracker.observe(uri, { results: [{ title: "Versão privada A" }] }, (event) => publisherBus.publish(event)), false);
      assert.equal(await tracker.observe(uri, { results: [{ title: "Versão privada B" }] }, (event) => publisherBus.publish(event)), true);
      await new Promise((resolve) => setTimeout(resolve, 1_150));

      assert.deepEqual(delivered, [{ kind: "resource_updated", uri }]);
      const fingerprint = await db.prepare("SELECT uri_hash, fingerprint FROM mcp_resource_fingerprints").all();
      const events = await db.prepare("SELECT kind, uri_hash FROM mcp_resource_events").all();
      assert.equal(JSON.stringify(fingerprint).includes("Versão privada"), false);
      assert.equal(JSON.stringify(fingerprint).includes("cliente%20confidencial"), false);
      assert.equal(JSON.stringify(events).includes("cliente%20confidencial"), false);
      assert.equal((events.results?.[0] as { uri_hash?: string } | undefined)?.uri_hash?.length, 64);
    } finally {
      unsubscribe();
    }
  } finally {
    await miniflare.dispose();
  }
});

test("active resource subscriptions renew the private URI mapping beyond its initial cache lease", async () => {
  const miniflare = createTestMiniflare({ modules: true, script: "export default { fetch() { return new Response('ok') } }", compatibilityDate: "2026-01-01", d1Databases: { DB: "mcp-runtime-events-long-subscription" } });
  const originalNow = Date.now;
  let now = 10_000;
  try {
    Date.now = () => now;
    const db = await miniflare.getD1Database("DB");
    await ensureMcpRuntimeSchema(db);
    const secret = "synthetic-test-key";
    const listenerBus = new D1ServerEventBus(db, secret);
    const publisherBus = new D1ServerEventBus(db, secret);
    const tracker = new D1ResourceChangeTracker(db, secret);
    const uri = "iris://work-processes/search/cliente%20confidencial%20problema";
    const delivered: unknown[] = [];
    assert.equal(await tracker.observe(uri, { results: [{ title: "Versão privada A" }] }, (event) => publisherBus.publish(event)), false);
    await listenerBus.rememberSubscribedUris([uri]);
    const unsubscribe = listenerBus.subscribe((event) => delivered.push(event));
    try {
      await new Promise((resolve) => setTimeout(resolve, 50));
      now += 6 * 60 * 1000;
      assert.equal(await tracker.observe(uri, { results: [{ title: "Versão privada B" }] }, (event) => publisherBus.publish(event)), true);
      await new Promise((resolve) => setTimeout(resolve, 1_150));
      assert.deepEqual(delivered, [{ kind: "resource_updated", uri }]);
    } finally {
      unsubscribe();
    }
  } finally {
    Date.now = originalNow;
    await miniflare.dispose();
  }
});

test("resource fingerprints never exceed the 500-URI D1 retention bound", async () => {
  const miniflare = createTestMiniflare({ modules: true, script: "export default { fetch() { return new Response('ok') } }", compatibilityDate: "2026-01-01", d1Databases: { DB: "mcp-runtime-events-fingerprint-bound" } });
  try {
    const db = await miniflare.getD1Database("DB");
    const tracker = new D1ResourceChangeTracker(db, "synthetic-test-key");
    for (let index = 0; index < 501; index += 1) {
      await tracker.observe(`iris://work-processes/search/synthetic-${index}`, { revision: index }, () => undefined);
    }
    const count = await db.prepare("SELECT COUNT(*) AS count FROM mcp_resource_fingerprints").first<{ count: number }>();
    assert.equal(count?.count, 500);
  } finally {
    await miniflare.dispose();
  }
});
