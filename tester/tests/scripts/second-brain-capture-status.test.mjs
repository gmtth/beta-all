import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateCapture } from '../../../infra/supabase/evaluations/evaluate-knowledge-search.mjs';
import { compareCaptures } from '../../../infra/supabase/evaluations/compare-second-brain-captures.mjs';

const manifest = JSON.parse(readFileSync(new URL('../../../infra/supabase/evaluations/knowledge-search-v1-2026-10-24.json', import.meta.url)));

function fixture() {
  return {
    evaluation_id: manifest.evaluation_id,
    captured_at: '2027-01-02T12:00:00Z',
    runtime_version: 'fixture-v1',
    database_snapshot: 'synthetic-snapshot-v1',
    access_scope: 'synthetic-reader',
    mode: 'lexical',
    limit: 5,
    cases: manifest.cases.map(c => ({
      id: c.id,
      status: 'success',
      latency_ms: 100,
      returned: c.expected_protocols.map(protocol => ({ protocol, adjudication: 'direct' })),
    })),
  };
}

test('failed, unknown and missing statuses cannot become empty successful searches', () => {
  for (const change of [
    c => { delete c.status; },
    c => { c.status = 'unknown'; },
    c => { c.status = 'failed'; },
    c => { c.status = 'success'; c.complete = false; },
    c => { c.status = 'success'; c.complete = null; },
    c => { c.status = 'success'; c.incomplete = true; },
    c => { c.status = 'success'; c.error = 'HTTP 500'; },
  ]) {
    const capture = fixture();
    capture.cases[0].returned = [];
    change(capture.cases[0]);
    assert.throws(() => evaluateCapture(capture), /successful, complete capture/);
    const comparison = compareCaptures(fixture(), capture);
    assert.equal(comparison.status, 'not_comparable');
    assert.equal(comparison.recall_after, undefined);
  }
});

test('successful empty positive and negative searches remain valid', () => {
  const capture = fixture();
  capture.cases[0].returned = [];
  capture.cases[10].returned = [];
  capture.cases[0].complete = true;
  const result = evaluateCapture(capture);
  assert.equal(result.cases[0].returned_count, 0);
  assert.equal(result.cases[0].expected_missing.length, 2);
  assert.equal(result.cases[10].negative_control, true);
  assert.equal(result.metrics.negative_control_returned_count, 0);
  assert.equal(compareCaptures(fixture(), capture).status, 'comparable');
});
