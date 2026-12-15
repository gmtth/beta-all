import { WorkProcessProposalConflictError, WorkProcessStoreError, type WorkProcessProposalAdminRow, type SupabaseWorkProcessStore } from "../../../../worker/supabase-work-processes";
import { isClientScopeKey } from "../../../client-scope-key";

export type WorkProcessRouteDependencies = {
  getUser: () => Promise<{ userId: string; email: string } | null>;
  ensureSchema: () => Promise<void>;
  getUserRole: (email: string) => Promise<string | null>;
  isMaster: (role: string | null) => boolean;
  store: () => Pick<SupabaseWorkProcessStore, "listProposals" | "reviewProposal">;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const privateJson = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store, private" } });
const boundedInt = (value: string | null, fallback: number, minimum: number, maximum: number) =>
  value !== null && /^\d+$/.test(value) ? Math.min(maximum, Math.max(minimum, Number(value))) : fallback;

async function requireReviewer(deps: WorkProcessRouteDependencies) {
  const user = await deps.getUser();
  if (!user) return { response: privateJson({ error: "unauthorized" }, 401) };
  await deps.ensureSchema();
  const role = await deps.getUserRole(user.email);
  if (role !== "support" && !deps.isMaster(role)) return { response: privateJson({ error: "forbidden" }, 403) };
  return { user };
}

function unavailable(error: unknown) {
  const diagnostic = error instanceof WorkProcessStoreError ? error.diagnostic : "rpc_unavailable";
  return privateJson({ error: "work_process_store_unavailable", diagnostic }, 503);
}

export async function getWorkProcessProposals(request: Request, deps: WorkProcessRouteDependencies) {
  const auth = await requireReviewer(deps);
  if ("response" in auth) return auth.response;
  const url = new URL(request.url);
  const allowed = new Set(["status", "limit", "offset"]);
  if ([...url.searchParams.keys()].some((key) => !allowed.has(key)) || [...allowed].some((key) => url.searchParams.getAll(key).length > 1)) {
    return privateJson({ error: "invalid_request" }, 400);
  }
  const status = url.searchParams.get("status") ?? "pending";
  if (status !== "pending" && status !== "approved" && status !== "rejected") return privateJson({ error: "invalid_status" }, 400);
  const limit = boundedInt(url.searchParams.get("limit"), 25, 1, 100);
  const offset = boundedInt(url.searchParams.get("offset"), 0, 0, 10000);
  try {
    const data: WorkProcessProposalAdminRow[] = await deps.store().listProposals(status, limit, offset);
    return privateJson({ status: "available", data, limit, offset });
  } catch (error) { return unavailable(error); }
}

export async function reviewWorkProcessProposal(request: Request, deps: WorkProcessRouteDependencies) {
  const auth = await requireReviewer(deps);
  if ("response" in auth) return auth.response;
  const rawBody = await request.text().catch(() => "");
  if (rawBody.length > 4096) return privateJson({ error: "request_too_large" }, 413);
  let body: unknown;
  try { body = JSON.parse(rawBody); } catch { body = null; }
  if (!body || typeof body !== "object" || Array.isArray(body)) return privateJson({ error: "invalid_request" }, 400);
  const value = body as Record<string, unknown>;
  if (!uuidPattern.test(String(value.proposal_id ?? ""))
    || (value.decision !== "approved" && value.decision !== "rejected")
    || (value.decision_note !== undefined && value.decision_note !== null && (typeof value.decision_note !== "string" || value.decision_note.length > 1200))
    || !Array.isArray(value.classification_edits) || value.classification_edits.length > 30) {
    return privateJson({ error: "invalid_request" }, 400);
  }
  const edits: Array<{ id: string; classification: "internal" | "shareable"; client_scope_key: string | null }> = [];
  for (const rawEdit of value.classification_edits) {
    if (!rawEdit || typeof rawEdit !== "object" || Array.isArray(rawEdit)) return privateJson({ error: "invalid_classification_edit" }, 400);
    const edit = rawEdit as Record<string, unknown>;
    if (!uuidPattern.test(String(edit.id ?? ""))
      || (edit.classification !== "internal" && edit.classification !== "shareable")
      || !(edit.client_scope_key === null || typeof edit.client_scope_key === "string")) {
      return privateJson({ error: "invalid_classification_edit" }, 400);
    }
    const clientScopeKey = typeof edit.client_scope_key === "string" ? edit.client_scope_key : null;
    if ((clientScopeKey !== null && !isClientScopeKey(clientScopeKey))
      || (edit.classification === "shareable" && clientScopeKey !== null)) {
      return privateJson({ error: "invalid_classification_edit" }, 400);
    }
    edits.push({ id: edit.id as string, classification: edit.classification, client_scope_key: clientScopeKey });
  }
  try {
    await deps.store().reviewProposal(
      value.proposal_id as string,
      value.decision,
      auth.user.userId,
      auth.user.email,
      typeof value.decision_note === "string" ? value.decision_note : null,
      edits,
    );
    return privateJson({ decision: value.decision, proposal_id: value.proposal_id });
  } catch (error) {
    if (error instanceof WorkProcessProposalConflictError) return privateJson({ error: "proposal_state_changed" }, 409);
    return unavailable(error);
  }
}
