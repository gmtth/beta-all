const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_EVENTS = 100;
const WRITE_WINDOW_MS = 60_000;
const MAX_WRITES_PER_ROUTE_WINDOW = 5;

export type WorkerRouteClass = "mcp" | "oauth" | "admin_api" | "api" | "image" | "page" | "other";
export type WorkerErrorCategory = "http_4xx" | "http_5xx" | "worker_exception";

export type WorkerRuntimeEvent = {
  occurredAt: number;
  routeClass: WorkerRouteClass;
  routePath: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "OPTIONS" | "OTHER";
  status: number;
  durationMs: number;
  category: WorkerErrorCategory;
  exceptionName?: string | null;
  exceptionFrames?: string | null;
};

let schemaPromise: Promise<void> | undefined;

export function workerRouteClass(pathname: string): WorkerRouteClass {
  if (pathname === "/mcp" || pathname.startsWith("/mcp/")) return "mcp";
  if (pathname === "/oauth" || pathname.startsWith("/oauth/") || pathname.startsWith("/.well-known/")) return "oauth";
  if (pathname.startsWith("/api/admin/")) return "admin_api";
  if (pathname.startsWith("/api/")) return "api";
  if (pathname === "/_vinext/image") return "image";
  if (pathname.startsWith("/_next/") || pathname === "/favicon.ico") return "other";
  return pathname.startsWith("/") ? "page" : "other";
}

export function normalizedWorkerMethod(method: string): WorkerRuntimeEvent["method"] {
  return ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"].includes(method) ? method as WorkerRuntimeEvent["method"] : "OTHER";
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i;
const EMAIL_PATTERN = /^[^/\s@]+@[^/\s@]+\.[^/\s@]+$/;
const SECRET_ASSIGNMENT_PATTERN = /(?:token|secret|password|passwd|api[-_]?key|authorization|credential)(?:=|%3d|:)/i;

export function sanitizeWorkerRoutePath(pathname: string): string {
  const normalized = pathname.split(/[?#]/, 1)[0] || "/";
  const segments = normalized.split("/").map((segment) => {
    let decoded = segment;
    try { decoded = decodeURIComponent(segment); } catch { /* Keep malformed input encoded and redact below if needed. */ }
    if (!decoded) return "";
    if (/(?:https?:\/\/|www\.)/i.test(decoded) || SECRET_ASSIGNMENT_PATTERN.test(decoded)) return "[redigido]";
    if (EMAIL_PATTERN.test(decoded) || UUID_PATTERN.test(decoded) || /^(?:\d{1,3}\.){3}\d{1,3}$/.test(decoded) || /^\d{4,}$/.test(decoded) || /^eyJ[A-Za-z0-9_-]{12,}/.test(decoded) || decoded.length > 80) return ":id";
    return decoded.replace(/[^a-zA-Z0-9._~!$&'()+,;=@%-]/g, "_").slice(0, 80);
  });
  return (segments.join("/") || "/").slice(0, 256);
}

function sanitizeExceptionFrame(frame: string): string {
  return frame
    .replace(/https?:\/\/[^\s)]+/gi, "[url]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/\bBearer\s+[^\s,;]+/gi, "Bearer [redigido]")
    .replace(/\beyJ[A-Za-z0-9_-]{12,}(?:\.[A-Za-z0-9_-]+){0,2}\b/g, "[credencial]")
    .replace(/\b(?:token|secret|password|passwd|api[-_]?key|authorization|credential)(\s*[:=]\s*)[^\s,;)}]+/gi, "$1[redigido]")
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[ip]")
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, "[id]")
    .replace(/\b\d{4,}\b/g, "[id]")
    .replace(/[\r\n\t]+/g, " ")
    .slice(0, 240);
}

function sanitizeExceptionFrames(value: string): string | null {
  const frames = value.split(/\r?\n/)
    .filter((line) => /^\s*at\s+/.test(line))
    .slice(0, 4)
    .map(sanitizeExceptionFrame);
  return frames.length ? frames.join("\n").slice(0, 1000) : null;
}

export function sanitizeWorkerException(error: unknown): { exceptionName: string | null; exceptionFrames: string | null } {
  if (!(error instanceof Error)) return { exceptionName: null, exceptionFrames: null };
  const exceptionName = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(error.name) ? error.name : "Error";
  // Omit the first stack line because it contains the raw exception message.
  const stack = (error.stack ?? "").split(/\r?\n/).slice(1).join("\n");
  return { exceptionName, exceptionFrames: sanitizeExceptionFrames(stack) };
}

async function ensureWorkerRuntimeSchema(database: D1Database) {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await database.batch([
        database.prepare("CREATE TABLE IF NOT EXISTS worker_runtime_events (id INTEGER PRIMARY KEY AUTOINCREMENT, occurred_at INTEGER NOT NULL, route_class TEXT NOT NULL CHECK (route_class IN ('mcp','oauth','admin_api','api','image','page','other')), method TEXT NOT NULL CHECK (method IN ('GET','POST','PUT','PATCH','DELETE','OPTIONS','OTHER')), status INTEGER NOT NULL CHECK (status BETWEEN 400 AND 599), duration_ms INTEGER NOT NULL CHECK (duration_ms BETWEEN 0 AND 600000), category TEXT NOT NULL CHECK (category IN ('http_4xx','http_5xx','worker_exception')), route_path TEXT NOT NULL DEFAULT '/', exception_name TEXT, exception_frames TEXT)"),
        database.prepare("CREATE INDEX IF NOT EXISTS worker_runtime_events_occurred_at_idx ON worker_runtime_events(occurred_at DESC)"),
        database.prepare("CREATE TABLE IF NOT EXISTS worker_runtime_rate_windows (bucket TEXT PRIMARY KEY NOT NULL, window_start INTEGER NOT NULL, writes INTEGER NOT NULL)"),
      ]);
      const columns = await database.prepare("PRAGMA table_info(worker_runtime_events)").all<{ name: string }>();
      const existing = new Set((columns.results ?? []).map((column) => column.name));
      for (const [name, definition] of [["route_path", "TEXT NOT NULL DEFAULT '/'"], ["exception_name", "TEXT"], ["exception_frames", "TEXT"]] as const) {
        if (existing.has(name)) continue;
        try {
          await database.prepare(`ALTER TABLE worker_runtime_events ADD COLUMN ${name} ${definition}`).run();
        } catch (error) {
          // Separate Worker isolates can discover the same older schema at once.
          const refreshed = await database.prepare("PRAGMA table_info(worker_runtime_events)").all<{ name: string }>();
          if (!(refreshed.results ?? []).some((column) => column.name === name)) throw error;
        }
      }
    })().catch((error) => { schemaPromise = undefined; throw error; });
  }
  await schemaPromise;
}

