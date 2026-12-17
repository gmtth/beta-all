// Service IDs are numeric, person IDs are strings, and activity is boolean.
export function formatMovideskFilter(resource: string, field: string, value: string): string {
  const text = value.trim();
  if ((resource === "services" && field === "id" && /^\d+$/.test(text)) ||
    (["services", "persons"].includes(resource) && field === "isActive" && (text === "true" || text === "false"))) {
    return field + " eq " + text;
  }
  return field + " eq '" + text.replace(/'/g, "''") + "'";
}
