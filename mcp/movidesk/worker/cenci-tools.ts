import { openCenciSession } from "../app/oauth/cenci-session";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CENCIHUB_READ_SCOPE } from "../app/oauth/clients";
import type { OAuthPrincipal, OAuthPrincipalAuthorization } from "../app/oauth/_lib";
import { mcpAuthorizationError } from "./oauth-auth-challenge";
import { CenciClient, CenciError } from "./cenci-client";

const machineId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER).describe("ID numérico da máquina na Cencihub.");
const stockFilters = z.object({
  grupo_produto: z.string().trim().min(1).max(120).optional().describe("Grupo exato do produto."),
  tipo_produto: z.string().trim().min(1).max(120).optional().describe("Tipo do produto."),
  marca: z.string().trim().min(1).max(120).optional().describe("Marca do produto."),
  estoque: z.string().trim().min(1).max(120).optional().describe("Identificador ou filtro de estoque aceito pela origem."),
});
// Fixed paths from the Cencihub API inventory. No caller-supplied URLs.
const catalogPaths = {
  fornecedores: "/fornecedors", cargos: "/cargos", centros_custos: "/centro-custos", perfis: "/perfils", turnos: "/turnos",
  depositos: "/depositos",
  grupos_produtos: "/grupo-produtos",
  marcas: "/marcas",
  medidas: "/medidas",
  tipos_produtos: "/tipo-produtos",
  tipos_contratos: "/tipo-contratos",
  produtos_especificos: "/produto-especifico",
  vinculos_produto_perfil: "/produto-perfils",
  vinculos_produto_cargo: "/produto-cargos",
  motivos_entrada: "/motivo-entrada",
} as const;
const detailPaths = {
  fornecedores: "/fornecedors", cargos: "/cargos", centros_custos: "/centro-custos", perfis: "/perfils", turnos: "/turnos",
  depositos: "/depositos", grupos_produtos: "/grupo-produtos", marcas: "/marcas",
  medidas: "/medidas", tipos_produtos: "/tipo-produtos", tipos_contratos: "/tipo-contratos",
  produtos_especificos: "/produto-especifico", vinculos_produto_perfil: "/produto-perfils",
  vinculos_produto_cargo: "/produto-cargos", produtos: "/produtos", estoques: "/estoques",
} as const;
const operationPaths = { maquinas: "/maquina", estoques: "/estoques", entradas_estoque: "/entrada-estoque" } as const;
const catalogKind = z.enum(Object.keys(catalogPaths) as [keyof typeof catalogPaths, ...(keyof typeof catalogPaths)[]]);
const detailKind = z.enum(Object.keys(detailPaths) as [keyof typeof detailPaths, ...(keyof typeof detailPaths)[]]);
const operationKind = z.enum(Object.keys(operationPaths) as [keyof typeof operationPaths, ...(keyof typeof operationPaths)[]]);
const errorSchema = z.object({ code: z.string(), message: z.string(), traceId: z.string().uuid(), retryable: z.boolean(), status: z.number().int().optional() });
const output = {
  data: z.json().optional().describe("Dados operacionais da origem, com campos pessoais e de rede removidos."),
  truncated: z.boolean().optional().describe("Indica limite de resposta ou páginas adicionais na origem."),
  pagination: z.record(z.string(), z.number().int()).nullable().optional(),
  error: errorSchema.optional().describe("Falha sanitizada quando a consulta não é concluída."),
};
const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;
const securitySchemes = [{ type: "oauth2" as const, scopes: [CENCIHUB_READ_SCOPE] }];
const sharedClient = new CenciClient();

function failure(error: unknown, traceId: string = crypto.randomUUID()) {
  const code = error instanceof CenciError ? error.code : "INTERNAL_ERROR";
  const messages: Record<string, string> = {
    CENCI_SESSION_EXPIRED: "Reconecte o servidor Cencihub HML em /cenci/mcp/ para renovar a sessão.",
    NOT_CONFIGURED: "A integração Cencihub não está configurada no servidor.",
    INVALID_ARGUMENT: "Informe parâmetros válidos para a consulta.",
    NOT_FOUND: "Registro não encontrado na Cencihub.",
    PERMISSION_DENIED: "A Cencihub recusou a autorização do serviço.",
    RATE_LIMITED: "A Cencihub limitou temporariamente as consultas.",
    UPSTREAM_UNAVAILABLE: "A Cencihub está indisponível ou não está configurada.",
    TIMEOUT: "A consulta à Cencihub excedeu o tempo limite.",
    INTERNAL_ERROR: "Não foi possível concluir a consulta à Cencihub.",
  };
  const detail = { code, message: messages[code], traceId, retryable: ["RATE_LIMITED", "UPSTREAM_UNAVAILABLE", "TIMEOUT"].includes(code),
    ...(error instanceof CenciError && error.status ? { status: error.status } : {}) };
  return { isError: true as const, content: [{ type: "text" as const, text: detail.message }], structuredContent: { error: detail } };
}

