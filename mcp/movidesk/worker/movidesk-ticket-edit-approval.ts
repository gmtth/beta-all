import {
  acceptedContent,
  createRequestStateCodec,
  inputRequired,
  type RequestStateCodec,
  type ServerContext,
} from "@modelcontextprotocol/server";
import { z } from "zod";
import type { prepareTicketEdit } from "./movidesk-ticket-edit-plan";
import { formatTicketEditProposal } from "./movidesk-ticket-edit-presentation";

export const TICKET_EDIT_APPROVAL_KEY = "movidesk_ticket_edit_approval";
export const ticketEditApprovalSchema = z.object({
  decision: z.enum(["confirm", "cancel"]).describe("Confirma ou cancela exatamente a proposta exibida."),
}).strict();

const stateSchema = z.object({
  version: z.literal(1),
  approvalId: z.string().uuid(),
  ticketId: z.string().regex(/^\d{1,30}$/),
  proposalDigest: z.string().regex(/^[0-9a-f]{64}$/),
}).strict();
export type TicketEditApprovalState = z.infer<typeof stateSchema>;

// Sites may expose a configured secret through the Worker binding or nodejs_compat
// process environment. Prefer the binding and never invent a signing key.
export function resolveMcpSigningSecret(binding: string | undefined, environment: string | undefined): string {
  return binding || environment || "";
}

// Bind the SDK's signed round-trip state to this HTTP request's OAuth token.
// The raw bearer value is used only as input to a keyed binding tag and is
// never embedded in the requestState sent back by the client.
export function createTicketEditApprovalCodec(secret: string): RequestStateCodec<TicketEditApprovalState> | null {
  if (new TextEncoder().encode(secret).byteLength < 32) return null;
  return createRequestStateCodec<TicketEditApprovalState>({
    key: secret,
    ttlSeconds: 600,
    bind: context => [
      context.mcpReq.method,
      context.http?.req?.headers.get("authorization") ?? "",
    ].join("\0"),
  });
}

export async function ticketEditProposalDigest(plan: ReturnType<typeof prepareTicketEdit>) {
  const source = JSON.stringify({ ticketId: plan.ticketId, current: plan.current, patch: plan.patch, notes: plan.notes });
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function requestTicketEditApproval(
  plan: ReturnType<typeof prepareTicketEdit>,
  codec: RequestStateCodec<TicketEditApprovalState>,
  context: ServerContext,
  names?: ReadonlyMap<string, string>,
  services?: ReadonlyMap<string, string>,
) {
  if (!plan.changes.length) throw new Error("empty_ticket_edit");
  const state: TicketEditApprovalState = {
    version: 1,
    approvalId: crypto.randomUUID(),
    ticketId: plan.ticketId,
    proposalDigest: await ticketEditProposalDigest(plan),
  };
  return inputRequired({
    requestState: await codec.mint(state, context),
    inputRequests: {
      [TICKET_EDIT_APPROVAL_KEY]: inputRequired.elicit({
        message: formatTicketEditProposal(plan, names, services),
        requestedSchema: {
          type: "object",
          properties: {},
        },
      }),
    },
  });
}

export type TicketEditApprovalResult =
  | { outcome: "accepted"; approvalId: string }
  | { outcome: "declined" | "cancelled" | "invalid" };

export async function readTicketEditApproval(
  plan: ReturnType<typeof prepareTicketEdit>,
  context: ServerContext,
): Promise<TicketEditApprovalResult> {
  const rawState = context.mcpReq.requestState<TicketEditApprovalState>();
  const state = stateSchema.safeParse(rawState);
  if (!state.success || state.data.ticketId !== plan.ticketId
    || state.data.proposalDigest !== await ticketEditProposalDigest(plan)) {
    return { outcome: "invalid" };
  }
  const responses = context.mcpReq.inputResponses;
  // Native form acceptance is the decision. Keep accepting the previous
  // explicit decision shape for clients with a request already in flight.
  const response = responses?.[TICKET_EDIT_APPROVAL_KEY];
  if (response && typeof response === "object" && !Array.isArray(response)) {
    const entry = response as { action?: unknown; content?: unknown };
    if (entry.action === "accept" && (entry.content === undefined
      || (entry.content !== null && typeof entry.content === "object" && !Array.isArray(entry.content)
        && Object.keys(entry.content).length === 0))) {
      return { outcome: "accepted", approvalId: state.data.approvalId };
    }
  }
  const accepted = acceptedContent(responses, TICKET_EDIT_APPROVAL_KEY, ticketEditApprovalSchema);
  if (accepted) return accepted.decision === "confirm"
    ? { outcome: "accepted", approvalId: state.data.approvalId }
    : { outcome: "declined" };
  const entry = responses?.[TICKET_EDIT_APPROVAL_KEY];
  if (entry && typeof entry === "object" && !Array.isArray(entry)) {
    const action = (entry as { action?: unknown }).action;
    if (action === "decline") return { outcome: "declined" };
    if (action === "cancel") return { outcome: "cancelled" };
  }
  return { outcome: "invalid" };
}
