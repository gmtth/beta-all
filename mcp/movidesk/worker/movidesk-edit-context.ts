import { z } from "zod";
import { InvalidMovideskResponseError, readMovideskCollection, readMovideskTicket } from "./movidesk-response";
import { customFieldReadDiagnostic } from "./movidesk-ticket-edit-plan";

const identifier = z.union([z.string().min(1), z.number().int()]);
const optionalText = z.string().nullable().optional();
export const agentTeamsSchema = z.object({
  person_id: z.string().trim().min(1).max(100).describe("Código de referência exato da pessoa no Movidesk."),
});
export const personAssetsSchema = agentTeamsSchema;
export const ticketCustomFieldsSchema = z.object({
  ticket_id: z.string().trim().regex(/^\d{1,30}$/, "ticket_id deve conter apenas números").describe("ID interno numérico do chamado."),
});
export const agentTeamsOutput = z.object({
  found: z.boolean().describe("Indica se a pessoa foi encontrada."),
  personId: z.string().nullable().describe("Código da pessoa encontrada, ou null."),
  isActive: z.boolean().nullable().describe("Atividade informada pela API, ou null se ausente."),
  profileType: z.union([z.string(), z.number()]).nullable().describe("Perfil informado pela API, ou null se ausente."),
  teams: z.array(z.string()).nullable().describe("Equipes vinculadas à pessoa; null quando a API não informou."),
  coverage: z.literal("person_memberships_only").describe("Cobertura restrita aos vínculos da pessoa."),
});
export const personAssetsOutput = z.object({
  found: z.boolean().describe("Indica se a pessoa foi encontrada."),
  personId: z.string().nullable().describe("Código da pessoa encontrada, ou null."),
  isActive: z.boolean().nullable().describe("Atividade informada pela API, ou null se ausente."),
  assets: z.array(z.object({
    id: identifier.describe("Código de referência do ativo."),
    name: z.string().nullable().describe("Nome do ativo, quando informado."),
    label: z.string().nullable().describe("Etiqueta do ativo, quando informada."),
  })).nullable().describe("Ativos vinculados à pessoa; null quando a API não informou."),
  coverage: z.literal("person_linked_assets_only").describe("Cobertura restrita aos ativos vinculados à pessoa."),
});
const customItem = z.object({
  personId: identifier.nullable().optional().describe("Código da pessoa selecionada, quando aplicável."),
  clientId: identifier.nullable().optional().describe("Código do cliente selecionado, quando aplicável."),
  team: optionalText.describe("Equipe do agente selecionado, quando aplicável."),
  customFieldItem: optionalText.describe("Opção selecionada no campo, quando aplicável."),
});
const customValue = z.object({
  customFieldId: identifier.describe("Código do campo adicional."),
  customFieldRuleId: identifier.nullable().optional().describe("Código da regra de exibição, quando informado."),
  line: z.number().int().nullable().optional().describe("Linha do campo adicional, quando informada."),
  value: optionalText.describe("Valor simples retornado pelo chamado."),
  items: z.array(customItem).nullable().optional().describe("Itens selecionados no chamado."),
});
export const ticketCustomFieldsOutput = z.object({
  ticketId: z.string().describe("ID interno do chamado consultado."),
  values: z.array(customValue).nullable().describe("Valores retornados no chamado; null quando o campo não foi retornado pela API."),
  coverage: z.literal("ticket_values_only").describe("Cobertura limitada aos valores do chamado, sem catálogo de opções."),
});

function parseOrFail<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new InvalidMovideskResponseError();
  return parsed.data;
}
const personShape = z.object({
  id: identifier, isActive: z.boolean().nullable().optional(),
  profileType: z.union([z.string(), z.number()]).nullable().optional(),
  teams: z.array(z.string()).nullable().optional(),
  atAssets: z.array(z.object({ id: identifier.optional(), Id: identifier.optional(), name: optionalText, label: optionalText })
    .refine((asset) => asset.id !== undefined || asset.Id !== undefined)
    .transform((asset) => ({ id: (asset.id ?? asset.Id)!, name: asset.name, label: asset.label }))).nullable().optional(),
});
export function readPersonRelations(raw: unknown, requestedId: string) {
  const rows = readMovideskCollection(raw);
  if (!rows.length) return null;
  if (rows.length !== 1) throw new InvalidMovideskResponseError();
  const person = parseOrFail(personShape, rows[0]);
  if (String(person.id) !== requestedId) throw new InvalidMovideskResponseError();
  return person;
}
export function personTeams(raw: unknown, id: string) {
  const person = readPersonRelations(raw, id);
  return agentTeamsOutput.parse({
    found: !!person, personId: person ? String(person.id) : null, isActive: person?.isActive ?? null,
    profileType: person?.profileType ?? null, teams: person?.teams ?? null, coverage: "person_memberships_only",
  });
}
export function personAssets(raw: unknown, id: string) {
  const person = readPersonRelations(raw, id);
  return personAssetsOutput.parse({
    found: !!person, personId: person ? String(person.id) : null, isActive: person?.isActive ?? null,
    assets: person?.atAssets?.map((asset) => ({ id: asset.id, name: asset.name ?? null, label: asset.label ?? null })) ?? null,
    coverage: "person_linked_assets_only",
  });
}
export function ticketCustomFields(raw: unknown, id: string) {
  const ticket = readMovideskTicket(raw);
  if (String(ticket.id ?? "") !== id) throw new InvalidMovideskResponseError("ticket");
  const values = ticket.customFieldValues == null ? null : parseOrFail(z.array(customValue), ticket.customFieldValues);
  return ticketCustomFieldsOutput.parse({ ticketId: id, values, coverage: "ticket_values_only" });
}

// A resposta visível não comprova a lista completa que um PATCH substituiria.
export function ticketCustomFieldsDiagnostic(raw: unknown, id: string) {
  const ticket = readMovideskTicket(raw);
  const { values } = ticketCustomFields(ticket, id);
  const presence = !Object.hasOwn(ticket, "customFieldValues") ? "ausente"
    : ticket.customFieldValues === null ? "nulo" : "lista";
  const keys = new Set<string>();
  let incomplete = 0, duplicates = 0;
  for (const item of values ?? []) {
    if (item.customFieldRuleId == null || item.line == null || item.line < 1) { incomplete++; continue; }
    const key = JSON.stringify([String(item.customFieldId), String(item.customFieldRuleId), item.line]);
    if (keys.has(key)) duplicates++;
    keys.add(key);
  }
  const writeDiagnostic = customFieldReadDiagnostic(ticket.customFieldValues);
  return "Diagnóstico somente leitura. Conjunto de valores: " + presence
    + "; registros visíveis: " + (values?.length ?? 0) + "; identidades incompletas: " + incomplete
    + "; identidades repetidas: " + duplicates
    + ". A API pode omitir campos com regras de exibição inativas. Esta lista não comprova cobertura completa"
    + " nem opções permitidas. O PATCH pode excluir valores omitidos. Quando a estrutura não é reconhecida, a edição permanece bloqueada."
    + (writeDiagnostic ? " Estrutura para edição: " + writeDiagnostic : " A estrutura retornada é reconhecida pela edição.");
}
