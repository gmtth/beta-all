import assert from "node:assert/strict";
import { test } from "node:test";
import { formElicitationDiagnostic } from "../worker/mcp-elicitation";

test("form diagnostics distinguish missing, URL-only, malformed and supported capabilities", () => {
  assert.equal(formElicitationDiagnostic(undefined), "capabilities_missing_or_invalid");
  assert.equal(formElicitationDiagnostic({}), "elicitation_missing_or_invalid");
  assert.equal(formElicitationDiagnostic({ elicitation: { url: {} } }), "url_only");
  assert.equal(formElicitationDiagnostic({ elicitation: { form: null } }), "form_invalid");
  assert.equal(formElicitationDiagnostic({ elicitation: {} }), "form_available");
  assert.equal(formElicitationDiagnostic({ elicitation: { form: {} } }), "form_available");
});