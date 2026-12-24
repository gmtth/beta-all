import { z } from "zod";
import { createMcpToolError } from "./mcp-tool-error";
import { resolveClientScopeKey } from "../app/client-scope-key";
import { KNOWLEDGE_READ_SCOPE, KNOWLEDGE_WRITE_SCOPE } from "../app/oauth/clients";
import type { OAuthPrincipalAuthorization } from "../app/oauth/_lib";
import { mcpAuthorizationError } from "./oauth-auth-challenge";
import { withToolSecuritySchemes } from "./tool-security-schemes";
import { normalizeClientScopeKey, WorkProcessStoreError, type SupabaseWorkProcessStore, type WorkProcessProposalChange, type WorkProcessListEntry } from "./supabase-work-processes";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

const readOnlyAnnotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const proposalAnnotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const uuidSchema = z.string().uuid();
const clientScopeSchema = z.string().trim().min(1).max(120).nullable().optional().describe("Chave canônica retornada na leitura ou nome do cliente; null/ausente indica item geral. Use client_scope_key_format para desambiguar nomes e chaves legadas. Itens shareable não podem ter escopo de cliente.");
const clientScopeFormatSchema = z.enum(["key", "name"]).optional().describe("key preserva a chave fornecida; name normaliza o nome. Omitido reconhece chaves canônicas codificadas e normaliza nomes legados.");
const maxSearchOffset = 10_000;
const processLimitSchema = z.number().int().min(1).max(50).optional();
const processGetSchema = z.object({
  processId: uuidSchema.describe("UUID do processo obtido na pesquisa ou listagem."),
  client: z.string().trim().min(1).max(120).optional().describe("Nome exato do cliente quando autorizado; sem cliente, itens específicos de clientes são omitidos."),
  limit: processLimitSchema.describe("Itens aprovados por página (1–50; padrão 25)."),
  cursor: z.string().min(1).max(512).optional().describe("Cursor para continuar os itens deste processo; reutilize processo, cliente e limite."),
}).strict();
const processListSchema = z.object({
  status: z.enum(["active", "retired", "all"]).optional().describe("Filtra processos ativos, aposentados ou todos; padrão active."),
  limit: processLimitSchema.describe("Processos por página (1–50; padrão 20)."),
  cursor: z.string().min(1).max(512).optional().describe("Cursor de continuação da página anterior para o mesmo filtro e limite."),
}).strict();
const proposalGetSchema = z.object({ proposalId: uuidSchema.describe("UUID retornado ao enviar a proposta ou ao listá-la.") }).strict();
const proposalListSchema = z.object({
  status: z.enum(["pending", "approved", "rejected", "all"]).optional().describe("Estado da proposta; padrão pending. all inclui os três estados."),
  limit: z.number().int().min(1).max(50).optional().describe("Propostas por página (1–50; padrão 20)."),
  cursor: z.string().min(1).max(512).optional().describe("Cursor da página anterior para o mesmo status e limite."),
}).strict();
const classificationSchema = z.enum(["internal", "shareable"]).describe("internal restringe conteúdo à equipe autorizada; shareable é conteúdo aprovado para compartilhamento conforme as regras da base.");
const itemKindSchema = z.enum(["rule", "step", "condition", "exception", "decision", "definition", "other"]).describe("Tipo do item de conhecimento: regra, etapa, condição, exceção, decisão, definição ou outro.");
const relationTypeSchema = z.enum(["related_to", "depends_on", "exception_to", "supersedes", "supports"]).describe("Relação entre processos: relacionado, depende, exceção, substitui ou sustenta.");
const processErrorSchema = z.object({
  code: z.enum(["UPSTREAM_UNAVAILABLE", "UNAUTHENTICATED", "PERMISSION_DENIED", "NOT_FOUND", "RATE_LIMITED", "TIMEOUT", "INTERNAL_ERROR"]).describe("Categoria estável da falha estruturada."),
  message: z.string().describe("Resumo seguro da falha para orientar a próxima ação."), origin: z.literal("knowledge_store").describe("Componente que originou a falha."), status: z.number().int().optional().describe("Status HTTP da origem, quando disponível."), retryable: z.boolean().describe("Indica se uma nova tentativa pode ser apropriada."),
  retryAfterSeconds: z.number().nullable().describe("Espera recomendada em segundos, ou null quando desconhecida."), traceId: z.string().uuid().describe("UUID para correlacionar a falha com a telemetria operacional."), details: z.record(z.string(), z.json()).describe("Detalhes adicionais sanitizados, sem credenciais ou respostas brutas."),
  partial: z.boolean().describe("Indica se somente parte do processamento foi concluída."), sideEffectsOccurred: z.boolean().describe("Indica se pode ter ocorrido algum efeito colateral."),
});
function processReadFailure(error: unknown, fallback: string) {
  const diagnostic = error instanceof WorkProcessStoreError ? error.diagnostic : "unexpected";
  const code = diagnostic === "invalid_credentials" ? "UNAUTHENTICATED"
    : diagnostic === "permission_denied" ? "PERMISSION_DENIED"
      : diagnostic === "rate_limited" ? "RATE_LIMITED"
        : diagnostic === "timeout" ? "TIMEOUT"
          : diagnostic === "rpc_not_found" || diagnostic === "configuration_missing" || diagnostic === "network_error" || diagnostic === "service_error" || diagnostic === "rpc_unavailable" ? "UPSTREAM_UNAVAILABLE"
            : "INTERNAL_ERROR";
  const message = diagnostic === "rpc_not_found" ? "A operação de processos de trabalho não está implantada. Peça ao administrador para aplicar a migration pendente."
    : diagnostic === "permission_denied" || diagnostic === "invalid_credentials" ? "A base de processos recusou a autorização do serviço; peça ao administrador para revisar configuração e permissões."
      : diagnostic === "timeout" ? "A consulta de processos excedeu o tempo limite; tente novamente."
        : diagnostic === "rate_limited" ? "A base de processos limitou temporariamente a consulta; aguarde antes de tentar novamente."
          : fallback;
  return { isError: true, content: [{ type: "text" as const, text: message }], structuredContent: { error: createMcpToolError({
    code, message, origin: "knowledge_store" as const, status: error instanceof WorkProcessStoreError ? error.status : undefined,
    retryable: ["rate_limited", "timeout", "network_error", "service_error", "rpc_unavailable"].includes(diagnostic),
    retryAfterSeconds: error instanceof WorkProcessStoreError ? error.retryAfterSeconds : null,
    details: { diagnostic },
  }) } };
}

