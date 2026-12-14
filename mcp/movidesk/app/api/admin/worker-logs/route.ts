import { getChatGPTUser } from "../../../chatgpt-auth";
import { ensureSchema, getUserRole, isMaster, json, db } from "../../../oauth/_lib";
import { listWorkerRuntimeEvents } from "../../../worker-runtime-events";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getChatGPTUser();
  await ensureSchema();
  if (!user) return json({ error: "unauthorized" }, { status: 401 });
  if (!isMaster(await getUserRole(user.email))) return json({ error: "forbidden" }, { status: 403 });
  try {
    return json({ status: "available", data: await listWorkerRuntimeEvents(db()) });
  } catch {
    return json({ status: "unavailable", data: null }, { status: 503 });
  }
}
