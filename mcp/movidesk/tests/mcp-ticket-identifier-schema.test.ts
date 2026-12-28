import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";

type Schema = Parameters<AjvJsonSchemaValidator["getValidator"]>[0];

test("published analysis and attachment schemas require exactly one ticket identifier", () => {
  const inventory = JSON.parse(execFileSync(process.execPath, ["scripts/inventory-mcp-contracts.mjs", "--schemas"], {
    encoding: "utf8", maxBuffer: 30 * 1024 * 1024,
  })) as Array<{ name: string; inputSchema: Schema; transportMatches: boolean }>;
  const validator = new AjvJsonSchemaValidator();
  for (const name of [
    "movidesk_get_ticket_timeline", "movidesk_list_ticket_attachments", "movidesk_get_attachment",
    "movidesk_summarize_ticket", "movidesk_classify_ticket_issue",
  ]) {
    const tool = inventory.find((entry) => entry.name === name);
    assert.ok(tool, name);
    assert.equal(tool.transportMatches, true, name);
    const validate = validator.getValidator(tool.inputSchema);
    const extra = name === "movidesk_get_attachment" ? { attachment_id: "synthetic_hash" } : {};
    for (const identifier of [{ ticket_id: "123" }, { protocol: "ABC-123" }]) {
      const result = validate({ ...extra, ...identifier });
      assert.equal(result.valid, true, name + ": " + result.errorMessage);
    }
    for (const identifier of [{}, { ticket_id: "123", protocol: "ABC-123" }, { protocol: "" }]) {
      assert.equal(validate({ ...extra, ...identifier }).valid, false, name);
    }
  }
});
