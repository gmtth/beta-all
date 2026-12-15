import { supabaseRestApiKeyHeaders } from "./supabase-rest-headers";

export type WorkProcessSearchResult = {
  processId: string;
  processTitle: string;
  processSummary: string;
  matchedIn: Array<"title" | "summary" | "content">;
  itemId: string;
  itemKind: string;
  revisionNumber: number;
  content: string;
  classification: "internal" | "shareable";
  clientSpecific: boolean;
  approvedAt: string;
};

export type WorkProcessProposalChange = {
  operation: "add_item" | "update_item" | "retire_item" | "confirm_item" | "retire_process" | "link_process" | "unlink_process";
  target_item_id?: string;
  base_revision_number?: number;
  item_kind?: string;
  content?: string;
  classification?: "internal" | "shareable";
  client_scope_key?: string | null;
  related_process_id?: string;
  relation_type?: "related_to" | "depends_on" | "exception_to" | "supersedes" | "supports";
};

export type WorkProcessProposalInput = {
  target_process_id?: string;
  proposed_process_title?: string;
  proposed_process_summary?: string;
  change_summary: string;
  idempotency_key: string;
  changes: WorkProcessProposalChange[];
};

export type WorkProcessProposalAdminRow = {
  proposalId: string;
  targetProcessId: string | null;
  processTitle: string;
  processSummary: string;
  changeSummary: string;
  status: "pending" | "approved" | "rejected";
  createdByEmail: string;
  createdAt: string;
  decidedByEmail: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  changes: Array<WorkProcessProposalChange & {
    id: string;
    ordinal: number;
    base_revision_content: string | null;
    related_process_title: string | null;
  }>;
};

export class WorkProcessStoreError extends Error {
  constructor(readonly diagnostic: "configuration_missing" | "invalid_credentials" | "permission_denied" | "rpc_not_found" | "rate_limited" | "service_error" | "rpc_unavailable" | "invalid_response" | "timeout" | "network_error" | "payload_too_large") {
    super("Work-process knowledge is unavailable.");
  }
}

function workProcessRpcDiagnostic(status: number): WorkProcessStoreError["diagnostic"] {
  return status === 401 ? "invalid_credentials"
    : status === 403 ? "permission_denied"
      : status === 404 ? "rpc_not_found"
        : status === 429 ? "rate_limited"
          : status >= 500 ? "service_error" : "rpc_unavailable";
}

export class WorkProcessProposalConflictError extends Error {
  constructor() {
    super("The proposal or its target changed before review.");
    this.name = "WorkProcessProposalConflictError";
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
async function isProposalConflictResponse(response: Response): Promise<boolean> {
  const reader = response.body?.getReader();
  if (!reader) return false;
  let text = "";
  let bytes = 0;
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 1024) {
        await reader.cancel();
        return false;
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    const error = JSON.parse(text) as unknown;
    return isObject(error) && error.code === "55000";
  } catch {
    return false;
  } finally {
    reader.releaseLock();
  }
}
const validUuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const workProcessOperations = new Set(["add_item", "update_item", "retire_item", "confirm_item", "retire_process", "link_process", "unlink_process"]);

export { normalizeClientScopeKey } from "../app/client-scope-key";

export class SupabaseWorkProcessStore {
  private configuration() {
    const projectUrl = process.env.SUPABASE_URL?.trim();
    const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
    if (!projectUrl || !secretKey) throw new WorkProcessStoreError("configuration_missing");
    try {
      const base = new URL(projectUrl);
      if (base.protocol !== "https:" || !base.hostname.endsWith(".supabase.co")) throw new Error();
      return { base, secretKey };
    } catch {
      throw new WorkProcessStoreError("configuration_missing");
    }
  }

