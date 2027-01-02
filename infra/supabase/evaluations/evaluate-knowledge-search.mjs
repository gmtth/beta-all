import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const benchmarks = new Map([
  ['knowledge-search-v1-2026-10-24', require('./knowledge-search-v1-2026-10-24.json')],
  ['knowledge-search-v1-query-variants-2026-12-14', require('./knowledge-search-v1-query-variants-2026-12-14.json')],
]);

const labels = new Set(['direct', 'partial', 'irrelevant', 'unreviewed']);

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

// Capture status describes completion of the requested result window, not
// whether the upstream search has more pages.
export function isCompleteSearchCase(item) {
  return Boolean(item && typeof item === 'object' && item.status === 'success'
    && (item.error === undefined || item.error === null)
    && (item.complete === undefined || item.complete === true)
    && (item.incomplete === undefined || item.incomplete === false)
    && Array.isArray(item.returned));
}

export function evaluateCapture(capture) {
  requireValue(capture && typeof capture === 'object', 'capture must be an object');
  for (const key of ['evaluation_id', 'captured_at', 'runtime_version', 'mode', 'database_snapshot']) {
    requireValue(typeof capture[key] === 'string' && capture[key].trim(), `${key} is required`);
  }
  const benchmark = benchmarks.get(capture.evaluation_id);
  requireValue(benchmark, `unknown evaluation_id ${capture.evaluation_id}`);
  requireValue(Number.isInteger(capture.limit) && capture.limit > 0 && capture.limit <= 5,
    'limit must be an integer from 1 to 5');
  requireValue(capture.database_snapshot.trim().length <= 500, 'database_snapshot must be at most 500 characters');
  requireValue(Array.isArray(capture.cases) && capture.cases.length === benchmark.cases.length,
    'cases must contain every question in the selected benchmark');

  const seen = new Set();
  const benchmarkCases = new Map(benchmark.cases.map((item) => [String(item.id), item]));
  requireValue(benchmarkCases.size === benchmark.cases.length, 'benchmark case ids must be unique');
  let expectedTargetCount = 0;
  let retrievedTargetCount = 0;
  let positiveCaseCount = 0;
  const reciprocalRanks = [];
  const latencies = [];
  let irrelevantCount = 0;
  let reviewedCount = 0;
  let totalCount = 0;

  const perCase = capture.cases.map((item) => {
    requireValue(isCompleteSearchCase(item), 'case requires a successful, complete capture');
    requireValue((typeof item.id === 'string' || Number.isInteger(item.id)) && benchmarkCases.has(String(item.id)),
      `unknown case id ${item.id}`);
    const caseId = String(item.id);
    requireValue(!seen.has(caseId), `duplicate case id ${caseId}`);
    seen.add(caseId);
    requireValue(Array.isArray(item.returned), `case ${item.id}: returned is required`);
    requireValue(item.returned.length <= capture.limit, `case ${item.id}: more results than limit`);
    requireValue(Number.isFinite(item.latency_ms) && item.latency_ms >= 0, `case ${item.id}: latency_ms must be non-negative`);
    const benchmarkCase = benchmarkCases.get(caseId);
    const expected = new Set(benchmarkCase.expected_protocols);
    requireValue(benchmarkCase.negative_control ? expected.size === 0 : expected.size > 0,
      `benchmark case ${caseId} must match its positive/negative target definition`);
    const returned = new Set();
    let firstExpectedRank = 0;
    for (const result of item.returned) {
      requireValue(result && typeof result.protocol === 'string' && result.protocol.length > 0,
        `case ${item.id}: result protocol is required`);
      requireValue(!returned.has(result.protocol), `case ${item.id}: duplicate result protocol ${result.protocol}`);
      returned.add(result.protocol);
      requireValue(labels.has(result.adjudication), `case ${item.id}: invalid adjudication label`);
      totalCount += 1;
      if (result.adjudication !== 'unreviewed') reviewedCount += 1;
      if (result.adjudication === 'irrelevant') irrelevantCount += 1;
      if (expected.has(result.protocol) && firstExpectedRank === 0) firstExpectedRank = returned.size;
    }
    if (!benchmarkCase.negative_control) {
      expectedTargetCount += expected.size;
      retrievedTargetCount += [...expected].filter((protocol) => returned.has(protocol)).length;
      reciprocalRanks.push(firstExpectedRank ? 1 / firstExpectedRank : 0);
      positiveCaseCount += 1;
    }
    latencies.push(item.latency_ms);
    return {
      id: item.id,
      expected_found: [...expected].filter((protocol) => returned.has(protocol)),
      expected_missing: [...expected].filter((protocol) => !returned.has(protocol)),
      first_expected_rank: firstExpectedRank || null,
      returned_count: item.returned.length,
      negative_control: benchmarkCase.negative_control,
    };
  });
  requireValue(seen.size === benchmark.cases.length, 'all benchmark case ids must be present');
  latencies.sort((a, b) => a - b);
  const median = latencies.length % 2
    ? latencies[(latencies.length - 1) / 2]
    : (latencies[latencies.length / 2 - 1] + latencies[latencies.length / 2]) / 2;
  const p95 = latencies[Math.ceil(latencies.length * 0.95) - 1];

  return {
    evaluation_id: capture.evaluation_id,
    captured_at: capture.captured_at,
    runtime_version: capture.runtime_version,
    mode: capture.mode,
    limit: capture.limit,
    database_snapshot: capture.database_snapshot,
    metrics: {
      expected_targets_by_question: expectedTargetCount,
      retrieved_targets_by_question: retrievedTargetCount,
      strict_recall_at_limit: expectedTargetCount ? retrievedTargetCount / expectedTargetCount : null,
      mrr_at_limit: reciprocalRanks.reduce((sum, rank) => sum + rank, 0) / reciprocalRanks.length,
      positive_cases_with_hit: perCase.filter((item) => !item.negative_control && item.first_expected_rank !== null).length,
      positive_case_count: positiveCaseCount,
      negative_control_returned_count: perCase.filter((item) => item.negative_control).reduce((sum, item) => sum + item.returned_count, 0),
      irrelevant_adjudicated_count: irrelevantCount,
      adjudicated_candidate_count: reviewedCount,
      unreviewed_candidate_count: totalCount - reviewedCount,
      latency_ms: { min: latencies[0], median, p95_nearest_rank: p95, max: latencies.at(-1) },
    },
    cases: perCase.sort((a, b) => a.id - b.id),
    interpretation_limits: [
      'Search metrics do not measure whether the assistant abstained or whether its final answer was correct.',
      'Only candidates labeled irrelevant count as adjudicated irrelevant; unreviewed candidates are not false positives.',
      'Results from different runtime versions or database snapshots are not directly comparable without review.',
      'The 11-question v1 set is a targeted sample, not a statistically representative benchmark.',
    ],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const inputPath = process.argv[2];
  if (!inputPath) {
    console.error('Usage: node infra/supabase/evaluations/evaluate-knowledge-search.mjs <capture.json>');
    process.exitCode = 2;
  } else {
    try {
      const capture = JSON.parse(await readFile(inputPath, 'utf8'));
      process.stdout.write(`${JSON.stringify(evaluateCapture(capture), null, 2)}\n`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : 'Could not evaluate capture');
      process.exitCode = 1;
    }
  }
}
