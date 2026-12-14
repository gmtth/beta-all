import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { OAuthPrincipalAuthorization } from "../app/oauth/_lib";
import {
  type SupabaseWorkProcessStore,
  type WorkProcessProposalInput,
  type WorkProcessSearchResult,
} from "../worker/supabase-work-processes";
import { registerWorkProcessTools } from "../worker/work-process-tools";

const resource = "https://smoke.invalid/mcp/";
const processId = "11111111-1111-4111-8111-111111111111";
const itemId = "22222222-2222-4222-8222-222222222222";
const proposalId = "33333333-3333-4333-8333-333333333333";
const supportPrincipal: OAuthPrincipalAuthorization = {
  authorized: true,
  principal: { email: "support@example.test", role: "support", userId: "support-1" },
};

type SmokeStore = Pick<SupabaseWorkProcessStore, "search" | "submit">;

async function connectMcpClient(
  store: SmokeStore,
  options: {
    authorizeRead?: () => Promise<OAuthPrincipalAuthorization>;
    authorizeWrite?: () => Promise<OAuthPrincipalAuthorization>;
  } = {},
) {
  const server = new McpServer({ name: "iris-project-smoke", version: "0.0.1" });
  registerWorkProcessTools(server, store as SupabaseWorkProcessStore, {
    resource,
    authorizeRead: options.authorizeRead ?? (async () => supportPrincipal),
    authorizeWrite: options.authorizeWrite ?? (async () => supportPrincipal),
  });
  const serverTransport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: () => crypto.randomUUID(),
  });
  await server.connect(serverTransport);
  const client = new Client({ name: "iris-project-smoke-client", version: "0.0.1" });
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

test("project smoke: MCP discovery and approved-process search preserve the exact client scope", async () => {
  let received: { query: string; clientScopeKey: string | null; limit: number } | undefined;
  const approved: WorkProcessSearchResult = {
    processId,
    processTitle: "Processo de trabalho",
    itemId,
    itemKind: "exception",
    revisionNumber: 2,
    content: "Exceção sintética do cliente de teste.",
    classification: "internal",
    clientSpecific: true,
    approvedAt: "2026-12-03T12:00:00.000Z",
  };
  const store: SmokeStore = {
    search: async (query, clientScopeKey, limit) => {
      received = { query, clientScopeKey, limit };
      return [approved];
    },
    submit: async () => proposalId,
  };
  const session = await connectMcpClient(store);
  try {
    const listed = await session.client.listTools();
    const searchTool = listed.tools.find((tool) => tool.name === "work_process_search");
    assert.ok(searchTool);

    const result = await session.client.callTool({
      name: "work_process_search",
      arguments: { query: "  entrega do cliente  ", client: "Client Alpha", limit: 3 },
    });
    assert.equal(result.isError, undefined);
    assert.deepEqual(received, {
      query: "entrega do cliente",
      clientScopeKey: "vclient-s-valpha",
      limit: 4,
    });
    assert.deepEqual(result.structuredContent, { results: [approved], returned: 1, hasMore: false });
    assert.equal(approved.processTitle, "Processo de trabalho");
  } finally {
    await session.close();
  }
});

test("project smoke: approved-process search distinguishes an empty result from an unavailable source", async () => {
  const emptySession = await connectMcpClient({
    search: async () => [],
    submit: async () => proposalId,
  });
  try {
    const empty = await emptySession.client.callTool({
      name: "work_process_search",
      arguments: { query: "procedimento sem correspondência" },
    });
    assert.equal(empty.isError, undefined);
    assert.deepEqual(empty.structuredContent, { results: [], returned: 0, hasMore: false });
    assert.match(JSON.stringify(empty.content), /Nenhum processo aprovado correspondeu/);
  } finally {
    await emptySession.close();
  }

  const unavailableSession = await connectMcpClient({
    search: async () => { throw new Error("database password and private endpoint"); },
    submit: async () => proposalId,
  });
  try {
    const unavailable = await unavailableSession.client.callTool({
      name: "work_process_search",
      arguments: { query: "procedimento sem resposta da fonte" },
    });
    assert.equal(unavailable.isError, true);
    assert.equal(unavailable.structuredContent, undefined);
    assert.match(JSON.stringify(unavailable.content), /indisponível ou não configurada/);
    assert.doesNotMatch(JSON.stringify(unavailable), /database password|private endpoint/);
  } finally {
    await unavailableSession.close();
  }
});

