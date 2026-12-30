import assert from "node:assert/strict";
import { test } from "node:test";
import { getWorkProcessProposals, reviewWorkProcessProposal, type WorkProcessRouteDependencies } from "../../../mcp/movidesk/app/api/admin/work-processes/handlers";
import { WorkProcessProposalConflictError, WorkProcessStoreError } from "../../../mcp/movidesk/worker/supabase-work-processes";

const proposalId = "00000000-0000-4000-8000-000000000001";
const changeId = "00000000-0000-4000-8000-000000000002";

function routeDeps(overrides: Partial<WorkProcessRouteDependencies> = {}) {
  const calls: unknown[][] = [];
  const deps: WorkProcessRouteDependencies = {
    getUser: async () => ({ userId: "master-user-from-session", email: "master@example.test" }),
    ensureSchema: async () => { calls.push(["ensureSchema"]); },
    getUserRole: async (email) => { calls.push(["getUserRole", email]); return "master"; },
    isMaster: (role) => role === "master",
    store: () => ({
      listProposals: async (...args) => { calls.push(["listProposals", ...args]); return []; },
      reviewProposal: async (...args) => { calls.push(["reviewProposal", ...args]); },
    }),
    ...overrides,
  };
  return { deps, calls };
}

test("work-process review GET denies unauthenticated and unauthorized users before reading proposals", async () => {
  const unauthenticated = routeDeps({ getUser: async () => null });
  const noSession = await getWorkProcessProposals(new Request("https://site.test/api/admin/work-processes"), unauthenticated.deps);
  assert.equal(noSession.status, 401);
  assert.equal(noSession.headers.get("cache-control"), "no-store, private");
  assert.deepEqual(unauthenticated.calls, []);

  const analyst = routeDeps({ getUserRole: async () => "analyst" });
  const forbidden = await getWorkProcessProposals(new Request("https://site.test/api/admin/work-processes"), analyst.deps);
  assert.equal(forbidden.status, 403);
  assert.deepEqual(analyst.calls, [["ensureSchema"]]);
});

test("work-process admin GET validates query and bounds pagination before reading proposals", async () => {
  const { deps, calls } = routeDeps();
  const invalid = await getWorkProcessProposals(
    new Request("https://site.test/api/admin/work-processes?status=all&limit=10&limit=20"), deps,
  );
  assert.equal(invalid.status, 400);
  assert.deepEqual(calls, [["ensureSchema"], ["getUserRole", "master@example.test"]]);

  const response = await getWorkProcessProposals(
    new Request("https://site.test/api/admin/work-processes?status=pending&limit=500&offset=12"), deps,
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "available", data: [], limit: 100, offset: 12 });
  assert.deepEqual(calls.at(-1), ["listProposals", "pending", 100, 12]);
});

test("work-process review POST denies unauthenticated and unauthorized reviewers before writing", async () => {
  const unauthenticated = routeDeps({ getUser: async () => null });
  const noSession = await reviewWorkProcessProposal(new Request("https://site.test/api/admin/work-processes", {
    method: "POST", body: JSON.stringify({ proposal_id: proposalId, decision: "approved", classification_edits: [] }),
  }), unauthenticated.deps);
  assert.equal(noSession.status, 401);
  assert.deepEqual(unauthenticated.calls, []);

  const analyst = routeDeps({ getUserRole: async () => "analyst" });
  const forbidden = await reviewWorkProcessProposal(new Request("https://site.test/api/admin/work-processes", {
    method: "POST", body: JSON.stringify({ proposal_id: proposalId, decision: "approved", classification_edits: [] }),
  }), analyst.deps);
  assert.equal(forbidden.status, 403);
  assert.equal(analyst.calls.some(([name]) => name === "reviewProposal"), false);
});

