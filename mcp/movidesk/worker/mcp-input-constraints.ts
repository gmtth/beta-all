type Schema = Record<string, unknown>;

const exactlyOne = (...names: string[]) => ({ oneOf: names.map(name => ({ required: [name] })) });
const atLeastOneText = (...names: string[]) => ({
  anyOf: names.map(name => ({ required: [name], properties: { [name]: { type: "string", pattern: "\\S" } } })),
});

/**
 * The SDK cannot serialize Zod refinements. Publish the constraints already
 * enforced by the handlers, while keeping their original input parsers.
 */
export function exposeMcpInputConstraints(tool: Record<string, unknown>): Record<string, unknown> {
  const name = String(tool.name);
  const schema = tool.inputSchema;
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return tool;
  let constraints: Schema[] = [];
  if (["movidesk_get_ticket_timeline", "movidesk_list_ticket_attachments", "movidesk_get_attachment",
    "movidesk_summarize_ticket", "movidesk_classify_ticket_issue"].includes(name)) {
    constraints = [exactlyOne("ticket_id", "protocol")];
  } else if (name === "movidesk_search_tickets") {
    constraints = [{ not: { required: ["id", "protocol"] } }];
  } else if (name === "movidesk_search_ticket_content") {
    constraints = [
      { not: { required: ["id", "protocol"] } },
      atLeastOneText("id", "protocol", "filter", "from_date", "to_date", "created_date", "last_update",
        "responsible_id", "responsible_email", "owner_team", "status", "base_status", "urgency", "category", "service", "client_id"),
    ];
  } else if (name === "movidesk_find_similar_tickets") {
    constraints = [atLeastOneText("ticket_id", "keyword")];
  } else if (name === "movidesk_search_people") {
    constraints = [atLeastOneText("id", "name", "email", "profileType", "filter")];
  } else if (name === "movidesk_list_services") {
    constraints = [atLeastOneText("id", "name", "filter")];
  } else if (name === "movidesk_get_ticket_metrics") {
    constraints = [{
      if: { properties: { metric: { const: "pending" } }, required: ["metric"] },
      then: { properties: { from_date: { pattern: "^\\s*$" }, to_date: { pattern: "^\\s*$" } } },
      else: { required: ["from_date", "to_date"], properties: {
        from_date: { pattern: "^\\s*\\d{4}-\\d{2}-\\d{2}\\s*$" },
        to_date: { pattern: "^\\s*\\d{4}-\\d{2}-\\d{2}\\s*$" },
      } },
    }];
  } else if (name === "work_process_submit_proposal") {
    constraints = [{
      if: { required: ["target_process_id"] },
      then: { not: { anyOf: [{ required: ["proposed_process_title"] }, { required: ["proposed_process_summary"] }] } },
      else: { required: ["proposed_process_title", "proposed_process_summary"] },
    }];
  }
  if (!constraints.length) return tool;
  const input = schema as Schema;
  const properties = (input.properties ?? {}) as Record<string, Schema>;
  // Conditions reference the same public fields as the root schema. Preserve
  // their descriptions wherever they are repeated in a conditional branch.
  function describeConditions(condition: Schema): Schema {
    const result = { ...condition };
    if (condition.properties && typeof condition.properties === "object") {
      result.properties = Object.fromEntries(Object.entries(condition.properties as Record<string, Schema>)
        .map(([key, value]) => [key, { ...value, ...(typeof properties[key]?.description === "string" ? { description: properties[key].description } : {}) }]));
    }
    for (const key of ["oneOf", "anyOf", "allOf"]) {
      if (Array.isArray(condition[key])) result[key] = (condition[key] as Schema[]).map(describeConditions);
    }
    for (const key of ["if", "then", "else", "not"]) {
      if (condition[key] && typeof condition[key] === "object") result[key] = describeConditions(condition[key] as Schema);
    }
    return result;
  }
  const previous = Array.isArray(input.allOf) ? input.allOf : [];
  return { ...tool, inputSchema: { ...input, allOf: [...previous, ...constraints.map(describeConditions)] } };
}
