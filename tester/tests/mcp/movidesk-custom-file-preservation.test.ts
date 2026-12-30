import assert from "node:assert/strict";
import { test } from "node:test";
import { assertTicketEditUnchanged, customFilesPreserved, prepareTicketEdit, TicketEditPlanError } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-plan";

const text = { customFieldId: 10, customFieldRuleId: 20, line: 1, value: "Antes", items: [] };
const file = { customFieldId: 11, customFieldRuleId: 20, line: 1, value: null,
  items: [{ personId: null, clientId: null, team: null, customFieldItem: null, storageFileGuid: "synthetic-file-reference", fileName: null }] };
const visibleFile = { ...file, items: [{ personId: null, clientId: null, team: null, customFieldItem: null }] };
const ticket = { id: 123, customFieldValues: [text, file] };

test("editing text preserves the existing file reference without displaying it", () => {
  const plan = prepareTicketEdit("123", ticket, { customFieldValues: [{ ...text, value: "Depois" }, visibleFile] }, () => true);
  assert.deepEqual(plan.patch.customFieldValues, [{ ...text, value: "Depois" }, file]);
  assert.doesNotMatch(JSON.stringify(plan.changes), /synthetic-file-reference/);
  assert.equal(customFilesPreserved(plan.patch.customFieldValues, [text, file]), true);
  assert.equal(customFilesPreserved(plan.patch.customFieldValues, [text, visibleFile]), false);
  assert.doesNotThrow(() => assertTicketEditUnchanged(plan, ticket));
  assert.throws(() => assertTicketEditUnchanged(plan, { ...ticket, customFieldValues: [text,
    { ...file, items: [{ ...file.items[0], storageFileGuid: "different-reference" }] }] }), TicketEditPlanError);
});

test("file rows cannot be removed or changed through the edit tool", () => {
  for (const rows of [[text], [text, { ...visibleFile, value: "changed" }], [text, file]]) {
    assert.throws(() => prepareTicketEdit("123", ticket, { customFieldValues: rows }, () => true), TicketEditPlanError);
  }
});
