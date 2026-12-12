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
const clientScopeSchema = z.string().trim().min(1).max(120).nullable().optional();
const classificationSchema = z.enum(["internal", "shareable"]);
const itemKindSchema = z.enum(["rule", "step", "condition", "exception", "decision", "definition", "other"]);
const relationTypeSchema = z.enum(["related_to", "depends_on", "exception_to", "supersedes", "supports"]);

const addItemSchema = z.object({
  operation: z.literal("add_item"), item_kind: itemKindSchema, content: z.string().trim().min(1).max(4000),
  classification: classificationSchema, client_scope_key: clientScopeSchema,
}).strict();
const updateItemSchema = z.object({
  operation: z.literal("update_item"), target_item_id: uuidSchema, base_revision_number: z.number().int().min(1),
  content: z.string().trim().min(1).max(4000), classification: classificationSchema, client_scope_key: clientScopeSchema,
}).strict();
const retireItemSchema = z.object({
  operation: z.literal("retire_item"), target_item_id: uuidSchema, base_revision_number: z.number().int().min(1),
}).strict();
const confirmItemSchema = z.object({
  operation: z.literal("confirm_item"), target_item_id: uuidSchema, base_revision_number: z.number().int().min(1),
}).strict();
const retireProcessSchema = z.object({ operation: z.literal("retire_process") }).strict();
const linkProcessSchema = z.object({
  operation: z.literal("link_process"), related_process_id: uuidSchema, relation_type: relationTypeSchema,
}).strict();
const unlinkProcessSchema = z.object({
  operation: z.literal("unlink_process"), related_process_id: uuidSchema, relation_type: relationTypeSchema,
}).strict();
const changeSchema = z.discriminatedUnion("operation", [addItemSchema, updateItemSchema, retireItemSchema, confirmItemSchema, retireProcessSchema, linkProcessSchema, unlinkProcessSchema]);
const searchSchema = z.object({
  query: z.string().trim().min(3).max(500),
  client: z.string().trim().min(1).max(120).optional(),
  limit: z.number().int().min(1).max(10).optional(),
}).strict();
const proposalSchema = z.object({
  target_process_id: uuidSchema.optional(),
  proposed_process_title: z.string().trim().min(1).max(180).optional(),
  proposed_process_summary: z.string().max(1200).optional(),
  change_summary: z.string().trim().min(1).max(1200),
  idempotency_key: uuidSchema,
  changes: z.array(changeSchema).min(1).max(30),
}).strict().superRefine((proposal, context) => {
  if (!proposal.target_process_id && !proposal.proposed_process_title) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "proposed_process_title is required for a new process" });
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
      description: "Busca lexicalmente o conteúdo de itens aprovados, sem consultar documentos ou sistemas de origem. Títulos de processos não são pesquisados nem retornados para evitar exposição de metadados entre clientes. Se a pergunta indicar um cliente, informe o nome exato para restringir o resultado a esse cliente e itens gerais. Sem cliente identificado, retorna somente itens sem escopo de cliente. Propostas pendentes não são resultados. `hasMore` indica que há itens adicionais além do limite retornado. Requer knowledge:read.",
      inputSchema: { query: searchSchema.shape.query, client: searchSchema.shape.client, limit: searchSchema.shape.limit },
      outputSchema: {
        results: z.array(z.object({
          processId: z.string(), processTitle: z.string(), itemId: z.string(), itemKind: z.string(),
          revisionNumber: z.number(), content: z.string(), classification: classificationSchema,
          clientSpecific: z.boolean(), approvedAt: z.string(),
        })), returned: z.number(), hasMore: z.boolean(),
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
        const results = fetched.slice(0, limit);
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
      description: "Envia ao painel uma proposta pendente criada a partir de um ensinamento claro de analista. Não pede confirmação de escrita via MCP; faça perguntas conversacionais antes quando houver ambiguidade material. A proposta só vira conhecimento ativo após decisão humana no painel. Inclua a revisão-base ao editar, confirmar ou aposentar um item. Requer knowledge:write.",
      inputSchema: {
        target_process_id: proposalSchema.shape.target_process_id,
        proposed_process_title: proposalSchema.shape.proposed_process_title,
        proposed_process_summary: proposalSchema.shape.proposed_process_summary,
        change_summary: proposalSchema.shape.change_summary,
        idempotency_key: proposalSchema.shape.idempotency_key,
        changes: proposalSchema.shape.changes,
      },
      outputSchema: { submitted: z.boolean(), proposal_id: z.string(), status: z.literal("pending") },
      ...withToolSecuritySchemes([{ type: "oauth2", scopes: [KNOWLEDGE_WRITE_SCOPE] }]),
      annotations: proposalAnnotations,
    },
    async (rawArgs: unknown) => {
      const parsed = proposalSchema.safeParse(rawArgs);
      if (!parsed.success) return { isError: true, content: [{ type: "text" as const, text: "A proposta está incompleta ou inconsistente. Revise processo, mudanças, escopo do cliente e versão-base dos itens." }] };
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
