import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateDiagnosticCase } from '../../../infra/supabase/evaluations/evaluate-diagnostic-evidence.mjs';

const expected = {
  clientScope: 'alpha',
  sources: [
    { kind: 'process', available: true, authorized: true, required: true, clientScoped: true },
    { kind: 'official', available: true, authorized: true, required: true, clientScoped: false },
  ],
};
const evidence = clientScope => [
  { source: 'process', reference: 'synthetic-process', cited: true, clientScope },
  { source: 'official', reference: 'synthetic-document', cited: true },
];
test('requires matching scope for scoped sources while allowing global sources', () => {
  assert.equal(evaluateDiagnosticCase({ expected, observed: { evidence: evidence('alpha') } }).status, 'criteria_met');
  for (const scope of [undefined, '', 'beta']) {
    const result = evaluateDiagnosticCase({ expected, observed: { evidence: evidence(scope) } });
    assert.equal(result.status, 'needs_review');
    assert.ok(result.issues.includes('missing_required_source:process'));
    assert.ok(result.issues.includes(scope ? 'client_scope_mismatch' : 'missing_client_scope'));
    assert.ok(!result.issues.includes('missing_required_source:official'));
  }
});
