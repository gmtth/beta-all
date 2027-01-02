import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { MovideskReader } from "./mcp-tools";
import { readMovideskCollection, readMovideskTicket } from "./movidesk-response";
import { OAUTH_SCOPE, MOVIDESK_WRITE_SCOPE } from "../app/oauth/clients";
import { McpAuthorizationFailure } from "./oauth-auth-challenge";
import { writeDiagnosticLabel, type WriteDiagnostic } from "./movidesk-write-diagnostic";
import type { TicketBodyState } from "./movidesk-ticket-create-diagnostic";
import { sameTicketField, ticketEditFields, ticketEditSnapshot } from "./movidesk-ticket-edit-plan";

const input = {
  subject: z.string().trim().min(1).max(350).describe("Título do novo chamado."),
  description: z.string().trim().min(1).max(100000).describe("Descrição inicial em texto simples."),
  type: z.union([z.literal(1), z.literal(2)]).describe("1 = interno; 2 = público. A descrição inicial usa a mesma visibilidade."),
  category: ticketEditFields.shape.category, urgency: ticketEditFields.shape.urgency,
  status: ticketEditFields.shape.status, justification: ticketEditFields.shape.justification,
  serviceFirstLevelId: ticketEditFields.shape.serviceFirstLevelId, clients: ticketEditFields.shape.clients,
  owner: ticketEditFields.shape.owner, ownerTeam: ticketEditFields.shape.ownerTeam, tags: ticketEditFields.shape.tags,
};
const output = {
  outcome: z.enum(["verified", "accepted_pending", "uncertain", "blocked", "rejected"]).describe("Resultado da criação."),
  ticketId: z.string().describe("ID interno retornado pelo Movidesk, ou texto vazio quando desconhecido."),
  message: z.string().describe("Resultado e orientações para conferir a criação."),
};
type CreateInput = z.infer<z.ZodObject<typeof input>>;
type CreatePayload = Omit<CreateInput, "description"> & { createdBy: { id: string }; actions: Array<{ type: 1 | 2; description: string }> };
export type CreateWriteResult = { outcome: "accepted" | "rejected" | "uncertain"; id?: string; status?: number; diagnostic?: WriteDiagnostic; diagnosticState?: TicketBodyState };
export type CreateClient = Pick<MovideskReader, "getTicket" | "searchPeople"> & { createTicket(payload: CreatePayload): Promise<CreateWriteResult> };

// The Movidesk API interprets action descriptions as HTML on write.
function descriptionHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;").split(String.fromCharCode(10))
    .map(line => line.replaceAll(String.fromCharCode(13), "")).join("<br>");
}
export function createTicketPayload(args: CreateInput, creatorId: string): CreatePayload | null {
  const parsed = z.object(input).strict().safeParse(args);
  if (!parsed.success || !creatorId.trim()) return null;
  const { description, ...fields } = parsed.data;
  if ((fields.owner === undefined) !== (fields.ownerTeam === undefined)) return null;
  if (fields.justification != null && fields.status === undefined) return null;
  return { ...fields, createdBy: { id: creatorId }, actions: [{ type: fields.type, description: descriptionHtml(description) }] };
}

