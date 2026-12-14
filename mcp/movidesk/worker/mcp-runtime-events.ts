import type { ServerEvent, ServerEventBus } from "@modelcontextprotocol/server";

const EVENT_TTL_MS = 5 * 60 * 1000;
const POLL_MS = 1_000;
const schemas = new WeakMap<object, Promise<void>>();

/** Search resource URIs embed the analyst's query in the URI path. Do not persist it. */
function isPersistableResourceUri(uri: string): boolean {
  return !/^iris:\/\/work-processes\/search\//i.test(uri);
}

export function ensureMcpRuntimeSchema(db: D1Database): Promise<void> {
  let schema = schemas.get(db as object);
  if (!schema) {
    schema = db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS mcp_resource_events (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at INTEGER NOT NULL, kind TEXT NOT NULL CHECK (kind = 'resource_updated'), uri TEXT NOT NULL)"),
      db.prepare("CREATE INDEX IF NOT EXISTS mcp_resource_events_created_at_idx ON mcp_resource_events(created_at)"),
      db.prepare("CREATE TABLE IF NOT EXISTS mcp_resource_fingerprints (uri TEXT PRIMARY KEY NOT NULL, fingerprint TEXT NOT NULL, observed_at INTEGER NOT NULL)"),
      db.prepare("CREATE TABLE IF NOT EXISTS mcp_tasks (task_id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL, resource TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('working', 'completed', 'cancelled', 'failed')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, lease_until INTEGER NOT NULL, request_json TEXT, result_json TEXT)"),
      db.prepare("CREATE INDEX IF NOT EXISTS mcp_tasks_owner_expiry_idx ON mcp_tasks(user_id, resource, expires_at)"),
    ]).then(() => undefined);
    schemas.set(db as object, schema);
    schema = schema.catch((error) => { schemas.delete(db as object); throw error; });
    schemas.set(db as object, schema);
  }
  return schema;
}

/** D1-backed bus so active subscriptions can receive events across Worker isolates. */
export class D1ServerEventBus implements ServerEventBus {
  private readonly listeners = new Set<(event: ServerEvent) => void>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private cursor = 0;
  private polling: Promise<void> | undefined;

  constructor(private readonly db: D1Database) {}

  publish(event: ServerEvent): void {
    void this.publishDurably(event).catch(() => undefined);
  }

  async publishDurably(event: ServerEvent): Promise<void> {
    const kind = event.kind;
    if (kind !== "resource_updated" || typeof event.uri !== "string") return;
    if (!isPersistableResourceUri(event.uri)) return;
    const now = Date.now();
    await ensureMcpRuntimeSchema(this.db);
    await this.db.prepare("DELETE FROM mcp_resource_events WHERE created_at < ?").bind(now - EVENT_TTL_MS).run();
    await this.db.prepare("INSERT INTO mcp_resource_events (created_at, kind, uri) VALUES (?, ?, ?)").bind(now, kind, event.uri).run();
  }

  subscribe(listener: (event: ServerEvent) => void): () => void {
    this.listeners.add(listener);
    if (!this.timer) {
      void ensureMcpRuntimeSchema(this.db).then(() => this.db.prepare("SELECT COALESCE(MAX(id), 0) AS id FROM mcp_resource_events").first<{ id: number }>())
        .then((row) => { this.cursor = Math.max(this.cursor, row?.id ?? 0); })
        .catch(() => undefined);
      void ensureMcpRuntimeSchema(this.db).then(() => this.db.prepare("DELETE FROM mcp_resource_events WHERE created_at < ?").bind(Date.now() - EVENT_TTL_MS).run()).catch(() => undefined);
      this.timer = setInterval(() => { void this.poll().catch(() => undefined); }, POLL_MS);
    }
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.listeners.delete(listener);
      if (this.listeners.size === 0 && this.timer) {
        clearInterval(this.timer);
        this.timer = undefined;
      }
    };
  }

  private async poll(): Promise<void> {
    if (this.polling || this.listeners.size === 0) return;
    this.polling = (async () => {
      const now = Date.now();
      await ensureMcpRuntimeSchema(this.db);
      const result = await this.db.prepare("SELECT id, kind, uri FROM mcp_resource_events WHERE id > ? AND created_at >= ? ORDER BY id LIMIT 100")
        .bind(this.cursor, now - EVENT_TTL_MS).all<{ id: number; kind: "resource_updated"; uri: string }>();
      for (const row of result.results ?? []) {
        this.cursor = Math.max(this.cursor, row.id);
        const event: ServerEvent = { kind: row.kind, uri: row.uri };
        for (const listener of [...this.listeners]) {
          try { listener(event); } catch { /* One stream cannot block other subscribers. */ }
        }
      }
    })().finally(() => { this.polling = undefined; });
    await this.polling;
  }
}

/** Persist only resource fingerprints and public URIs; never retain resource bodies. */
export class D1ResourceChangeTracker {
  constructor(private readonly db: D1Database) {}

  async observe(uri: string, content: unknown, publish: (event: ServerEvent) => void | Promise<void>): Promise<boolean> {
    if (!isPersistableResourceUri(uri)) return false;
    await ensureMcpRuntimeSchema(this.db);
    const serialized = JSON.stringify(content);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(serialized));
    const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    const now = Date.now();
    await this.db.prepare("DELETE FROM mcp_resource_fingerprints WHERE observed_at < ?").bind(now - EVENT_TTL_MS).run();
    await this.db.prepare("DELETE FROM mcp_resource_fingerprints WHERE uri IN (SELECT uri FROM mcp_resource_fingerprints ORDER BY observed_at DESC LIMIT -1 OFFSET 500)").run();
    const prior = await this.db.prepare("SELECT fingerprint FROM mcp_resource_fingerprints WHERE uri = ?").bind(uri).first<{ fingerprint: string }>();
    await this.db.prepare("INSERT INTO mcp_resource_fingerprints (uri, fingerprint, observed_at) VALUES (?, ?, ?) ON CONFLICT(uri) DO UPDATE SET fingerprint = excluded.fingerprint, observed_at = excluded.observed_at")
      .bind(uri, fingerprint, now).run();
    if (!prior || prior.fingerprint === fingerprint) return false;
    await publish({ kind: "resource_updated", uri });
    return true;
  }
}
