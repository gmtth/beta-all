import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareCaptures } from '../../../infra/supabase/evaluations/compare-second-brain-captures.mjs';

const manifest = JSON.parse(readFileSync(new URL('../../../infra/supabase/evaluations/knowledge-search-v1-2026-10-24.json', import.meta.url)));
function fixture() {
  return {
    evaluation_id: manifest.evaluation_id, captured_at: '2027-01-02T12:00:00Z',
    runtime_version: 'fixture-v1', database_snapshot: 'isolated-fixture-1',
    access_scope: 'synthetic-analyst-a', mode: 'lexical', limit: 5,
    cases: manifest.cases.map(c => ({
      id: c.id, status: 'success', latency_ms: 100,
      returned: c.expected_protocols.map(protocol => ({ protocol, adjudication: 'direct' })),
    })),
  };
}
test('compares per-case gains and losses on the same scope and snapshot', () => {
  const before = fixture(), after = fixture();
  after.runtime_version = 'fixture-v2';
  after.cases[0].returned.pop();
  const result = compareCaptures(before, after);
  assert.equal(result.status, 'comparable');
  assert.equal(result.cases[0].lost.length, 1);
  assert.equal(result.recall_before, 1);
  assert.ok(result.recall_after < 1);
});
test('rejects failed queries, unknown snapshots and changed access', () => {
  for (const change of [
    c => { c.cases[0] = { id: 1, error: 'HTTP 500' }; },
    c => { c.database_snapshot = 'unknown'; },
    c => { c.access_scope = 'different-analyst'; },
    c => { c.cases.pop(); },
    c => { c.runtime_version = ''; },
  ]) {
    const after = fixture(); change(after);
    const result = compareCaptures(fixture(), after);
    assert.equal(result.status, 'not_comparable');
    assert.equal(result.recall_after, undefined);
  }
});
