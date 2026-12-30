import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("../../", import.meta.url));
const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
const isTest = (name) => /\.(test|spec)\.[cm]?[jt]sx?$|(^|\/)test_[^/]+\.py$|(^|\/)[^/]+_test\.sql$|\.test\.sql$/.test(name);
const tests = tracked.filter((name) => !name.startsWith("docs/migration/") && isTest(name));

test("test sources live under tester/tests", () => {
  assert.ok(tests.length > 0);
  assert.deepEqual(tests.filter((name) => !name.startsWith("tester/tests/")), []);
});

test("test sources have no identical copies", () => {
  const seen = new Map();
  const duplicates = [];
  for (const name of tests) {
    const content = readFileSync(new URL(`../../${name}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
    const hash = createHash("sha256").update(content).digest("hex");
    if (seen.has(hash)) duplicates.push([seen.get(hash), name]);
    else seen.set(hash, name);
  }
  assert.deepEqual(duplicates, []);
});
