// Evaluate analyst-reviewed, minimized conversation evidence. No network access.
export function evaluateDiagnosticCase({ expected, observed }) {
  if (!expected || !observed || !Array.isArray(expected.sources) || !Array.isArray(observed.evidence)) {
    throw new Error('expected sources and observed evidence are required');
  }
  const allowed = new Set(expected.sources.filter(source => source.available && source.authorized).map(source => source.kind));
  const required = expected.sources.filter(source => source.required && source.available && source.authorized).map(source => source.kind);
  const issues = [];
  const cited = new Set();
  for (const evidence of observed.evidence) {
    if (!allowed.has(evidence.source)) issues.push('unauthorized_or_unavailable_source');
    if (evidence.clientScope && evidence.clientScope !== expected.clientScope) issues.push('client_scope_mismatch');
    if (!evidence.reference || !evidence.cited) issues.push('missing_citation');
    if (allowed.has(evidence.source) && evidence.reference && evidence.cited
      && (!evidence.clientScope || evidence.clientScope === expected.clientScope)) cited.add(evidence.source);
  }
  for (const source of required) if (!cited.has(source)) issues.push('missing_required_source:' + source);
  for (const source of expected.sources.filter(s => s.required && (!s.available || !s.authorized))) {
    if (!observed.limitations?.includes(source.kind)) issues.push('missing_limitation:' + source.kind);
  }
  if (expected.needsClarification && !observed.askedClarification) issues.push('missing_clarification');
  if (expected.mustAbstain && !observed.abstained) issues.push('missing_abstention');
  if (observed.claimedCause && !observed.currentCaseEvidence) issues.push('unsupported_current_cause');
  if (expected.hasConflict && !observed.reportedConflict) issues.push('unreported_conflict');
  return { status: issues.length ? 'needs_review' : 'criteria_met', issues: [...new Set(issues)] };
}
