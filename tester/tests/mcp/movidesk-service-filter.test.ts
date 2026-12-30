import assert from "node:assert/strict";
import { test } from "node:test";
import { formatMovideskFilter } from "../../../mcp/movidesk/app/api/movidesk-odata";

test("service filters serialize numeric IDs and boolean activity as OData literals", () => {
  assert.equal(formatMovideskFilter("services", "id", "42"), "id eq 42");
  assert.equal(formatMovideskFilter("services", "isActive", "false"), "isActive eq false");
  assert.equal(formatMovideskFilter("services", "isActive", "true"), "isActive eq true");
  assert.equal(formatMovideskFilter("services", "name", "O'Brien"), "name eq 'O''Brien'");
});

test("person filters keep IDs as strings and activity as a boolean", () => {
  assert.equal(formatMovideskFilter("persons", "id", "42"), "id eq '42'");
  assert.equal(formatMovideskFilter("persons", "id", "person-42"), "id eq 'person-42'");
  assert.equal(formatMovideskFilter("persons", "isActive", "false"), "isActive eq false");
  assert.equal(formatMovideskFilter("persons", "isActive", "true"), "isActive eq true");
  assert.equal(formatMovideskFilter("persons", "email", "a'b@example.test"), "email eq 'a''b@example.test'");
  assert.equal(formatMovideskFilter("other", "isActive", "false"), "isActive eq 'false'");
});
