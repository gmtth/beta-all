CREATE TABLE IF NOT EXISTS worker_runtime_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  occurred_at INTEGER NOT NULL,
  route_class TEXT NOT NULL CHECK (route_class IN ('mcp', 'oauth', 'admin_api', 'api', 'image', 'page', 'other')),
  method TEXT NOT NULL CHECK (method IN ('GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'OTHER')),
  status INTEGER NOT NULL CHECK (status BETWEEN 400 AND 599),
  duration_ms INTEGER NOT NULL CHECK (duration_ms BETWEEN 0 AND 600000),
  category TEXT NOT NULL CHECK (category IN ('http_4xx', 'http_5xx', 'worker_exception'))
);
CREATE INDEX IF NOT EXISTS worker_runtime_events_occurred_at_idx ON worker_runtime_events(occurred_at DESC);
