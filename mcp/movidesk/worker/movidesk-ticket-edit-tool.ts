import type { WriteDiagnostic } from "./movidesk-write-diagnostic";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CLIENT_CAPABILITIES_META_KEY, type RequestStateCodec, type ServerContext } from "@modelcontextprotocol/server";
import { z } from "zod";
import { MOVIDESK_WRITE_SCOPE } from "../app/oauth/clients";
import { OAUTH_SCOPE } from "../app/oauth/clients";
import type { MovideskReader } from "./mcp-tools";
import { formElicitationDiagnostic, hasFormElicitationCapability } from "./mcp-elicitation";
import { readMovideskCollection, readMovideskTicket } from "./movidesk-response";
import { readPersonRelations } from "./movidesk-edit-context";
import { assertTicketEditUnchanged, prepareTicketEdit, sameTicketField, ticketEditFields, ticketEditSnapshot, TicketEditPlanError, type TicketEditFields } from "./movidesk-ticket-edit-plan";
import { readTicketEditApproval, requestTicketEditApproval, TICKET_EDIT_APPROVAL_KEY, type TicketEditApprovalState } from "./movidesk-ticket-edit-approval";
import { formatTicketEditProposal } from "./movidesk-ticket-edit-presentation";
import { McpAuthorizationFailure } from "./oauth-auth-challenge";

type WriteResult = { outcome: "accepted" | "rejected" | "uncertain"; status?: number; diagnostic?: WriteDiagnostic };
type EditClient = MovideskReader & { patchTicket(id: string, fields: TicketEditFields): Promise<WriteResult> };
type CatalogName = "statuses" | "urgencies" | "categories";
type RecordValue = Record<string, unknown>;

const input = {
  ticket_id: z.string().regex(/^\d{1,30}$/).describe("ID interno do chamado existente."),
  changes: ticketEditFields.describe("Campos a alterar. Informe o responsável e sua equipe juntos, e o status com a justificativa. Listas substituem a lista inteira."),
};
const output = {
  outcome: z.enum(["verified", "accepted_pending", "uncertain", "unchanged", "declined", "cancelled", "blocked", "rejected"]).describe("Resultado da proposta ou da gravação."),
  ticketId: z.string().describe("ID interno do chamado."),
  message: z.string().describe("Explicação do resultado e de eventuais limites."),
  changes: z.array(z.object({ field: z.string().describe("Campo alterado."), before: z.json().describe("Valor anterior."), after: z.json().describe("Valor proposto.") })).describe("Valores apresentados na confirmação."),
  notes: z.array(z.string()).describe("Limitações de validação e efeitos informados antes da confirmação."),
};

function result(ticketId: string, outcome: z.infer<typeof output.outcome>, message: string,
  plan?: ReturnType<typeof prepareTicketEdit>) {
  const structuredContent = {
    ticketId, outcome, message, notes: plan?.notes ?? [],
    changes: (plan?.changes ?? []).map(change => ({
      field: change.field, before: z.json().parse(change.before), after: z.json().parse(change.after),
    })),
  };
  return { isError: ["blocked", "rejected", "uncertain"].includes(outcome),
    content: [{ type: "text" as const, text: message }], structuredContent };
}

function record(value: unknown): RecordValue | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : undefined;
}
function matches(value: unknown, expected: string | number): boolean {
  const item = record(value);
  return String(item?.name ?? item?.id ?? value) === String(expected)
    || Boolean(item && String(item.id) === String(expected));
}
function listed(values: unknown, expected: string | number): boolean | null {
  return Array.isArray(values) ? values.some(value => matches(value, expected)) : null;
}

function rememberPerson(value: unknown, names: Map<string, string>) {
  const person = record(value);
  if (!person || (typeof person.id !== "string" && typeof person.id !== "number")) return;
  const name = person.businessName ?? person.corporateName ?? person.personName ?? person.name;
  if (typeof name === "string" && name.trim()) names.set(String(person.id), name.slice(0, 160).replace(/[\u0000-\u001f\u007f]/g, " "));
}