function processSubmitFailure(error: unknown) {
  const diagnostic = error instanceof WorkProcessStoreError ? error.diagnostic : "unexpected";
  const uncertain = ["timeout", "network_error", "service_error", "rpc_unavailable", "invalid_response", "unexpected"].includes(diagnostic);
  const code = diagnostic === "timeout" ? "TIMEOUT"
    : diagnostic === "rate_limited" ? "RATE_LIMITED"
    : diagnostic === "permission_denied" ? "PERMISSION_DENIED"
    : diagnostic === "invalid_credentials" ? "UNAUTHENTICATED"
    : diagnostic === "payload_too_large" ? "INTERNAL_ERROR"
    : "UPSTREAM_UNAVAILABLE";
  const message = uncertain
    ? "Não foi possível registrar a proposta com resultado confirmado. Confira o painel antes de repetir e mantenha a mesma idempotency_key."
    : "Não foi possível registrar a proposta na base compartilhada.";
  return { isError: true, content: [{ type: "text" as const, text: message }], structuredContent: {
    error: createMcpToolError({
      code, message, origin: "knowledge_store" as const,
      status: error instanceof WorkProcessStoreError ? error.status : undefined,
      retryable: false,
      retryAfterSeconds: error instanceof WorkProcessStoreError ? error.retryAfterSeconds : null,
      details: { diagnostic }, sideEffectsOccurred: uncertain,
    }),
  } };
}

const addItemSchema = z.object({
  operation: z.literal("add_item").describe("Adiciona um novo item ao processo alvo."), item_kind: itemKindSchema, content: z.string().trim().min(1).max(4000).describe("Texto completo e atômico do item, sem misturar regras independentes."),
  classification: classificationSchema, client_scope_key: clientScopeSchema, client_scope_key_format: clientScopeFormatSchema,
}).strict();
const updateItemSchema = z.object({
  operation: z.literal("update_item").describe("Atualiza item existente sem sobrescrever revisão concorrente."), target_item_id: uuidSchema.describe("UUID do item existente a atualizar."), base_revision_number: z.number().int().min(1).describe("Revisão atual observada na busca; protege contra edição obsoleta."),
  content: z.string().trim().min(1).max(4000).describe("Novo conteúdo completo do item."), classification: classificationSchema, client_scope_key: clientScopeSchema, client_scope_key_format: clientScopeFormatSchema,
}).strict();
const retireItemSchema = z.object({
  operation: z.literal("retire_item").describe("Propõe aposentar um item existente."), target_item_id: uuidSchema.describe("UUID do item existente a aposentar."), base_revision_number: z.number().int().min(1).describe("Revisão atual observada; evita aposentar uma versão que mudou."),
}).strict();
const confirmItemSchema = z.object({
  operation: z.literal("confirm_item").describe("Propõe confirmar item que já foi revisado."), target_item_id: uuidSchema.describe("UUID do item existente a confirmar."), base_revision_number: z.number().int().min(1).describe("Revisão atual observada na busca."),
}).strict();
const retireProcessSchema = z.object({ operation: z.literal("retire_process").describe("Propõe aposentar o processo inteiro; deve ser a única mudança da proposta.") }).strict();
const linkProcessSchema = z.object({
  operation: z.literal("link_process").describe("Propõe criar relação entre processos."), related_process_id: uuidSchema.describe("UUID do outro processo relacionado."), relation_type: relationTypeSchema,
}).strict();
const unlinkProcessSchema = z.object({
  operation: z.literal("unlink_process").describe("Propõe remover uma relação entre processos."), related_process_id: uuidSchema.describe("UUID do outro processo relacionado."), relation_type: relationTypeSchema,
}).strict();
const changeSchema = z.discriminatedUnion("operation", [addItemSchema, updateItemSchema, retireItemSchema, confirmItemSchema, retireProcessSchema, linkProcessSchema, unlinkProcessSchema]);
const searchSchema = z.object({
  query: z.string().trim().min(3).max(500).describe("Pergunta ou problema de processo em linguagem natural; busca lexical nos metadados genéricos do processo e no conteúdo aprovado visível ao escopo informado."),
  client: z.string().trim().min(1).max(120).optional().describe("Nome exato do cliente quando conhecido; restringe a esse cliente e itens gerais. Omitido busca somente itens gerais."),
  limit: z.number().int().min(1).max(10).optional().describe("Máximo de itens aprovados retornados (1–10; padrão 8)."),
  cursor: z.string().min(1).max(512).optional().describe("Cursor devolvido pela página anterior. Reutilize com a mesma consulta e o mesmo cliente; para mudar filtros, inicie uma nova busca."),
}).strict();

