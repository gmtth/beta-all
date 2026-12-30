import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

// Reviewed effects, independent of the annotations emitted by the tools.
// New tools must be classified explicitly before this audit can pass.
const groups = [
  { names: [
    "movidesk_get_ticket", "movidesk_get_ticket_timeline", "movidesk_list_ticket_attachments", "movidesk_get_attachment",
    "movidesk_summarize_ticket", "movidesk_classify_ticket_issue", "movidesk_search_tickets", "movidesk_get_backlog",
    "movidesk_get_ticket_metrics", "movidesk_list_open_tickets", "movidesk_search_ticket_content", "movidesk_find_similar_tickets",
    "movidesk_detect_recurrent_issues", "movidesk_search_people", "movidesk_list_services", "movidesk_list_statuses",
    "movidesk_list_urgencies", "movidesk_list_categories", "movidesk_get_agent_teams", "movidesk_get_person_assets",
    "movidesk_get_ticket_custom_fields", "movidesk_list_metadata", "iris_health_check",
  ], hints: [true, false, true, true] },
  { names: ["knowledge_list_sources", "knowledge_get_record", "knowledge_search", "work_process_get", "work_process_list",
    "work_process_get_proposal", "work_process_list_proposals", "work_process_search"], hints: [true, false, true, false] },
  { names: ["movidesk_create_ticket", "movidesk_update_ticket", "movidesk_update_ticket_relation"], hints: [false, true, false, true] },
  // Import can replace previously stored chunks when the source changes.
  { names: ["knowledge_import_movidesk_ticket"], hints: [false, true, false, true] },
  // Repeated requests use the same idempotency key and do not create a second record.
  { names: ["work_process_submit_proposal", "record_feedback"], hints: [false, false, true, false] },
];
const fields = ["readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"];
export function buildAnnotationExpectations(classifications) {
  const result = new Map();
  for (const { names, hints } of classifications) {
    for (const name of names) {
      if (result.has(name)) throw new Error(`Duplicate annotation classification: ${name}`);
      result.set(name, hints);
    }
  }
  return result;
}
const expectations = buildAnnotationExpectations(groups);

export function auditMcpAnnotations(tools) {
  const seen = new Set();
  const findings = [];
  for (const tool of tools) {
    if (seen.has(tool.name)) findings.push({ name: tool.name, issue: "duplicate_tool" });
    seen.add(tool.name);
    const hints = expectations.get(tool.name);
    if (!hints) { findings.push({ name: tool.name, issue: "unclassified_tool" }); continue; }
    fields.forEach((field, index) => {
      if (tool.annotations?.[field] !== hints[index]) findings.push({
        name: tool.name, field, expected: hints[index], actual: tool.annotations?.[field] ?? null,
      });
    });
  }
  for (const name of expectations.keys()) if (!seen.has(name)) findings.push({ name, issue: "missing_tool" });
  return findings;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const inventory = JSON.parse(execFileSync(process.execPath, ["scripts/inventory-mcp-contracts.mjs"], { encoding: "utf8" }));
  const findings = auditMcpAnnotations(inventory);
  process.stdout.write(JSON.stringify({ tools: inventory.length, findings }, null, 2) + "\n");
  if (findings.length) process.exitCode = 1;
}
