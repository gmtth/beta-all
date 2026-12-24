import { z } from "zod";
import { OAUTH_SCOPE } from "../app/oauth/clients";

export const catalogProbeRoutes = ["statuses", "urgencies", "categories", "services", "justifications"] as const;
export const catalogProbeInput = z.object({
  route: z.enum(catalogProbeRoutes).describe("Cadastro a consultar. justifications é um caminho candidato ainda não confirmado."),
  top: z.number().int().min(1).max(5).default(5),
  skip: z.number().int().min(0).max(10000).default(0),
  order_by_id: z.boolean().default(false),
});
export const catalogProbeOutput = z.object({
  route: z.enum(catalogProbeRoutes).describe("Caminho fixo consultado."),
  httpStatus: z.number().int().nullable().describe("Status HTTP retornado, ou null sem resposta."),
  outcome: z.enum(["ok", "http_error", "invalid_response", "unavailable", "response_too_large"]).describe("Resultado da sondagem."),
  shape: z.enum(["array", "wrapped_array", "object", "other", "unknown"]).describe("Formato observado na resposta."),
  returnedCount: z.number().int().nullable().describe("Quantidade na resposta, quando for uma coleção."),
  sample: z.array(z.record(z.string(), z.json())).describe("Até cinco itens com campos de catálogo permitidos e sanitizados."),
  coverage: z.literal("diagnostic_sample_only").describe("A amostra não comprova cobertura completa."),
});
export const catalogProbeMaxBytes = 128 * 1024;
export const catalogProbeOrigin = "https://beta-mcp-homolog.thngrns.chatgpt.site";
export const isCatalogProbeOrigin = (origin: string) => origin === catalogProbeOrigin;

type Route = typeof catalogProbeRoutes[number];
type ProbeResponse = { response: Response; bytes: Uint8Array | null };
type ProbeFetch = (url: URL) => Promise<ProbeResponse>;
const fields = new Set(["id", "name", "isActive", "baseStatus", "status", "justification", "category", "urgency", "categories", "urgencies", "statuses", "justifications", "requireJustification", "isJustificationRequired", "type", "ticketType", "defaultCategory", "defaultUrgency", "serviceId", "categoryId", "statusId"]);
type SafeValue = string | number | boolean | null | SafeRecord | SafeValue[];
type SafeRecord = { [key: string]: SafeValue };
function sampleRecord(value: unknown, secret: string, depth = 0): SafeRecord {
  if (!value || typeof value !== "object" || Array.isArray(value) || depth > 2) return {};
  const sanitize = (item: unknown, level: number): SafeValue | undefined => {
    if (typeof item === "string") return item.replaceAll(secret, "[redacted]").split("").map((character) => character.charCodeAt(0) < 32 ? " " : character).join("").slice(0, 160);
    if (typeof item === "number" && Number.isFinite(item) || typeof item === "boolean" || item === null) return item as number | boolean | null;
    if (level > 2) return undefined;
    if (Array.isArray(item)) return item.slice(0, 10).map((part) => sanitize(part, level + 1)).filter((part): part is SafeValue => part !== undefined);
    if (typeof item === "object") return sampleRecord(item, secret, level + 1);
    return undefined;
  };
  const result: SafeRecord = {};
  for (const [key, item] of Object.entries(value)) {
    if (!fields.has(key)) continue;
    const safe = sanitize(item, depth);
    if (safe !== undefined) result[key] = safe;
  }
  return result;
}
export async function probeCatalog(route: Route, token: string | undefined, fetcher: ProbeFetch, options: { top?: number; skip?: number; order_by_id?: boolean } = {}) {
  const base = { route, httpStatus: null as number | null, shape: "unknown" as const, returnedCount: null as number | null, sample: [], coverage: "diagnostic_sample_only" as const };
  if (!catalogProbeRoutes.includes(route) || !token) return { ...base, outcome: "unavailable" as const };
  const url = new URL("https://api.movidesk.com/public/v1/" + route);
  url.searchParams.set("token", token);
  url.searchParams.set("$top", String(options.top ?? 5));
  if (options.skip) url.searchParams.set("$skip", String(options.skip));
  if (options.order_by_id) url.searchParams.set("$orderby", "id asc");
  try {
    const { response, bytes } = await fetcher(url);
    const httpStatus = response.status;
    if (!response.ok) return { ...base, httpStatus, outcome: "http_error" as const };
    if (!bytes || bytes.byteLength > catalogProbeMaxBytes) return { ...base, httpStatus, outcome: "response_too_large" as const };
    let body: unknown;
    try { body = JSON.parse(new TextDecoder().decode(bytes)); }
    catch { return { ...base, httpStatus, outcome: "invalid_response" as const }; }
    const record = body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : null;
    const wrapped = record && [record.results, record.data, record.items].find(Array.isArray);
    const rows = Array.isArray(body) ? body : Array.isArray(wrapped) ? wrapped : null;
    const shape = Array.isArray(body) ? "array" as const : rows ? "wrapped_array" as const : record ? "object" as const : "other" as const;
    const sample = (rows ?? (record ? [record] : [])).slice(0, 5).map((row) => sampleRecord(row, token));
    return catalogProbeOutput.parse({ ...base, httpStatus, outcome: "ok", shape, returnedCount: rows?.length ?? null, sample });
  } catch (error) {
    const tooLarge = error instanceof Error && error.name === "MovideskPayloadTooLargeError";
    return { ...base, outcome: tooLarge ? "response_too_large" as const : "unavailable" as const };
  }
}

export function registerCatalogProbe(server: unknown, origin: string, fetcher: ProbeFetch) {
  if (!isCatalogProbeOrigin(origin)) return;
  const registrar = server as { registerTool: (name: string, config: unknown, handler: (args: z.infer<typeof catalogProbeInput>) => Promise<unknown>) => unknown };
  registrar.registerTool("movidesk_probe_catalog", {
    title: "Diagnosticar catálogos do Movidesk em homologação",
    description: "Diagnóstico temporário exclusivo da Homologação. Consulta uma rota fixa de status, urgências, categorias, serviços ou o caminho candidato de justificativas usando a credencial protegida do servidor. Retorna status HTTP, formato e até cinco itens sanitizados. Não consulta chamados nem altera dados. Uma amostra não comprova catálogo completo. Requer movidesk:read.",
    inputSchema: catalogProbeInput, outputSchema: catalogProbeOutput.shape,
    securitySchemes: [{ type: "oauth2", scopes: [OAUTH_SCOPE] }],
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async ({ route, ...options }: z.infer<typeof catalogProbeInput>) => {
    const structuredContent = await probeCatalog(route, process.env.MOVIDESK_TOKEN, fetcher, options);
    return { content: [{ type: "text", text: "Diagnóstico de catálogo concluído. Confira o resultado e a cobertura." }], structuredContent };
  });
}
