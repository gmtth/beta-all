import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseUsageError, parseDatabaseUsage } from "../../../mcp/movidesk/worker/admin-database-usage";
import { handleDatabaseUsage } from "../../../mcp/movidesk/app/api/admin/database/usage/handler";

const raw = { measured_at: "2027-01-02T12:00:00Z", database_bytes: 100, shared_knowledge_bytes: 60, work_process_bytes: 10, other_bytes: 30 };
const parsed = { measuredAt: "2027-01-02T12:00:00.000Z", databaseBytes: 100, sharedKnowledgeBytes: 60, workProcessBytes: 10, otherBytes: 30 };

test("usage accepts reconciled physical sizes and preserves unknown measurements", () => {
  assert.deepEqual(parseDatabaseUsage(raw), parsed);
  assert.equal(parseDatabaseUsage({ ...raw, shared_knowledge_bytes: null, other_bytes: null })?.sharedKnowledgeBytes, null);
  assert.equal(parseDatabaseUsage({ ...raw, database_bytes: 0, shared_knowledge_bytes: 0, work_process_bytes: 0, other_bytes: 0 })?.databaseBytes, 0);
});

test("usage rejects malformed, unsafe and inconsistent measurements", () => {
  for (const value of [null, [], {}, { ...raw, measured_at: "invalid" }, { ...raw, database_bytes: -1 },
    { ...raw, database_bytes: Number.MAX_SAFE_INTEGER + 1 }, { ...raw, other_bytes: 31 }, { ...raw, work_process_bytes: undefined }]) {
    assert.equal(parseDatabaseUsage(value), null);
  }
});

test("usage endpoint checks master before measuring and hides upstream errors", async () => {
  let calls = 0;
  const deps = {
    getUser: async () => ({ email: "master@example.invalid" }),
    ensureSchema: async () => {},
    getUserRole: async () => "master",
    isMaster: (role: string | null) => role === "master",
    measure: async () => { calls++; return parsed; },
  };
  assert.equal((await handleDatabaseUsage({ ...deps, getUser: async () => null })).status, 401);
  assert.equal((await handleDatabaseUsage({ ...deps, getUserRole: async () => "support" })).status, 403);
  assert.equal(calls, 0);
  const response = await handleDatabaseUsage(deps);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), parsed);
  assert.equal(calls, 1);
  const failed = await handleDatabaseUsage({ ...deps, measure: async () => { throw new DatabaseUsageError("rpc_not_found"); } });
  assert.equal(failed.status, 503);
  assert.equal((await failed.json()).diagnostic, "rpc_not_found");
  const unknown = await handleDatabaseUsage({ ...deps, measure: async () => { throw new Error("private detail"); } });
  assert.doesNotMatch(await unknown.text(), /private detail/);
});
