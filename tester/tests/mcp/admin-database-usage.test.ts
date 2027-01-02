import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseUsageError, parseDatabaseUsage, configuredDatabaseQuota } from "../../../mcp/movidesk/worker/admin-database-usage";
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

test("source samples are bounded and preserve unknown sources", () => {
  const sample = { records_sampled: 50, chunks_sampled: 100, text_bytes_sampled: 2048, complete: false };
  const value = parseDatabaseUsage({ ...raw, source_samples: { movidesk: sample, clickup: null } });
  assert.equal(value?.sourceSamples?.movidesk?.textBytesSampled, 2048);
  assert.equal(value?.sourceSamples?.clickup, null);
  for (const invalid of [{ ...sample, records_sampled: 51 }, { ...sample, chunks_sampled: 5001 }, { ...sample, text_bytes_sampled: -1 }, { ...sample, complete: "yes" }]) {
    assert.equal(parseDatabaseUsage({ ...raw, source_samples: { movidesk: invalid, clickup: null } }), null);
  }
});

test("quota requires confirmed scope, project and units", () => {
  const env = { SUPABASE_DATABASE_QUOTA_BYTES: "500000000", SUPABASE_DATABASE_QUOTA_SCOPE: "organization_single_project", SUPABASE_DATABASE_QUOTA_PROJECT_REF: "test", SUPABASE_DATABASE_QUOTA_CONFIRMED_AT: "2026-01-01T00:00:00Z" };
  assert.equal(configuredDatabaseQuota(100, env, "test")?.estimatedRemainingBytes, 499999900);
  assert.equal(configuredDatabaseQuota(600000000, env, "test")?.estimatedRemainingBytes, 0);
  assert.equal(configuredDatabaseQuota(100, env, "other"), null);
  assert.equal(configuredDatabaseQuota(100, { ...env, SUPABASE_DATABASE_QUOTA_BYTES: "1e9" }, "test"), null);
  assert.equal(configuredDatabaseQuota(100, { ...env, SUPABASE_DATABASE_QUOTA_CONFIRMED_AT: "2999-01-01" }, "test"), null);
  assert.equal(configuredDatabaseQuota(100, {}, "test"), null);
});
