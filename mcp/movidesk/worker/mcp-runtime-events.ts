import type { ServerEvent, ServerEventBus } from "@modelcontextprotocol/server";

const EVENT_TTL_MS = 5 * 60 * 1000;
const POLL_MS = 1_000;
const MAX_TRACKED_URIS = 500;
export const WORK_PROCESS_SEARCH_URI_PREFIX = "iris://work-processes/search/";
const schemas = new WeakMap<object, Promise<void>>();

export function workProcessResourceSubscriptionsFromRpc(rpc: unknown): string[] {
  if (!rpc || typeof rpc !== "object") return [];
  const params = (rpc as { params?: unknown }).params;
  if (!params || typeof params !== "object") return [];
  const notifications = (params as { notifications?: unknown }).notifications;
  if (!notifications || typeof notifications !== "object") return [];
  const uris = (notifications as { resourceSubscriptions?: unknown }).resourceSubscriptions;
  return Array.isArray(uris)
    ? uris.filter((uri): uri is string => typeof uri === "string" && uri.startsWith(WORK_PROCESS_SEARCH_URI_PREFIX))
    : [];
}

async function privateHash(value: string, secret: string, purpose: "resource-uri" | "resource-content"): Promise<string> {
  if (!secret) throw new Error("MCP resource event key is unavailable.");
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "HKDF", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new TextEncoder().encode("iris-mcp-resource-events"), info: new TextEncoder().encode(purpose) }, material, { name: "HMAC", hash: "SHA-256", length: 256 }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function ensureMcpRuntimeSchema(db: D1Database): Promise<void> {
  let schema = schemas.get(db as object);
  if (!schema) {
    schema = db.batch([
      db.prepare("CREATE TABLE IF NOT EXISTS mcp_resource_events (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at INTEGER NOT NULL, kind TEXT NOT NULL CHECK (kind = 'resource_updated'), uri_hash TEXT NOT NULL)"),
      db.prepare("CREATE INDEX IF NOT EXISTS mcp_resource_events_created_at_idx ON mcp_resource_events(created_at)"),
      db.prepare("CREATE TABLE IF NOT EXISTS mcp_resource_fingerprints (uri_hash TEXT PRIMARY KEY NOT NULL, fingerprint TEXT NOT NULL, observed_at INTEGER NOT NULL)"),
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
  private readonly knownUris = new Map<string, { uri: string; expiresAt: number }>();

  constructor(private readonly db: D1Database, private readonly secret: string) {}

  publish(event: ServerEvent): void {
    void this.publishDurably(event).catch(() => undefined);
  }

  async publishDurably(event: ServerEvent): Promise<void> {
    const kind = event.kind;
    if (kind !== "resource_updated" || typeof event.uri !== "string") return;
    const uriHash = await privateHash(event.uri, this.secret, "resource-uri");
    this.rememberUris([event.uri], uriHash);
    const now = Date.now();
    await ensureMcpRuntimeSchema(this.db);
    await this.db.prepare("DELETE FROM mcp_resource_events WHERE created_at < ?").bind(now - EVENT_TTL_MS).run();
    await this.db.prepare("INSERT INTO mcp_resource_events (created_at, kind, uri_hash) VALUES (?, ?, ?)").bind(now, kind, uriHash).run();
  }

  /** Keep subscribed URIs only in isolate memory so D1 needs only their hashes. */
  async rememberSubscribedUris(uris: string[]): Promise<void> {
    const hashes = await Promise.all(uris.map((uri) => privateHash(uri, this.secret, "resource-uri")));
    uris.forEach((uri, index) => this.rememberUris([uri], hashes[index]));
  }

  private rememberUris(uris: string[], knownHash?: string): void {
    const expiresAt = Date.now() + EVENT_TTL_MS;
    for (const uri of uris) {
      const hash = knownHash ?? "";
      if (hash) this.knownUris.set(hash, { uri, expiresAt });
    }
    for (const [hash, value] of this.knownUris) {
      if (value.expiresAt < Date.now()) this.knownUris.delete(hash);
    }
    while (this.knownUris.size > MAX_TRACKED_URIS) {
      const oldest = this.knownUris.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      this.knownUris.delete(oldest);
    }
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
      for (const [hash, known] of this.knownUris) this.knownUris.set(hash, { ...known, expiresAt: now + EVENT_TTL_MS });
      await ensureMcpRuntimeSchema(this.db);
      const result = await this.db.prepare("SELECT id, kind, uri_hash FROM mcp_resource_events WHERE id > ? AND created_at >= ? ORDER BY id LIMIT 100")
        .bind(this.cursor, now - EVENT_TTL_MS).all<{ id: number; kind: "resource_updated"; uri_hash: string }>();
      for (const row of result.results ?? []) {
        this.cursor = Math.max(this.cursor, row.id);
        const known = this.knownUris.get(row.uri_hash);
        if (!known || known.expiresAt < now) continue;
        const event: ServerEvent = { kind: row.kind, uri: known.uri };
        for (const listener of [...this.listeners]) {
          try { listener(event); } catch { /* One stream cannot block other subscribers. */ }
        }
      }
    })().finally(() => { this.polling = undefined; });
    await this.polling;
  }
}

/** Persist only hashed resource fingerprints; never retain resource URIs or bodies. */
export class D1ResourceChangeTracker {
  constructor(private readonly db: D1Database, private readonly secret: string) {}

  async observe(uri: string, content: unknown, publish: (event: ServerEvent) => void | Promise<void>): Promise<boolean> {
    await ensureMcpRuntimeSchema(this.db);
    const uriHash = await privateHash(uri, this.secret, "resource-uri");
    const serialized = JSON.stringify(content);
    const digest = await privateHash(serialized, this.secret, "resource-content");
    const fingerprint = digest;
    const now = Date.now();
    const prior = await this.db.prepare("SELECT fingerprint FROM mcp_resource_fingerprints WHERE uri_hash = ?").bind(uriHash).first<{ fingerprint: string }>();
    await this.db.prepare("INSERT INTO mcp_resource_fingerprints (uri_hash, fingerprint, observed_at) VALUES (?, ?, ?) ON CONFLICT(uri_hash) DO UPDATE SET fingerprint = excluded.fingerprint, observed_at = excluded.observed_at")
      .bind(uriHash, fingerprint, now).run();
    await this.db.prepare("DELETE FROM mcp_resource_fingerprints WHERE uri_hash IN (SELECT uri_hash FROM mcp_resource_fingerprints ORDER BY observed_at DESC, uri_hash DESC LIMIT -1 OFFSET 500)").run();
    if (!prior || prior.fingerprint === fingerprint) return false;
    await publish({ kind: "resource_updated", uri });
    return true;
  }
}
