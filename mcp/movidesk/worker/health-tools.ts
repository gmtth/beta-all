import { z } from "zod";
import { checkMovideskConnection, checkSupabaseConnection } from "../app/integration-status";
import type { OAuthPrincipalAuthorization } from "../app/oauth/_lib";
import { FEEDBACK_WRITE_SCOPE, KNOWLEDGE_READ_SCOPE, KNOWLEDGE_WRITE_SCOPE, OAUTH_SCOPE } from "../app/oauth/clients";
import { mcpAuthorizationError } from "./oauth-auth-challenge";
import { MCP_SERVER_INFO } from "./mcp-identity";
import { withToolSecuritySchemes } from "./tool-security-schemes";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

const functionalScopes = [OAUTH_SCOPE, KNOWLEDGE_READ_SCOPE, KNOWLEDGE_WRITE_SCOPE, FEEDBACK_WRITE_SCOPE] as const;
const healthCheckAnnotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

type HealthToolOptions = {
  resource: string;
  authorize: (scope: string) => Promise<OAuthPrincipalAuthorization>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function registerHealthTools(server: McpServer, options: HealthToolOptions) {
  server.registerTool("iris_health_check", {
    title: "Diagnosticar a saúde do Íris MCP",
    description: "Diagnostica o runtime e as integrações sem consultar tickets, pessoas, arquivos ou conteúdo de clientes. Mostra somente se a conexão está configurada/disponível, permissões efetivas do token atual e capacidades MCP conhecidas. A checagem Movidesk filtra um ID de ticket negativo sem correspondência e seleciona apenas o ID; o Supabase valida a API sem buscar registros. Módulos sobre Supabase indicam conectividade compartilhada, não disponibilidade de cada RPC. Compartilhe traceId com o administrador para localizar o evento desta chamada.",
    inputSchema: {},
    outputSchema: {
      status: z.enum(["healthy", "degraded"]).describe("Resumo geral; degraded indica dependência offline ou verificação parcial."),
      traceId: z.string().uuid().describe("UUID para correlacionar esta chamada com o evento operacional no D1."),
      runtime: z.object({
        environment: z.enum(["production", "development", "unknown"]).describe("Ambiente de execução declarado pelo servidor."),
        version: z.string().describe("Versão publicada da aplicação MCP."),
      }).describe("Identidade não sensível do runtime."),
      protocol: z.object({
        supportedVersions: z.array(z.string().describe("Identificador de versão MCP aceita pelo runtime.")).describe("Versões anunciadas/atendidas pelo runtime."),
        capabilities: z.array(z.string().describe("Nome de uma capacidade registrada no runtime.")).describe("Capacidades MCP registradas; Tasks dependem também da capacidade declarada pelo cliente."),
      }).describe("Versões e capacidades MCP declaradas pelo runtime."),
      authentication: z.object({
        status: z.literal("authenticated").describe("A identidade e o scope mínimo desta ferramenta foram validados."),
        permissionCheck: z.enum(["complete", "partial"]).describe("partial significa que uma ou mais verificações de scopes não puderam ser concluídas."),
        effectiveScopes: z.array(z.string().describe("Scope funcional concedido para a identidade autenticada atual.")).describe("Scopes funcionais efetivamente autorizados; não inclui credenciais."),
      }).describe("Resultado sanitizado de autenticação e autorização."),
      dependencies: z.object({
        d1: z.object({
          status: z.literal("available").describe("D1 esteve disponível para validar a identidade nesta chamada."),
          evidence: z.literal("current OAuth identity was validated").describe("Evidência limitada à validação OAuth; não é um probe geral de consultas D1."),
        }).describe("Estado da validação OAuth armazenada no D1."),
        movidesk: z.object({
          status: z.enum(["online", "offline"]).describe("Resultado da chamada de probe sem correspondências esperadas."),
          configured: z.boolean().describe("Indica se o token de serviço está configurado, sem revelar seu valor."),
          latencyMs: z.number().nullable().describe("Duração do probe em milissegundos ou null se não foi iniciado."),
          diagnostic: z.string().describe("Código estável sanitizado, sem URL, token ou corpo da API."),
        }).describe("Conexão Movidesk verificada sem retornar dados de ticket ou pessoa."),
        supabase: z.object({
          status: z.enum(["online", "offline"]).describe("Resultado do probe PostgREST sem linhas retornadas."),
          configured: z.boolean().describe("Indica se URL e chave de serviço estão configuradas, sem revelá-las."),
          latencyMs: z.number().nullable().describe("Duração do probe em milissegundos ou null se não foi iniciado."),
          diagnostic: z.string().describe("Código estável sanitizado, sem URL, chave ou corpo da API."),
        }).describe("Conexão Supabase verificada sem retornar registros."),
      }).describe("Estado e evidência sanitizada das dependências."),
      modules: z.object({
        movidesk: z.object({
          status: z.enum(["online", "offline"]).describe("Repete o resultado da dependência usada pelo módulo."),
          configured: z.boolean().describe("Indica se a credencial está configurada, sem expor seu valor."),
        }).describe("Disponibilidade observada para operações Movidesk."),
        knowledge: z.object({
          status: z.enum(["dependency_available", "unavailable"]).describe("dependency_available confirma conectividade compartilhada, não cada RPC."),
          probe: z.literal("supabase_connection_only").describe("Probe não executa pesquisa nem lê registros da base."),
        }).describe("Disponibilidade de dependência para ferramentas de conhecimento."),
        workProcesses: z.object({
          status: z.enum(["dependency_available", "unavailable"]).describe("dependency_available confirma conectividade compartilhada, não cada RPC."),
          probe: z.literal("supabase_connection_only").describe("Probe não consulta processos nem executa RPCs."),
        }).describe("Disponibilidade de dependência para ferramentas de processos."),
        feedback: z.object({
          status: z.enum(["dependency_available", "unavailable"]).describe("dependency_available confirma conectividade compartilhada, não cada RPC."),
          probe: z.literal("supabase_connection_only").describe("Probe não consulta nem grava eventos de feedback."),
          captureEnabled: z.boolean().describe("Indica se a captura de feedback está habilitada por configuração."),
        }).describe("Disponibilidade da dependência e estado da captura de feedback."),
      }).describe("Disponibilidade funcional observada e limites dos probes."),
    },
    ...withToolSecuritySchemes([{ type: "oauth2", scopes: [OAUTH_SCOPE] }]),
    annotations: healthCheckAnnotations,
  }, async (_args: unknown, extra: unknown) => {
    let authorization: OAuthPrincipalAuthorization;
    try { authorization = await options.authorize(OAUTH_SCOPE); }
    catch { return { isError: true, content: [{ type: "text", text: "Não foi possível verificar a autorização para executar o diagnóstico." }] }; }
    if (!authorization.authorized) return mcpAuthorizationError(authorization.error, options.resource, [OAUTH_SCOPE]);

    const scopeResults = await Promise.all(functionalScopes.map(async (scope) => {
      if (scope === OAUTH_SCOPE) return [scope, true] as const;
      try {
        const result = await options.authorize(scope);
        return [scope, result.authorized] as const;
      } catch {
        return [scope, null] as const;
      }
    }));
    const permissionCheck = scopeResults.every(([, enabled]) => enabled !== null) ? "complete" : "partial";
    const effectiveScopes = scopeResults.filter(([, enabled]) => enabled === true).map(([scope]) => scope);

    let movidesk: Awaited<ReturnType<typeof checkMovideskConnection>>;
    let supabase: Awaited<ReturnType<typeof checkSupabaseConnection>>;
    try {
      [movidesk, supabase] = await Promise.all([checkMovideskConnection(), checkSupabaseConnection()]);
    } catch {
      return { isError: true, content: [{ type: "text", text: "Não foi possível concluir o diagnóstico das dependências." }] };
    }

    const traceId = isRecord(extra) && typeof extra.traceId === "string" && z.string().uuid().safeParse(extra.traceId).success
      ? extra.traceId
      : crypto.randomUUID();
    const environment = process.env.NODE_ENV === "production" ? "production" : process.env.NODE_ENV === "development" ? "development" : "unknown";
    const supabaseModuleStatus = supabase.status === "online" ? "dependency_available" : "unavailable";
    const status = movidesk.status === "online" && supabase.status === "online" && permissionCheck === "complete" ? "healthy" : "degraded";
    const structuredContent = {
      status,
      traceId,
      runtime: { environment, version: MCP_SERVER_INFO.version },
      protocol: {
        supportedVersions: ["2026-07-28", "legacy"],
        capabilities: ["tools", "resources", "prompts", "resource_subscriptions", "tasks"],
      },
      authentication: { status: "authenticated" as const, permissionCheck, effectiveScopes },
      dependencies: {
        d1: { status: "available" as const, evidence: "current OAuth identity was validated" as const },
        movidesk: { status: movidesk.status, configured: movidesk.configured, latencyMs: movidesk.latencyMs, diagnostic: movidesk.diagnostic },
        supabase: { status: supabase.status, configured: supabase.configured, latencyMs: supabase.latencyMs, diagnostic: supabase.diagnostic },
      },
      modules: {
        movidesk: { status: movidesk.status, configured: movidesk.configured },
        knowledge: { status: supabaseModuleStatus, probe: "supabase_connection_only" as const },
        workProcesses: { status: supabaseModuleStatus, probe: "supabase_connection_only" as const },
        feedback: { status: supabaseModuleStatus, probe: "supabase_connection_only" as const, captureEnabled: process.env.FEEDBACK_CAPTURE_ENABLED === "true" },
      },
    };
    return {
      content: [{ type: "text", text: status === "healthy" ? `Runtime e conexões principais disponíveis. traceId: ${traceId}` : `Diagnóstico parcial: consulte os estados por dependência. traceId: ${traceId}` }],
      structuredContent,
    };
  });
}
