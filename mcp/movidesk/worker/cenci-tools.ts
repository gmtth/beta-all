import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CENCIHUB_READ_SCOPE } from "../app/oauth/clients";
import type { OAuthPrincipalAuthorization } from "../app/oauth/_lib";
import { mcpAuthorizationError } from "./oauth-auth-challenge";
import { CenciClient, CenciError, cenciBasesConfig } from "./cenci-client";

const machineId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER).describe("ID numérico da máquina na Cencihub.");
const stockFilters = z.object({
  grupo_produto: z.string().trim().min(1).max(120).optional().describe("Grupo exato do produto."),
  tipo_produto: z.string().trim().min(1).max(120).optional().describe("Tipo do produto."),
  marca: z.string().trim().min(1).max(120).optional().describe("Marca do produto."),
  estoque: z.string().trim().min(1).max(120).optional().describe("Identificador ou filtro de estoque aceito pela origem."),
});
const output = {
  data: z.json().describe("Dados operacionais da origem, com campos pessoais e de rede removidos."),
  truncated: z.boolean().describe("Indica limite de resposta ou páginas adicionais na origem."),
  pagination: z.record(z.string(), z.number().int()).nullable(),
  error: z.object({ code: z.string(), message: z.string(), traceId: z.string().uuid(), retryable: z.boolean(), status: z.number().int().optional() }).optional(),
};
const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;
const securitySchemes = [{ type: "oauth2" as const, scopes: [CENCIHUB_READ_SCOPE] }];
const sharedClient = new CenciClient();
const basesClient = new CenciClient(fetch, cenciBasesConfig);

function failure(error: unknown) {
  const code = error instanceof CenciError ? error.code : "INTERNAL_ERROR";
  const messages: Record<string, string> = {
    NOT_CONFIGURED: "A integração Cencihub não está configurada no servidor.",
    INVALID_ARGUMENT: "Informe ao menos um filtro de estoque ou uma página válida.",
    NOT_FOUND: "Registro não encontrado na Cencihub.",
    PERMISSION_DENIED: "A Cencihub recusou a autorização do serviço.",
    RATE_LIMITED: "A Cencihub limitou temporariamente as consultas.",
    UPSTREAM_UNAVAILABLE: "A Cencihub está indisponível ou não está configurada.",
    TIMEOUT: "A consulta à Cencihub excedeu o tempo limite.",
    INTERNAL_ERROR: "Não foi possível concluir a consulta à Cencihub.",
  };
  const detail = { code, message: messages[code], traceId: crypto.randomUUID(), retryable: ["RATE_LIMITED", "UPSTREAM_UNAVAILABLE", "TIMEOUT"].includes(code),
    ...(error instanceof CenciError && error.status ? { status: error.status } : {}) };
  return { isError: true as const, content: [{ type: "text" as const, text: detail.message }], structuredContent: { error: detail } };
}

export function registerCenciTools(server: Pick<McpServer, "registerTool">, options: {
  resource: string; authorize: () => Promise<OAuthPrincipalAuthorization>; client?: CenciClient; basesClient?: CenciClient;
}) {
  const client = options.client ?? sharedClient;
  const run = async (path: string, query: Record<string, string> = {}) => {
    try {
      const auth = await options.authorize();
      if (!auth.authorized) return mcpAuthorizationError(auth.error, options.resource, [CENCIHUB_READ_SCOPE]);
      const result = await client.get(path, query);
      return { content: [{ type: "text" as const, text: JSON.stringify(result) }], structuredContent: result };
    } catch (error) { return failure(error); }
  };
  server.registerTool("cenci_consultar_estoque", {
    title: "Consultar estoque Cencihub", description: "Consulta estoque por grupo, tipo, marca ou estoque. Informe ao menos um filtro. Confira pagination e truncated antes de generalizar os resultados. Somente leitura.",
    inputSchema: stockFilters, outputSchema: output, annotations, ...{ securitySchemes },
  }, async (args: z.infer<typeof stockFilters>) => {
    const query = Object.fromEntries(Object.entries(args).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
    if (!Object.keys(query).length) return failure(new CenciError("INVALID_ARGUMENT"));
    return run("/consulta-estoque", query);
  });
  const machineSchema = z.object({ maquinaId: machineId });
  for (const [name, title, description, suffix] of [
    ["cenci_consultar_maquina", "Consultar máquina", "Consulta os dados operacionais de uma máquina pelo ID.", ""],
    ["cenci_consultar_estoque_maquina", "Consultar estoque da máquina", "Consulta totais e posições de estoque da máquina.", "/estoque"],
    ["cenci_consultar_avarias", "Consultar avarias", "Consulta posições com avarias da máquina.", "/avarias"],
    ["cenci_consultar_ultimo_ressuprimento", "Consultar último ressuprimento", "Consulta o último ressuprimento sem identificar o operador.", "/ressuprimento/ultimo"],
    ["cenci_consultar_dashboard_maquina", "Consultar dashboard da máquina", "Consulta o resumo operacional da máquina.", "/dashboard"],
  ]) {
    server.registerTool(name, { title, description: description + " Informe o ID numérico da máquina na Cencihub. Confira truncated antes de interpretar os dados. A consulta exige cencihub:read e é somente leitura.",
      inputSchema: machineSchema, outputSchema: output, annotations, ...{ securitySchemes },
    }, async ({ maquinaId }: z.infer<typeof machineSchema>) => run("/maquina/" + maquinaId + suffix));
  }
  server.registerTool("cenci_listar_bases", {
    title: "Listar bases Cencihub",
    description: "Lista metadados das bases ativas exclusivamente na Cencihub de homologação. Retorna ID, nome e domínio; use next_page para continuar. Requer cencihub:read. A autenticação da rota web precisa ser aceita pela origem.",
    inputSchema: z.object({ page: z.number().int().min(1).max(100000).default(1).describe("Página solicitada, iniciando em 1.") }),
    outputSchema: {
      data: z.array(z.object({ id: z.number().int(), name: z.string(), domain: z.string().nullable() })).optional(),
      pagination: z.object({ current_page: z.number().int(), last_page: z.number().int(), total: z.number().int(), next_page: z.number().int().nullable() }).optional(),
      error: output.error,
    }, annotations, ...{ securitySchemes },
  }, async ({ page = 1 }: { page?: number }) => {
    try {
      const auth = await options.authorize();
      if (!auth.authorized) return mcpAuthorizationError(auth.error, options.resource, [CENCIHUB_READ_SCOPE]);
      const result = await (options.basesClient ?? basesClient).listBases(page);
      return { content: [{ type: "text" as const, text: JSON.stringify(result) }], structuredContent: result };
    } catch (error) { return failure(error); }
  });
  server.registerTool("cenci_listar_produtos", {
    title: "Listar produtos Cencihub", description: "Consulta a listagem de produtos disponibilizada pela API. Confira pagination e truncated; a API não documenta filtros de busca neste endpoint. Somente leitura.",
    inputSchema: z.object({}), outputSchema: output, annotations, ...{ securitySchemes },
  }, async () => run("/produtos"));
}
