import assert from "node:assert/strict";
import { test } from "node:test";
import { auditMcpAnnotations, buildAnnotationExpectations } from "../../../mcp/movidesk/scripts/audit-mcp-annotations.mjs";

test("annotation audit identifies replacement of stored knowledge as destructive", () => {
  const findings = auditMcpAnnotations([{
    name: "knowledge_import_movidesk_ticket",
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  }]);
  assert.deepEqual(findings.filter(finding => finding.name === "knowledge_import_movidesk_ticket"), [{
    name: "knowledge_import_movidesk_ticket", field: "destructiveHint", expected: true, actual: false,
  }]);
});

test("annotation audit reports unknown, duplicate and missing tools", () => {
  const findings = auditMcpAnnotations([{ name: "new_tool" }, { name: "new_tool" }]);
  assert.ok(findings.some(finding => finding.name === "new_tool" && finding.issue === "unclassified_tool"));
  assert.ok(findings.some(finding => finding.name === "new_tool" && finding.issue === "duplicate_tool"));
  assert.ok(findings.some(finding => finding.name === "movidesk_update_ticket" && finding.issue === "missing_tool"));
});

test("annotation classifications cannot silently override one another", () => {
  assert.throws(() => buildAnnotationExpectations([
    { names: ["tool"], hints: [true, false, true, false] },
    { names: ["tool"], hints: [false, true, false, true] },
  ]), /Duplicate annotation classification: tool/);
});
