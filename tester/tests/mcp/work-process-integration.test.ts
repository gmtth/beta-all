import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { OAuthPrincipalAuthorization } from "../../../mcp/movidesk/app/oauth/_lib";
import { normalizeClientScopeKey, SupabaseWorkProcessStore } from "../../../mcp/movidesk/worker/supabase-work-processes";
import { registerWorkProcessTools } from "../../../mcp/movidesk/worker/work-process-tools";

const enabled = process.env.BETA_WORK_PROCESS_INTEGRATION === "1";
const resource = "https://iris-integration.invalid/mcp/";
const store = new SupabaseWorkProcessStore();

async function connectAnalyst(userId: string, email: string, canWrite = false) {
  const principal: OAuthPrincipalAuthorization = {
    authorized: true,
    principal: { userId, email, role: "support" },
  };
  const server = new McpServer({ name: "iris-work-process-integration", version: "0.0.1" });
  registerWorkProcessTools(server, store, {
    resource,
    authorizeRead: async () => principal,
    authorizeWrite: async () => canWrite ? principal : { authorized: false, error: "insufficient_scope" },
  });
  const serverTransport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: () => crypto.randomUUID(),
  });
  await server.connect(serverTransport);
  const client = new Client({ name: "iris-work-process-integration-client", version: "0.0.1" });
  const clientTransport = new StreamableHTTPClientTransport(new URL(resource), {
    fetch: (input, init) => serverTransport.handleRequest(new Request(input, init)),
  });
  await client.connect(clientTransport);
  return {
    client,
    close: async () => {
      await client.close();
      await serverTransport.close();
      await server.close();
    },
  };
}

