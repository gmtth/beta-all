type Schema = Record<string, unknown>;

/**
 * A tool can return a structured error without the success fields. Publish
 * both alternatives while retaining the field definitions at the object root.
 */
export function exposeMcpOutputErrors(tool: Schema): Schema {
  const schema = tool.outputSchema;
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return tool;
  const output = schema as Schema;
  const properties = output.properties as Schema | undefined;
  if (!properties?.error) return tool;
  // get_ticket historically marked its success payload optional even though
  // every successful call returns it.
  const required = Array.isArray(output.required) && output.required.length ? output.required
    : tool.name === "movidesk_get_ticket" && properties.ticket ? ["ticket"] : [];
  if (!required.length) return tool;
  const rest = { ...output };
  delete rest.required;
  const alternatives = [{ required }, { required: ["error"] }];
  const allOf = Array.isArray(rest.allOf) ? rest.allOf : [];
  return { ...tool, outputSchema: { ...rest, allOf: [...allOf, { anyOf: alternatives }] } };
}
