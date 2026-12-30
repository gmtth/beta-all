import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogPage, catalogPageInput } from "../../../mcp/movidesk/worker/movidesk-catalogs";
import { InvalidMovideskResponseError } from "../../../mcp/movidesk/worker/movidesk-response";

test("catalog rejects a reported continuation that cannot advance", () => {
  const args = catalogPageInput.parse({ top: 2, skip: 4 });
  assert.throws(() => catalogPage({ results: [], sourceCount: 10 }, args), InvalidMovideskResponseError);
  assert.throws(() => catalogPage({ results: [{ id: 1, name: "A" }, { id: 2, name: "B" }], sourceCount: 5 }, args), InvalidMovideskResponseError);
  const end = catalogPage({ results: [], sourceCount: 4 }, args);
  assert.equal(end.mayHaveMore, false);
  assert.equal(end.nextSkip, null);
});