test("MCP proposals persist through local PostgREST and become shared only after review", { skip: !enabled }, async () => {
  const localApiValue = process.env.SUPABASE_LOCAL_API_URL;
  assert.ok(localApiValue, "SUPABASE_LOCAL_API_URL must point to the disposable Supabase API");
  const localApi = new URL(localApiValue);
  assert.equal(localApi.protocol, "http:");
  assert.ok(["127.0.0.1", "localhost"].includes(localApi.hostname), "integration API must be loopback");
  assert.equal(process.env.SUPABASE_URL, "https://beta-test.supabase.co");

  const originalFetch = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const requestedUrl = new URL(input instanceof Request ? input.url : String(input));
    if (requestedUrl.origin !== "https://beta-test.supabase.co"
      || !requestedUrl.pathname.startsWith("/rest/v1/rpc/")) {
      throw new Error("Integration fetch blocked a non-fixture Supabase destination.");
    }
    const target = new URL(`${requestedUrl.pathname}${requestedUrl.search}`, localApi);
    const request = input instanceof Request ? new Request(target, input) : new Request(target, init);
    return originalFetch(request);
  };

  const analystA = { userId: `analyst-a-${crypto.randomUUID()}`, email: "analyst-a@example.test" };
  const analystB = { userId: `analyst-b-${crypto.randomUUID()}`, email: "analyst-b@example.test" };
  const reviewer = { userId: `reviewer-${crypto.randomUUID()}`, email: "reviewer@example.test" };
  const phrase = `helios calibration gate ${crypto.randomUUID().slice(0, 8)}`;
  const originalContent = `For ${phrase}, record the measured offset before starting the cycle.`;
  const processSummary = `Record the measured offset before starting the cycle for ${phrase}.`;
  const revisedContent = `For ${phrase}, record the measured offset and verify the safety latch before starting the cycle.`;

  try {
    const submitter = await connectAnalyst(analystA.userId, analystA.email, true);
    try {
      const submitted = await submitter.client.callTool({
        name: "work_process_submit_proposal",
        arguments: {
          proposed_process_title: `Synthetic integration process ${crypto.randomUUID().slice(0, 8)}`,
          proposed_process_summary: processSummary,
          change_summary: "Add synthetic shared guidance for integration coverage.",
          idempotency_key: crypto.randomUUID(),
          changes: [{ operation: "add_item", item_kind: "rule", content: originalContent, classification: "shareable" }],
        },
      });
      assert.equal(submitted.isError, undefined, JSON.stringify(submitted));
      const submittedValue = submitted.structuredContent as { proposal_id: string; status: string };
      assert.equal(submittedValue.status, "pending");

      const analystBBeforeApproval = await connectAnalyst(analystB.userId, analystB.email);
      try {
        const pendingSearch = await analystBBeforeApproval.client.callTool({
          name: "work_process_search", arguments: { query: phrase },
        });
        assert.deepEqual(pendingSearch.structuredContent, {
          results: [], returned: 0, hasMore: false, nextCursor: null, complete: true, truncated: false,
        });
      } finally {
        await analystBBeforeApproval.close();
      }

      const pending = await store.listProposals("pending", 20, 0);
      const pendingProposal = pending.find(({ proposalId }) => proposalId === submittedValue.proposal_id);
      assert.ok(pendingProposal);
      assert.equal(pendingProposal.processSummary, processSummary);
      await store.reviewProposal(submittedValue.proposal_id, "approved", reviewer.userId, reviewer.email, "Approved in disposable integration test.", []);

      const analystBAfterApproval = await connectAnalyst(analystB.userId, analystB.email);
      let firstSearch: { processId: string; itemId: string; revisionNumber: number };
      try {
        const approvedSearch = await analystBAfterApproval.client.callTool({
          name: "work_process_search", arguments: { query: phrase },
        });
        assert.equal(approvedSearch.isError, undefined, JSON.stringify(approvedSearch));
        const found = approvedSearch.structuredContent as { results: Array<{ processId: string; itemId: string; revisionNumber: number; content: string }> };
        assert.equal(found.results.length, 1);
        assert.equal(found.results[0].content, originalContent);
        assert.equal(found.results[0].revisionNumber, 1);
        firstSearch = found.results[0];
      } finally {
        await analystBAfterApproval.close();
      }

      const updateSession = await connectAnalyst(analystA.userId, analystA.email, true);
      let updateProposalId: string;
      try {
        const update = await updateSession.client.callTool({
          name: "work_process_submit_proposal",
          arguments: {
            target_process_id: firstSearch.processId,
            change_summary: "Add the safety latch check to the synthetic process.",
            idempotency_key: crypto.randomUUID(),
            changes: [{
              operation: "update_item", target_item_id: firstSearch.itemId,
              base_revision_number: 1, content: revisedContent, classification: "shareable",
            }],
          },
        });
        assert.equal(update.isError, undefined, JSON.stringify(update));
        updateProposalId = (update.structuredContent as { proposal_id: string }).proposal_id;
      } finally {
        await updateSession.close();
      }

      const updateReview = await store.listProposals("pending", 20, 0);
      assert.ok(updateReview.some(({ proposalId }) => proposalId === updateProposalId));
      await store.reviewProposal(updateProposalId, "approved", reviewer.userId, reviewer.email, "Approved revised guidance.", []);
      const approvedUpdate = (await store.listProposals("approved", 20, 0)).find(({ proposalId }) => proposalId === updateProposalId);
      assert.equal(approvedUpdate?.changes[0]?.base_revision_content, originalContent);

      const analystBNewSession = await connectAnalyst(analystB.userId, analystB.email);
      try {
        const revisedSearch = await analystBNewSession.client.callTool({
          name: "work_process_search", arguments: { query: phrase },
        });
        const current = revisedSearch.structuredContent as { results: Array<{ revisionNumber: number; content: string }> };
        assert.equal(current.results.length, 1);
        assert.equal(current.results[0].revisionNumber, 2);
        assert.equal(current.results[0].content, revisedContent);
      } finally {
        await analystBNewSession.close();
      }

      const clientOnlyContent = `For client exception ${crypto.randomUUID().slice(0, 8)}, use the dedicated calibration sheet.`;
      const clientProposalSession = await connectAnalyst(analystA.userId, analystA.email, true);
      let clientProposalId: string;
      try {
        const proposal = await clientProposalSession.client.callTool({
          name: "work_process_submit_proposal",
          arguments: {
            target_process_id: firstSearch.processId,
            change_summary: "Add a synthetic client-only exception.",
            idempotency_key: crypto.randomUUID(),
            changes: [{
              operation: "add_item", item_kind: "exception", content: clientOnlyContent,
              classification: "internal", client_scope_key: "Client Alpha",
            }],
          },
        });
        assert.equal(proposal.isError, undefined, JSON.stringify(proposal));
        clientProposalId = (proposal.structuredContent as { proposal_id: string }).proposal_id;
      } finally {
        await clientProposalSession.close();
      }
      await store.reviewProposal(clientProposalId, "approved", reviewer.userId, reviewer.email, "Approved for Client Alpha only.", []);

      const scopeSession = await connectAnalyst(analystB.userId, analystB.email);
      try {
        const withoutClient = await scopeSession.client.callTool({
          name: "work_process_search", arguments: { query: "client exception dedicated" },
        });
        assert.deepEqual(withoutClient.structuredContent, {
          results: [], returned: 0, hasMore: false, nextCursor: null, complete: true, truncated: false,
        });
        const otherClient = await scopeSession.client.callTool({
          name: "work_process_search", arguments: { query: "client exception dedicated", client: "Client Beta" },
        });
        assert.deepEqual(otherClient.structuredContent, {
          results: [], returned: 0, hasMore: false, nextCursor: null, complete: true, truncated: false,
        });
        const matchingClient = await scopeSession.client.callTool({
          name: "work_process_search", arguments: { query: "client exception dedicated", client: "Client Alpha" },
        });
        const scoped = matchingClient.structuredContent as { results: Array<{ content: string; clientSpecific: boolean }> };
        assert.equal(scoped.results.length, 1);
        assert.equal(scoped.results[0].content, clientOnlyContent);
        assert.equal(scoped.results[0].clientSpecific, true);
        assert.equal(normalizeClientScopeKey("Client Alpha"), "vclient-s-valpha");
      } finally {
        await scopeSession.close();
      }
    } finally {
      await submitter.close();
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});