/** Production entry point: bound writes using only low-cardinality, server-derived buckets. */
export async function recordRateLimitedWorkerRuntimeEvent(database: D1Database, event: WorkerRuntimeEvent): Promise<void> {
  try {
    await ensureWorkerRuntimeSchema(database);
    const now = Date.now();
    const windowStart = Math.floor(now / WRITE_WINDOW_MS) * WRITE_WINDOW_MS;
    const route = ["mcp", "oauth", "admin_api", "api", "image", "page", "other"].includes(event.routeClass) ? event.routeClass : "other";
    const category = event.category === "worker_exception" ? "exception" : event.status >= 500 ? "5xx" : "4xx";
    const bucket = `${route}:${category}`;
    const admitted = await database.prepare("INSERT INTO worker_runtime_rate_windows (bucket, window_start, writes) VALUES (?, ?, 1) ON CONFLICT(bucket) DO UPDATE SET window_start = excluded.window_start, writes = CASE WHEN worker_runtime_rate_windows.window_start < excluded.window_start THEN 1 ELSE worker_runtime_rate_windows.writes + 1 END WHERE worker_runtime_rate_windows.window_start < excluded.window_start OR (worker_runtime_rate_windows.window_start = excluded.window_start AND worker_runtime_rate_windows.writes < ?)")
      .bind(bucket, windowStart, MAX_WRITES_PER_ROUTE_WINDOW).run();
    if ((admitted.meta as { changes?: number } | undefined)?.changes === 1) await recordWorkerRuntimeEvent(database, event);
  } catch {
    // Diagnostics must never change the response on a D1 failure.
  }
}

