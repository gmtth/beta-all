// Service IDs are numeric, person IDs are strings, and activity is boolean.
export function formatMovideskFilter(resource: string, field: string, value: string): string {
  const text = value.trim();
  if ((resource === "services" && field === "id" && /^\d+$/.test(text)) ||
    (["services", "persons"].includes(resource) && field === "isActive" && (text === "true" || text === "false"))) {
    return field + " eq " + text;
  }
  return field + " eq '" + text.replace(/'/g, "''") + "'";
}

// The Persons API stores email in a collection rather than a scalar field.
export function formatMovideskQueryFilter(resource: string, field: string, value: string): string {
  if (resource === "persons" && field === "email") {
    return "Emails/any(e: e/email eq '" + value.trim().replace(/'/g, "''") + "')";
  }
  return formatMovideskFilter(resource, field, value);
}