function listChangeNote(field: "clients" | "tags", current: unknown, proposed: Array<string | { id: string }>) {
  if (!Array.isArray(current) || current.length > 100) throw new TicketEditPlanError("missing_current_value", field);
  const ids = current.map(value => {
    if (field === "tags" && typeof value === "string") return value;
    const person = record(value);
    if (field !== "clients" || !person || typeof person.id !== "string" || !person.id) throw new TicketEditPlanError("missing_current_value", field);
    return person.id;
  });
  if (new Set(ids).size !== ids.length) throw new TicketEditPlanError("missing_current_value", field);
  const final = proposed.map(value => typeof value === "string" ? value : value.id);
  const label = (id: string) => field === "clients"
    ? "Código " + id + " (nome não informado)"
    : id.replace(/[\u0000-\u001f\u007f]/g, " ");
  const list = (values: string[]) => values.map(label).join(", ") || "nenhuma";
  return "Lista de " + (field === "clients" ? "clientes" : "tags") + " será substituída; inclusões: " + list(final.filter(id => !ids.includes(id)))
    + "; remoções: " + list(ids.filter(id => !final.includes(id))) + ".";
}

async function validationContext(client: EditClient, token: string, ticket: RecordValue, fields: TicketEditFields, resolveClientNames: boolean) {
  const resulting = { ...ticket, ...fields };
  const notes: string[] = [];
  const names = new Map<string, string>();
  const services = new Map<string, string>();
  rememberPerson(ticket.owner, names);
  if (Array.isArray(ticket.clients)) ticket.clients.forEach(value => rememberPerson(value, names));
  const currentService = record(ticket.serviceFirstLevel);
  const currentServiceName = typeof ticket.serviceFirstLevel === "string" ? ticket.serviceFirstLevel : currentService?.name;
  if (typeof currentServiceName === "string" && currentServiceName.trim() && ticket.serviceFirstLevelId != null) {
    services.set(String(ticket.serviceFirstLevelId), currentServiceName);
  }
  const valid = new Set<string>();
  const catalogs = new Map<CatalogName, RecordValue[]>();
  const catalog = async (name: CatalogName) => {
    const cached = catalogs.get(name);
    if (cached) return cached;
    const rows = readMovideskCollection(await client.listCatalog({ catalog: name, top: 50, skip: 0 }, token), false)
      .map(record).filter((item): item is RecordValue => Boolean(item));
    catalogs.set(name, rows);
    return rows;
  };
  const dependent = fields.type !== undefined || fields.serviceFirstLevelId !== undefined || fields.category !== undefined || fields.urgency !== undefined;
  for (const [field, name] of [["category", "categories"], ["urgency", "urgencies"], ["status", "statuses"]] as const) {
    if (fields[field] === undefined && !dependent && !(field === "status" && fields.justification !== undefined)) continue;
    const value = resulting[field];
    if (typeof value !== "string" || !value) {
      if (fields[field] !== undefined) throw new TicketEditPlanError("unverified_change", field);
      notes.push("O valor atual de " + ({ category: "categoria", urgency: "urgência", status: "status" })[field] + " não foi informado pelo Movidesk.");
      continue;
    }
    const item = (await catalog(name)).find(row => matches(row.name, value));
    if (!item) {
      const changing = fields[field] !== undefined && value !== ticket[field]
        || field === "status" && fields.justification !== undefined && fields.justification !== ticket.justification;
      if (changing) throw new TicketEditPlanError("unverified_change", field);
      notes.push("O valor atual de " + ({ category: "categoria", urgency: "urgência", status: "status" })[field] + " não apareceu na página consultada do catálogo. Seus vínculos não foram comprovados.");
    }
    if (item) {
      const attrs = record(item.attributes) ?? item;
      if (attrs.isActive === false) throw new TicketEditPlanError("unverified_change", field);
      const type = attrs.ticketType ?? attrs.type;
      if ((String(type) === "1" || String(type) === "2") && resulting.type != null
        && String(type) !== String(resulting.type)) throw new TicketEditPlanError("unverified_change", field);
      if (field === "status" && typeof resulting.justification === "string") {
        const allowed = listed(attrs.justifications, resulting.justification);
        if (allowed === false) throw new TicketEditPlanError("unverified_change", "justification");
        if (allowed === null) notes.push("A relação entre status e justificativa não foi informada pelo catálogo.");
      }
      if (field === "category" && typeof resulting.urgency === "string") {
        const allowed = listed(attrs.urgencies, resulting.urgency);
        if (allowed === false && attrs.allowAllUrgencies === false) throw new TicketEditPlanError("unverified_change", "urgency");
        if (allowed !== true && attrs.allowAllUrgencies !== true) notes.push("A relação entre categoria e urgência não foi confirmada pelo catálogo.");
      }
    }
    valid.add(field);
  }
  if (fields.justification !== undefined) {
    valid.add("justification");
    if (!notes.some(note => note.includes("justificativa"))) notes.push("A relação da justificativa será conferida pelo Movidesk quando o catálogo não a informar.");
  }
  if (dependent && resulting.serviceFirstLevelId != null) {
    const id = resulting.serviceFirstLevelId;
    const rows = readMovideskCollection(await client.listServices({ id: String(id), top: 1 }, token));
    const service = rows.map(record).find(row => row && String(row.id) === String(id));
    if (!service || service.isActive === false) throw new TicketEditPlanError("unverified_change", "serviceFirstLevelId");
    if (typeof service.name === "string") services.set(String(id), service.name);
    if (typeof resulting.category === "string" && service.allowAllCategories === false) {
      const allowed = listed(service.categories, resulting.category);
      if (allowed === false) throw new TicketEditPlanError("unverified_change", "category");
      if (allowed === null) notes.push("As categorias permitidas pelo serviço não foram informadas.");
    } else if (service.allowAllCategories !== true) {
      notes.push("O vínculo entre serviço e categoria não foi informado.");
    }
    valid.add("serviceFirstLevelId");
  } else if (fields.serviceFirstLevelId !== undefined) {
    throw new TicketEditPlanError("unverified_change", "serviceFirstLevelId");
  }
  if (fields.type !== undefined) valid.add("type");
  if (fields.type !== undefined) notes.push("O tipo altera quem pode visualizar o chamado.");
  if (fields.owner) {
    const rawPerson = await client.searchPeople({ id: fields.owner.id, top: 1 }, token);
    const person = readPersonRelations(rawPerson, fields.owner.id);
    if (!person || person.isActive === false || !person.teams?.includes(fields.ownerTeam ?? "")) {
      throw new TicketEditPlanError("unverified_change", "ownerTeam");
    }
    rememberPerson(readMovideskCollection(rawPerson)[0], names);
  }
  if (fields.tags) {
    notes.push(listChangeNote("tags", ticket.tags, fields.tags));
    notes.push("A lista de tags substitui a atual. Tags novas podem ser criadas no cadastro do Movidesk.");
  }
  if (fields.clients) {
    // Resolve a small number of newly added client names for the preview.
    // The exact IDs remain visible when the source cannot supply a name.
    for (const clientId of (resolveClientNames ? fields.clients.map(person => person.id).filter(id => !names.has(id)).slice(0, 3) : [])) {
      try {
        const raw = await client.searchPeople({ id: clientId, top: 1 }, token);
        if (readPersonRelations(raw, clientId)) rememberPerson(readMovideskCollection(raw)[0], names);
      } catch {
        break;
      }
    }
    notes.push(listChangeNote("clients", ticket.clients, fields.clients));
    notes.push("O Movidesk validará os códigos dos clientes informados.");
  }
  if (fields.slaSolutionDate) notes.push("A data informada altera manualmente o SLA de solução.");
  return { valid, notes: [...new Set(notes)], names, services };
}