test("project smoke: approved-process search caps the response and signals additional results over MCP", async () => {
  let requestedLimit = 0;
  const session = await connectMcpClient({
    search: async (_query, _clientScopeKey, limit) => {
      requestedLimit = limit;
      return Array.from({ length: limit }, (_, index) => ({
        processId,
        processTitle: "Processo sintético",
        itemId: `${index + 1}`.padStart(36, "2"),
        itemKind: "step",
        revisionNumber: 1,
        content: `Etapa sintética ${index + 1}.`,
        classification: "internal" as const,
        clientSpecific: false,
        approvedAt: "2026-12-03T12:00:00.000Z",
      }));
    },
    submit: async () => proposalId,
  });
  try {
    const result = await session.client.callTool({
      name: "work_process_search",
      arguments: { query: "processo sintético", limit: 2 },
    });
    assert.equal(requestedLimit, 3, "the source fetch includes one lookahead result");
    assert.equal(result.isError, undefined);
    assert.deepEqual(result.structuredContent, {
      results: [
        {
          processId, processTitle: "Processo sintético", itemId: "222222222222222222222222222222222221",
          itemKind: "step", revisionNumber: 1, content: "Etapa sintética 1.",
          classification: "internal", clientSpecific: false, approvedAt: "2026-12-03T12:00:00.000Z",
        },
        {
          processId, processTitle: "Processo sintético", itemId: "222222222222222222222222222222222222",
          itemKind: "step", revisionNumber: 1, content: "Etapa sintética 2.",
          classification: "internal", clientSpecific: false, approvedAt: "2026-12-03T12:00:00.000Z",
        },
      ],
      returned: 2,
      hasMore: true,
    });
    assert.match(JSON.stringify(result.content), /há mais resultados disponíveis/);
  } finally {
    await session.close();
  }
});

test("project smoke: missing knowledge:read stops at the MCP boundary before touching the store", async () => {
  let searches = 0;
  const store: SmokeStore = {
    search: async () => { searches += 1; return []; },
    submit: async () => proposalId,
  };
  const denied: OAuthPrincipalAuthorization = { authorized: false, error: "insufficient_scope" };
  const session = await connectMcpClient(store, { authorizeRead: async () => denied });
  try {
    const result = await session.client.callTool({
      name: "work_process_search",
      arguments: { query: "processo de teste" },
    });
    assert.equal(result.isError, true);
    assert.match(JSON.stringify(result._meta), /insufficient_scope/);
    assert.equal(searches, 0);
  } finally {
    await session.close();
  }
});

test("project smoke: clear teaching submits a pending proposal without MCP elicitation and records its OAuth author", async () => {
  let submitted: { proposal: WorkProcessProposalInput; actorUserId: string; actorEmail: string } | undefined;
  const store: SmokeStore = {
    search: async () => [],
    submit: async (proposal, actorUserId, actorEmail) => {
      submitted = { proposal, actorUserId, actorEmail };
      return proposalId;
    },
  };
  const session = await connectMcpClient(store);
  try {
    const listed = await session.client.listTools();
    const submitTool = listed.tools.find((tool) => tool.name === "work_process_submit_proposal");
    assert.ok(submitTool);

    const result = await session.client.callTool({
      name: "work_process_submit_proposal",
      arguments: {
        proposed_process_title: "Processo sintético",
        change_summary: "Registrar orientação clara de teste.",
        idempotency_key: proposalId,
        changes: [{
          operation: "add_item",
          item_kind: "rule",
          content: "Orientação sintética para smoke local.",
          classification: "internal",
          client_scope_key: "Client Alpha",
        }],
      },
    });
    assert.equal(result.isError, undefined);
    assert.deepEqual(result.structuredContent, { submitted: true, proposal_id: proposalId, status: "pending" });
    assert.deepEqual(submitted, {
      proposal: {
        proposed_process_title: "Processo sintético",
        change_summary: "Registrar orientação clara de teste.",
        idempotency_key: proposalId,
        changes: [{
          operation: "add_item",
          item_kind: "rule",
          content: "Orientação sintética para smoke local.",
          classification: "internal",
          client_scope_key: "vclient-s-valpha",
        }],
      },
      actorUserId: "support-1",
      actorEmail: "support@example.test",
    });
  } finally {
    await session.close();
  }
});
