import assert from "node:assert/strict";
import { test } from "node:test";
import { createTestMiniflare } from "./miniflare-v4-compat";
import { claimTicketEditApproval } from "../worker/movidesk-ticket-edit-claim";

test("only one concurrent request may consume a ticket edit confirmation", async () => {
  const miniflare = createTestMiniflare({ modules: true, script: "export default { fetch() { return new Response('ok') } }", compatibilityDate: "2026-01-01", d1Databases: { DB: "ticket-edit-claims" } });
  try {
    const db = await miniflare.getD1Database("DB");
    const id = crypto.randomUUID();
    const results = await Promise.all(Array.from({ length: 8 }, () => claimTicketEditApproval(db, id, 1000)));
    assert.equal(results.filter(Boolean).length, 1);
    assert.equal(await claimTicketEditApproval(db, id, 2000), false);
    assert.equal(await claimTicketEditApproval(db, crypto.randomUUID(), 2000), true);
  } finally { await miniflare.dispose(); }
});
