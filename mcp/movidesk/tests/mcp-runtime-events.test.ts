import assert from "node:assert/strict";
import { test } from "node:test";
import { Miniflare } from "miniflare";
import { D1ResourceChangeTracker, D1ServerEventBus, ensureMcpRuntimeSchema } from "../worker/mcp-runtime-events";

test("resource changes persist only fingerprints and cross-isolate notifications contain only a URI", async () => {
  const miniflare = new Miniflare({ modules: true, script: "export default { fetch() { return new Response('ok') } }", compatibilityDate: "2026-01-01", d1Databases: { DB: "mcp-runtime-events" } });
  try {
    const db = await miniflare.getD1Database("DB");
    await ensureMcpRuntimeSchema(db);
    const listenerBus = new D1ServerEventBus(db);
    const publisherBus = new D1ServerEventBus(db);
    const delivered: unknown[] = [];
    const unsubscribe = listenerBus.subscribe((event) => delivered.push(event));
    await new Promise((resolve) => setTimeout(resolve, 50));

    const tracker = new D1ResourceChangeTracker(db);
    const uri = "iris://work-processes/approved-processes/calibracao";
    assert.equal(await tracker.observe(uri, { title: "Versão privada A" }, (event) => publisherBus.publish(event)), false);
    assert.equal(await tracker.observe(uri, { title: "Versão privada B" }, (event) => publisherBus.publish(event)), true);
    const privateQueryUri = "iris://work-processes/search/cliente%20confidencial%20problema";
    assert.equal(await tracker.observe(privateQueryUri, { results: [] }, (event) => publisherBus.publish(event)), false);
    await new Promise((resolve) => setTimeout(resolve, 1_150));
    unsubscribe();

    assert.deepEqual(delivered, [{ kind: "resource_updated", uri }]);
    const fingerprint = await db.prepare("SELECT uri, fingerprint FROM mcp_resource_fingerprints").all();
    const events = await db.prepare("SELECT kind, uri FROM mcp_resource_events").all();
    assert.equal(JSON.stringify(fingerprint).includes("Versão privada"), false);
    assert.deepEqual(events.results, [{ kind: "resource_updated", uri }]);
    assert.equal(JSON.stringify(fingerprint).includes("cliente%20confidencial"), false);
    assert.equal(JSON.stringify(events).includes("cliente%20confidencial"), false);
  } finally {
    await miniflare.dispose();
  }
});
