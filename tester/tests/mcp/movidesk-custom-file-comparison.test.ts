import assert from "node:assert/strict";
import { test } from "node:test";
import { assertTicketEditUnchanged, prepareTicketEdit, sameTicketField, TicketEditPlanError } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-plan";

test("normalized custom field comparison still checks file references", () => {
  const file = { customFieldId: 11, customFieldRuleId: 20, line: 1, value: null,
    items: [{ storageFileGuid: "file-one", fileName: null }] };
  const equivalent = { customFieldId: "11", customFieldRuleId: "20", line: 1,
    items: [{ storageFileGuid: "file-one" }] };
  const changed = { ...equivalent, items: [{ storageFileGuid: "file-two" }] };
  assert.equal(sameTicketField("customFieldValues", [file], [equivalent]), true);
  assert.equal(sameTicketField("customFieldValues", [file], [changed]), false);
  const plan = prepareTicketEdit("123", { id: 123, customFieldValues: [file] }, {
    customFieldValues: [{ customFieldId: 11, customFieldRuleId: 20, line: 1, value: null, items: [{}] }],
  }, () => true);
  assert.doesNotThrow(() => assertTicketEditUnchanged(plan, { id: 123, customFieldValues: [equivalent] }));
  assert.throws(() => assertTicketEditUnchanged(plan, { id: 123, customFieldValues: [changed] }), TicketEditPlanError);
});
