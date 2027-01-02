import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { OAuthPrincipalAuthorization } from "../../../mcp/movidesk/app/oauth/_lib";
import { reviewWorkProcessProposal, type WorkProcessRouteDependencies } from "../../../mcp/movidesk/app/api/admin/work-processes/handlers";
import { SupabaseWorkProcessStore } from "../../../mcp/movidesk/worker/supabase-work-processes";
import { registerWorkProcessTools } from "../../../mcp/movidesk/worker/work-process-tools";

const enabled = process.env.BETA_WORK_PROCESS_INTEGRATION === "1";
const resource = "https://iris-integration.invalid/mcp/";
const store = new SupabaseWorkProcessStore();

type Identity = { userId: string; email: string; role: "support" | "master" | "analyst" };

async function connect(identity: Identity, canWrite: boolean) {
  const principal: OAuthPrincipalAuthorization = {
    authorized: true, principal: { userId: identity.userId, email: identity.email, role: "support" },
  };
  const server = new McpServer({ name: "second-brain-fixture", version: "1.0.0" });
  registerWorkProcessTools(server, store, {
    resource,
    authorizeRead: async () => principal,
    authorizeWrite: async () => canWrite ? principal : { authorized: false, error: "insufficient_scope" },
  });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: () => crypto.randomUUID(),
  });
  await server.connect(transport);
  const client = new Client({ name: "synthetic-analyst", version: "1.0.0" });
  const connection = new StreamableHTTPClientTransport(new URL(resource), {
    fetch: (input, init) => transport.handleRequest(new Request(input, init)),
  });
  await client.connect(connection);
  return {
    client,
    close: async () => { await client.close(); await transport.close(); await server.close(); },
  };
}

function reviewDependencies(identity: Identity | null): WorkProcessRouteDependencies {
  return {
    getUser: async () => identity ? { userId: identity.userId, email: identity.email } : null,
    ensureSchema: async () => {},
    getUserRole: async () => identity?.role ?? null,
    isMaster: role => role === "master",
    store: () => store,
  };
}

async function review(identity: Identity | null, proposalId: string, decision: "approved" | "rejected") {
  return reviewWorkProcessProposal(new Request("https://fixture.invalid/api/admin/work-processes", {
    method: "POST",
    body: JSON.stringify({
      proposal_id: proposalId, decision, decision_note: "Synthetic review",
      classification_edits: [], actor_user_id: "spoofed", actor_email: "spoofed@example.invalid",
    }),
  }), reviewDependencies(identity));
}

