import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const manifest = JSON.parse(readFileSync(new URL("../.openai/hosting.json", import.meta.url), "utf8"));

test("production Sites manifest declares the MCP server capability", () => {
  assert.ok(Array.isArray(manifest.capabilities));
  assert.ok(manifest.capabilities.includes("mcp"));
});
