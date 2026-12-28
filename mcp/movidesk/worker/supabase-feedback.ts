import { QUERY_UPSTREAM_TIMEOUT_MS } from "./query-timeout";
import { supabaseRestApiKeyHeaders } from "./supabase-rest-headers";

export type FeedbackStoreDiagnostic = "configuration_missing" | "rpc_missing" | "permission_denied" | "timeout" | "unavailable" | "request_rejected" | "invalid_response";

export class FeedbackStoreError extends Error {
  constructor(readonly diagnostic: FeedbackStoreDiagnostic) {
    super("Feedback storage is unavailable.");
    this.name = "FeedbackStoreError";
  }
}

export type FeedbackEventInput = Record<string, unknown>;
export type FeedbackClusterSuggestionInput = { clusterKey: string; label: string; summary: string; confidence: number };
export type FeedbackClusterSuggestionResult = { clusterId: string | null; status: "suggested" | "linked_confirmed" | "already_linked" | "dismissed" | "unavailable"; inserted: boolean };

export class SupabaseFeedbackStore {
  private configuration() {
    const projectUrl = process.env.SUPABASE_URL?.trim();
    const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
    if (!projectUrl || !secretKey) throw new FeedbackStoreError("configuration_missing");
    try {
      const base = new URL(projectUrl);
      if (base.protocol !== "https:" || !base.hostname.endsWith(".supabase.co")) throw new Error("invalid URL");
      return { base, secretKey };
    } catch {
      throw new FeedbackStoreError("configuration_missing");
    }
  }

