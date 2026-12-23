import { z } from "zod";
import { InvalidMovideskResponseError, readMovideskCollection } from "./movidesk-response";

export const catalogRoutes = ["statuses", "urgencies", "categories"] as const;
export type MovideskCatalog = typeof catalogRoutes[number];
export const catalogPageInput = z.object({
  top: z.number().int().min(1).max(50).default(25).describe("Máximo de registros nesta página."),
  skip: z.number().int().min(0).max(10000).default(0).describe("Quantidade de registros a pular."),
  order_by_id: z.boolean().default(false).describe("Solicita ordenação crescente por ID. O suporte da origem deve ser verificado."),
});
const catalogRecord = z.object({
  id: z.string().describe("ID informado pela API."),
  name: z.string().describe("Nome informado pela API."),
  attributes: z.record(z.string(), z.json()).describe("Campos de configuração reconhecidos, somente quando informados pela origem."),
});
export const catalogPageOutput = z.object({
  results: z.array(catalogRecord).describe("Registros desta página."),
  top: z.number().int().describe("Limite solicitado para a página."), skip: z.number().int().describe("Quantidade de registros solicitada para pular."),
  nextSkip: z.number().int().nullable().describe("Próximo deslocamento quando a página atingiu o limite e cabe no intervalo permitido."),
  mayHaveMore: z.boolean().describe("Página cheia pode indicar mais registros. Página curta não comprova cobertura se a origem ignorar a paginação."),
  orderByIdRequested: z.boolean().describe("Indica solicitação de ordenação por ID, sem garantia de que a origem a aplicou."),
  coverage: z.literal("page_only").describe("A cobertura depende de validar a paginação na origem."),
});
const attributes = new Set(["isActive", "baseStatus", "status", "statusId", "parentId", "parentCategoryId", "categoryId",
  "serviceId", "type", "ticketType", "requireJustification", "isJustificationRequired", "justification",
  "justifications", "allowAllUrgencies", "urgencies", "defaultUrgency", "allowAllCategories", "categories", "defaultCategory"]);
function safeAttribute(value: unknown, depth = 0): unknown {
  if (value === null || typeof value === "boolean" || typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") return value.slice(0, 160);
  if (depth >= 2) return undefined;
  if (Array.isArray(value)) return value.slice(0, 10).map(v => safeAttribute(v, depth + 1)).filter(v => v !== undefined);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).filter(([key]) => ["id", "name", ...attributes].includes(key))
    .map(([key, item]) => [key, safeAttribute(item, depth + 1)]).filter(([, item]) => item !== undefined));
  return undefined;
}
export function catalogPage(raw: unknown, args: z.infer<typeof catalogPageInput>) {
  const rows = readMovideskCollection(raw, false);
  if (rows.length > args.top) throw new InvalidMovideskResponseError();
  const results = rows.map(row => {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new InvalidMovideskResponseError();
    const item = row as Record<string, unknown>;
    if ((typeof item.id !== "string" && typeof item.id !== "number") || typeof item.name !== "string") throw new InvalidMovideskResponseError();
    const fields = Object.fromEntries(Object.entries(item).filter(([key]) => attributes.has(key))
      .map(([key, value]) => [key, safeAttribute(value)]).filter(([, value]) => value !== undefined));
    return { id: String(item.id), name: item.name, attributes: fields };
  });
  const mayHaveMore = rows.length === args.top;
  const nextSkip = mayHaveMore && args.skip + rows.length <= 10000 ? args.skip + rows.length : null;
  return catalogPageOutput.parse({ results, top: args.top, skip: args.skip, nextSkip, mayHaveMore, orderByIdRequested: args.order_by_id, coverage: "page_only" });
}