  private async rpc(name: string, body: Record<string, unknown>): Promise<unknown> {
    const { base, secretKey } = this.configuration();
    const endpoint = new URL(`/rest/v1/rpc/${name}`, base);
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          ...supabaseRestApiKeyHeaders(secretKey),
          Accept: "application/json",
          "Content-Type": "application/json",
          "Content-Profile": "beta",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      throw new WorkProcessStoreError(error instanceof DOMException && error.name === "TimeoutError" ? "timeout" : "network_error");
    }
    if (!response.ok) {
      if (name === "review_work_process_proposal") {
        if (await isProposalConflictResponse(response)) throw new WorkProcessProposalConflictError();
      } else {
        await response.body?.cancel();
      }
      throw new WorkProcessStoreError(workProcessRpcDiagnostic(response.status));
    }
    try { return await response.json(); }
    catch { throw new WorkProcessStoreError("invalid_response"); }
  }

  async search(query: string, clientScopeKey: string | null, limit: number, offset = 0, searchMetadata = true): Promise<WorkProcessSearchResult[]> {
    const payload = await this.rpc("search_work_processes_v2", {
      p_query: query,
      p_client_scope_key: clientScopeKey,
      p_limit: limit,
      p_offset: offset,
      p_search_metadata: searchMetadata,
    });
    if (!Array.isArray(payload) || payload.length > limit) throw new WorkProcessStoreError("invalid_response");
    const results: WorkProcessSearchResult[] = [];
    for (const row of payload) {
      if (!isObject(row) || !validUuid(row.process_id) || !validUuid(row.item_id)
        || typeof row.process_title !== "string" || row.process_title.length > 180
        || typeof row.process_summary !== "string" || row.process_summary.length > 1200
        || !Array.isArray(row.matched_in) || row.matched_in.length < 1 || row.matched_in.length > 3
        || row.matched_in.some((value) => value !== "title" && value !== "summary" && value !== "content")
        || typeof row.item_kind !== "string" || !Number.isInteger(row.revision_number)
        || typeof row.content !== "string" || row.content.length > 4000
        || (row.classification !== "internal" && row.classification !== "shareable")
        || typeof row.client_specific !== "boolean"
        || typeof row.approved_at !== "string" || !Number.isFinite(Date.parse(row.approved_at))) {
        throw new WorkProcessStoreError("invalid_response");
      }
      results.push({
        processId: row.process_id, processTitle: row.process_title, processSummary: row.process_summary,
        matchedIn: row.matched_in as WorkProcessSearchResult["matchedIn"],
        itemId: row.item_id,
        itemKind: row.item_kind, revisionNumber: row.revision_number as number,
        content: row.content, classification: row.classification,
        clientSpecific: row.client_specific, approvedAt: new Date(row.approved_at).toISOString(),
      });
    }
    return results;
  }

  async submit(input: WorkProcessProposalInput, actorUserId: string, actorEmail: string): Promise<string> {
    if (new TextEncoder().encode(JSON.stringify(input)).byteLength > 16_000) {
      throw new WorkProcessStoreError("payload_too_large");
    }
    const payload = await this.rpc("submit_work_process_proposal", {
      p_proposal: input,
      p_actor_user_id: actorUserId,
      p_actor_email: actorEmail,
    });
    if (!validUuid(payload)) throw new WorkProcessStoreError("invalid_response");
    return payload;
  }

