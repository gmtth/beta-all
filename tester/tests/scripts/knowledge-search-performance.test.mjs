import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const script = "tester/benchmarks/knowledge-search-performance.mjs";
const generate = (...args) => execFileSync(process.execPath, [script, ...args], { encoding: "utf8", maxBuffer: 2_000_000 });

test("benchmark emits the migrated search in temporary tables and rolls back", () => {
  const sql = generate();
  const migration = readFileSync("infra/supabase/migrations/20261215140000_search_knowledge_v2.sql", "utf8").replace(/\r\n/g, "\n");
  const start = migration.indexOf("CREATE FUNCTION beta.search_knowledge_v2(");
  const end = migration.indexOf("\nREVOKE ALL", start);
  assert.ok(start >= 0 && end > start);
  assert.ok(sql.includes(migration.slice(start, end).replaceAll("beta.", "pg_temp.").trim()));
  assert.match(sql, /^\\set ON_ERROR_STOP on\nBEGIN;/);
  assert.match(sql, /ROLLBACK;\s*$/);
  assert.doesNotMatch(sql, /\bbeta\./);
  assert.match(sql, /EXPLAIN \(ANALYZE, BUFFERS, FORMAT JSON\)/);
});

test("comparison uses the fixed proposal and rejects arbitrary SQL paths", () => {
  const sql = generate("--compare");
  assert.match(sql, /CREATE FUNCTION pg_temp\.search_knowledge_candidate\(/);
  assert.match(sql, /Ordered result mismatch/);
  assert.match(sql, /type-date/);
  assert.notEqual(spawnSync(process.execPath, [script, "--candidate", "other.sql"]).status, 0);
});