async function readTicket(client: EditClient, id: string, token: string) {
  const raw = await client.getTicket(id, token);
  const rows = readMovideskCollection(raw);
  if (rows.length !== 1) throw new TicketEditPlanError("invalid_ticket");
  const ticket = readMovideskTicket(rows[0]);
  if (String(ticket.id ?? "") !== id) throw new TicketEditPlanError("invalid_ticket");
  return ticket;
}

function matchesPatch(ticket: RecordValue, patch: TicketEditFields) {
  const observed = ticketEditSnapshot(ticket);
  return Object.entries(patch).every(([key, value]) => sameTicketField(key, observed[key], value));
}

// A 4xx response does not prove the provider made no changes.
function observableChanges(before: RecordValue, after: RecordValue) {
  const a = ticketEditSnapshot(before), b = ticketEditSnapshot(after);
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const changed = [...keys].filter(key => !sameTicketField(key, a[key], b[key]));
  const actionTypes = (ticket: RecordValue) => Array.isArray(ticket.actions)
    ? ticket.actions.map(action => {
      const item = record(action);
      return item && Object.hasOwn(item, "type") ? { id: item.id, type: item.type } : null;
    }) : null;
  if (JSON.stringify(actionTypes(before)) !== JSON.stringify(actionTypes(after))) changed.push("actions");
  return changed;
}

