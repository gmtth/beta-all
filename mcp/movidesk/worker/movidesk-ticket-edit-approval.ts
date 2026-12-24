import { acceptedContent, createRequestStateCodec, inputRequired, type ServerContext } from "@modelcontextprotocol/server";
import { z } from "zod";

const TICKET_EDIT_APPROVAL_KEY = "movidesk_ticket_edit_approval";
const TICKET_EDIT_APPROVAL_TTL_SECONDS = 10 * 60;

export type TicketEditProposal = {
  ticketId: string;
  before: Record<string, unknown>;
  patch: Record<string, unknown>;
};

type TicketEditApprovalState = {
  version: 1;
  ticketId: string;
  proposalDigest: string;
};

const approvalResponseSchema = z.object({ decision: z.enum(["accept", "decline"]) }).strict();

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${canonicalJson(entry)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function displayValue(value: unknown): string {
  if (value === undefined || value === null) return "nulo";
  if (typeof value === "string") return JSON.stringify(value);
  return canonicalJson(value);
}

async function proposalDigest(proposal: TicketEditProposal): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson(proposal));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Builds signed, short-lived confirmation state bound to this authenticated
 * bearer token. The state contains only the ticket ID and proposal digest.
 */
export function createTicketEditApprovalCodec(secret: string, accessToken: string) {
  if (new TextEncoder().encode(secret).byteLength < 32 || !accessToken) return null;
  return createRequestStateCodec<TicketEditApprovalState>({
    key: secret,
    ttlSeconds: TICKET_EDIT_APPROVAL_TTL_SECONDS,
    bind: (context) => `${context.mcpReq.method}\0${accessToken}`,
  });
}

export async function ticketEditApprovalPrompt(
  proposal: TicketEditProposal,
  context: ServerContext,
  codec: ReturnType<typeof createTicketEditApprovalCodec>,
) {
  if (!codec || !proposal.ticketId || Object.keys(proposal.patch).length === 0) return null;
  const state: TicketEditApprovalState = {
    version: 1,
    ticketId: proposal.ticketId,
    proposalDigest: await proposalDigest(proposal),
  };
  const requestState = await codec.mint(state, context);
  const changes = Object.entries(proposal.patch).map(([field, next]) => ({
    field,
    current: proposal.before[field] ?? null,
    proposed: next ?? null,
  }));
  const changeSummary = changes.map(({ field, current, proposed }) =>
    `- ${field}: ${displayValue(current)} → ${displayValue(proposed)}`,
  ).join("\n");
  return inputRequired({
    requestState,
    inputRequests: {
      [TICKET_EDIT_APPROVAL_KEY]: inputRequired.elicit({
        message: `Confirme a edição do chamado ${proposal.ticketId}. Revise os valores atuais e propostos.\n\n${changeSummary}\n\nA gravação só pode continuar após aceitação explícita.`,
        requestedSchema: {
          type: "object",
          properties: {
            decision: {
              type: "string",
              enum: ["accept", "decline"],
              description: "Aceite a proposta exata ou recuse. Qualquer outra resposta encerra sem gravar.",
            },
          },
          required: ["decision"],
        },
      }),
    },
  });
}

export function readTicketEditApproval(
  inputResponses: Record<string, unknown> | undefined,
  context: ServerContext,
  proposal: TicketEditProposal,
  codec: ReturnType<typeof createTicketEditApprovalCodec>,
): Promise<"accepted" | "declined" | "missing_or_invalid"> {
  if (!codec) return Promise.resolve("missing_or_invalid");
  const state = context.mcpReq.requestState<TicketEditApprovalState>();
  if (!state || state.version !== 1 || state.ticketId !== proposal.ticketId) return Promise.resolve("missing_or_invalid");
  return proposalDigest(proposal).then((digest) => {
    if (digest !== state.proposalDigest) return "missing_or_invalid";
    const response = acceptedContent(inputResponses, TICKET_EDIT_APPROVAL_KEY, approvalResponseSchema);
    return response?.decision === "accept" ? "accepted" : response?.decision === "decline" ? "declined" : "missing_or_invalid";
  });
}
