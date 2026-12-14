const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_EVENTS = 100;

export type WorkerRouteClass = "mcp" | "oauth" | "admin_api" | "api" | "image" | "page" | "other";
export type WorkerErrorCategory = "http_4xx" | "http_5xx" | "worker_exception";

export type WorkerRuntimeEvent = {
  occurredAt: number;
  routeClass: WorkerRouteClass;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "OPTIONS" | "OTHER";
  status: number;
  durationMs: number;
  category: WorkerErrorCategory;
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

async function ensureWorkerRuntimeSchema(database: D1Database) {
  if (!schemaPromise) {
    schemaPromise = database.batch([
      database.prepare("CREATE TABLE IF NOT EXISTS worker_runtime_events (id INTEGER PRIMARY KEY AUTOINCREMENT, occurred_at INTEGER NOT NULL, route_class TEXT NOT NULL CHECK (route_class IN ('mcp','oauth','admin_api','api','image','page','other')), method TEXT NOT NULL CHECK (method IN ('GET','POST','PUT','PATCH','DELETE','OPTIONS','OTHER')), status INTEGER NOT NULL CHECK (status BETWEEN 400 AND 599), duration_ms INTEGER NOT NULL CHECK (duration_ms BETWEEN 0 AND 600000), category TEXT NOT NULL CHECK (category IN ('http_4xx','http_5xx','worker_exception')))"),
      database.prepare("CREATE INDEX IF NOT EXISTS worker_runtime_events_occurred_at_idx ON worker_runtime_events(occurred_at DESC)"),
    ]).then(() => undefined).catch((error) => { schemaPromise = undefined; throw error; });
  }
  await schemaPromise;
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
    await database.batch([
      database.prepare("INSERT INTO worker_runtime_events (occurred_at, route_class, method, status, duration_ms, category) VALUES (?, ?, ?, ?, ?, ?)").bind(occurredAt, routeClass, normalizedWorkerMethod(event.method), status, durationMs, category),
      database.prepare("DELETE FROM worker_runtime_events WHERE occurred_at < ?").bind(now - RETENTION_MS),
    ]);
  } catch {
    // Runtime diagnostics must never alter the response served by the Worker.
  }
}

export async function listWorkerRuntimeEvents(database: D1Database) {
  await ensureWorkerRuntimeSchema(database);
  const now = Date.now();
  const cutoff = now - RETENTION_MS;
  await database.prepare("DELETE FROM worker_runtime_events WHERE occurred_at < ?").bind(cutoff).run();
  const rows = await database.prepare("SELECT occurred_at AS occurredAt, route_class AS routeClass, method, status, duration_ms AS durationMs, category FROM worker_runtime_events WHERE occurred_at >= ? ORDER BY occurred_at DESC, id DESC LIMIT ?").bind(cutoff, MAX_EVENTS).all<WorkerRuntimeEvent>();
  const counts = await database.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN status >= 500 THEN 1 ELSE 0 END) AS serverErrors FROM worker_runtime_events WHERE occurred_at >= ?").bind(cutoff).first<{ total: number; serverErrors: number | null }>();
  return { retentionDays: 7, total: counts?.total ?? 0, serverErrors: counts?.serverErrors ?? 0, events: rows.results ?? [] };
}
