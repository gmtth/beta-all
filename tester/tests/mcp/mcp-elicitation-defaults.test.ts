import assert from "node:assert/strict";
import { test } from "node:test";
import { hasFormElicitationCapability } from "../../../mcp/movidesk/worker/mcp-elicitation";

test("form capability accepts only a boolean when applyDefaults is provided", () => {
  for (const applyDefaults of [null, "true", 1, {}, []]) {
    assert.equal(hasFormElicitationCapability({ elicitation: { form: { applyDefaults } } }), false);
  }
  for (const applyDefaults of [true, false]) {
    assert.equal(hasFormElicitationCapability({ elicitation: { form: { applyDefaults } } }), true);
  }
  assert.equal(hasFormElicitationCapability({ elicitation: { form: {} } }), true);
});
