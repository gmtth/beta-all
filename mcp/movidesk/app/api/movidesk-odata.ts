// The services API expects numeric IDs and boolean activity as unquoted OData literals.
export function formatMovideskFilter(resource: string, field: string, value: string): string {
  const text = value.trim();
  if (resource === "services" && ((field === "id" && /^\d+$/.test(text)) ||
    (field === "isActive" && (text === "true" || text === "false")))) {
    return field + " eq " + text;
  }
  return field + " eq '" + text.replace(/'/g, "''") + "'";
}