export function registerTicketCreateTool(server: McpServer, client: CreateClient, options: { token: string; authorize: () => Promise<string> }) {
  server.registerTool("movidesk_create_ticket", {
    title: "Criar chamado",
    description: "Cria um chamado novo no Movidesk, com descrição inicial. Informe explicitamente a lista de clientes autorizados. Antes de chamar, apresente ao usuário todos os dados, incluindo clientes e visibilidade. O criador é identificado pelo e-mail autenticado. Tags inexistentes podem ser criadas no cadastro do Movidesk. A aprovação é gerenciada pelo cliente MCP. Consulte os cadastros necessários antes de propor valores. Exige leitura e escrita Movidesk. Não cria ações avulsas nem edita chamados existentes. Se o resultado for incerto, procure o chamado antes de qualquer nova tentativa.",
    inputSchema: { ...input, clients: ticketEditFields.shape.clients.unwrap().describe("Lista obrigatória e explícita de clientes autorizados para o chamado.") }, outputSchema: output,
    ...{ securitySchemes: [{ type: "oauth2" as const, scopes: [OAUTH_SCOPE, MOVIDESK_WRITE_SCOPE] }] },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
  }, async args => {
    let ticketId = "", started = false, accepted = false;
    const result = (outcome: z.infer<typeof output.outcome>, message: string) => ({
      isError: ["blocked", "rejected", "uncertain"].includes(outcome),
      content: [{ type: "text" as const, text: message }], structuredContent: { outcome, ticketId, message },
    });
    try {
      const email = (await options.authorize()).trim().toLowerCase();
      if (!z.email().max(200).safeParse(email).success) return result("blocked", "Não foi possível identificar o usuário autenticado. Nada foi enviado.");
      const filter = "Emails/any(e: e/email eq '" + email.replace(/'/g, "''") + "')";
      let rows: unknown[];
      try {
        rows = readMovideskCollection(await client.searchPeople({ filter, select: "id,isActive", expand: "emails", top: 2 }, options.token));
      } catch (error) {
        if (error instanceof McpAuthorizationFailure) throw error;
        return result("blocked", "A consulta do cadastro do usuário no Movidesk falhou. Nada foi enviado.");
      }
      if (rows.length === 0) return result("blocked", "Nenhum cadastro Movidesk foi retornado para o e-mail autenticado. Nada foi enviado.");
      if (rows.length > 1) return result("blocked", "Mais de um cadastro Movidesk foi retornado para o e-mail autenticado. Nada foi enviado.");
      const person = rows[0] as Record<string, unknown>;
      if (!person || typeof person !== "object" || !Array.isArray(person.emails)
        || !person.emails.some(item => item && typeof item === "object" && typeof item.email === "string" && item.email.trim().toLowerCase() === email)) {
        return result("blocked", "O cadastro retornado não confirmou o e-mail autenticado. Nada foi enviado.");
      }
      if (person.isActive !== true || !["string", "number"].includes(typeof person.id) || !String(person.id).trim()) {
        return result("blocked", "O cadastro retornado não confirmou atividade e código válidos. Nada foi enviado.");
      }
      const payload = createTicketPayload(args, String(person.id));
      if (!payload) return result("blocked", "Dados inválidos. Informe responsável e equipe juntos e status com a justificativa. Nada foi enviado.");
      if ((await options.authorize()).trim().toLowerCase() !== email) return result("blocked", "A identidade autenticada mudou. Nada foi enviado.");
      started = true;
      const write = await client.createTicket(payload);
      if (write.outcome === "uncertain") return result("uncertain", "Não foi possível determinar se o chamado foi criado. Procure pelo título antes de tentar novamente. A criação não será repetida automaticamente.");
      if (write.outcome === "rejected") {
        const status = "HTTP " + (write.status ?? "indisponível") + (write.diagnostic ? " (área mencionada pelo provedor: " + writeDiagnosticLabel(write.diagnostic) + ")" : write.diagnosticState ? "; diagnóstico: " + write.diagnosticState : "");
        return result("rejected", "O Movidesk recusou a criação (" + status + "). Não houve nova tentativa.");
      }
      accepted = true;
      ticketId = write.id ?? "";
      if (!ticketId) return result("accepted_pending", "O Movidesk aceitou a criação, mas não retornou um ID válido. Procure pelo título antes de repetir.");
      try {
        await options.authorize();
        const rows = readMovideskCollection(await client.getTicket(ticketId, options.token, undefined, false, false, true));
        if (rows.length === 1) {
          const ticket = readMovideskTicket(rows[0]);
          const observed = ticketEditSnapshot(ticket);
          const { description: _description, ...requested } = args;
          const observedCreator = ticket.createdBy && typeof ticket.createdBy === "object" && "id" in ticket.createdBy
            ? String(ticket.createdBy.id) : "";
          if (String(ticket.id ?? "") === ticketId && observedCreator === payload.createdBy.id
            && Object.entries(requested).every(([key, value]) => sameTicketField(key, observed[key], value))) {
            return result("verified", "Chamado criado. A releitura confirmou o ID e os campos do chamado solicitados. A descrição inicial não foi relida.");
          }
        }
      } catch { /* The creation was accepted even if the readback failed. */ }
      return result("accepted_pending", "O Movidesk aceitou a criação, mas a releitura ainda não confirmou os dados. Confira o chamado antes de repetir.");
    } catch (error) {
      if (started) return result(accepted ? "accepted_pending" : "uncertain", "Não foi possível confirmar o resultado. Procure o chamado antes de repetir.");
      if (error instanceof McpAuthorizationFailure) throw error;
      return result("blocked", "Não foi possível preparar a criação. Nada foi enviado.");
    }
  });
}
