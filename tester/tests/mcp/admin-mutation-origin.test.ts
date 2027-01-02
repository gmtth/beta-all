import assert from "node:assert/strict";
import { test } from "node:test";
import { rejectCrossOriginAdminMutation } from "../../../mcp/movidesk/app/admin-mutation-origin";

const target = "https://beta-mcp-homolog.thngrns.chatgpt.site/api/admin/users";

test("administrative mutations accept the exact same HML origin", () => {
  for (const method of ["POST", "PUT", "DELETE", "PATCH"]) {
    const request = new Request(target, { method, headers: { origin: new URL(target).origin } });
    assert.equal(rejectCrossOriginAdminMutation(request), null);
  }
});

test("administrative mutations reject missing, null, foreign and malformed origins", () => {
  for (const origin of [undefined, "null", "https://other.example", "https://beta-mcp-homolog.thngrns.chatgpt.site.other.example", "not-a-url"]) {
    const request = new Request(target, { method: "POST", headers: origin ? { origin } : {} });
    assert.equal(rejectCrossOriginAdminMutation(request)?.status, 403);
  }
});

test("local development requires exact scheme, host and port", () => {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "test";
  try {
  const url = "http://localhost:3000/api/admin/users";
  assert.equal(rejectCrossOriginAdminMutation(new Request(url, { method: "POST", headers: { origin: "http://localhost:3000" } })), null);
  assert.equal(rejectCrossOriginAdminMutation(new Request(url, { method: "POST", headers: { origin: "http://localhost:3001" } }))?.status, 403);
  assert.equal(rejectCrossOriginAdminMutation(new Request("https://unlisted.example/api/admin/users", { method: "POST", headers: { origin: "https://unlisted.example" } }))?.status, 403);
  process.env.NODE_ENV = "production";
  assert.equal(rejectCrossOriginAdminMutation(new Request(url, { method: "POST", headers: { origin: "http://localhost:3000" } }))?.status, 403);
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previous;
  }
});
