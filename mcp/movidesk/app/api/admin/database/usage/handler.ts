import { DatabaseUsageError, type DatabaseUsage } from "../../../../../worker/admin-database-usage";

type Dependencies = {
  getUser: () => Promise<{ email: string } | null>;
  ensureSchema: () => Promise<void>;
  getUserRole: (email: string) => Promise<string | null>;
  isMaster: (role: string | null) => boolean;
  measure: () => Promise<DatabaseUsage>;
};

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function handleDatabaseUsage(deps: Dependencies) {
  const user = await deps.getUser();
  if (!user) return reply({ error: "unauthorized" }, 401);
  await deps.ensureSchema();
  if (!deps.isMaster(await deps.getUserRole(user.email))) return reply({ error: "forbidden" }, 403);
  try {
    return reply(await deps.measure());
  } catch (error) {
    return reply({ error: "database_usage_unavailable", diagnostic: error instanceof DatabaseUsageError ? error.diagnostic : "unavailable" }, 503);
  }
}
