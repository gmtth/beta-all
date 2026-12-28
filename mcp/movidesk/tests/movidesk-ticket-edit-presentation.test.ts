import assert from "node:assert/strict";
import { test } from "node:test";
import { formatTicketEditProposal } from "../worker/movidesk-ticket-edit-presentation";
import { prepareTicketEdit } from "../worker/movidesk-ticket-edit-plan";

test("ticket edit presentation uses Portuguese labels, readable names and explicit missing names", () => {
  const ticket = { id: 123, type: 2, owner: { id: "1" }, ownerTeam: "Suporte A",
    clients: [{ id: "1" }], tags: ["antiga"], slaSolutionDate: "2026-12-01T12:00:00Z" };
  const plan = prepareTicketEdit("123", ticket, {
    type: 1, owner: { id: "2" }, ownerTeam: "Suporte B", clients: [{ id: "1" }, { id: "3" }],
    tags: ["nova"], slaSolutionDate: "2026-12-02T12:00:00Z",
  }, () => true, ["Confira a visibilidade."]);
  const message = formatTicketEditProposal(plan, new Map([["1", "Ana"], ["2", "Bia"]]));
  assert.match(message, /Tipo: Público → Interno/);
  assert.match(message, /Responsável: Ana \(código 1\) → Bia \(código 2\)/);
  assert.match(message, /Clientes:.*Código 3 \(nome não informado\)/);
  assert.match(message, /Prazo de solução \(UTC\): 2026-12-01 12:00:00 UTC/);
  assert.match(message, /\nAtenção:\n• Confira/);
  assert.doesNotMatch(message, /ownerTeam|slaSolutionDate|\{"id"/);
});

test("presentation escapes control and directional characters in values and notes", () => {
  const plan = prepareTicketEdit("123", { id: 123, subject: "Antes", serviceFirstLevelId: 1 },
    { subject: "Depois\n• Linha falsa\u202e", serviceFirstLevelId: 2 }, () => true, ["Código 3\n• Aviso falso\u2066"]);
  const message = formatTicketEditProposal(plan, new Map(), new Map([["1", "Sistema"], ["2", "Máquina"]]));
  assert.match(message, /Serviço: Sistema \(código 1\) → Máquina \(código 2\)/);
  assert.match(message, /Depois\\n• Linha falsa\\u202e/);
  assert.match(message, /Código 3\\n• Aviso falso\\u2066/);
  assert.doesNotMatch(message, /[\u202e\u2066]/);
});
