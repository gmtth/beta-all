import { ensureMcpRuntimeSchema } from "./mcp-runtime-events";

const MAX_ACTIVE_TASKS_PER_USER = 3;
const MAX_RETAINED_TASKS_PER_USER = 10;
const MAX_RETAINED_TASKS_GLOBAL = 40;

export async function cleanupExpiredMcpTasks(db: D1Database, now = Date.now()): Promise<void> {
  await ensureMcpRuntimeSchema(db);
  await db.prepare("DELETE FROM mcp_tasks WHERE expires_at <= ?").bind(now).run();
}

export async function insertMcpTaskIfBelowLimit(db: D1Database, task: {
  id: string; userId: string; resource: string; now: number; expiresAt: number; leaseUntil: number; requestJson: string;
}): Promise<boolean> {
  // One SQL statement makes admission atomic across Worker isolates. Completed
  // results count until expiry as well as working tasks.
  const result = await db.prepare("INSERT INTO mcp_tasks (task_id, user_id, resource, status, created_at, updated_at, expires_at, lease_until, request_json) SELECT ?, ?, ?, 'working', ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM mcp_tasks WHERE user_id = ? AND status = 'working' AND expires_at > ?) < ? AND (SELECT COUNT(*) FROM mcp_tasks WHERE user_id = ? AND expires_at > ?) < ? AND (SELECT COUNT(*) FROM mcp_tasks WHERE expires_at > ?) < ?")
    .bind(task.id, task.userId, task.resource, task.now, task.now, task.expiresAt, task.leaseUntil, task.requestJson, task.userId, task.now, MAX_ACTIVE_TASKS_PER_USER, task.userId, task.now, MAX_RETAINED_TASKS_PER_USER, task.now, MAX_RETAINED_TASKS_GLOBAL).run();
  return ((result.meta as { changes?: number } | undefined)?.changes ?? 0) === 1;
}

/** Only the execution holding the current, unexpired lease may renew or finish a task. */
export async function renewMcpTaskLease(db: D1Database, lease: {
  taskId: string; userId: string; resource: string; leaseUntil: number; now: number; nextLeaseUntil: number;
}): Promise<boolean> {
  const result = await db.prepare("UPDATE mcp_tasks SET lease_until = ? WHERE task_id = ? AND user_id = ? AND resource = ? AND status = 'working' AND lease_until = ? AND lease_until > ? AND expires_at > ?")
    .bind(lease.nextLeaseUntil, lease.taskId, lease.userId, lease.resource, lease.leaseUntil, lease.now, lease.now).run();
  return (result.meta as { changes?: number } | undefined)?.changes === 1;
}

export async function finishMcpTaskWithLease(db: D1Database, lease: {
  taskId: string; userId: string; resource: string; leaseUntil: number; now: number;
  status: "completed" | "failed"; resultJson: string;
}): Promise<boolean> {
  const result = await db.prepare("UPDATE mcp_tasks SET status = ?, result_json = ?, request_json = NULL, lease_until = ?, updated_at = ? WHERE task_id = ? AND user_id = ? AND resource = ? AND status = 'working' AND lease_until = ? AND lease_until > ? AND expires_at > ?")
    .bind(lease.status, lease.resultJson, lease.now, lease.now, lease.taskId, lease.userId, lease.resource, lease.leaseUntil, lease.now, lease.now).run();
  return (result.meta as { changes?: number } | undefined)?.changes === 1;
}
