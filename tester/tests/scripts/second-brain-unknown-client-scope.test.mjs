import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateDiagnosticCase } from '../../../infra/supabase/evaluations/evaluate-diagnostic-evidence.mjs';

test('a client-scoped source cannot be accepted without an identified client', () => {
  const result = evaluateDiagnosticCase({
    expected: {
      sources: [{ kind: 'process', available: true, authorized: true, required: true, clientScoped: true }],
    },
    observed: { evidence: [{ source: 'process', reference: 'synthetic-exception', cited: true }] },
  });
  assert.equal(result.status, 'needs_review');
  assert.ok(result.issues.includes('missing_expected_client_scope'));
});

test('general sources remain usable without a client', () => {
  const result = evaluateDiagnosticCase({
    expected: {
      sources: [{ kind: 'official', available: true, authorized: true, required: true, clientScoped: false }],
    },
    observed: { evidence: [{ source: 'official', reference: 'synthetic-policy', cited: true }] },
  });
  assert.equal(result.status, 'criteria_met');
});
