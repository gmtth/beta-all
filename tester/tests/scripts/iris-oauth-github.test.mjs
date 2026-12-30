import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseArgs, requiredQualityChecks, summarizeChecks } from "./test-iris-oauth-github.mjs";

const sha = "synthetic-sha";
const check = (name, status = "completed", conclusion = "success", head_sha = sha) => ({ name, status, conclusion, head_sha });

test("checks require valid pages and evidence for the exact revision", () => {
  for (const pages of [null, [], [null], [{}], [{ check_runs: [] }], [{ check_runs: [null] }],
    [{ check_runs: [check("other", "completed", "success", "different-sha")] }]]) {
    assert.throws(() => summarizeChecks(pages, sha));
  }
});

test("missing, pending, skipped and failed checks cannot be mistaken for full approval", () => {
  const result = summarizeChecks([
    { check_runs: [check(requiredQualityChecks[0]), check(requiredQualityChecks[1], "in_progress", null)] },
    { check_runs: [check(requiredQualityChecks[2], "completed", "skipped"), check(requiredQualityChecks[3], "completed", "failure")] },
  ], sha);
  assert.deepEqual([result.passed.length, result.pending.length, result.other.length], [1, 1, 2]);
  assert.deepEqual(result.missing, requiredQualityChecks.slice(4));
  const complete = summarizeChecks([{ check_runs: requiredQualityChecks.map(name => check(name)) }], sha);
  assert.deepEqual([complete.passed.length, complete.pending.length, complete.other.length, complete.missing.length],
    [requiredQualityChecks.length, 0, 0, 0]);
});

test("required checks match the quality workflow job names", () => {
  const workflow = readFileSync(new URL("../../../.github/workflows/quality.yml", import.meta.url), "utf8");
  const names = [...workflow.matchAll(/^    name: (.+)\r?$/gm)].map(match => match[1]);
  assert.deepEqual([...requiredQualityChecks].sort(), names.sort());
});

test("CLI rejects invalid and repeated options", () => {
  assert.deepEqual(parseArgs(["--ci", "--pr", "183"]), { "--ci": true, "--pr": "183" });
  assert.deepEqual(parseArgs(["--target", "homolog"]), { "--target": "homolog" });
  for (const args of [["--pr"], ["--pr", "0"], ["--pr", "1", "--pr", "2"],
    ["--target", "unknown"], ["--ci", "--ci"], ["--unexpected", "x"]]) {
    assert.throws(() => parseArgs(args));
  }
});
