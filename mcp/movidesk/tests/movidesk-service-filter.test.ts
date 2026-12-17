import assert from "node:assert/strict";
import { test } from "node:test";
import { formatMovideskFilter } from "../app/api/movidesk-odata";

test("service filters serialize numeric IDs and boolean activity as OData literals", () => {
  assert.equal(formatMovideskFilter("services", "id", "42"), "id eq 42");
  assert.equal(formatMovideskFilter("services", "isActive", "false"), "isActive eq false");
  assert.equal(formatMovideskFilter("services", "isActive", "true"), "isActive eq true");
  assert.equal(formatMovideskFilter("services", "name", "O'Brien"), "name eq 'O''Brien'");
});
