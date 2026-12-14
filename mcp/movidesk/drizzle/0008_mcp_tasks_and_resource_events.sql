CREATE TABLE IF NOT EXISTS mcp_tasks (
  task_id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL,
  resource TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('working', 'completed', 'cancelled', 'failed')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  lease_until INTEGER NOT NULL,
  request_json TEXT,
  result_json TEXT
);
CREATE INDEX IF NOT EXISTS mcp_tasks_owner_expiry_idx ON mcp_tasks(user_id, resource, expires_at);

CREATE TABLE IF NOT EXISTS mcp_resource_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind = 'resource_updated'),
  uri_hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS mcp_resource_events_created_at_idx ON mcp_resource_events(created_at);

CREATE TABLE IF NOT EXISTS mcp_resource_fingerprints (
  uri_hash TEXT PRIMARY KEY NOT NULL,
  fingerprint TEXT NOT NULL,
  observed_at INTEGER NOT NULL
);