test("synthetic identities cross MCP, review handler and local PostgREST with isolated sessions", { skip: !enabled }, async () => {
  assert.equal(process.env.SUPABASE_LOCAL_API_URL, "http://127.0.0.1:54321", "requires disposable loopback Supabase");
  assert.equal(process.env.SUPABASE_URL, "https://beta-test.supabase.co", "requires fixture URL");
  assert.ok(process.env.SUPABASE_SECRET_KEY, "requires local service role key");

  const originalFetch = globalThis.fetch;
  const rpcCalls: string[] = [];
  globalThis.fetch = (input, init) => {
    const requested = new URL(input instanceof Request ? input.url : String(input));
    if (requested.origin !== "https://beta-test.supabase.co" || !/^\/rest\/v1\/rpc\/[a-z0-9_]+$/.test(requested.pathname) || requested.search) {
      throw new Error("Blocked non-fixture network request");
    }
    rpcCalls.push(requested.pathname);
    const target = new URL(requested.pathname, "http://127.0.0.1:54321");
    const request = input instanceof Request ? new Request(target, input) : new Request(target, init);
    return originalFetch(new Request(request, { redirect: "error" }));
  };

  const suffix = crypto.randomUUID();
  const a: Identity = { userId: "synthetic-a-" + suffix, email: "a@example.invalid", role: "analyst" };
  const b: Identity = { userId: "synthetic-b-" + suffix, email: "b@example.invalid", role: "analyst" };
  const support: Identity = { userId: "synthetic-support-" + suffix, email: "support@example.invalid", role: "support" };
  const master: Identity = { userId: "synthetic-master-" + suffix, email: "master@example.invalid", role: "master" };
  const sessions: Array<Awaited<ReturnType<typeof connect>>> = [];
  const phrase = "fixture-" + suffix;
  try {
    const writer = await connect(a, true); sessions.push(writer);
    const reader = await connect(b, false); sessions.push(reader);
    const content = "Record the measured offset for " + phrase;
    const proposed = await writer.client.callTool({
      name: "work_process_submit_proposal",
      arguments: {
        proposed_process_title: "Synthetic " + phrase,
        proposed_process_summary: "Synthetic calibration procedure " + phrase,
        change_summary: "Add synthetic guidance",
        idempotency_key: crypto.randomUUID(),
        changes: [{ operation: "add_item", item_kind: "rule", content, classification: "shareable" }],
      },
    });
    assert.equal(proposed.isError, undefined);
    const proposal = proposed.structuredContent as { proposal_id: string; status: string };
    assert.equal(proposal.status, "pending");
    const pending = await store.getProposal(proposal.proposal_id);
    assert.equal(pending?.createdByEmail, a.email);
    assert.equal(pending?.status, "pending");

    const before = await reader.client.callTool({ name: "work_process_search", arguments: { query: phrase } });
    assert.equal(before.isError, undefined);
    assert.deepEqual((before.structuredContent as { results: unknown[] }).results, []);
    const deniedWrite = await reader.client.callTool({
      name: "work_process_submit_proposal",
      arguments: { ...{}, proposed_process_title: "Unauthorized " + phrase,
        proposed_process_summary: "Synthetic", change_summary: "Denied",
        idempotency_key: crypto.randomUUID(),
        changes: [{ operation: "add_item", item_kind: "rule", content, classification: "shareable" }] },
    });
    assert.equal(deniedWrite.isError, true);

    const countBeforeDenials = rpcCalls.length;
    assert.equal((await review(null, proposal.proposal_id, "approved")).status, 401);
    assert.equal((await review(b, proposal.proposal_id, "approved")).status, 403);
    assert.equal(rpcCalls.length, countBeforeDenials, "denied reviewers must not call the store");
    assert.equal((await review(support, proposal.proposal_id, "approved")).status, 200);
    const approved = await store.getProposal(proposal.proposal_id);
    assert.equal(approved?.decidedByEmail, support.email);
    assert.equal(approved?.status, "approved");

    const reopened = await connect(b, false); sessions.push(reopened);
    const found = await reopened.client.callTool({ name: "work_process_search", arguments: { query: phrase } });
    assert.equal(found.isError, undefined);
    const row = (found.structuredContent as { results: Array<{ processId: string; content: string }> }).results[0];
    assert.ok(row);
    assert.equal(row.content, content);

    const scopedContent = "Client exception " + phrase;
    const scopedResult = await writer.client.callTool({
      name: "work_process_submit_proposal",
      arguments: {
        target_process_id: row.processId, change_summary: "Add synthetic client exception",
        idempotency_key: crypto.randomUUID(),
        changes: [{ operation: "add_item", item_kind: "exception", content: scopedContent,
          classification: "internal", client_scope_key: "Client Alpha" }],
      },
    });
    assert.equal(scopedResult.isError, undefined);
    const scopedId = (scopedResult.structuredContent as { proposal_id: string }).proposal_id;
    assert.equal((await review(master, scopedId, "approved")).status, 200);
    assert.equal((await store.getProposal(scopedId))?.decidedByEmail, master.email);
    for (const client of [undefined, "Client Beta", "Client Alpha"]) {
      const result = await reopened.client.callTool({
        name: "work_process_search", arguments: { query: scopedContent, ...(client ? { client } : {}) },
      });
      assert.equal(result.isError, undefined);
      const rows = (result.structuredContent as { results: Array<{ content: string; clientSpecific: boolean }> }).results;
      const matches = rows.filter(item => item.content === scopedContent);
      assert.equal(matches.length, client === "Client Alpha" ? 1 : 0);
      if (matches.length) assert.equal(matches[0].clientSpecific, true);
    }

    const rejectedText = "Rejected synthetic guidance " + suffix;
    const rejection = await writer.client.callTool({
      name: "work_process_submit_proposal",
      arguments: {
        target_process_id: row.processId, change_summary: "Reject synthetic change",
        idempotency_key: crypto.randomUUID(),
        changes: [{ operation: "add_item", item_kind: "rule", content: rejectedText, classification: "shareable" }],
      },
    });
    assert.equal(rejection.isError, undefined);
    const rejectedId = (rejection.structuredContent as { proposal_id: string }).proposal_id;
    assert.equal((await review(master, rejectedId, "rejected")).status, 200);
    assert.equal((await store.getProposal(rejectedId))?.decidedByEmail, master.email);
    assert.equal((await store.getProposal(rejectedId))?.status, "rejected");
    const invisible = await reopened.client.callTool({ name: "work_process_search", arguments: { query: rejectedText } });
    assert.equal(invisible.isError, undefined);
    assert.equal((invisible.structuredContent as { results: Array<{ content: string }> }).results.some(r => r.content === rejectedText), false);
  } finally {
    try {
      for (const session of sessions.reverse()) await session.close();
    } finally {
      globalThis.fetch = originalFetch;
    }
  }
});