export function registerCenciTools(server: Pick<McpServer, "registerTool">, options: {
  resource: string; authorize: () => Promise<OAuthPrincipalAuthorization>; client?: CenciClient; accessToken?: string;
  getSession?: (principal: OAuthPrincipal) => Promise<string | null>;
}) {
  const client = options.client ?? sharedClient;
  const sessionToken = async () => {
    const auth = await options.authorize();
    if (!auth.authorized) return { ok: false, authorizationError: mcpAuthorizationError(auth.error, options.resource, [CENCIHUB_READ_SCOPE]) } as const;
    const session = options.getSession ? await options.getSession(auth.principal)
      : await openCenciSession(options.accessToken ?? "", "access", process.env.CENCI_SESSION_KEY,
        { userId: auth.principal.userId, resource: options.resource });
    const token = typeof session === "string" ? session : session?.token;
    if (!auth.principal.userId || !token) throw new CenciError("CENCI_SESSION_EXPIRED");
    return { ok: true, token } as const;
  };
  const run = async (path: string, query: Record<string, string> = {}) => {
    try {
      const session = await sessionToken();
      if (!session.ok) return session.authorizationError;
      const result = await client.get(path, query, session.token);
      return { content: [{ type: "text" as const, text: JSON.stringify(result) }], structuredContent: result };
    } catch (error) { return failure(error); }
  };
  server.registerTool("cenci_health_check", {
    title: "Diagnosticar Cencihub",
    description: "Verifica a sessão e a conectividade com a Cencihub HML usando um ID inválido de teste. Não retorna registros. Uma origem acessível não comprova acesso a todos os cadastros. Use traceId para rastrear a execução.",
    inputSchema: z.object({}),
    outputSchema: {
      status: z.enum(["healthy", "degraded"]).optional().describe("Estado observado do diagnóstico."),
      environment: z.literal("homologation").optional().describe("Ambiente consultado."),
      session: z.literal("validated").optional().describe("Sessão individual validada pelo servidor."),
      upstream: z.enum(["reachable", "inconclusive"]).optional().describe("404 e 422 são inconclusivos sobre a autorização na origem."),
      latencyMs: z.number().nonnegative().optional().describe("Tempo do probe em milissegundos."),
      traceId: z.string().uuid().optional().describe("Identificador da execução."),
      error: errorSchema.optional().describe("Falha sanitizada do diagnóstico."),
    },
    annotations, ...{ securitySchemes },
  }, async (_args, extra) => {
    const suppliedTrace = (extra as unknown as { traceId?: unknown })?.traceId;
    const traceId = z.string().uuid().safeParse(suppliedTrace).success ? suppliedTrace as string : crypto.randomUUID();
    try {
      const session = await sessionToken();
      if (!session.ok) return session.authorizationError;
      const start = performance.now();
      const upstream = await client.probe(session.token);
      const result = { status: upstream === "reachable" ? "healthy" : "degraded", environment: "homologation", session: "validated",
        upstream, latencyMs: Math.round(performance.now() - start), traceId };
      return { content: [{ type: "text" as const, text: JSON.stringify(result) }], structuredContent: result };
    } catch (error) { return failure(error, traceId); }
  });
  server.registerTool("cenci_consultar_estoque", {
    title: "Consultar estoque Cencihub", description: "Consulta estoque com filtros opcionais por grupo, tipo, marca ou estoque. Confira pagination e truncated antes de generalizar os resultados. Somente leitura.",
    inputSchema: stockFilters, outputSchema: output, annotations, ...{ securitySchemes },
  }, async (args: z.infer<typeof stockFilters>) => {
    const query = Object.fromEntries(Object.entries(args).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
    return run("/consulta-estoque", query);
  });
  const machineSchema = z.object({ maquinaId: machineId });
  for (const [name, title, description, suffix] of [
    ["cenci_consultar_maquina", "Consultar máquina", "Consulta os dados operacionais de uma máquina pelo ID.", ""],
    ["cenci_consultar_produtos_maquina", "Consultar produtos da máquina", "Consulta produtos e posições vinculados à máquina.", "/produtos"],
    ["cenci_consultar_estoque_maquina", "Consultar estoque da máquina", "Consulta totais e posições de estoque da máquina.", "/estoque"],
    ["cenci_consultar_avarias", "Consultar avarias", "Consulta posições com avarias da máquina.", "/avarias"],
    ["cenci_consultar_ultimo_ressuprimento", "Consultar último ressuprimento", "Consulta o último ressuprimento sem identificar o operador.", "/ressuprimento/ultimo"],
    ["cenci_consultar_dashboard_maquina", "Consultar dashboard da máquina", "Consulta o resumo operacional da máquina.", "/dashboard"],
  ]) {
    server.registerTool(name, { title, description: description + " Informe o ID numérico da máquina na Cencihub. Confira truncated antes de interpretar os dados. A consulta exige cencihub:read e é somente leitura.",
      inputSchema: machineSchema, outputSchema: output, annotations, ...{ securitySchemes },
    }, async ({ maquinaId }: z.infer<typeof machineSchema>) => run("/maquina/" + maquinaId + suffix));
  }
  server.registerTool("cenci_listar_produtos", {
    title: "Listar produtos Cencihub", description: "Consulta a listagem de produtos disponibilizada pela API. Confira pagination e truncated. A API não documenta parâmetros de página ou busca neste endpoint. Se pagination for null, a completude é desconhecida. Somente leitura.",
    inputSchema: z.object({}), outputSchema: output, annotations, ...{ securitySchemes },
  }, async () => run("/produtos"));
  server.registerTool("cenci_listar_cadastros", {
    title: "Listar cadastros Cencihub",
    description: "Lista fornecedores, cargos, centros de custo, perfis, turnos, depósitos, grupos, marcas, medidas, tipos, produtos específicos, vínculos por perfil ou cargo e motivos de entrada. Escolha o cadastro. A API não documenta parâmetro de página. Confira pagination e truncated; pagination null indica completude desconhecida.",
    inputSchema: z.object({ cadastro: catalogKind.describe("Cadastro documentado a listar.") }),
    outputSchema: output, annotations, ...{ securitySchemes },
  }, async ({ cadastro }: { cadastro: keyof typeof catalogPaths }) => run(catalogPaths[cadastro]));
  server.registerTool("cenci_consultar_cadastro", {
    title: "Consultar cadastro Cencihub por ID",
    description: "Recupera um registro por ID numérico em um cadastro com endpoint de detalhe documentado. Inclui produtos e estoques. Use a listagem correspondente para obter o ID.",
    inputSchema: z.object({ cadastro: detailKind.describe("Tipo de registro."), id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).describe("ID numérico do registro.") }),
    outputSchema: output, annotations, ...{ securitySchemes },
  }, async ({ cadastro, id }: { cadastro: keyof typeof detailPaths; id: number }) => run(detailPaths[cadastro] + "/" + id));
  server.registerTool("cenci_listar_operacao", {
    title: "Listar máquinas e movimentações Cencihub",
    description: "Lista máquinas, estoques ou entradas de estoque. A API não documenta parâmetro de página nesta operação. Confira pagination e truncated; pagination null indica completude desconhecida. Para máquinas use cenci_listar_maquinas com paginação.",
    inputSchema: z.object({ operacao: operationKind.describe("Listagem operacional desejada.") }),
    outputSchema: output, annotations, ...{ securitySchemes },
  }, async ({ operacao }: { operacao: keyof typeof operationPaths }) => run(operationPaths[operacao]));

  server.registerTool("cenci_listar_maquinas", {
    title: "Pesquisar máquinas Cencihub",
    description: "Lista máquinas com paginação, filtro de status e busca textual por local. Use current_page e last_page para continuar. O padrão de status é ativo.",
    inputSchema: z.object({
      page: z.number().int().min(1).max(100000).default(1).describe("Página, iniciando em 1."),
      per_page: z.number().int().min(1).max(100).default(50).describe("Itens por página, de 1 a 100."),
      status: z.enum(["0", "1", "all"]).default("1").describe("Status: 0 inativo, 1 ativo, all todos."),
      search: z.string().trim().min(1).max(120).optional().describe("Busca textual no local da máquina."),
    }),
    outputSchema: output, annotations, ...{ securitySchemes },
  }, async ({ page = 1, per_page = 50, status = "1", search }: { page?: number; per_page?: number; status?: string; search?: string }) =>
    run("/maquina", { page: String(page), per_page: String(per_page), status, ...(search ? { search } : {}) }));

}
