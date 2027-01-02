import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateDiagnosticCase } from '../../../infra/supabase/evaluations/evaluate-diagnostic-evidence.mjs';

const source = kind => ({ kind, available: true, authorized: true, required: true });
const evidence = source => ({ source, reference: 'synthetic-' + source, cited: true });
test('checks complementary sources and explicit conflict without treating precedent as cause', () => {
  const expected = { sources: ['process', 'movidesk', 'clickup', 'official'].map(source), hasConflict: true };
  const observed = { evidence: expected.sources.map(s => evidence(s.kind)), reportedConflict: true };
  assert.equal(evaluateDiagnosticCase({ expected, observed }).status, 'criteria_met');
  observed.evidence.pop();
  observed.claimedCause = true;
  assert.deepEqual(evaluateDiagnosticCase({ expected, observed }).issues,
    ['missing_required_source:official', 'unsupported_current_cause']);
});
test('detects disclosure, missing limitations, and missing clarification or abstention', () => {
  const expected = { clientScope: 'alpha', sources: [source('process'),
    { kind: 'clickup', available: false, authorized: true, required: true }],
    needsClarification: true, mustAbstain: true };
  const observed = { evidence: [{ ...evidence('process'), clientScope: 'beta' }, evidence('clickup')] };
  const result = evaluateDiagnosticCase({ expected, observed });
  for (const issue of ['client_scope_mismatch', 'unauthorized_or_unavailable_source',
    'missing_required_source:process', 'missing_limitation:clickup', 'missing_clarification', 'missing_abstention']) {
    assert.ok(result.issues.includes(issue));
  }
});
