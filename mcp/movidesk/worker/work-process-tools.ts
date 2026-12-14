import { z } from "zod";
import { KNOWLEDGE_READ_SCOPE, KNOWLEDGE_WRITE_SCOPE } from "../app/oauth/clients";
import type { OAuthPrincipalAuthorization } from "../app/oauth/_lib";
import { mcpAuthorizationError } from "./oauth-auth-challenge";
import { withToolSecuritySchemes } from "./tool-security-schemes";
import { normalizeClientScopeKey, type SupabaseWorkProcessStore, type WorkProcessProposalChange } from "./supabase-work-processes";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

const readOnlyAnnotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;
const proposalAnnotations = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;
const uuidSchema = z.string().uuid();
const clientScopeSchema = z.string().trim().min(1).max(120).nullable().optional().describe("Chave normalizada de escopo do cliente; null/ausente indica item geral. Itens shareable não podem ter escopo de cliente.");
const classificationSchema = z.enum(["internal", "shareable"]).describe("internal restringe conteúdo à equipe autorizada; shareable é conteúdo aprovado para compartilhamento conforme as regras da base.");
const itemKindSchema = z.enum(["rule", "step", "condition", "exception", "decision", "definition", "other"]).describe("Tipo do item de conhecimento: regra, etapa, condição, exceção, decisão, definição ou outro.");
const relationTypeSchema = z.enum(["related_to", "depends_on", "exception_to", "supersedes", "supports"]).describe("Relação entre processos: relacionado, depende, exceção, substitui ou sustenta.");

const addItemSchema = z.object({
  operation: z.literal("add_item").describe("Adiciona um novo item ao processo alvo."), item_kind: itemKindSchema, content: z.string().trim().min(1).max(4000).describe("Texto completo e atômico do item, sem misturar regras independentes."),
  classification: classificationSchema, client_scope_key: clientScopeSchema,
}).strict();
const updateItemSchema = z.object({
  operation: z.literal("update_item").describe("Atualiza item existente sem sobrescrever revisão concorrente."), target_item_id: uuidSchema.describe("UUID do item existente a atualizar."), base_revision_number: z.number().int().min(1).describe("Revisão atual observada na busca; protege contra edição obsoleta."),
  content: z.string().trim().min(1).max(4000).describe("Novo conteúdo completo do item."), classification: classificationSchema, client_scope_key: clientScopeSchema,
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
  query: z.string().trim().min(3).max(500).describe("Pergunta ou problema de processo em linguagem natural; a busca é lexical nos itens aprovados."),
  client: z.string().trim().min(1).max(120).optional().describe("Nome exato do cliente quando conhecido; restringe a esse cliente e itens gerais. Omitido busca somente itens gerais."),
  limit: z.number().int().min(1).max(10).optional().describe("Máximo de itens aprovados retornados (1–10; padrão 8)."),
}).strict();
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
  server.registerTool(
    "work_process_search",
    {
      title: "Pesquisar processos de trabalho",
      description: "Use para responder dúvidas sobre processos com itens aprovados na base. A busca é lexical e não consulta documentos/sistemas de origem; propostas pendentes não aparecem. Se o contexto indicar cliente, envie o nome exato para buscar itens desse cliente e itens gerais; sem cliente, retorna somente conteúdo geral. Títulos de processos não são pesquisados nem retornados. `hasMore` indica itens além do limite. Se não houver resultado, isso não prova que a fonte original não contenha o processo. Requer knowledge:read.",
      inputSchema: { query: searchSchema.shape.query, client: searchSchema.shape.client, limit: searchSchema.shape.limit },
      outputSchema: {
        results: z.array(z.object({
          processId: z.string().describe("UUID do processo."), itemId: z.string().describe("UUID do item aprovado."), itemKind: z.string().describe("Tipo de item."),
          revisionNumber: z.number().describe("Revisão aprovada do item."), content: z.string().describe("Conteúdo aprovado usado como evidência."), classification: classificationSchema,
          clientSpecific: z.boolean().describe("Indica se o item é específico de cliente."), approvedAt: z.string().describe("Data de aprovação."),
        })).describe("Itens aprovados que correspondem à busca e ao escopo autorizado."), returned: z.number().describe("Itens retornados."), hasMore: z.boolean().describe("Há itens adicionais além do limite."),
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
        const fetched = await store.search(parsed.data.query, clientScopeKey, limit + 1);
        const hasMore = fetched.length > limit;
        // The public contract intentionally withholds process titles; expose only approved item evidence.
        const results = fetched.slice(0, limit).map((item) => {
          return Object.fromEntries(Object.entries(item).filter(([key]) => key !== "processTitle"));
        });
        return {
          content: [{ type: "text" as const, text: results.length ? `${results.length} item(ns) aprovado(s) encontrado(s)${hasMore ? "; há mais resultados disponíveis." : "."}` : "Nenhum processo aprovado correspondeu à busca na base atual." }],
          structuredContent: { results, returned: results.length, hasMore },
        };
      } catch {
        return { isError: true, content: [{ type: "text" as const, text: "A busca de processos está indisponível ou não configurada." }] };
      }
    },
  );

  server.registerTool(
    "work_process_submit_proposal",
    {
      title: "Enviar proposta de processo de trabalho",
      description: "Use somente quando um analista tiver fornecido um ensinamento suficientemente claro para propor conhecimento duradouro. Não pede confirmação de escrita via MCP: esclareça ambiguidades antes de chamar. Para criar processo novo, informe proposed_process_title e proposed_process_summary: redija no resumo uma síntese curta e fiel das mudanças propostas, usando somente o que o analista ensinou; não invente regras. Para alterar processo existente, informe target_process_id e omita os metadados do processo. Cada mudança descreve uma operação estruturada e usa a revisão-base observada. A proposta fica pendente e só vira conhecimento ativo após decisão humana no painel. Requer knowledge:write.",
      inputSchema: {
        target_process_id: proposalSchema.shape.target_process_id,
        proposed_process_title: proposalSchema.shape.proposed_process_title,
        proposed_process_summary: proposalSchema.shape.proposed_process_summary,
        change_summary: proposalSchema.shape.change_summary,
        idempotency_key: proposalSchema.shape.idempotency_key,
        changes: proposalSchema.shape.changes,
      },
      outputSchema: { submitted: z.boolean().describe("Indica que a proposta foi registrada."), proposal_id: z.string().describe("UUID para acompanhar a proposta no painel."), status: z.literal("pending").describe("Proposta aguarda revisão humana; ainda não está ativa na busca.") },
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
          const normalizedScope = change.client_scope_key ? normalizeClientScopeKey(change.client_scope_key) : null;
          return { ...change, client_scope_key: normalizedScope };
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
        return { isError: true, content: [{ type: "text" as const, text: "Não foi possível registrar a proposta na base compartilhada." }] };
      }
    },
  );
}
