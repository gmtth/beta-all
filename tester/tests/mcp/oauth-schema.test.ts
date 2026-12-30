import assert from "node:assert/strict";
import test from "node:test";
import { ensureOAuthSchema } from "../../../mcp/movidesk/app/oauth/schema";

class FakeD1 {
  readonly sql: string[] = [];
  batchCalls = 0;
  failSql: string | null = null;

  prepare(query: string) {
    this.sql.push(query);
    return {
      bind: () => ({ query }),
      run: async () => {
        if (query === this.failSql) throw new Error("permission denied");
        if (query.startsWith("ALTER TABLE")) throw new Error("duplicate column name: existing");
      },
    } as unknown as D1PreparedStatement;
  }

  async batch() {
    this.batchCalls += 1;
    return [];
  }
}

test("OAuth DDL runs once per D1 binding while duplicate columns remain compatible", async () => {
  const database = new FakeD1();
  await Promise.all([
    ensureOAuthSchema(database as unknown as D1Database, 900_000),
    ensureOAuthSchema(database as unknown as D1Database, 900_000),
  ]);

  assert.equal(database.batchCalls, 1);
  assert.equal(database.sql.filter((sql) => sql.startsWith("ALTER TABLE")).length, 7);
  await ensureOAuthSchema(database as unknown as D1Database, 900_000);
  assert.equal(database.batchCalls, 1);
});

test("OAuth schema bootstrap propagates real ALTER failures and can retry", async () => {
  const database = new FakeD1();
  database.failSql = "ALTER TABLE oauth_codes ADD COLUMN code_challenge TEXT";

  await assert.rejects(ensureOAuthSchema(database as unknown as D1Database, 900_000), /permission denied/);
  database.failSql = null;
  await ensureOAuthSchema(database as unknown as D1Database, 900_000);
  assert.equal(database.batchCalls, 2);
});
