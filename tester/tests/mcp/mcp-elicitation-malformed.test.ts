import assert from "node:assert/strict";
import { test } from "node:test";
import { hasFormElicitationCapability } from "../../../mcp/movidesk/worker/mcp-elicitation";

test("form elicitation rejects malformed form declarations even when the property exists", () => {
  for (const form of [null, false, true, "", "supported", 1, [], ["form"]]) {
    assert.equal(hasFormElicitationCapability({ elicitation: { form } }), false, `form: ${JSON.stringify(form)}`);
  }
  assert.equal(hasFormElicitationCapability({ elicitation: { form: null, url: {} } }), false);
  assert.equal(hasFormElicitationCapability({ elicitation: { form: {}, url: {} } }), true);
  assert.equal(hasFormElicitationCapability({ elicitation: {} }), true);
});
