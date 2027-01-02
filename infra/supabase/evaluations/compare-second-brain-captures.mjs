import { evaluateCapture, isCompleteSearchCase } from './evaluate-knowledge-search.mjs';

// Comparisons require complete, controlled captures. A failed query is never
// interpreted as an empty search result.
export function compareCaptures(before, after) {
  const reasons = [];
  for (const [label, capture] of [['before', before], ['after', after]]) {
    if (!capture || typeof capture !== 'object') {
      reasons.push(label + ': missing capture');
      continue;
    }
    for (const key of ['runtime_version', 'database_snapshot', 'access_scope']) {
      if (typeof capture[key] !== 'string' || !capture[key].trim()
        || /^(unknown|unconfirmed|desconhecido|não confirmado)$/i.test(capture[key].trim())) {
        reasons.push(label + ': unconfirmed ' + key);
      }
    }
    if (!Array.isArray(capture.cases) || capture.cases.some(item => !isCompleteSearchCase(item))) {
      reasons.push(label + ': failed or missing cases');
    }
  }
  for (const key of ['evaluation_id', 'mode', 'limit', 'database_snapshot', 'access_scope']) {
    if (before?.[key] !== after?.[key]) reasons.push('different ' + key);
  }
  if (reasons.length) return { status: 'not_comparable', reasons };
  let a, b;
  try {
    a = evaluateCapture(before);
    b = evaluateCapture(after);
  } catch (error) {
    return { status: 'not_comparable', reasons: [error.message] };
  }
  const previous = new Map(a.cases.map(item => [String(item.id), item]));
  const cases = b.cases.map(item => {
    const old = previous.get(String(item.id));
    const oldFound = new Set(old.expected_found);
    const newFound = new Set(item.expected_found);
    return {
      id: item.id,
      gained: [...newFound].filter(id => !oldFound.has(id)),
      lost: [...oldFound].filter(id => !newFound.has(id)),
      rank_before: old.first_expected_rank,
      rank_after: item.first_expected_rank,
    };
  });
  return {
    status: 'comparable',
    runtime_before: before.runtime_version,
    runtime_after: after.runtime_version,
    recall_before: a.metrics.strict_recall_at_limit,
    recall_after: b.metrics.strict_recall_at_limit,
    mrr_before: a.metrics.mrr_at_limit,
    mrr_after: b.metrics.mrr_at_limit,
    cases,
    limits: ['Controlled retrieval comparison only. Response quality and cross-source evidence require separate review.'],
  };
}