type WorkProcessSearchCursor = { version: 1; fingerprint: string; offset: number };
type ProcessCursor = { version: 1; fingerprint: string; key: string; id: string };
type ProposalCursor = { version: 1; fingerprint: string; priority: number; createdAt: string; id: string };

async function processFingerprint(value: unknown): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value))));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function encodeProcessCursor(cursor: ProcessCursor): string {
  const bytes = new TextEncoder().encode(JSON.stringify(cursor));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function decodeProcessCursor(value: string): ProcessCursor | null {
  if (value.length > 512 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4));
    const parsed = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)))) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const cursor = parsed as Record<string, unknown>;
    if (Object.keys(cursor).sort().join(",") !== "fingerprint,id,key,version" || cursor.version !== 1
      || typeof cursor.fingerprint !== "string" || !/^[a-f0-9]{64}$/.test(cursor.fingerprint)
      || typeof cursor.key !== "string" || cursor.key.length > 180
      || typeof cursor.id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(cursor.id)) return null;
    return cursor as ProcessCursor;
  } catch { return null; }
}
function encodeProposalCursor(cursor: ProposalCursor): string {
  const bytes = new TextEncoder().encode(JSON.stringify(cursor));
  let binary = ""; for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function decodeProposalCursor(value: string): ProposalCursor | null {
  if (value.length > 512 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4));
    const parsed = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)))) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const cursor = parsed as Record<string, unknown>;
    if (Object.keys(cursor).sort().join(",") !== "createdAt,fingerprint,id,priority,version" || cursor.version !== 1
      || typeof cursor.fingerprint !== "string" || !/^[a-f0-9]{64}$/.test(cursor.fingerprint)
      || (cursor.priority !== 0 && cursor.priority !== 1) || typeof cursor.createdAt !== "string"
      || !Number.isFinite(Date.parse(cursor.createdAt))
      || typeof cursor.id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(cursor.id)) return null;
    return cursor as ProposalCursor;
  } catch { return null; }
}

async function searchFingerprint(query: string, clientScopeKey: string | null): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify({ query, clientScopeKey }));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function encodeSearchCursor(cursor: WorkProcessSearchCursor): string {
  const bytes = new TextEncoder().encode(JSON.stringify(cursor));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeSearchCursor(value: string): WorkProcessSearchCursor | null {
  if (value.length > 512 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const cursor = parsed as Record<string, unknown>;
    if (Object.keys(cursor).sort().join(",") !== "fingerprint,offset,version"
      || cursor.version !== 1 || typeof cursor.fingerprint !== "string"
      || !/^[a-f0-9]{64}$/.test(cursor.fingerprint)
      || !Number.isSafeInteger(cursor.offset) || (cursor.offset as number) < 1 || (cursor.offset as number) > maxSearchOffset) {
      return null;
    }
    return cursor as WorkProcessSearchCursor;
  } catch {
    return null;
  }
}
const proposalSchema = z.object({
  target_process_id: uuidSchema.optional().describe("UUID do processo existente a alterar; omita para propor um novo processo."),
  proposed_process_title: z.string().trim().min(1).max(180).optional().describe("Título obrigatório para processo novo; proibido ao editar processo existente."),
  proposed_process_summary: z.string().trim().min(1).max(1200).optional().describe("Obrigatório ao criar processo novo: síntese curta e fiel das mudanças propostas, sem acrescentar regras não ensinadas pelo analista. Não envie ao editar processo existente."),
  change_summary: z.string().trim().min(1).max(1200).describe("Resumo conciso da justificativa e das mudanças propostas."),
  idempotency_key: uuidSchema.describe("UUID único desta tentativa lógica; reutilize somente ao repetir a mesma proposta após falha incerta."),
  changes: z.array(changeSchema).min(1).max(30).describe("Uma ou mais alterações estruturadas. Operações e IDs devem corresponder ao processo e às evidências consultadas."),
}).strict().superRefine((proposal, context) => {
  if (!proposal.target_process_id && !proposal.proposed_process_title) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "proposed_process_title is required for a new process" });
  }
  if (!proposal.target_process_id && !proposal.proposed_process_summary) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["proposed_process_summary"], message: "proposed_process_summary is required for a new process" });
  }
  if (proposal.target_process_id && (proposal.proposed_process_title || proposal.proposed_process_summary)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "process metadata cannot be changed in an item proposal" });
  }
  if (!proposal.target_process_id && proposal.changes.some(({ operation }) => ["update_item", "retire_item", "confirm_item", "retire_process", "link_process", "unlink_process"].includes(operation))) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "existing-process operation needs target_process_id" });
  }
  if (proposal.changes.some(({ operation }) => operation === "retire_process") && proposal.changes.length !== 1) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "retire_process must be the only change" });
  }
  for (const [index, change] of proposal.changes.entries()) {
    if ((change.operation === "add_item" || change.operation === "update_item")
      && change.client_scope_key_format && !change.client_scope_key) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["changes", index, "client_scope_key"], message: "scope format requires a client scope" });
    }
    if ((change.operation === "add_item" || change.operation === "update_item")
      && change.classification === "shareable" && change.client_scope_key) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["changes", index, "client_scope_key"], message: "shareable items cannot have a client scope" });
    }
  }
});

