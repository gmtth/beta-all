import { z } from "zod";
import { InvalidMovideskResponseError, readMovideskCollection } from "./movidesk-response";

export const catalogRoutes = ["statuses", "urgencies", "categories"] as const;
export type MovideskCatalog = typeof catalogRoutes[number];
export const catalogPageInput = z.object({
  top: z.number().int().min(1).max(50).default(25).describe("Máximo de registros nesta página."),
  skip: z.number().int().min(0).max(10000).default(0).describe("Quantidade de registros a pular."),
  order_by_id: z.boolean().default(false).describe("Ordena por ID na Íris antes de dividir a coleção retornada pela origem."),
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
  mayHaveMore: z.boolean().describe("Página cheia pode indicar mais registros na coleção recebida. O limite da origem pode impedir cobertura completa."),
  orderByIdRequested: z.boolean().describe("Indica solicitação de ordenação por ID, aplicada na Íris à coleção recebida."),
  sourceCount: z.number().int().nullable().describe("Quantidade recebida da origem, quando informada. Não comprova o total cadastrado."),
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
  const count = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as { sourceCount?: unknown }).sourceCount : null;
  const sourceCount = typeof count === "number" && Number.isSafeInteger(count) && count >= rows.length ? count : null;
  if (sourceCount !== null && (rows.length > 0 ? args.skip + rows.length > sourceCount : args.skip < sourceCount)) {
    throw new InvalidMovideskResponseError();
  }
  const mayHaveMore = sourceCount === null ? rows.length === args.top : args.skip + rows.length < sourceCount;
  const nextSkip = mayHaveMore && args.skip + rows.length <= 10000 ? args.skip + rows.length : null;
  return catalogPageOutput.parse({ results, top: args.top, skip: args.skip, nextSkip, mayHaveMore, orderByIdRequested: args.order_by_id, sourceCount, coverage: "page_only" });
}

/** Paginate the bounded collection locally because catalog endpoints can ignore OData paging. */
export function catalogSourcePage(raw: unknown, args: z.infer<typeof catalogPageInput>) {
  const rows = readMovideskCollection(raw, false);
  const seen = new Set<string>();
  for (const row of rows) {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new InvalidMovideskResponseError();
    const item = row as Record<string, unknown>;
    if ((typeof item.id !== "string" && typeof item.id !== "number") || typeof item.name !== "string") throw new InvalidMovideskResponseError();
    const id = String(item.id);
    if (!id || seen.has(id)) throw new InvalidMovideskResponseError();
    seen.add(id);
  }
  const ordered = [...rows] as Array<Record<string, unknown>>;
  if (args.order_by_id) ordered.sort((a, b) => {
    const left = String(a.id), right = String(b.id);
    if (/^\d+$/.test(left) && /^\d+$/.test(right)) {
      const x = BigInt(left), y = BigInt(right);
      if (x !== y) return x < y ? -1 : 1;
    }
    return left < right ? -1 : left > right ? 1 : 0;
  });
  return { rows: ordered.slice(args.skip, args.skip + args.top), total: ordered.length };
}
