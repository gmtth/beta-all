import assert from "node:assert/strict";
import { test } from "node:test";
import { summarizeChecks } from "../test-iris-oauth-github.mjs";

const sha = "synthetic-sha";
test("checks require evidence for the exact revision", () => {
  assert.throws(() => summarizeChecks([], sha));
  assert.throws(() => summarizeChecks([{ check_runs: [{ head_sha: "other" }] }], sha));
  const result = summarizeChecks([{ check_runs: [
    { head_sha: sha, status: "completed", conclusion: "success" },
    { head_sha: sha, status: "in_progress", conclusion: null },
    { head_sha: sha, status: "completed", conclusion: "failure" },
  ] }], sha);
  assert.deepEqual([result.passed.length, result.pending.length, result.other.length], [1, 1, 1]);
});
