import { getChatGPTUser } from "../../../../chatgpt-auth";
import { ensureSchema, getUserRole, isMaster } from "../../../../oauth/_lib";
import { getAdminDatabaseUsage } from "../../../../../worker/admin-database-usage";
import { handleDatabaseUsage } from "./handler";

export const dynamic = "force-dynamic";

export async function GET() {
  return handleDatabaseUsage({ getUser: getChatGPTUser, ensureSchema, getUserRole, isMaster, measure: getAdminDatabaseUsage });
}
