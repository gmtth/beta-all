import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = path => readFileSync(path, "utf8").replace(/\r\n/g, "\n");
const original = read("infra/supabase/migrations/20261215140000_search_knowledge_v2.sql");
const candidate = read("infra/supabase/proposals/search-knowledge-v2-candidate.sql");
const rollback = read("infra/supabase/proposals/search-knowledge-v2-rollback.sql");

test("lexical proposal and rollback preserve the function contract and privileges", () => {
  const definition = original.slice(original.indexOf("CREATE FUNCTION beta.search_knowledge_v2("), original.indexOf("\nREVOKE ALL")).trim()
    .replace("CREATE FUNCTION", "CREATE OR REPLACE FUNCTION");
  assert.ok(rollback.includes(definition));
  for (const sql of [candidate, rollback]) {
    assert.match(sql, /CREATE OR REPLACE FUNCTION beta\.search_knowledge_v2\(/);
    assert.match(sql, /SECURITY DEFINER\nSET search_path = pg_catalog/);
    assert.match(sql, /REVOKE ALL ON FUNCTION beta\.search_knowledge_v2\(text, integer, text, timestamptz, timestamptz, integer, integer\) FROM PUBLIC, anon, authenticated, service_role;/);
    assert.match(sql, /GRANT EXECUTE ON FUNCTION beta\.search_knowledge_v2\(text, integer, text, timestamptz, timestamptz, integer, integer\) TO service_role;/);
    assert.doesNotMatch(sql, /^(CREATE (?:INDEX|TABLE)|ALTER TABLE|DROP |INSERT |UPDATE |DELETE )/m);
    assert.match(sql, /BEGIN;[\s\S]*COMMIT;\s*$/);
  }
  assert.match(candidate, /title_scores AS MATERIALIZED/);
});

test("ACL experiment restores the definition and full ACL in a single rollback transaction", () => {
  const sql = execFileSync(process.execPath, ["tester/benchmarks/knowledge-search-proposal-acl.mjs"], { encoding: "utf8" });
  assert.match(sql, /^\\set ON_ERROR_STOP on\nBEGIN;/);
  assert.match(sql, /ROLLBACK;\s*$/);
  assert.doesNotMatch(sql, /^COMMIT;/m);
  assert.match(sql, /Function ACL changed/);
  assert.match(sql, /Rollback did not restore function/);
});
