import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCapture } from '../../../infra/supabase/evaluations/evaluate-knowledge-search.mjs';

function captureFixture() {
  return {
    evaluation_id: 'knowledge-search-v1-2026-10-24',
    captured_at: '2026-12-14T12:00:00-03:00',
    runtime_version: 'fixture-runtime',
    mode: 'lexical',
    limit: 5,
    database_snapshot: 'synthetic fixture; no Supabase connection',
    cases: Array.from({ length: 11 }, (_, index) => {
      const id = index + 1;
      const expected = {
        1: ['20260803000000007', '20260806000000070'],
        2: ['20260803000000013', '20260803000000007', '20260803000000015'],
        3: ['20260918000000203'],
        4: ['20261001000000013', '20260819000000195'],
        5: ['20250604000000028'],
        6: ['20260819000000195'],
        7: ['20261001000000013'],
        8: ['20260911000000140'],
        9: ['20260820000000222'],
        10: ['20260702000000016', '20260818000000185', '20260817000000161'],
        11: [],
      }[id];
      const returned = id === 11
        ? [{ protocol: 'candidate-11', adjudication: 'partial' }]
        : [
            ...(id === 1 ? [{ protocol: 'noise-1', adjudication: 'irrelevant' }] : []),
            ...expected.map((protocol) => ({ protocol, adjudication: 'direct' })),
            ...(id === 1 ? [{ protocol: 'maybe-1', adjudication: 'unreviewed' }] : []),
          ];
      return { id, status: 'success', returned, latency_ms: id * 100 };
    }),
  };
}

test('calculates strict recall by expected question-protocol pairs, MRR, and transparent labels', () => {
  const result = evaluateCapture(captureFixture());
  assert.equal(result.metrics.expected_targets_by_question, 16);
  assert.equal(result.metrics.retrieved_targets_by_question, 16);
  assert.equal(result.metrics.strict_recall_at_limit, 1);
  assert.equal(result.metrics.mrr_at_limit, (0.5 + 9) / 10);
  assert.equal(result.metrics.positive_cases_with_hit, 10);
  assert.equal(result.metrics.negative_control_returned_count, 1);
  assert.equal(result.metrics.irrelevant_adjudicated_count, 1);
  assert.equal(result.metrics.unreviewed_candidate_count, 1);
  assert.deepEqual(result.cases[0].expected_missing, []);
  assert.equal(result.metrics.latency_ms.median, 600);
  assert.equal(result.metrics.latency_ms.p95_nearest_rank, 1100);
  assert.match(result.interpretation_limits[0], /abstained/);
});

test('rejects incomplete captures and duplicate case ids', () => {
  const missingMetadata = captureFixture();
  delete missingMetadata.runtime_version;
  assert.throws(() => evaluateCapture(missingMetadata), /runtime_version is required/);

  const duplicateCase = captureFixture();
  duplicateCase.cases[10].id = 10;
  assert.throws(() => evaluateCapture(duplicateCase), /duplicate case id 10/);
});

test('rejects an unknown benchmark id and result count above the limit', () => {
  const unknownBenchmark = captureFixture();
  unknownBenchmark.evaluation_id = 'knowledge-search-v1';
  assert.throws(() => evaluateCapture(unknownBenchmark), /unknown evaluation_id/);

  const overLimit = captureFixture();
  overLimit.cases[0].returned.push({ protocol: 'too-many', adjudication: 'unreviewed' });
  overLimit.cases[0].returned.push({ protocol: 'too-many-2', adjudication: 'unreviewed' });
  assert.throws(() => evaluateCapture(overLimit), /more results than limit/);
});

test('evaluates approved query variants separately from the original 11-question benchmark', () => {
  const ids = ['1a', '1b', '7a', '7b'];
  const returnedById = {
    '1a': [],
    '1b': ['noise-1b-a', '20260806000000070', 'noise-1b-b', '20260803000000007'],
    '7a': [],
    '7b': ['noise-7b-a', 'noise-7b-b', 'noise-7b-c', '20261001000000013'],
  };
  const capture = {
    evaluation_id: 'knowledge-search-v1-query-variants-2026-12-14',
    captured_at: '2026-12-14T12:00:00-03:00',
    runtime_version: 'fixture-runtime',
    mode: 'lexical',
    limit: 5,
    database_snapshot: 'synthetic fixture; no Supabase connection',
    cases: ids.map((id, index) => {
      const expected = new Set(id.startsWith('1')
        ? ['20260803000000007', '20260806000000070']
        : ['20261001000000013']);
      return {
        id,
        status: 'success',
        returned: returnedById[id].map((protocol) => ({
          protocol,
          adjudication: expected.has(protocol) ? 'direct' : 'unreviewed',
        })),
        latency_ms: (index + 1) * 100,
      };
    }),
  };
  const result = evaluateCapture(capture);
  assert.equal(result.metrics.expected_targets_by_question, 6);
  assert.equal(result.metrics.retrieved_targets_by_question, 3);
  assert.equal(result.metrics.strict_recall_at_limit, 0.5);
  assert.equal(result.metrics.mrr_at_limit, 0.1875);
  assert.equal(result.metrics.positive_case_count, 4);
  assert.equal(result.metrics.negative_control_returned_count, 0);
  assert.equal(result.cases.length, 4);
});
