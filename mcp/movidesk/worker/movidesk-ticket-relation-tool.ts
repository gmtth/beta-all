import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { MovideskReader } from "./mcp-tools";
import { readMovideskCollection, readMovideskTicket } from "./movidesk-response";
import { OAUTH_SCOPE, MOVIDESK_WRITE_SCOPE } from "../app/oauth/clients";
import { writeDiagnosticLabel, type WriteDiagnostic } from "./movidesk-write-diagnostic";

const idSchema = z.string().regex(/^[1-9]\d{0,14}$/);
const input = {
  ticket_id: idSchema.describe("ID interno do chamado que terá a lista de vínculos alterada."),
  related_ticket_id: idSchema.describe("ID interno do chamado relacionado."),
  relation: z.enum(["parent", "child"]).describe("O chamado relacionado é pai ou filho do chamado principal."),
  operation: z.literal("add").describe("Adicionar somente este vínculo. A exclusão não está disponível."),
};
const output = {
  outcome: z.enum(["verified", "accepted_pending", "uncertain", "unchanged", "blocked", "rejected"]).describe("Resultado da operação."),
  ticketId: z.string().describe("ID do chamado principal."), relatedTicketId: z.string().describe("ID do chamado relacionado."), message: z.string().describe("Explicação do resultado."),
  before: z.array(z.string()).describe("IDs dos vínculos anteriores."), after: z.array(z.string()).describe("IDs dos vínculos propostos."),
};
type RelationField = "parentTickets" | "childrenTickets";
export type RelationPatch = Partial<Record<RelationField, Array<{ id: number }>>>;
type Client = Pick<MovideskReader, "getTicket"> & { patchTicket(id: string, fields: RelationPatch): Promise<{
  outcome: "accepted" | "rejected" | "uncertain"; status?: number; diagnostic?: WriteDiagnostic;
}> };

// A missing list cannot safely be treated as an empty list for a replacement PATCH.
export function relationIds(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const ids = value.map(item => item && typeof item === "object" ? String(item.id ?? "") : "");
  if (ids.some(id => !idSchema.safeParse(id).success) || new Set(ids).size !== ids.length) return null;
  return ids;
}

export function planRelation(ticket: Record<string, unknown>, id: string, related: string,
  relation: "parent" | "child", operation: "add") {
  if (String(ticket.id ?? "") !== id || id === related) return null;
  const field: RelationField = relation === "parent" ? "parentTickets" : "childrenTickets";
  const before = relationIds(ticket[field]);
  if (!before) return null;
  if (operation !== "add") return null;
  const after = before.includes(related) ? [...before] : [...before, related];
  return { field, before, after, patch: { [field]: after.map(value => ({ id: Number(value) })) } as RelationPatch };
}

