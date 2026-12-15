import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const manifest = JSON.parse(readFileSync(new URL("../.openai/hosting.json", import.meta.url), "utf8"));

const homologManifest = JSON.parse(readFileSync(new URL("../../movidesk-environments/homolog/.openai/hosting.json", import.meta.url), "utf8"));

test("the Worker owns MCP OAuth discovery in both Sites manifests", () => {
  for (const candidate of [manifest, homologManifest]) {
    assert.equal(candidate.capabilities?.includes("mcp") ?? false, false);
  }
});