type WorkProcessToolOptions = {
  resource: string;
  authorizeRead: () => Promise<OAuthPrincipalAuthorization>;
  authorizeWrite: () => Promise<OAuthPrincipalAuthorization>;
};

export function registerWorkProcessTools(server: McpServer, store: SupabaseWorkProcessStore, options: WorkProcessToolOptions) {
  server.registerTool("work_process_get", {
    title: "Consultar processo de trabalho",
    description: "Recupere por UUID o título e resumo genéricos do processo, itens aprovados vigentes e relações ativas de entrada e saída. Inclui processos ativos ou aposentados; revisões antigas e itens aposentados não são retornados. Conteúdo de cliente exige informar o cliente exato e só é incluído dentro do escopo correspondente; sem cliente, aparecem apenas itens gerais. O conjunto de itens é paginado, e complete/nextCursor indicam quando a recuperação terminou. Mudanças durante a paginação podem alterar páginas; reinicie após alterações. Processo existente sem itens visíveis retorna sucesso com lista vazia. Requer knowledge:read.",
    inputSchema: { processId: processGetSchema.shape.processId, client: processGetSchema.shape.client, limit: processGetSchema.shape.limit, cursor: processGetSchema.shape.cursor },
    outputSchema: {
      found: z.boolean().describe("Indica se o registro solicitado foi encontrado."), process: z.object({ processId: z.string().describe("UUID do processo."), title: z.string().describe("Título genérico do processo."), summary: z.string().describe("Resumo genérico do processo."), status: z.enum(["active", "retired"]).describe("Estado atual do processo ou da proposta, conforme o registro."), updatedAt: z.string().describe("Data da última atualização do processo.") }).nullable().describe("Metadados do processo solicitado, ou null quando não encontrado."),
      items: z.array(z.object({ itemId: z.string().describe("UUID do item de conhecimento."), itemKind: z.string().describe("Tipo funcional do item, como regra ou etapa."), revisionNumber: z.number().describe("Número da revisão aprovada do item."), content: z.string().describe("Conteúdo do item ou novo conteúdo proposto para ele."), classification: classificationSchema, clientScopeKey: z.string().nullable().describe("Chave do cliente do item, ou null para conteúdo geral."), approvedAt: z.string().describe("Data de aprovação da revisão."), lastConfirmedAt: z.string().nullable().describe("Data da última confirmação conhecida do item, ou null.") })).describe("Itens aprovados vigentes e visíveis no escopo solicitado."),
      relations: z.array(z.object({ relationId: z.string().describe("Identificador da relação entre processos."), direction: z.enum(["incoming", "outgoing"]).describe("incoming indica relação recebida e outgoing indica relação de saída."), relationType: relationTypeSchema.describe("Tipo de relação entre os processos."), relatedProcessId: z.string().describe("UUID do outro processo da relação."), relatedProcessTitle: z.string().describe("Título do outro processo da relação."), relatedProcessStatus: z.enum(["active", "retired"]).describe("Estado do outro processo da relação.") })).describe("Relações ativas de entrada e saída do processo."),
      returned: z.number().describe("Quantidade de itens nesta página."), hasMore: z.boolean().describe("Indica se existem resultados além desta página."), nextCursor: z.string().nullable().describe("Cursor opaco da próxima página, ou null quando não há continuação disponível."), complete: z.boolean().describe("Indica se a coleção solicitada foi percorrida até o fim."),
      error: processErrorSchema.optional().describe("Falha estruturada, presente quando a operação não foi concluída com sucesso."),
    },
    ...withToolSecuritySchemes([{ type: "oauth2", scopes: [KNOWLEDGE_READ_SCOPE] }]), annotations: readOnlyAnnotations,
  }, async (rawArgs: unknown) => {
    const parsed = processGetSchema.safeParse(rawArgs);
    if (!parsed.success) return { isError: true, content: [{ type: "text" as const, text: "Informe um UUID válido do processo e parâmetros de paginação válidos." }] };
    let authorization: OAuthPrincipalAuthorization;
    try { authorization = await options.authorizeRead(); }
    catch { return { isError: true, content: [{ type: "text" as const, text: "Não foi possível validar a autorização para consultar processos." }] }; }
    if (!authorization.authorized) return mcpAuthorizationError(authorization.error, options.resource, [KNOWLEDGE_READ_SCOPE]);
    try {
      const clientScopeKey = parsed.data.client ? normalizeClientScopeKey(parsed.data.client) : null;
      if (parsed.data.client && !clientScopeKey) return { isError: true, content: [{ type: "text" as const, text: "Não consegui identificar o cliente para restringir a consulta." }] };
      const limit = parsed.data.limit ?? 25;
      const fingerprint = await processFingerprint({ tool: "get", processId: parsed.data.processId, clientScopeKey, limit });
      const cursor = parsed.data.cursor ? decodeProcessCursor(parsed.data.cursor) : null;
      if (parsed.data.cursor && (!cursor || cursor.fingerprint !== fingerprint)) return { isError: true, content: [{ type: "text" as const, text: "O cursor é inválido ou pertence a outro processo, cliente ou limite. Reinicie sem cursor." }] };
      const record = await store.getProcess(parsed.data.processId, clientScopeKey, limit, cursor?.id ?? null);
      if (!record) return { content: [{ type: "text" as const, text: "Processo não encontrado." }], structuredContent: { found: false, process: null, items: [], relations: [], returned: 0, hasMore: false, nextCursor: null, complete: true } };
      const nextCursor = record.hasMoreItems && record.nextItemCursor ? encodeProcessCursor({ version: 1, fingerprint, key: "", id: record.nextItemCursor }) : null;
      return { content: [{ type: "text" as const, text: `Processo encontrado; ${record.items.length} item(ns) nesta página${record.hasMoreItems ? "; há mais itens para recuperar." : "."}` }],
        structuredContent: { found: true, process: { processId: record.processId, title: record.title, summary: record.summary, status: record.status, updatedAt: record.updatedAt }, items: record.items, relations: record.relations, returned: record.items.length, hasMore: record.hasMoreItems, nextCursor, complete: !record.hasMoreItems } };
    } catch (error) { return processReadFailure(error, "A leitura do processo está indisponível ou não configurada."); }
  });

  server.registerTool("work_process_list", {
    title: "Listar processos de trabalho",
    description: "Liste processos por status, ordenados pelo título genérico e UUID, com paginação por cursor. Títulos e resumos são visíveis à equipe; esta ferramenta não retorna itens nem conteúdo de clientes. Use work_process_get para ler um processo. Uma lista vazia indica que não há processos cadastrados nesse filtro. Requer knowledge:read.",
    inputSchema: { status: processListSchema.shape.status, limit: processListSchema.shape.limit, cursor: processListSchema.shape.cursor },
    outputSchema: { processes: z.array(z.object({ processId: z.string().describe("UUID do processo."), title: z.string().describe("Título genérico do processo."), summary: z.string().describe("Resumo genérico do processo."), status: z.enum(["active", "retired"]).describe("Estado atual do processo ou da proposta, conforme o registro."), updatedAt: z.string().describe("Data da última atualização do processo.") })).describe("Processos visíveis nesta página."), returned: z.number().describe("Quantidade de itens nesta página."), hasMore: z.boolean().describe("Indica se existem resultados além desta página."), nextCursor: z.string().nullable().describe("Cursor opaco da próxima página, ou null quando não há continuação disponível."), complete: z.boolean().describe("Indica se a coleção solicitada foi percorrida até o fim."), error: processErrorSchema.optional().describe("Falha estruturada, presente quando a operação não foi concluída com sucesso.") },
    ...withToolSecuritySchemes([{ type: "oauth2", scopes: [KNOWLEDGE_READ_SCOPE] }]), annotations: readOnlyAnnotations,
  }, async (rawArgs: unknown) => {
    const parsed = processListSchema.safeParse(rawArgs);
    if (!parsed.success) return { isError: true, content: [{ type: "text" as const, text: "Revise o status e o limite da lista de processos." }] };
    let authorization: OAuthPrincipalAuthorization;
    try { authorization = await options.authorizeRead(); }
    catch { return { isError: true, content: [{ type: "text" as const, text: "Não foi possível validar a autorização para listar processos." }] }; }
    if (!authorization.authorized) return mcpAuthorizationError(authorization.error, options.resource, [KNOWLEDGE_READ_SCOPE]);
    try {
      const status = parsed.data.status ?? "active"; const limit = parsed.data.limit ?? 20;
      const fingerprint = await processFingerprint({ tool: "list", status, limit });
      const cursor = parsed.data.cursor ? decodeProcessCursor(parsed.data.cursor) : null;
      if (parsed.data.cursor && (!cursor || cursor.fingerprint !== fingerprint || !cursor.key)) return { isError: true, content: [{ type: "text" as const, text: "O cursor é inválido ou pertence a outro filtro. Reinicie a lista sem cursor." }] };
      const rows: WorkProcessListEntry[] = await store.listProcesses(status, limit, cursor ? { title: cursor.key, id: cursor.id } : null);
      const hasMore = rows.length > limit; const processes = rows.slice(0, limit); const last = processes[processes.length - 1];
      const nextCursor = hasMore && last ? encodeProcessCursor({ version: 1, fingerprint, key: last.title, id: last.processId }) : null;
      return { content: [{ type: "text" as const, text: processes.length ? `${processes.length} processo(s) listado(s)${hasMore ? "; use o cursor para continuar." : "."}` : "Nenhum processo encontrado para esse filtro." }],
        structuredContent: { processes, returned: processes.length, hasMore, nextCursor, complete: !hasMore } };
    } catch (error) { return processReadFailure(error, "A lista de processos está indisponível ou não configurada."); }
  });

  const proposalOutput = z.object({
    proposalId: z.string().describe("UUID da proposta."), targetProcessId: z.string().nullable().describe("UUID do processo alvo, ou null para proposta de processo novo."), processTitle: z.string().describe("Título genérico do processo alvo ou proposto."), processSummary: z.string().describe("Resumo genérico do processo alvo ou proposto."),
    changeSummary: z.string().describe("Resumo da justificativa e das mudanças propostas."), status: z.enum(["pending", "approved", "rejected"]).describe("Estado atual do processo ou da proposta, conforme o registro."), createdByEmail: z.string().describe("E-mail do autor da proposta."),
    createdAt: z.string().describe("Data de criação da proposta."), decidedByEmail: z.string().nullable().describe("E-mail de quem decidiu a proposta, quando registrado."), decidedAt: z.string().nullable().describe("Data da decisão, quando registrada."), decisionNote: z.string().nullable().describe("Nota da decisão, quando registrada."),
    changes: z.array(z.object({ id: z.string().describe("Identificador da alteração proposta."), ordinal: z.number().describe("Ordem da alteração dentro da proposta."), operation: z.string().describe("Operação proposta para o processo ou item."), target_item_id: z.string().optional().describe("UUID do item alvo, quando a operação se refere a um item existente."),
      base_revision_number: z.number().optional().describe("Número da revisão do item usada como base da proposta."), item_kind: z.string().optional().describe("Tipo do item proposto, quando aplicável."), content: z.string().optional().describe("Conteúdo do item ou novo conteúdo proposto para ele."),
      classification: classificationSchema.optional(), client_scope_key: z.string().nullable().optional().describe("Chave do cliente do item proposto, ou null para conteúdo geral."),
      related_process_id: z.string().optional().describe("UUID do outro processo na relação proposta."), related_process_title: z.string().nullable().describe("Título do outro processo na relação proposta, quando disponível."), relation_type: z.string().optional().describe("Tipo da relação proposta entre processos."),
      base_revision_content: z.string().nullable().describe("Conteúdo da revisão usada como base, quando disponível.") })).describe("Alterações individuais propostas para revisão."),
  });

  server.registerTool("work_process_get_proposal", {
    title: "Consultar proposta de processo",
    description: "Recupere uma proposta pelo UUID, incluindo estado pendente/aprovada/recusada, autoria, resumo, alterações, revisão-base e decisão/motivo quando registrados. A proposta inexistente retorna found=false. Qualquer analista autorizado com knowledge:read pode consultar propostas de qualquer autor; esta leitura não aprova nem altera nada.",
    inputSchema: { proposalId: proposalGetSchema.shape.proposalId },
    outputSchema: { found: z.boolean().describe("Indica se o registro solicitado foi encontrado."), proposal: proposalOutput.nullable().describe("Proposta solicitada, ou null quando não encontrada."), error: processErrorSchema.optional().describe("Falha estruturada, presente quando a operação não foi concluída com sucesso.") },
    ...withToolSecuritySchemes([{ type: "oauth2", scopes: [KNOWLEDGE_READ_SCOPE] }]), annotations: readOnlyAnnotations,
  }, async (rawArgs: unknown) => {
    const parsed = proposalGetSchema.safeParse(rawArgs);
    if (!parsed.success) return { isError: true, content: [{ type: "text" as const, text: "Informe o UUID válido da proposta." }] };
    let authorization: OAuthPrincipalAuthorization;
    try { authorization = await options.authorizeRead(); }
    catch { return { isError: true, content: [{ type: "text" as const, text: "Não foi possível validar a autorização para consultar propostas." }] }; }
    if (!authorization.authorized) return mcpAuthorizationError(authorization.error, options.resource, [KNOWLEDGE_READ_SCOPE]);
    try {
      const proposal = await store.getProposal(parsed.data.proposalId);
      return { content: [{ type: "text" as const, text: proposal ? `Proposta ${proposal.status}.` : "Proposta não encontrada." }],
        structuredContent: { found: Boolean(proposal), proposal } };
    } catch (error) { return processReadFailure(error, "A consulta de propostas está indisponível."); }
  });

  server.registerTool("work_process_list_proposals", {
    title: "Listar propostas de processos",
    description: "Liste propostas pendentes, aprovadas, recusadas ou todas, com cursor estável e ordenação determinística. Inclui alterações, revisão-base e decisão/motivo quando registrados. Todos os analistas autorizados com knowledge:read podem consultar qualquer autor. hasMore/nextCursor indicam continuação; complete indica que a listagem terminou. Esta ferramenta é somente leitura; aprove/rejeite no fluxo humano de revisão.",
    inputSchema: { status: proposalListSchema.shape.status, limit: proposalListSchema.shape.limit, cursor: proposalListSchema.shape.cursor },
    outputSchema: { proposals: z.array(proposalOutput).describe("Propostas retornadas nesta página."), returned: z.number().describe("Quantidade de itens nesta página."), hasMore: z.boolean().describe("Indica se existem resultados além desta página."), nextCursor: z.string().nullable().describe("Cursor opaco da próxima página, ou null quando não há continuação disponível."), complete: z.boolean().describe("Indica se a coleção solicitada foi percorrida até o fim."), error: processErrorSchema.optional().describe("Falha estruturada, presente quando a operação não foi concluída com sucesso.") },
    ...withToolSecuritySchemes([{ type: "oauth2", scopes: [KNOWLEDGE_READ_SCOPE] }]), annotations: readOnlyAnnotations,
  }, async (rawArgs: unknown) => {
    const parsed = proposalListSchema.safeParse(rawArgs);
    if (!parsed.success) return { isError: true, content: [{ type: "text" as const, text: "Revise o status, limite e cursor da listagem de propostas." }] };
    let authorization: OAuthPrincipalAuthorization;
    try { authorization = await options.authorizeRead(); }
    catch { return { isError: true, content: [{ type: "text" as const, text: "Não foi possível validar a autorização para listar propostas." }] }; }
    if (!authorization.authorized) return mcpAuthorizationError(authorization.error, options.resource, [KNOWLEDGE_READ_SCOPE]);
    try {
      const status = parsed.data.status ?? "pending", limit = parsed.data.limit ?? 20;
      const fingerprint = await processFingerprint({ tool: "proposal-list", status, limit });
      const cursor = parsed.data.cursor ? decodeProposalCursor(parsed.data.cursor) : null;
      if (parsed.data.cursor && (!cursor || cursor.fingerprint !== fingerprint)) return { isError: true, content: [{ type: "text" as const, text: "O cursor é inválido ou pertence a outro filtro. Reinicie a lista sem cursor." }] };
      const rows = await store.listProposalsPage(status, limit, cursor ? { priority: cursor.priority, createdAt: cursor.createdAt, id: cursor.id } : null);
      const hasMore = rows.length > limit, proposals = rows.slice(0, limit), last = proposals.at(-1);
      const nextCursor = hasMore && last ? encodeProposalCursor({ version: 1, fingerprint,
        priority: last.status === "pending" ? 0 : 1, createdAt: last.createdAt, id: last.proposalId }) : null;
      return { content: [{ type: "text" as const, text: proposals.length ? `${proposals.length} proposta(s) listada(s)${hasMore ? "; use o cursor para continuar." : "."}` : "Nenhuma proposta encontrada para esse filtro." }],
        structuredContent: { proposals, returned: proposals.length, hasMore, nextCursor, complete: !hasMore } };
    } catch (error) { return processReadFailure(error, "A listagem de propostas está indisponível."); }
  });

  server.registerTool(
    "work_process_search",
    {
      title: "Pesquisar processos de trabalho",
      description: "Pesquise processos aprovados por título, resumo ou conteúdo para localizar procedimentos e suas evidências. Títulos e resumos são metadados genéricos visíveis à equipe; detalhes de clientes pertencem aos itens com escopo. A busca é lexical; propostas pendentes e documentos/sistemas de origem não são consultados. Se souber o cliente, informe o nome exato: a busca inclui itens desse cliente e itens gerais; sem cliente, considera somente itens gerais. O conteúdo dos itens continua filtrado pelo escopo informado. matchedIn informa os campos que corresponderam. hasMore e nextCursor permitem continuar; reutilize o cursor com a mesma consulta e cliente. O cursor usa ordenação determinística por posição, mas uma aprovação/retirada ocorrida durante a navegação pode alterar as páginas; reinicie a busca após mudanças. complete=false indica que há mais resultados. Um resultado vazio significa que a base atual não encontrou correspondência, não que a fonte original esteja vazia. Requer knowledge:read.",
      inputSchema: { query: searchSchema.shape.query, client: searchSchema.shape.client, limit: searchSchema.shape.limit, cursor: searchSchema.shape.cursor },
      outputSchema: {
        results: z.array(z.object({
          processId: z.string().describe("UUID do processo."),
          processTitle: z.string().describe("Título genérico do processo, visível à equipe."),
          processSummary: z.string().describe("Resumo genérico do processo, visível à equipe."),
          matchedIn: z.array(z.enum(["title", "summary", "content"])).describe("Campos que corresponderam lexicalmente à consulta."),
          itemId: z.string().describe("UUID do item aprovado que sustenta o resultado."), itemKind: z.string().describe("Tipo de item."),
          revisionNumber: z.number().describe("Revisão aprovada do item."), content: z.string().describe("Conteúdo aprovado usado como evidência."), classification: classificationSchema,
          clientSpecific: z.boolean().describe("Indica se o item é específico de cliente."), approvedAt: z.string().describe("Data de aprovação."),
        })).describe("Itens aprovados que correspondem à busca e ao escopo autorizado."),
        returned: z.number().describe("Itens retornados nesta página."), hasMore: z.boolean().describe("Há itens além desta página."),
        nextCursor: z.string().nullable().describe("Cursor para a próxima página ou null quando a página é final ou o limite máximo de paginação foi atingido."),
        complete: z.boolean().describe("Indica que não há mais resultados após esta página."),
        truncated: z.boolean().describe("Indica que há mais resultados, mas o limite máximo de paginação impede continuar."),
        error: processErrorSchema.optional().describe("Falha estruturada, presente quando a operação não foi concluída com sucesso."),
      },
      ...withToolSecuritySchemes([{ type: "oauth2", scopes: [KNOWLEDGE_READ_SCOPE] }]),
      annotations: readOnlyAnnotations,
    },
    async (rawArgs: unknown) => {
      const parsed = searchSchema.safeParse(rawArgs);
      if (!parsed.success) return { isError: true, content: [{ type: "text" as const, text: "Informe a dúvida sobre o processo; o nome do cliente é opcional e deve ser informado quando conhecido." }] };
      let authorization: OAuthPrincipalAuthorization;
      try { authorization = await options.authorizeRead(); }
      catch { return { isError: true, content: [{ type: "text" as const, text: "Não foi possível validar a autorização para consultar processos." }] }; }
      if (!authorization.authorized) return mcpAuthorizationError(authorization.error, options.resource, [KNOWLEDGE_READ_SCOPE]);
      try {
        const clientScopeKey = parsed.data.client ? normalizeClientScopeKey(parsed.data.client) : null;
        if (parsed.data.client && !clientScopeKey) return { isError: true, content: [{ type: "text" as const, text: "Não consegui identificar o cliente para restringir a busca." }] };
        const limit = parsed.data.limit ?? 8;
        const fingerprint = await searchFingerprint(parsed.data.query, clientScopeKey);
        const decodedCursor = parsed.data.cursor ? decodeSearchCursor(parsed.data.cursor) : null;
        if (parsed.data.cursor && (!decodedCursor || decodedCursor.fingerprint !== fingerprint)) {
          return { isError: true, content: [{ type: "text" as const, text: "O cursor é inválido ou pertence a outra consulta/cliente. Reinicie a busca sem cursor." }] };
        }
        const offset = decodedCursor?.offset ?? 0;
        const fetched = await store.search(parsed.data.query, clientScopeKey, limit + 1, offset);
        const hasMore = fetched.length > limit;
        const results = fetched.slice(0, limit);
        const nextOffset = offset + results.length;
        const canContinue = hasMore && nextOffset <= maxSearchOffset;
        const nextCursor = canContinue ? encodeSearchCursor({ version: 1, fingerprint, offset: nextOffset }) : null;
        const truncated = hasMore && !canContinue;
        return {
          content: [{ type: "text" as const, text: results.length
            ? `${results.length} item(ns) aprovado(s) encontrado(s)${canContinue ? "; há mais resultados disponíveis e o cursor pode continuar a busca." : truncated ? "; a busca atingiu o limite máximo de páginas." : "."}`
            : "Nenhum processo aprovado correspondeu à busca na base atual." }],
          structuredContent: { results, returned: results.length, hasMore, nextCursor, complete: !hasMore, truncated },
        };
      } catch (error) {
        return processReadFailure(error, "A busca de processos está indisponível ou não configurada.");
      }
    },
  );

  server.registerTool(
    "work_process_submit_proposal",
    {
      title: "Enviar proposta de processo de trabalho",
      description: "Use somente quando um analista tiver fornecido um ensinamento suficientemente claro para propor conhecimento duradouro. Não pede confirmação de escrita via MCP: esclareça ambiguidades antes de chamar. Para criar processo novo, informe proposed_process_title e proposed_process_summary genéricos e visíveis à equipe; não inclua nome, contexto ou detalhe específico de cliente nesses campos. Coloque detalhes de clientes nos itens e defina o escopo correspondente. Redija o resumo como síntese curta e fiel das mudanças propostas, sem inventar regras. Para alterar processo existente, informe target_process_id e omita os metadados do processo. Cada mudança descreve uma operação estruturada e usa a revisão-base observada. A proposta fica pendente e só vira conhecimento ativo após decisão humana no painel. Requer knowledge:write.",
      inputSchema: {
        target_process_id: proposalSchema.shape.target_process_id,
        proposed_process_title: proposalSchema.shape.proposed_process_title,
        proposed_process_summary: proposalSchema.shape.proposed_process_summary,
        change_summary: proposalSchema.shape.change_summary,
        idempotency_key: proposalSchema.shape.idempotency_key,
        changes: proposalSchema.shape.changes,
      },
      outputSchema: { submitted: z.boolean().describe("Indica que a proposta foi registrada."), proposal_id: z.string().describe("UUID para acompanhar a proposta no painel."), status: z.literal("pending").describe("Proposta aguarda revisão humana; ainda não está ativa na busca."), error: processErrorSchema.optional().describe("Falha estruturada, incluindo possível efeito quando o registro não pôde ser confirmado.") },
      ...withToolSecuritySchemes([{ type: "oauth2", scopes: [KNOWLEDGE_WRITE_SCOPE] }]),
      annotations: proposalAnnotations,
    },
    async (rawArgs: unknown) => {
      const parsed = proposalSchema.safeParse(rawArgs);
      if (!parsed.success) {
        const missingSummary = parsed.error.issues.some(({ path, message }) => path.includes("proposed_process_summary") || message === "proposed_process_summary is required for a new process");
        const text = missingSummary
          ? "Para criar um processo novo, preencha proposed_process_summary com uma síntese curta e fiel do que o analista ensinou; não acrescente regras não informadas."
          : "A proposta está incompleta ou inconsistente. Revise processo, mudanças, escopo do cliente e versão-base dos itens.";
        return { isError: true, content: [{ type: "text" as const, text }] };
      }
      let authorization: OAuthPrincipalAuthorization;
      try { authorization = await options.authorizeWrite(); }
      catch { return { isError: true, content: [{ type: "text" as const, text: "Não foi possível validar a autorização para propor um processo." }] }; }
      if (!authorization.authorized) return mcpAuthorizationError(authorization.error, options.resource, [KNOWLEDGE_WRITE_SCOPE]);
      const principal = authorization.principal;
      if (!principal.userId) return { isError: true, content: [{ type: "text" as const, text: "A identidade da conta não está disponível para registrar a autoria da proposta." }] };
      try {
        const changes: WorkProcessProposalChange[] = parsed.data.changes.map((change) => {
          if (change.operation !== "add_item" && change.operation !== "update_item") return change;
          const { client_scope_key_format: format, ...payload } = change;
          const normalizedScope = change.client_scope_key ? resolveClientScopeKey(change.client_scope_key, format) : null;
          return { ...payload, client_scope_key: normalizedScope };
        });
        if (changes.some((change) => (change.operation === "add_item" || change.operation === "update_item")
          && change.client_scope_key === "")) {
          return { isError: true, content: [{ type: "text" as const, text: "Não consegui normalizar o nome do cliente para registrar o escopo." }] };
        }
        const id = await store.submit({ ...parsed.data, changes }, principal.userId, principal.email);
        return {
          content: [{ type: "text" as const, text: "A proposta foi enviada ao painel e aguarda decisão humana." }],
          structuredContent: { submitted: true, proposal_id: id, status: "pending" as const },
        };
      } catch (error) {
        if (error instanceof Error && "diagnostic" in error && error.diagnostic === "payload_too_large") {
          return { isError: true, content: [{ type: "text" as const, text: "A proposta excede o limite seguro de tamanho e não foi enviada. Reduza o texto ou o número de alterações, mantendo apenas mudanças coerentes que possam ser revisadas juntas." }] };
        }
        return processSubmitFailure(error);
      }
    },
  );
}
