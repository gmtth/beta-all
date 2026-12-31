import assert from "node:assert/strict";
import { test } from "node:test";
import { formatMovideskQueryFilter } from "../../../mcp/movidesk/app/api/movidesk-odata";

test("person email queries use the email collection", () => {
  assert.equal(formatMovideskQueryFilter("persons", "email", " analyst@example.invalid "), "Emails/any(e: e/email eq 'analyst@example.invalid')");
  assert.equal(formatMovideskQueryFilter("persons", "email", "a'b@example.invalid"), "Emails/any(e: e/email eq 'a''b@example.invalid')");
  assert.equal(formatMovideskQueryFilter("persons", "isActive", "true"), "isActive eq true");
});