export function registerTicketEditTool(server: McpServer, client: EditClient, options: {
  token: string;
  codec: RequestStateCodec<TicketEditApprovalState> | null;
  authorize: () => Promise<void>;
  claimApproval: (approvalId: string) => Promise<boolean>;
}) {
  server.registerTool("movidesk_update_ticket", {
    title: "Editar campos de chamado",
    description: "Prepara alterações de um chamado existente, mostra os valores atuais e novos e solicita confirmação explícita. Exige leitura e escrita Movidesk. Status e justificativa devem ser informados juntos, assim como responsável e equipe. Clientes e tags substituem suas listas completas. Campos adicionais, relações entre chamados e ações não são alterados por esta ferramenta. Se o cliente não suportar confirmação, nada será gravado. Após resultado incerto, consulte o chamado antes de tentar novamente.",
    inputSchema: input, outputSchema: output,
    ...{ securitySchemes: [{ type: "oauth2" as const, scopes: [OAUTH_SCOPE, MOVIDESK_WRITE_SCOPE] }] },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
  }, async (args, extra) => {
    const id = args.ticket_id;
    const context = extra as unknown as ServerContext;
    const envelope = context?.mcpReq?.envelope as Record<string, unknown> | undefined;
    if (!options.codec) {
      return result(id, "blocked", "A assinatura da confirmação está indisponível no servidor. Nenhuma alteração foi enviada. (diagnóstico: confirmation_signer_unavailable)");
    }
    if (!context?.mcpReq) {
      return result(id, "blocked", "O contexto da confirmação está indisponível. Nenhuma alteração foi enviada. (diagnóstico: confirmation_context_unavailable)");
    }
    // Capability is needed when asking for input. A resumed call must instead
    // prove approval with the signed proposal state and the native response.
    const resumingApproval = Boolean(context.mcpReq.inputResponses?.[TICKET_EDIT_APPROVAL_KEY]
      && context.mcpReq.requestState<TicketEditApprovalState>());
    if (!resumingApproval
      && !hasFormElicitationCapability(envelope?.[CLIENT_CAPABILITIES_META_KEY])) {
      return result(id, "blocked", "O cliente MCP não declarou suporte à confirmação nativa por formulário nesta chamada. Nenhuma alteração foi enviada. (diagnóstico: client_form_unavailable; motivo: " + formElicitationDiagnostic(envelope?.[CLIENT_CAPABILITIES_META_KEY]) + ")");
    }
    let writeStarted = false;
    try {
      const state = context.mcpReq.requestState<TicketEditApprovalState>();
      const responses = context.mcpReq.inputResponses;
      const dropped = context.mcpReq.droppedInputResponseKeys?.length;
      const ticket = await readTicket(client, id, options.token);
      const checks = await validationContext(client, options.token, ticket, args.changes, !state && !responses && !dropped);
      const plan = prepareTicketEdit(id, ticket, args.changes, ({ field }) => checks.valid.has(field), checks.notes);
      if (!plan.changes.length) return result(id, "unchanged", "Os valores solicitados já correspondem ao chamado. Nada foi enviado.", plan);
      if (!state && !responses && !dropped) {
        if (formatTicketEditProposal(plan, checks.names, checks.services).length > 12000) return result(id, "blocked", "A proposta é grande demais para ser confirmada integralmente. Divida a alteração.");
        return await requestTicketEditApproval(plan, options.codec, context, checks.names, checks.services) as never;
      }
      const approval = await readTicketEditApproval(plan, context);
      if (approval.outcome !== "accepted") {
        const outcome = approval.outcome === "declined" ? "declined" : approval.outcome === "cancelled" ? "cancelled" : "blocked";
        return result(id, outcome, "A confirmação foi recusada, cancelada ou deixou de corresponder à proposta. Nada foi enviado.", plan);
      }
      await options.authorize();
      const beforeWrite = await readTicket(client, id, options.token);
      assertTicketEditUnchanged(plan, beforeWrite);
      await options.authorize();
      if (!await options.claimApproval(approval.approvalId)) {
        return result(id, "blocked", "Esta confirmação já foi utilizada. Consulte o chamado antes de solicitar outra alteração.", plan);
      }
      writeStarted = true;
      const write = await client.patchTicket(id, plan.patch);
      if (write.outcome === "rejected") {
        const status = "HTTP " + (write.status ?? "indisponível") + (write.diagnostic
          ? " (área mencionada pelo provedor: " + write.diagnostic + ")" : "");
        try {
          await options.authorize();
          const changed = observableChanges(beforeWrite, await readTicket(client, id, options.token));
          if (changed.length) return result(id, "uncertain", "O Movidesk retornou " + status
            + ", mas a releitura detectou diferenças nos campos observáveis: " + changed.join(", ")
            + ". Pode ter ocorrido alteração parcial. Consulte o chamado antes de qualquer nova tentativa.", plan);
          return result(id, "rejected", "O Movidesk retornou " + status
            + ". A releitura não detectou diferenças nos campos observáveis. Não houve retentativa automática.", plan);
        } catch {
          return result(id, "uncertain", "O Movidesk retornou " + status
            + ", mas não foi possível reconciliar o estado. Consulte o chamado antes de tentar novamente.", plan);
        }
      }
      if (write.outcome === "uncertain") return result(id, "uncertain", "Não foi possível determinar se o Movidesk gravou. Consulte o chamado antes de tentar novamente. A escrita não será repetida automaticamente.", plan);
      try {
        if (matchesPatch(await readTicket(client, id, options.token), plan.patch)) {
          return result(id, "verified", "O Movidesk aceitou a alteração e a leitura confirmou os valores.", plan);
        }
      } catch { /* The write was accepted. A failed read cannot turn it into a rejected write. */ }
      return result(id, "accepted_pending", "O Movidesk aceitou a alteração, mas a leitura ainda não confirmou todos os valores. A atualização pode levar alguns minutos. Não repita a escrita automaticamente.", plan);
    } catch (error) {
      if (writeStarted) return result(id, "uncertain", "Não foi possível determinar se o Movidesk gravou. Consulte o chamado antes de tentar novamente.");
      if (error instanceof McpAuthorizationFailure) throw error;
      if (error instanceof TicketEditPlanError) {
        const messages = {
          invalid_fields: "Os campos informados não são válidos.",
          invalid_ticket: "Não foi possível confirmar o ID do chamado.",
          missing_current_value: "O Movidesk não retornou o valor atual necessário para confirmar a alteração.",
          unverified_change: "A alteração não atende a uma dependência conhecida ou requer outro campo.",
          ticket_changed: "O chamado mudou desde a proposta. Faça uma nova solicitação para confirmar os valores atuais.",
        };
        return result(id, "blocked", messages[error.code] + (error.field ? " Campo: " + error.field + "." : ""));
      }
      return result(id, "blocked", "Não foi possível conferir os dados necessários antes da gravação. Nenhuma alteração foi enviada.");
    }
  });
}
