export function hasFormElicitationCapability(clientCapabilities: unknown): boolean {
  if (!clientCapabilities || typeof clientCapabilities !== "object" || Array.isArray(clientCapabilities)) return false;

  const elicitation = (clientCapabilities as Record<string, unknown>).elicitation;
  if (!elicitation || typeof elicitation !== "object" || Array.isArray(elicitation)) return false;

  const modes = elicitation as Record<string, unknown>;
  // An empty declaration is the legacy form capability. An explicit form
  // capability must itself be an object, never a null or primitive value.
  if (Object.keys(modes).length === 0) return true;
  const form = modes.form;
  if (!Object.prototype.hasOwnProperty.call(modes, "form")
    || form === null || typeof form !== "object" || Array.isArray(form)) return false;
  const { applyDefaults } = form as Record<string, unknown>;
  return applyDefaults === undefined || typeof applyDefaults === "boolean";
}

export function formElicitationDiagnostic(clientCapabilities: unknown): string {
  if (!clientCapabilities || typeof clientCapabilities !== "object" || Array.isArray(clientCapabilities)) {
    return "capabilities_missing_or_invalid";
  }
  const elicitation = (clientCapabilities as Record<string, unknown>).elicitation;
  if (!elicitation || typeof elicitation !== "object" || Array.isArray(elicitation)) {
    return "elicitation_missing_or_invalid";
  }
  const modes = elicitation as Record<string, unknown>;
  if (!("form" in modes) && "url" in modes) return "url_only";
  return hasFormElicitationCapability(clientCapabilities) ? "form_available" : "form_invalid";
}