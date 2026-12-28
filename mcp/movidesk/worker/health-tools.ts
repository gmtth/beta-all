import { z } from "zod";
import { checkMovideskConnection, checkSupabaseConnection, checkSupabaseRpc, type SupabaseRpcHealth } from "../app/integration-status";
import type { OAuthPrincipalAuthorization } from "../app/oauth/_lib";
import { CENCIHUB_READ_SCOPE, OAUTH_SCOPE, SUPPORTED_RESOURCE_SCOPES } from "../app/oauth/clients";
import { mcpAuthorizationError } from "./oauth-auth-challenge";
import { withToolSecuritySchemes } from "./tool-security-schemes";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

// The main MCP reports every functional resource scope. Cencihub uses its own resource.
const functionalScopes = SUPPORTED_RESOURCE_SCOPES.filter(scope => scope !== CENCIHUB_READ_SCOPE);
const healthCheckAnnotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

type HealthToolOptions = {
  resource: string;
  authorize: (scope: string) => Promise<OAuthPrincipalAuthorization>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

// Sites assigns its release number when a version is saved. The publishing
// workflow supplies that number to the runtime for the corresponding deployment.
export function sitesReleaseVersion(value: string | undefined): string {
  const number = value?.trim();
  return number && /^[1-9]\d*$/.test(number) && Number.isSafeInteger(Number(number))
    ? `v${number}`
    : "unknown";
}

export function registerHealthTools(server: McpServer, options: HealthToolOptions) {
  server.registerTool("iris_health_check", {
    title: "Diagnosticar a saúde do Íris MCP",
    description: "Diagnostica runtime, autenticação e integrações sem retornar tickets, pessoas, arquivos ou conteúdo de clientes. Além da conectividade, valida as RPCs essenciais com argumentos deliberadamente inválidos, que as funções rejeitam antes de consultar dados. Compartilhe traceId com o administrador para localizar o evento desta chamada.",
    inputSchema: { depth: z.enum(["basic", "deep"]).optional().describe("basic verifica conectividade; deep (padrão) também valida RPCs essenciais sem retornar dados.") },
    outputSchema: {
      status: z.enum(["healthy", "degraded"]).describe("Resumo das verificações executadas; consulte assessment para cobertura e limites."),
      assessment: z.object({
        depth: z.enum(["basic", "deep"]).describe("Profundidade executada."),
        result: z.enum(["checks_passed", "failed", "inconclusive"]).describe("Resultado dos probes executados."),
        reasons: z.array(z.string().describe("Código sanitizado de motivo ou limite.")).describe("Motivos e limites de cobertura."),
      }).describe("Cobertura e resultado das verificações executadas."),
      traceId: z.string().uuid().describe("UUID para correlacionar esta chamada com o evento operacional no D1."),
      runtime: z.object({
        environment: z.enum(["production", "homologation", "development", "unknown"]).describe("Ambiente explicitamente declarado pelo servidor; unknown significa que IRIS_DEPLOYMENT_ENV não está configurado com um valor reconhecido."),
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
          status: z.enum(["online", "degraded", "unavailable", "not_checked", "dependency_available"]).describe("Resultado observado das operações essenciais de conhecimento; dependency_available é apenas conectividade no modo basic."),
          probe: z.enum(["rpc_validation", "supabase_connection_only", "not_checked"]).describe("Profundidade efetivamente executada."),
          checks: z.array(z.object({ operation: z.string().describe("Operação RPC verificada."), status: z.enum(["online", "offline"]).describe("Disponibilidade da RPC."), diagnostic: z.string().describe("Diagnóstico estável e sanitizado."), latencyMs: z.number().nullable().describe("Latência do probe ou null se não foi iniciado.") })).describe("Resultado individual de cada operação essencial."),
        }).describe("Disponibilidade de dependência para ferramentas de conhecimento."),
        workProcesses: z.object({
          status: z.enum(["online", "degraded", "unavailable", "not_checked", "dependency_available"]).describe("Resultado observado das operações essenciais de processos; dependency_available é apenas conectividade no modo basic."),
          probe: z.enum(["rpc_validation", "supabase_connection_only", "not_checked"]).describe("Profundidade efetivamente executada."),
          checks: z.array(z.object({ operation: z.string().describe("Operação RPC verificada."), status: z.enum(["online", "offline"]).describe("Disponibilidade da RPC."), diagnostic: z.string().describe("Diagnóstico estável e sanitizado."), latencyMs: z.number().nullable().describe("Latência do probe ou null se não foi iniciado.") })).describe("Resultado individual de cada operação essencial."),
        }).describe("Disponibilidade de dependência para ferramentas de processos."),
        feedback: z.object({
          status: z.enum(["dependency_available", "unavailable", "not_checked"]).describe("A dependência está acessível; a escrita de feedback não é executada como probe."),
          probe: z.literal("supabase_connection_only").describe("Probe não consulta nem grava eventos de feedback."),
          captureEnabled: z.boolean().describe("Indica se a captura de feedback está habilitada por configuração."),
        }).describe("Disponibilidade da dependência e estado da captura de feedback."),
      }).describe("Disponibilidade funcional observada e limites dos probes."),
    },
    ...withToolSecuritySchemes([{ type: "oauth2", scopes: [OAUTH_SCOPE] }]),
    annotations: healthCheckAnnotations,
  }, async (rawArgs: unknown, extra: unknown) => {
    const args = z.object({ depth: z.enum(["basic", "deep"]).optional() }).safeParse(rawArgs);
    if (!args.success) return { isError: true, content: [{ type: "text", text: "Informe depth como basic ou deep." }] };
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
    const declaredEnvironment = process.env.IRIS_DEPLOYMENT_ENV?.trim().toLowerCase();
    const environment = declaredEnvironment === "production" || declaredEnvironment === "homologation" || declaredEnvironment === "development"
      ? declaredEnvironment
      : "unknown";
    const depth = args.data.depth ?? "deep";
    const knowledgeChecks = depth === "deep" ? await Promise.all([
      checkSupabaseRpc("list_knowledge_sources_v1", { p_limit: 0, p_after_id: null }),
      checkSupabaseRpc("search_knowledge_v2", { p_query: "", p_limit: 1, p_offset: 0 }),
      checkSupabaseRpc("get_knowledge_record_v1", { p_record_id: 0, p_after_ordinal: null, p_limit: 1 }),
    ]) : [];
    const processChecks = depth === "deep" ? await Promise.all([
      checkSupabaseRpc("get_work_process_v1", { p_process_id: null, p_client_scope_key: null, p_item_limit: 1, p_item_cursor: null }),
      checkSupabaseRpc("list_work_processes_v1", { p_status: "__health_invalid__", p_limit: 1 }),
      checkSupabaseRpc("list_work_process_proposals_v1", { p_status: "__health_invalid__", p_limit: 1 }),
      // Invalid UUID text is rejected by PostgREST before the SQL function can SELECT proposal data.
      checkSupabaseRpc("get_work_process_proposal_v1", { p_proposal_id: "__iris_health_invalid_uuid__" }),
      checkSupabaseRpc("search_work_processes_v2", { p_query: "", p_client_scope_key: null, p_limit: 1, p_offset: 0, p_search_metadata: true }),
    ]) : [];
    const checksFor = (names: string[], values: Awaited<ReturnType<typeof checkSupabaseRpc>>[]) => values.map((check, index) => ({ operation: names[index], ...check }));
    const knowledgeOps = ["list_sources", "search", "get_record"];
    const processOps = ["get_process", "list_processes", "list_proposals", "get_proposal", "search"];
    const knowledgeUnavailable = knowledgeChecks.some((check) => check.status !== "online");
    const processUnavailable = processChecks.some((check) => check.status !== "online");
    const moduleStatus = (checks: SupabaseRpcHealth[], unavailable: boolean) => depth === "basic"
      ? (supabase.status === "online" ? "dependency_available" : "unavailable")
      : unavailable ? checks.some((check) => check.status === "online") ? "degraded" : "unavailable" : "online";
    const status = movidesk.status === "online" && supabase.status === "online" && permissionCheck === "complete"
      && !knowledgeUnavailable && !processUnavailable ? "healthy" : "degraded";
    const reasons: string[] = [];
    if (movidesk.status !== "online") reasons.push("movidesk_offline");
    if (supabase.status !== "online") reasons.push("supabase_offline");
    if (knowledgeUnavailable) reasons.push("knowledge_rpc_failed");
    if (processUnavailable) reasons.push("work_process_rpc_failed");
    const failed = reasons.length > 0;
    if (permissionCheck !== "complete") reasons.push("permission_check_partial");
    if (depth === "basic") reasons.push("rpc_not_checked");
    reasons.push("feedback_write_not_checked");
    const assessment = { depth, result: failed ? "failed" as const : permissionCheck !== "complete" ? "inconclusive" as const : "checks_passed" as const, reasons };
    const structuredContent = {
      status, assessment,
      traceId,
      runtime: { environment, version: sitesReleaseVersion(process.env.IRIS_SITES_VERSION) },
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
        knowledge: { status: moduleStatus(knowledgeChecks, knowledgeUnavailable), probe: depth === "deep" ? "rpc_validation" as const : "supabase_connection_only" as const, checks: checksFor(knowledgeOps, knowledgeChecks) },
        workProcesses: { status: moduleStatus(processChecks, processUnavailable), probe: depth === "deep" ? "rpc_validation" as const : "supabase_connection_only" as const, checks: checksFor(processOps, processChecks) },
        feedback: { status: depth === "basic" ? (supabase.status === "online" ? "dependency_available" as const : "unavailable" as const) : "not_checked" as const, probe: "supabase_connection_only" as const, captureEnabled: process.env.FEEDBACK_CAPTURE_ENABLED === "true" },
      },
    };
    return {
      content: [{ type: "text", text: JSON.stringify({ assessment, traceId, status, runtime: structuredContent.runtime }) }],
      structuredContent,
    };
  });
}
