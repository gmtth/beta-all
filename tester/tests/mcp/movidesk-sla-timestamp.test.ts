import assert from "node:assert/strict";
import { test } from "node:test";
import { prepareTicketEdit, sameTicketField } from "../../../mcp/movidesk/worker/movidesk-ticket-edit-plan";

test("SLA UTC sem sufixo equivale ao mesmo instante com fuso", () => {
  assert.equal(sameTicketField("slaSolutionDate", "2026-12-07T16:46:48.0000000", "2026-12-07T16:46:48Z"), true);
  assert.equal(sameTicketField("slaSolutionDate", "2026-12-07T13:46:48-03:00", "2026-12-07T16:46:48Z"), true);
});

test("SLA com diferença de três horas permanece divergente e o plano preserva UTC", () => {
  const proposed = "2026-12-07T16:46:48Z";
  assert.equal(sameTicketField("slaSolutionDate", "2026-12-07T19:46:48", proposed), false);
  const plan = prepareTicketEdit("123", { id: 123, slaSolutionDate: "2026-12-06T10:00:00Z" },
    { slaSolutionDate: proposed }, () => true);
  assert.deepEqual(plan.patch, { slaSolutionDate: proposed });
});
