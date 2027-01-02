import { rejectCrossOriginAdminMutation } from "../../../admin-mutation-origin";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { ensureSchema, getUserRole, isMaster } from "../../../oauth/_lib";
import { SupabaseWorkProcessStore } from "../../../../worker/supabase-work-processes";
import { getWorkProcessProposals, reviewWorkProcessProposal } from "./handlers";

export const dynamic = "force-dynamic";

const dependencies = {
  getUser: getChatGPTUser,
  ensureSchema,
  getUserRole,
  isMaster,
  store: () => new SupabaseWorkProcessStore(),
};

export async function GET(request: Request) {
  return getWorkProcessProposals(request, dependencies);
}

export async function POST(request: Request) {
  const originRejection = rejectCrossOriginAdminMutation(request);
  if (originRejection) return originRejection;
  return reviewWorkProcessProposal(request, dependencies);
}
