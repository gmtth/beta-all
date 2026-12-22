import assert from "node:assert/strict";
import { test } from "node:test";
import { canonicalResource, normalizeMcpResource } from "../app/oauth/resource";

test("MCP resource spellings share the canonical token audience", () => {
  for (const origin of ["https://iris.example", "http://127.0.0.1:43123"]) {
    const canonical = canonicalResource(origin);
    assert.equal(normalizeMcpResource(canonical, origin), canonical);
    assert.equal(normalizeMcpResource(`${origin}/mcp`, origin), canonical);
  }
});

test("MCP resource normalization rejects other audiences and URL variants", () => {
  const origin = "https://iris.example";
  for (const resource of ["", "https://other.example/mcp", "https://iris.example.evil/mcp",
    `${origin}/mcp?x=1`, `${origin}/mcp/#fragment`, `${origin}/mcp//`, `${origin}/other`]) {
    assert.equal(normalizeMcpResource(resource, origin), null);
  }
});