export function registerTicketRelationTool(server: McpServer, client: Client, options: { token: string; authorize: () => Promise<void> }) {
  server.registerTool("movidesk_update_ticket_relation", {
    title: "Adicionar vínculo entre chamados",
    description: "Adiciona um vínculo de pai ou filho em chamado existente. A exclusão de vínculos não está disponível pela integração. Antes de chamar, consulte os dois chamados e apresente ao usuário o vínculo e a lista atual e final. A aprovação é gerenciada pelo cliente MCP. Exige leitura e escrita Movidesk. Preserva os outros vínculos da lista. Após resultado incerto, consulte os dois chamados antes de tentar novamente.",
    inputSchema: input, outputSchema: output,
    ...{ securitySchemes: [{ type: "oauth2" as const, scopes: [OAUTH_SCOPE, MOVIDESK_WRITE_SCOPE] }] },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
  }, async args => {
    const id = args.ticket_id, related = args.related_ticket_id;
    let before: string[] = [], after: string[] = [], started = false, accepted = false;
    const result = (outcome: z.infer<typeof output.outcome>, message: string) => ({
      isError: ["blocked", "rejected", "uncertain"].includes(outcome),
      content: [{ type: "text" as const, text: message }],
      structuredContent: { outcome, ticketId: id, relatedTicketId: related, message, before, after },
    });
    const read = async (key: string) => {
      const rows = readMovideskCollection(await client.getTicket(key, options.token));
      if (rows.length !== 1) throw new Error("ticket");
      const ticket = readMovideskTicket(rows[0]);
      if (String(ticket.id ?? "") !== key) throw new Error("ticket");
      return ticket;
    };
    try {
      if (args.operation !== "add") return result("blocked", "A exclusão de vínculos não está disponível pela integração.");
      if (id === related) return result("blocked", "Um chamado não pode ser vinculado a si mesmo.");
      await options.authorize();
      const ticket = await read(id);
      const relatedBefore = await read(related);
      const plan = planRelation(ticket, id, related, args.relation, args.operation);
      if (!plan) return result("blocked", "A lista atual de vínculos não foi retornada em formato confiável. Nada foi enviado.");
      before = plan.before; after = plan.after;
      if (JSON.stringify(before) === JSON.stringify(after)) return result("unchanged", "O vínculo já está no estado solicitado. Nada foi enviado.");
      const inverseField: RelationField = plan.field === "parentTickets" ? "childrenTickets" : "parentTickets";
      await options.authorize();
      const fresh = await read(id);
      const current = relationIds(fresh[plan.field]);
      if (!current || JSON.stringify([...current].sort()) !== JSON.stringify([...before].sort())
        || fresh.lastUpdate !== ticket.lastUpdate) return result("blocked", "O chamado mudou durante a preparação. Consulte novamente antes de editar.");
      await options.authorize();
      started = true;
      const write = await client.patchTicket(id, plan.patch);
      if (write.outcome === "uncertain") return result("uncertain", "Não foi possível determinar o resultado. Consulte os dois chamados antes de tentar novamente.");
      accepted = write.outcome === "accepted";
      await options.authorize();
      const observed = relationIds((await read(id))[plan.field]);
      const matches = observed !== null && JSON.stringify([...observed].sort()) === JSON.stringify([...after].sort());
      if (write.outcome === "rejected") {
        const inverseField = plan.field === "parentTickets" ? "childrenTickets" : "parentTickets";
        const inverseBefore = relationIds(relatedBefore[inverseField]);
        const inverseAfter = relationIds((await read(related))[inverseField]);
        const same = (a: string[] | null, b: string[] | null) => a !== null && b !== null
          && JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
        const status = "HTTP " + (write.status ?? "indisponível") + (write.diagnostic
          ? " (área mencionada pelo provedor: " + writeDiagnosticLabel(write.diagnostic) + ")" : "");
        return same(observed, before) && same(inverseBefore, inverseAfter)
          ? result("rejected", "O Movidesk recusou a alteração (" + status + ") e a releitura não detectou mudanças nos vínculos dos dois chamados.")
          : result("uncertain", "O Movidesk recusou a alteração (" + status + "), mas não foi possível confirmar a preservação dos vínculos nos dois chamados. Confira ambos antes de repetir.");
      }
      if (!matches) return result("accepted_pending", "O Movidesk aceitou, mas a releitura ainda não confirmou a lista. Confira os dois chamados sem repetir a escrita.");
      const reverseField = plan.field === "parentTickets" ? "childrenTickets" : "parentTickets";
      const reverse = relationIds((await read(related))[reverseField]);
      if (!reverse || reverse.includes(id) !== (args.operation === "add")) {
        return result("accepted_pending", "A lista do chamado principal foi confirmada, mas o vínculo inverso ainda não foi confirmado. Confira os dois chamados sem repetir a escrita.");
      }
      return result("verified", "O Movidesk aceitou e a releitura confirmou o vínculo nos dois chamados.");
    } catch (error) {
      if (started) return result(accepted ? "accepted_pending" : "uncertain", "Não foi possível confirmar o resultado. Consulte os dois chamados antes de repetir.");
      if (error instanceof Error && error.name === "McpAuthorizationFailure") throw error;
      return result("blocked", "Não foi possível conferir os chamados. Nada foi enviado.");
    }
  });
}