test("work-process admin POST derives reviewer identity from the authenticated session", async () => {
  const { deps, calls } = routeDeps();
  const response = await reviewWorkProcessProposal(new Request("https://site.test/api/admin/work-processes", {
    method: "POST",
    body: JSON.stringify({
      proposal_id: proposalId,
      decision: "approved",
      decision_note: "Revisado.",
      classification_edits: [{ id: changeId, classification: "shareable", client_scope_key: null }],
      actor_user_id: "attacker-supplied-user",
      actor_email: "attacker@example.test",
    }),
  }), deps);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { decision: "approved", proposal_id: proposalId });
  assert.deepEqual(calls.at(-1), [
    "reviewProposal", proposalId, "approved", "master-user-from-session", "master@example.test", "Revisado.",
    [{ id: changeId, classification: "shareable", client_scope_key: null }],
  ]);
});

test("work-process admin POST rejects invalid classifications without calling the store", async () => {
  const { deps, calls } = routeDeps();
  const response = await reviewWorkProcessProposal(new Request("https://site.test/api/admin/work-processes", {
    method: "POST",
    body: JSON.stringify({
      proposal_id: proposalId,
      decision: "approved",
      classification_edits: [{ id: changeId, classification: "shareable", client_scope_key: "client-a" }],
    }),
  }), deps);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "invalid_classification_edit" });
  assert.equal(calls.some(([name]) => name === "reviewProposal"), false);
});

test("support analysts can review any proposal and their authenticated identity is audited", async () => {
  const { deps, calls } = routeDeps({ getUser: async () => ({ userId: "support-user", email: "support@example.test" }), getUserRole: async () => "support" });
  const response = await reviewWorkProcessProposal(new Request("https://site.test/api/admin/work-processes", {
    method: "POST", body: JSON.stringify({ proposal_id: proposalId, decision: "rejected", decision_note: "Falta evidência.", classification_edits: [] }),
  }), deps);
  assert.equal(response.status, 200);
  assert.deepEqual(calls.at(-1), ["reviewProposal", proposalId, "rejected", "support-user", "support@example.test", "Falta evidência.", []]);
});

test("work-process admin POST reports safe diagnostics when the store is unavailable", async () => {
  const { deps } = routeDeps({
    store: () => ({
      listProposals: async () => [],
      reviewProposal: async () => { throw new WorkProcessStoreError("rpc_unavailable"); },
    }),
  });
  const response = await reviewWorkProcessProposal(new Request("https://site.test/api/admin/work-processes", {
    method: "POST",
    body: JSON.stringify({ proposal_id: proposalId, decision: "rejected", classification_edits: [] }),
  }), deps);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "work_process_store_unavailable", diagnostic: "rpc_unavailable" });

  const unexpected = routeDeps({
    store: () => ({ listProposals: async () => [], reviewProposal: async () => { throw new Error("raw secret detail"); } }),
  });
  const safeResponse = await reviewWorkProcessProposal(new Request("https://site.test/api/admin/work-processes", {
    method: "POST",
    body: JSON.stringify({ proposal_id: proposalId, decision: "rejected", classification_edits: [] }),
  }), unexpected.deps);
  assert.equal(safeResponse.status, 503);
  assert.deepEqual(await safeResponse.json(), { error: "work_process_store_unavailable", diagnostic: "rpc_unavailable" });
});

for (const diagnostic of ["invalid_credentials", "permission_denied"] as const) {
  test(`work-process admin GET preserves the safe ${diagnostic} diagnostic`, async () => {
    const { deps } = routeDeps({
      store: () => ({
        listProposals: async () => { throw new WorkProcessStoreError(diagnostic); },
        reviewProposal: async () => undefined,
      }),
    });
    const response = await getWorkProcessProposals(new Request("https://site.test/api/admin/work-processes?status=pending"), deps);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "work_process_store_unavailable", diagnostic });
  });
}

test("work-process admin POST returns a safe conflict when the proposal state changed", async () => {
  const { deps } = routeDeps({
    store: () => ({
      listProposals: async () => [],
      reviewProposal: async () => { throw new WorkProcessProposalConflictError(); },
    }),
  });
  const response = await reviewWorkProcessProposal(new Request("https://site.test/api/admin/work-processes", {
    method: "POST",
    body: JSON.stringify({ proposal_id: proposalId, decision: "approved", classification_edits: [] }),
  }), deps);
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: "proposal_state_changed" });
});