  async listProposals(status: "pending" | "approved" | "rejected", limit: number, offset: number): Promise<WorkProcessProposalAdminRow[]> {
    const payload = await this.rpc("list_work_process_proposals", {
      p_status: status,
      p_limit: limit,
      p_offset: offset,
    });
    if (!Array.isArray(payload) || payload.length > limit) throw new WorkProcessStoreError("invalid_response");
    return payload.map((value) => {
      if (!isObject(value) || !validUuid(value.proposal_id)
        || !(value.target_process_id === null || validUuid(value.target_process_id))
        || typeof value.process_title !== "string" || value.process_title.length > 180
        || !(value.process_summary === null || typeof value.process_summary === "string")
        || (typeof value.process_summary === "string" && value.process_summary.length > 1200)
        || typeof value.change_summary !== "string" || value.change_summary.length > 1200
        || (value.status !== "pending" && value.status !== "approved" && value.status !== "rejected")
        || typeof value.created_by_email !== "string" || value.created_by_email.length > 320
        || typeof value.created_at !== "string" || !Number.isFinite(Date.parse(value.created_at))
        || !(value.decided_by_email === null || typeof value.decided_by_email === "string")
        || !(value.decided_at === null || (typeof value.decided_at === "string" && Number.isFinite(Date.parse(value.decided_at))))
        || !(value.decision_note === null || typeof value.decision_note === "string")
        || !Array.isArray(value.changes) || value.changes.length > 30) {
        throw new WorkProcessStoreError("invalid_response");
      }
      const changes: WorkProcessProposalAdminRow["changes"] = value.changes.map((entry) => {
        if (!isObject(entry) || !validUuid(entry.id) || !Number.isInteger(entry.ordinal)
          || typeof entry.operation !== "string" || !workProcessOperations.has(entry.operation)
          || !(entry.target_item_id === null || entry.target_item_id === undefined || validUuid(entry.target_item_id))
          || !(entry.related_process_id === null || entry.related_process_id === undefined || validUuid(entry.related_process_id))
          || !(entry.content === null || entry.content === undefined || (typeof entry.content === "string" && entry.content.length <= 4000))
          || !(entry.classification === null || entry.classification === undefined || entry.classification === "internal" || entry.classification === "shareable")
          || !(entry.client_scope_key === null || entry.client_scope_key === undefined || typeof entry.client_scope_key === "string")
          || !(entry.base_revision_content === null || (typeof entry.base_revision_content === "string" && entry.base_revision_content.length <= 4000))
          || !(entry.related_process_title === null || (typeof entry.related_process_title === "string" && entry.related_process_title.length <= 180))) {
          throw new WorkProcessStoreError("invalid_response");
        }
        return {
          id: entry.id,
          ordinal: entry.ordinal as number,
          operation: entry.operation as WorkProcessProposalChange["operation"],
          target_item_id: typeof entry.target_item_id === "string" ? entry.target_item_id : undefined,
          base_revision_number: Number.isInteger(entry.base_revision_number) ? entry.base_revision_number as number : undefined,
          item_kind: typeof entry.item_kind === "string" ? entry.item_kind : undefined,
          content: typeof entry.content === "string" ? entry.content : undefined,
          classification: entry.classification === "internal" || entry.classification === "shareable" ? entry.classification : undefined,
          client_scope_key: typeof entry.client_scope_key === "string" ? entry.client_scope_key : null,
          related_process_id: typeof entry.related_process_id === "string" ? entry.related_process_id : undefined,
          base_revision_content: typeof entry.base_revision_content === "string" ? entry.base_revision_content : null,
          related_process_title: typeof entry.related_process_title === "string" ? entry.related_process_title : null,
          relation_type: typeof entry.relation_type === "string" ? entry.relation_type as WorkProcessProposalChange["relation_type"] : undefined,
        };
      });
      return {
        proposalId: value.proposal_id,
        targetProcessId: typeof value.target_process_id === "string" ? value.target_process_id : null,
        processTitle: value.process_title,
        processSummary: typeof value.process_summary === "string" ? value.process_summary : "",
        changeSummary: value.change_summary,
        status: value.status,
        createdByEmail: value.created_by_email,
        createdAt: new Date(value.created_at).toISOString(),
        decidedByEmail: typeof value.decided_by_email === "string" ? value.decided_by_email : null,
        decidedAt: typeof value.decided_at === "string" ? new Date(value.decided_at).toISOString() : null,
        decisionNote: typeof value.decision_note === "string" ? value.decision_note : null,
        changes,
      };
    });
  }

  async reviewProposal(
    proposalId: string,
    decision: "approved" | "rejected",
    actorUserId: string,
    actorEmail: string,
    decisionNote: string | null,
    classificationEdits: Array<{ id: string; classification: "internal" | "shareable"; client_scope_key: string | null }>,
  ): Promise<void> {
    const payload = await this.rpc("review_work_process_proposal", {
      p_proposal_id: proposalId,
      p_decision: decision,
      p_actor_user_id: actorUserId,
      p_actor_email: actorEmail,
      p_decision_note: decisionNote,
      p_classification_edits: classificationEdits,
    });
    if (payload !== decision) throw new WorkProcessStoreError("invalid_response");
  }
}
