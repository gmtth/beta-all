// Short-lived, single-use confirmation identifiers. No ticket or user data is stored.
const schemas = new WeakMap<object, Promise<void>>();
const RETENTION_MS = 600_000;

export async function claimTicketEditApproval(db: D1Database, approvalId: string, now = Date.now()): Promise<boolean> {
  let schema = schemas.get(db as object);
  if (!schema) {
    schema = db.prepare("CREATE TABLE IF NOT EXISTS mcp_ticket_edit_claims (approval_id TEXT PRIMARY KEY NOT NULL, expires_at INTEGER NOT NULL)")
      .run().then(() => undefined).catch((error) => { schemas.delete(db as object); throw error; });
    schemas.set(db as object, schema);
  }
  await schema;
  const [, inserted] = await db.batch([
    db.prepare("DELETE FROM mcp_ticket_edit_claims WHERE expires_at <= ?").bind(now),
    db.prepare("INSERT OR IGNORE INTO mcp_ticket_edit_claims (approval_id, expires_at) VALUES (?, ?)").bind(approvalId, now + RETENTION_MS),
  ]);
  return (inserted.meta as { changes?: number } | undefined)?.changes === 1;
}