/** Invoked by the scheduled handler even when no requests arrive. */
export async function pruneWorkerRuntimeEvents(database: D1Database, now = Date.now()): Promise<void> {
  await ensureWorkerRuntimeSchema(database);
  await database.batch([
    database.prepare("DELETE FROM worker_runtime_events WHERE occurred_at < ?").bind(now - RETENTION_MS),
    database.prepare("DELETE FROM worker_runtime_events WHERE id NOT IN (SELECT id FROM worker_runtime_events ORDER BY occurred_at DESC, id DESC LIMIT ?)").bind(MAX_EVENTS),
    database.prepare("DELETE FROM worker_runtime_rate_windows WHERE window_start < ?").bind(now - 2 * WRITE_WINDOW_MS),
  ]);
}

export async function recordWorkerRuntimeEvent(database: D1Database, event: WorkerRuntimeEvent): Promise<void> {
  try {
    await ensureWorkerRuntimeSchema(database);
    const now = Date.now();
    const occurredAt = Number.isSafeInteger(event.occurredAt) ? Math.max(now - RETENTION_MS, Math.min(now, event.occurredAt)) : now;
    const status = Math.max(400, Math.min(599, Math.trunc(event.status)));
    const durationMs = Math.max(0, Math.min(600_000, Math.trunc(event.durationMs)));
    const routeClass = ["mcp", "oauth", "admin_api", "api", "image", "page", "other"].includes(event.routeClass) ? event.routeClass : "other";
    const category = event.category === "worker_exception" ? "worker_exception" : status >= 500 ? "http_5xx" : "http_4xx";
    const routePath = sanitizeWorkerRoutePath(event.routePath);
    const exceptionName = typeof event.exceptionName === "string" ? event.exceptionName.replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 64) || null : null;
    const exceptionFrames = typeof event.exceptionFrames === "string" ? sanitizeExceptionFrames(event.exceptionFrames) : null;
    await database.batch([
      database.prepare("INSERT INTO worker_runtime_events (occurred_at, route_class, method, status, duration_ms, category, route_path, exception_name, exception_frames) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(occurredAt, routeClass, normalizedWorkerMethod(event.method), status, durationMs, category, routePath, exceptionName, exceptionFrames),
      database.prepare("DELETE FROM worker_runtime_events WHERE occurred_at < ?").bind(now - RETENTION_MS),
      database.prepare("DELETE FROM worker_runtime_events WHERE id NOT IN (SELECT id FROM worker_runtime_events ORDER BY occurred_at DESC, id DESC LIMIT ?)").bind(MAX_EVENTS),
    ]);
  } catch {
    // Runtime diagnostics must never alter the response served by the Worker.
  }
}

export async function listWorkerRuntimeEvents(database: D1Database) {
  await ensureWorkerRuntimeSchema(database);
  const now = Date.now();
  const cutoff = now - RETENTION_MS;
  await database.batch([
    database.prepare("DELETE FROM worker_runtime_events WHERE occurred_at < ?").bind(cutoff),
    database.prepare("DELETE FROM worker_runtime_events WHERE id NOT IN (SELECT id FROM worker_runtime_events ORDER BY occurred_at DESC, id DESC LIMIT ?)").bind(MAX_EVENTS),
  ]);
  const rows = await database.prepare("SELECT occurred_at AS occurredAt, route_class AS routeClass, route_path AS routePath, method, status, duration_ms AS durationMs, category, exception_name AS exceptionName, exception_frames AS exceptionFrames FROM worker_runtime_events WHERE occurred_at >= ? ORDER BY occurred_at DESC, id DESC LIMIT ?").bind(cutoff, MAX_EVENTS).all<WorkerRuntimeEvent>();
  const counts = await database.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN status >= 500 THEN 1 ELSE 0 END) AS serverErrors FROM worker_runtime_events WHERE occurred_at >= ?").bind(cutoff).first<{ total: number; serverErrors: number | null }>();
  return { retentionDays: 7, total: counts?.total ?? 0, serverErrors: counts?.serverErrors ?? 0, events: rows.results ?? [] };
}