  private async rpc<T>(name: string, body: Record<string, unknown>): Promise<T> {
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
        signal: AbortSignal.timeout(["get_feedback_summary", "list_feedback_groups", "list_feedback_group_events", "list_feedback_profanity", "list_feedback_profanity_events"].includes(name) ? QUERY_UPSTREAM_TIMEOUT_MS : 10_000),
      });
    } catch (error) {
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) throw new FeedbackStoreError("timeout");
      throw new FeedbackStoreError("unavailable");
    }

    if (!response.ok) {
      if (response.status === 404) throw new FeedbackStoreError("rpc_missing");
      if (response.status === 401 || response.status === 403) throw new FeedbackStoreError("permission_denied");
      if (response.status === 429) throw new FeedbackStoreError("unavailable");
      if (response.status >= 500) throw new FeedbackStoreError("unavailable");
      throw new FeedbackStoreError("request_rejected");
    }
    try { return await response.json() as T; }
    catch { throw new FeedbackStoreError("invalid_response"); }
  }

  async record(event: FeedbackEventInput, actorUserId: string, actorEmail: string) {
    const result = await this.rpc<unknown>("record_feedback_event", {
      p_event: event,
      p_actor_user_id: actorUserId,
      p_actor_email: actorEmail,
    });
    if (!result || typeof result !== "object" || Array.isArray(result)) throw new FeedbackStoreError("invalid_response");
    const value = result as Record<string, unknown>;
    if (typeof value.event_id !== "string" || typeof value.inserted !== "boolean") throw new FeedbackStoreError("invalid_response");
    return { eventId: value.event_id, inserted: value.inserted };
  }

  async suggestEventCluster(eventId: string, actorUserId: string, suggestion: FeedbackClusterSuggestionInput): Promise<FeedbackClusterSuggestionResult> {
    const value = await this.rpc<unknown>("suggest_feedback_event_cluster", {
      p_event_id: eventId,
      p_actor_user_id: actorUserId,
      p_cluster_key: suggestion.clusterKey,
      p_label: suggestion.label,
      p_summary: suggestion.summary,
      p_confidence: suggestion.confidence,
      p_grouping_version: "iris-cluster-key-v1",
    });
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new FeedbackStoreError("invalid_response");
    const result = value as Record<string, unknown>;
    const statuses = ["suggested", "linked_confirmed", "already_linked", "dismissed", "unavailable"];
    if ((result.cluster_id !== null && typeof result.cluster_id !== "string")
      || typeof result.status !== "string" || !statuses.includes(result.status)
      || typeof result.inserted !== "boolean") throw new FeedbackStoreError("invalid_response");
    return { clusterId: result.cluster_id as string | null, status: result.status as FeedbackClusterSuggestionResult["status"], inserted: result.inserted };
  }

  async getSummary(months: number) {
    const value = await this.rpc<unknown>("get_feedback_summary", { p_months: months });
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new FeedbackStoreError("invalid_response");
    return value as Record<string, unknown>;
  }

  async listGroups(from: string | null, limit: number, offset: number) {
    const value = await this.rpc<unknown>("list_feedback_groups", { p_from: from, p_limit: limit, p_offset: offset });
    if (!Array.isArray(value)) throw new FeedbackStoreError("invalid_response");
    return value;
  }

  async listGroupEvents(groupId: string, limit: number, offset: number) {
    const value = await this.rpc<unknown>("list_feedback_group_events", { p_group_id: groupId, p_limit: limit, p_offset: offset });
    if (!Array.isArray(value)) throw new FeedbackStoreError("invalid_response");
    return value;
  }

  async listProfanity(months: number, limit: number, offset: number) {
    const value = await this.rpc<unknown>("list_feedback_profanity", { p_months: months, p_limit: limit, p_offset: offset });
    if (!Array.isArray(value)) throw new FeedbackStoreError("invalid_response");
    return value;
  }

  async listProfanityEvents(input: { normalizedTerm: string; target: string; actorUserId: string | null; actorIdentified: boolean; reasonCategory: string; months: number; limit: number; offset: number }) {
    const value = await this.rpc<unknown>("list_feedback_profanity_events", {
      p_normalized_term: input.normalizedTerm,
      p_target: input.target,
      p_actor_user_id: input.actorUserId,
      p_actor_identified: input.actorIdentified,
      p_reason_category: input.reasonCategory,
      p_months: input.months,
      p_limit: input.limit,
      p_offset: input.offset,
    });
    if (!Array.isArray(value)) throw new FeedbackStoreError("invalid_response");
    return value;
  }

  async review(objectType: "event" | "cluster", objectId: string, action: "review" | "resolve" | "dismiss" | "confirm", actorUserId: string, actorEmail: string) {
    const value = await this.rpc<unknown>("review_feedback_item", {
      p_object_type: objectType,
      p_object_id: objectId,
      p_action: action,
      p_actor_user_id: actorUserId,
      p_actor_email: actorEmail,
    });
    if (typeof value !== "boolean") throw new FeedbackStoreError("invalid_response");
    return value;
  }

  async correctEvent(eventId: string, patch: Record<string, string>, actorUserId: string, actorEmail: string) {
    const value = await this.rpc<unknown>("correct_feedback_event", {
      p_event_id: eventId, p_patch: patch, p_actor_user_id: actorUserId, p_actor_email: actorEmail,
    });
    if (typeof value !== "boolean") throw new FeedbackStoreError("invalid_response");
    return value;
  }

  async deleteEvent(eventId: string, actorUserId: string, actorEmail: string) {
    const value = await this.rpc<unknown>("delete_feedback_event", {
      p_event_id: eventId, p_actor_user_id: actorUserId, p_actor_email: actorEmail,
    });
    if (typeof value !== "boolean") throw new FeedbackStoreError("invalid_response");
    return value;
  }

  async mergeClusters(sourceClusterId: string, targetClusterId: string, actorUserId: string, actorEmail: string) {
    const value = await this.rpc<unknown>("merge_feedback_clusters", {
      p_source_cluster_id: sourceClusterId,
      p_target_cluster_id: targetClusterId,
      p_actor_user_id: actorUserId,
      p_actor_email: actorEmail,
    });
    if (typeof value !== "boolean") throw new FeedbackStoreError("invalid_response");
    return value;
  }

  async separateClusterEvent(eventId: string, expectedClusterId: string, actorUserId: string, actorEmail: string) {
    const value = await this.rpc<unknown>("separate_feedback_cluster_event", {
      p_event_id: eventId,
      p_expected_cluster_id: expectedClusterId,
      p_actor_user_id: actorUserId,
      p_actor_email: actorEmail,
    });
    if (typeof value !== "boolean") throw new FeedbackStoreError("invalid_response");
    return value;
  }

  async deleteAnalystHistory(targetUserId: string, actorUserId: string, actorEmail: string) {
    const normalizedTargetId = targetUserId.trim();
    const targetHash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalizedTargetId));
    const targetUserHash = Array.from(new Uint8Array(targetHash), (byte) => byte.toString(16).padStart(2, "0")).join("");
    const value = await this.rpc<unknown>("delete_feedback_analyst_history", {
      p_target_user_id: normalizedTargetId, p_target_user_hash: targetUserHash,
      p_actor_user_id: actorUserId, p_actor_email: actorEmail,
    });
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new FeedbackStoreError("invalid_response");
    const result = value as Record<string, unknown>;
    for (const key of ["event_details_deleted", "monthly_aggregate_rows_deleted", "offensive_term_rows_deleted", "clusters_deleted"]) {
      if (typeof result[key] !== "number" || !Number.isInteger(result[key]) || result[key] < 0) throw new FeedbackStoreError("invalid_response");
    }
    return result as { event_details_deleted: number; monthly_aggregate_rows_deleted: number; offensive_term_rows_deleted: number; clusters_deleted: number };
  }
}
