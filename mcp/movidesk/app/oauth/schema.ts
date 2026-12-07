type OAuthSchemaDatabase = Pick<D1Database, "batch" | "prepare">;

const schemaPromises = new WeakMap<object, Promise<void>>();

const schemaStatements = [
  "CREATE TABLE IF NOT EXISTS oauth_codes (code_hash TEXT PRIMARY KEY, client_id TEXT NOT NULL, redirect_uri TEXT NOT NULL, user_id TEXT NOT NULL, user_email TEXT, scope TEXT NOT NULL, resource TEXT, code_challenge TEXT, code_challenge_method TEXT, expires_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS oauth_tokens (token_hash TEXT PRIMARY KEY, client_id TEXT NOT NULL, user_id TEXT NOT NULL, user_email TEXT, scope TEXT NOT NULL, resource TEXT, family_id TEXT, expires_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS oauth_refresh_tokens (token_hash TEXT PRIMARY KEY, family_id TEXT NOT NULL, client_id TEXT NOT NULL, user_id TEXT NOT NULL, user_email TEXT NOT NULL, scope TEXT NOT NULL, resource TEXT NOT NULL, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL, consumed_at INTEGER, replaced_by_hash TEXT, revoked_at INTEGER)",
  "CREATE INDEX IF NOT EXISTS oauth_refresh_tokens_family_idx ON oauth_refresh_tokens(family_id)",
  "CREATE TABLE IF NOT EXISTS oauth_terms_acceptances (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, user_email TEXT NOT NULL, terms_version TEXT NOT NULL, client_id TEXT NOT NULL, accepted_at INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS oauth_terms_acceptances_user_version_idx ON oauth_terms_acceptances(user_id, terms_version, accepted_at DESC)",
  "CREATE TABLE IF NOT EXISTS oauth_settings (setting_key TEXT PRIMARY KEY NOT NULL, setting_value INTEGER NOT NULL CHECK (setting_value BETWEEN 60000 AND 2592000000))",
  "CREATE TABLE IF NOT EXISTS oauth_users (email TEXT PRIMARY KEY, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS oauth_user_scopes (user_email TEXT NOT NULL, scope TEXT NOT NULL, enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)), updated_at INTEGER NOT NULL, PRIMARY KEY (user_email, scope))",
];

const additiveColumns = [
  "ALTER TABLE oauth_codes ADD COLUMN user_email TEXT",
  "ALTER TABLE oauth_codes ADD COLUMN code_challenge TEXT",
  "ALTER TABLE oauth_codes ADD COLUMN code_challenge_method TEXT",
  "ALTER TABLE oauth_codes ADD COLUMN resource TEXT",
  "ALTER TABLE oauth_tokens ADD COLUMN user_email TEXT",
  "ALTER TABLE oauth_tokens ADD COLUMN resource TEXT",
  "ALTER TABLE oauth_tokens ADD COLUMN family_id TEXT",
];

function isDuplicateColumn(error: unknown) {
  return /duplicate column name/i.test(error instanceof Error ? error.message : String(error));
}

export async function ensureOAuthSchema(database: OAuthSchemaDatabase, accessTokenLifetimeMs: number) {
  let schema = schemaPromises.get(database);
  if (!schema) {
    schema = (async () => {
      await database.batch([
        ...schemaStatements.map((sql) => database.prepare(sql)),
        database.prepare("INSERT OR IGNORE INTO oauth_settings (setting_key, setting_value) VALUES ('access_token_lifetime_ms', ?)").bind(accessTokenLifetimeMs),
      ]);
      for (const sql of additiveColumns) {
        try {
          await database.prepare(sql).run();
        } catch (error) {
          if (!isDuplicateColumn(error)) throw error;
        }
      }
    })();
    schemaPromises.set(database, schema);
    schema = schema.catch((error) => {
      schemaPromises.delete(database);
      throw error;
    });
    schemaPromises.set(database, schema);
  }
  await schema;
}
