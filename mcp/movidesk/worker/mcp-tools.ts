import { z } from "zod";
import { MovideskAnalysisSession } from "./movidesk-analysis";
import { classifyTicketIssue, summarizeTicket } from "./movidesk-insights";
import { buildTicketTimeline } from "./movidesk-timeline";
import { findSimilarTickets } from "./movidesk-similarity";
import { detectRecurrentIssues } from "./movidesk-recurrence";
import { InvalidMovideskResponseError, readMovideskCollection, readMovideskTicket, safeMovideskError } from "./movidesk-response";
import { OAUTH_SCOPE } from "../app/oauth/clients";
import { McpAuthorizationFailure } from "./oauth-auth-challenge";

export interface MovideskReader {
  getTicket(id: string, accessToken: string, signal?: AbortSignal): Promise<unknown>;
  searchTickets(params: Record<string, string | number | boolean | undefined>, accessToken: string, signal?: AbortSignal): Promise<unknown>;
  searchPeople(params: Record<string, string | number | boolean | undefined>, accessToken: string): Promise<unknown>;
  listServices(params: Record<string, string | number | boolean | undefined>, accessToken: string): Promise<unknown>;
}

const ticketSchema = z.object({ ticket_id: z.coerce.string().trim().regex(/^\d{1,30}$/, "ticket_id deve conter apenas números") });
// Keep this as a plain Zod object: MCP schema generation exposes its optional fields.
// The XOR rule is enforced at runtime by loadAnalysisTicket.
const timelineSchema = z.object({ ticket_id: z.coerce.string().trim().regex(/^\d{1,30}$/, "ticket_id deve conter apenas números").optional(), protocol: z.string().trim().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/, "protocol inválido").optional() });
const searchSchema = z.object({
  id: z.coerce.string().trim().regex(/^\d{1,30}$/, "id deve conter apenas números").optional(),
  protocol: z.string().trim().regex(/^[A-Za-z0-9_-]{1,30}$/, "protocol inválido").optional(),
  filter: z.string().trim().max(1000).optional(), keyword: z.string().trim().max(200).optional(),
  from_date: z.string().trim().max(40).optional().describe("Data inicial inclusiva do período; envie junto com to_date para uma busca delimitada."), to_date: z.string().trim().max(40).optional().describe("Data final inclusiva do período; envie junto com from_date para uma busca delimitada."),
  created_date: z.string().trim().max(40).optional().describe("Alias legado para uma data específica de criação; prefira from_date/to_date para intervalos."), last_update: z.string().trim().max(40).optional().describe("Data específica de última atualização; para intervalo, envie from_date e to_date e use date_field=lastUpdate."),
  date_field: z.enum(["createdDate", "lastUpdate", "resolvedIn", "closedIn"]).default("createdDate").describe("Campo de data aplicado igualmente a from_date e to_date. Padrão: createdDate."),
  responsible_id: z.string().trim().max(100).optional(), responsible_email: z.string().email().max(200).optional(),
  owner_team: z.string().trim().max(200).optional(), status: z.string().trim().max(128).optional(),
  base_status: z.string().trim().max(128).optional(), urgency: z.string().trim().max(128).optional(),
  category: z.string().trim().max(128).optional(), service: z.string().trim().max(200).optional(),
  client_id: z.string().trim().max(100).optional(), include_past: z.coerce.boolean().default(false).describe("false consulta tickets atuais (/tickets); true consulta somente o arquivo histórico (/tickets/past). Não combina os conjuntos. Para período que atravesse a janela de 90 dias, faça as duas consultas com os mesmos filtros/datas e combine sem duplicar IDs."),
  select: z.string().trim().max(500).optional(), expand: z.string().trim().max(500).optional(),
  orderby: z.string().trim().max(200).optional(), top: z.coerce.number().int().min(1).max(100).default(25),
  skip: z.coerce.number().int().min(0).max(10000).default(0),
});
const openTicketsSchema = z.object({ created_date: z.string().trim().min(1).max(100), filter: z.string().trim().max(1000).optional(), orderby: z.string().trim().max(200).optional(), top: z.coerce.number().int().min(1).max(100).optional(), skip: z.coerce.number().int().min(0).max(10000).optional() });
const contentSearchSchema = searchSchema.extend({
  keyword: z.string().trim().min(1).max(200),
  case_sensitive: z.coerce.boolean().default(false),
});
const similaritySchema = z.object({
  ticket_id: z.coerce.string().trim().regex(/^\d{1,30}$/, "ticket_id deve conter apenas números").optional(),
  keyword: z.string().trim().min(1).max(1000).optional(),
  from_date: z.string().trim().max(40).optional(), to_date: z.string().trim().max(40).optional(),
  date_field: z.enum(["createdDate", "lastUpdate", "resolvedIn", "closedIn"]).default("createdDate"),
  owner_team: z.string().trim().max(200).optional(), category: z.string().trim().max(128).optional(),
  service: z.string().trim().max(200).optional(), client_id: z.string().trim().max(100).optional(),
  top: z.coerce.number().int().min(1).max(50).default(10), skip: z.coerce.number().int().min(0).max(10000).default(0),
});
const recurrenceSchema = z.object({
  from_date: z.string().trim().max(40).optional(), to_date: z.string().trim().max(40).optional(),
  date_field: z.enum(["createdDate", "lastUpdate", "resolvedIn", "closedIn"]).default("createdDate"),
  owner_team: z.string().trim().max(200).optional(), category: z.string().trim().max(128).optional(),
  service: z.string().trim().max(200).optional(), status: z.string().trim().max(128).optional(),
  min_occurrences: z.coerce.number().int().min(2).max(100).default(3), top: z.coerce.number().int().min(1).max(50).default(10), skip: z.coerce.number().int().min(0).max(10000).default(0),
});
const peopleSchema = searchSchema.extend({ active: z.coerce.boolean().optional() });
const servicesSchema = searchSchema.extend({ active: z.coerce.boolean().optional(), page: z.coerce.number().int().min(1).max(1000).optional(), page_size: z.coerce.number().int().min(1).max(100).optional() });
const readOnlyAnnotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;
const movideskSecuritySchemes = [{ type: "oauth2" as const, scopes: [OAUTH_SCOPE] }];
const first = (value: unknown) => Array.isArray(value) ? value[0] : value;
const pick = (value: unknown, keys: string[]) => { const object = (value && typeof value === "object" ? value : {}) as Record<string, unknown>; return Object.fromEntries(keys.map((key) => [key, object[key]]).filter(([, item]) => item !== undefined && item !== null)); };
const apiParams = (args: z.infer<typeof searchSchema>) => {
  // Legacy single-date aliases represent one calendar day. Without this, last_update
  // selected lastUpdate but its actual date was discarded before reaching the API.
  const singleDate = args.last_update ?? args.created_date;
  const fromDate = args.from_date ?? singleDate;
  const toDate = args.to_date ?? (singleDate && !args.from_date ? singleDate : undefined);
  return { id: args.id, protocol: args.protocol, filter: args.filter, keyword: args.keyword, from_date: fromDate, to_date: toDate, date_field: args.last_update ? "lastUpdate" : args.date_field, responsible_id: args.responsible_id, responsible_email: args.responsible_email, owner_team: args.owner_team, status: args.status, base_status: args.base_status, urgency: args.urgency, category: args.category, service: args.service, client_id: args.client_id, include_past: args.include_past, select: args.select, expand: args.expand, orderby: args.orderby, top: args.top, skip: args.skip };
};
const collectionResult = (label: string, value: unknown, limit: number, allowSingleRecord = false) => {
  let results: unknown[];
  try { results = readMovideskCollection(value, allowSingleRecord); }
  catch (error) {
    if (!(error instanceof InvalidMovideskResponseError)) throw error;
    return { isError: true, content: [{ type: "text" as const, text: `A fonte Movidesk devolveu uma resposta inválida ao consultar ${label.toLocaleLowerCase()}; tente novamente. (diagnóstico: invalid_upstream_response)` }] };
  }
  const truncated = results.length >= limit;
  return { content: [{ type: "text" as const, text: `${label}: ${results.length} registro(s) encontrado(s).${truncated ? " A página atingiu o limite; podem existir mais resultados." : ""}` }], structuredContent: { results, truncated } };
};
// Individual ticket lookups return one object; collection lookups return an array/results envelope.
// Normalize both shapes for the content search without changing any public route or tool contract.
const stripHtml = (value: string) => value.replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/\s+/g, " ").trim();
const normalizeText = (value: string, caseSensitive: boolean) => { const text = stripHtml(value); return caseSensitive ? text : text.toLocaleLowerCase(); };
const textFields = new Set(["subject", "assunto", "category", "categoria", "description", "descricao", "initialDescription", "descriptionHtml", "actions", "acoes", "interactions", "interacoes", "justification", "justificativa", "observation", "observacao", "text"]);
const findMatches = (value: unknown, keyword: string, caseSensitive: boolean, path = "ticket", matches: { matchedIn: string; matchedText: string }[] = []) => {
  if (matches.length >= 8) return matches;
  if (typeof value === "string") {
    const normalized = normalizeText(value, caseSensitive);
    const actionMatch = /^(?:actions|acoes|interactions|interacoes)\[(\d+)\]/i.exec(path);
    const matchedIn = actionMatch ? (actionMatch[1] === "0" && /^(?:actions|acoes)\[/i.test(path) ? "initialDescription" : "interactions") : path.startsWith("initialDescription") ? "initialDescription" : path === "ticket" ? "ticket" : path;
    if (normalized.includes(keyword)) matches.push({ matchedIn, matchedText: stripHtml(value).slice(0, 500) });
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => findMatches(item, keyword, caseSensitive, `${path}[${index}]`, matches));
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (typeof item === "string" && !textFields.has(key)) continue;
      const actionPath = /^(?:actions|acoes|interactions|interacoes)\[\d+\]/i.test(path);
      const label = actionPath ? path : key === "description" || key === "descricao" || key === "initialDescription" || key === "descriptionHtml" ? "initialDescription" : key === "actions" || key === "acoes" || key === "interactions" || key === "interacoes" ? key : key;
      findMatches(item, keyword, caseSensitive, label, matches);
    }
  }
  return matches;
};
const contentSearch = async (client: MovideskReader, args: z.infer<typeof contentSearchSchema>, accessToken: string) => {
  if (!(args.id || args.protocol || args.filter || args.from_date || args.to_date || args.created_date || args.last_update || args.responsible_id || args.responsible_email || args.owner_team || args.status || args.base_status || args.urgency || args.category || args.service || args.client_id)) throw new Error("Informe ao menos um critério de escopo além de keyword.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new DOMException("Content search timed out.", "TimeoutError")), 60_000);
  try {
    const pageLimit = args.top ?? 25;
    const candidates = readMovideskCollection(await client.searchTickets({ ...apiParams(args), keyword: undefined, top: pageLimit, skip: args.skip ?? 0, expand: undefined }, accessToken, controller.signal));
    const truncated = candidates.length >= pageLimit;
    const keyword = normalizeText(args.keyword, args.case_sensitive);
    const results: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    for (const candidate of candidates) {
      if (controller.signal.aborted) throw new Error("A busca de conteúdo excedeu o limite de 60 segundos.");
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) throw new InvalidMovideskResponseError();
      const summary = candidate as Record<string, unknown>;
      const id = summary.id ?? summary.protocol;
      if (id === undefined || id === null) throw new InvalidMovideskResponseError();
      const key = String(id);
      if (seen.has(key)) continue;
      seen.add(key);
      const ticket = readMovideskTicket(await client.getTicket(key, accessToken, controller.signal));
      const matches = findMatches(ticket, keyword, args.case_sensitive);
      if (!matches.length) continue;
      const detail = ticket && typeof ticket === "object" ? ticket as Record<string, unknown> : {};
      results.push({ id: detail.id ?? summary.id, protocol: detail.protocol ?? summary.protocol, subject: detail.subject ?? detail.assunto ?? summary.subject, status: detail.status ?? summary.status, matchedIn: [...new Set(matches.map((match) => match.matchedIn))], matchedText: matches.map((match) => match.matchedText).join(" … ").slice(0, 1000) });
    }
    if (controller.signal.aborted) throw new Error("A busca de conteúdo excedeu o limite de 60 segundos.");
    return { keyword: args.keyword, results, total: results.length, truncated };
  } finally {
    clearTimeout(timeout);
  }
};
function sanitizeToolErrors(server: any) {
  return new Proxy(server, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (property !== "registerTool" || typeof value !== "function") return value;
      return (name: string, config: unknown, handler: (...args: any[]) => Promise<any>) => value.call(target, name, config, async (...args: any[]) => {
        try {
          return await handler(...args);
        } catch (error) {
          if (error instanceof McpAuthorizationFailure) throw error;
          const message = error instanceof Error ? error.message : "";
          const safeUserMessages = new Set([
            "Informe ao menos um critério de escopo além de keyword.",
            "Informe exatamente um entre ticket_id e protocol.",
            "Informe ticket_id ou keyword.",
            "ticket_not_found",
          ]);
          if (safeUserMessages.has(message)) {
            return { isError: true, content: [{ type: "text" as const, text: message }] };
          }
          if (/excedeu o limite de 60 segundos/i.test(message)) {
            return { isError: true, content: [{ type: "text" as const, text: "A busca de conteúdo excedeu o limite de 60 segundos. Tente reduzir o escopo." }] };
          }
          const safeError = safeMovideskError(error);
          const code = safeError.code;
          const text = code === "invalid_upstream_response"
            ? "A fonte Movidesk devolveu uma resposta inválida; tente novamente."
            : "Não foi possível concluir a consulta ao Movidesk; tente novamente.";
          const status = safeError.status ? ` HTTP ${safeError.status}.` : "";
          return { isError: true, content: [{ type: "text" as const, text: `${text}${status} (diagnóstico: ${code})` }] };
        }
      });
    },
  });
}

const loadAnalysisTicket = async (session: MovideskAnalysisSession, args: z.infer<typeof timelineSchema>) => {
  if (Boolean(args.ticket_id) === Boolean(args.protocol)) throw new Error("Informe exatamente um entre ticket_id e protocol.");
  if (args.ticket_id) return readMovideskTicket(await session.getTicket(args.ticket_id));
  const candidates = readMovideskCollection(await session.searchTickets({ protocol: args.protocol, top: 1, skip: 0 }));
  const candidate = first(candidates);
  if (!candidate) throw new Error("ticket_not_found");
  if (typeof candidate !== "object" || Array.isArray(candidate)) throw new Error("Movidesk returned an invalid ticket response.");
  const object = candidate as Record<string, unknown>;
  return object.id === undefined ? readMovideskTicket(candidate) : readMovideskTicket(await session.getTicket(String(object.id)));
};

export function registerMovideskTools(server: any, client: MovideskReader, accessToken: string) {
  server = sanitizeToolErrors(server);
  server.registerTool("movidesk_get_ticket", { title: "Consultar ticket", description: "Consulta um ticket autorizado no Movidesk.", inputSchema: ticketSchema, outputSchema: { ticket: z.record(z.string(), z.unknown()) }, securitySchemes: movideskSecuritySchemes, annotations: readOnlyAnnotations }, async (args: z.infer<typeof ticketSchema>) => {
    const ticket = readMovideskTicket(await client.getTicket(args.ticket_id, accessToken));
    return { content: [{ type: "text" as const, text: "Ticket consultado com sucesso." }], structuredContent: { ticket: pick(ticket, ["id", "protocol", "subject", "assunto", "status", "requester", "solicitante", "client", "cliente", "owner", "responsavel", "priority", "prioridade", "urgency", "urgencia", "createdDate", "dataCriacao", "lastUpdate", "ultimaAtualizacao", "actions", "acoes", "interactions", "interacoes"]) } };
  });
  server.registerTool("movidesk_get_ticket_timeline", { title: "Obter linha do tempo do ticket", description: "Transforma as ações e interações de um ticket em uma linha do tempo cronológica. Em cada evento, summary contém o texto integral da ação.", inputSchema: timelineSchema, outputSchema: { events: z.array(z.record(z.string(), z.unknown())), firstClientManifestation: z.record(z.string(), z.unknown()).nullable(), lastTeamResponse: z.record(z.string(), z.unknown()).nullable(), terminalStatus: z.string().nullable() }, securitySchemes: movideskSecuritySchemes, annotations: readOnlyAnnotations }, async (args: z.infer<typeof timelineSchema>) => {
    const session = new MovideskAnalysisSession(client, accessToken, { maxTickets: 1 });
    const ticket = await loadAnalysisTicket(session, args);
    session.registerAnalyzed();
    const timeline = buildTicketTimeline(ticket);
    return { content: [{ type: "text" as const, text: `${timeline.events.length} evento(s) encontrado(s) na linha do tempo.` }], structuredContent: timeline };
  });
  server.registerTool("movidesk_summarize_ticket", { title: "Resumir ticket", description: "Retorna uma representação factual e determinística do ticket. Extrai manifestações, ações registradas, pendências explícitas, evidências e hipóteses escritas; não determina causa raiz. Use evidence e o histórico para interpretações adicionais na IA cliente.", inputSchema: timelineSchema, outputSchema: { id: z.unknown().optional(), protocol: z.unknown().optional(), summary: z.string(), reportedProblem: z.string().nullable(), actionsTaken: z.array(z.string()), pendingItems: z.array(z.string()), evidence: z.array(z.string()), hypotheses: z.array(z.string()), confidence: z.enum(["high", "medium", "low"]), incomplete: z.boolean() }, securitySchemes: movideskSecuritySchemes, annotations: readOnlyAnnotations }, async (args: z.infer<typeof timelineSchema>) => {
    const session = new MovideskAnalysisSession(client, accessToken, { maxTickets: 1 });
    const result = summarizeTicket(await loadAnalysisTicket(session, args));
    session.registerAnalyzed();
    return { content: [{ type: "text" as const, text: "Resumo estruturado gerado." }], structuredContent: result };
  });
  server.registerTool("movidesk_classify_ticket_issue", { title: "Classificar problema do ticket", description: "Retorna classificação analítica conservadora baseada somente em sinais explícitos. officialCategory é a categoria original do Movidesk; category não representa causa raiz e deve ser interpretada junto com evidence e confidence.", inputSchema: timelineSchema, outputSchema: { id: z.unknown().optional(), protocol: z.unknown().optional(), category: z.string(), categories: z.array(z.string()), officialCategory: z.string().nullable(), evidence: z.array(z.string()), confidence: z.enum(["high", "medium", "low"]) }, securitySchemes: movideskSecuritySchemes, annotations: readOnlyAnnotations }, async (args: z.infer<typeof timelineSchema>) => {
    const session = new MovideskAnalysisSession(client, accessToken, { maxTickets: 1 });
    const result = classifyTicketIssue(await loadAnalysisTicket(session, args));
    session.registerAnalyzed();
    return { content: [{ type: "text" as const, text: `Categoria: ${result.category}.` }], structuredContent: result };
  });
  server.registerTool("movidesk_search_tickets", { title: "Pesquisar tickets", description: "Pesquisa tickets autorizados no Movidesk usando filtros e paginação. Para um período, envie from_date e to_date; ambos são inclusivos e usam o date_field indicado (padrão createdDate). Para tickets atualizados, resolvidos ou fechados, selecione respectivamente lastUpdate, resolvedIn ou closedIn. include_past=false consulta somente /tickets (conjunto atual, janela aproximada de 90 dias por última atualização); include_past=true consulta somente /tickets/past (arquivo histórico), não ambos. Se o período atravessar esses conjuntos, repita a busca com os mesmos filtros em cada modo e combine os resultados sem duplicar tickets. Truncated indica que a página atingiu o limite e pode haver mais resultados.", inputSchema: searchSchema, outputSchema: { results: z.array(z.unknown()), truncated: z.boolean() }, securitySchemes: movideskSecuritySchemes, annotations: readOnlyAnnotations }, async (args: z.infer<typeof searchSchema>) => collectionResult("Tickets", await client.searchTickets(apiParams(args), accessToken), args.top ?? 25, Boolean(args.id || args.protocol)));
  server.registerTool("movidesk_list_open_tickets", { title: "Listar tickets abertos", description: "Lista tickets em aberto na data informada. Aceita YYYY-MM-DD, DD/MM/AAAA ou DD/MM. truncated indica que a página atingiu o limite e pode haver mais resultados.", inputSchema: openTicketsSchema, outputSchema: { results: z.array(z.unknown()), truncated: z.boolean() }, securitySchemes: movideskSecuritySchemes, annotations: readOnlyAnnotations }, async (args: z.infer<typeof openTicketsSchema>) => collectionResult("Tickets", await client.searchTickets({ from_date: args.created_date, to_date: args.created_date, date_field: "createdDate", filter: args.filter ?? "baseStatus ne 'Resolved' and baseStatus ne 'Closed' and baseStatus ne 'Canceled'", orderby: args.orderby ?? "createdDate desc", top: args.top ?? 25, skip: args.skip ?? 0 }, accessToken), args.top ?? 25));
  server.registerTool("movidesk_search_ticket_content", { title: "Pesquisar conteúdo dos tickets", description: "Pesquisa uma palavra ou expressão no assunto, descrição inicial e interações dos tickets. Informe keyword e ao menos um critério de escopo. truncated indica que a página de candidatos atingiu o limite e pode haver mais correspondências.", inputSchema: contentSearchSchema, outputSchema: { keyword: z.string(), results: z.array(z.unknown()), total: z.number(), truncated: z.boolean() }, securitySchemes: movideskSecuritySchemes, annotations: readOnlyAnnotations }, async (args: z.infer<typeof contentSearchSchema>) => { const result = await contentSearch(client, args, accessToken); return { content: [{ type: "text" as const, text: `${result.total} ticket(s) encontrado(s) para ${result.keyword}.${result.truncated ? " A página de candidatos atingiu o limite; podem existir mais correspondências." : ""}` }], structuredContent: result }; });
  server.registerTool("movidesk_find_similar_tickets", { title: "Encontrar tickets semelhantes", description: "Encontra tickets semelhantes por termos e sinais estruturados, com pontuação explicável. Informe ticket_id ou keyword. matchedSignals resume os sinais e signalDetails informa termo, campo de origem e peso. truncated indica que a análise de candidatos ou a página de resultados pode ter atingido o limite.", inputSchema: similaritySchema, outputSchema: { reference: z.string(), results: z.array(z.unknown()), total: z.number(), returned: z.number(), top: z.number(), skip: z.number(), truncated: z.boolean(), error: z.record(z.string(), z.unknown()).optional() }, securitySchemes: movideskSecuritySchemes, annotations: readOnlyAnnotations }, async (args: z.infer<typeof similaritySchema>) => { if (!args.ticket_id && !args.keyword) throw new Error("Informe ticket_id ou keyword."); const result = await findSimilarTickets(client, args, accessToken); return { isError: Boolean(result.error), content: [{ type: "text" as const, text: result.error ? "Falha na busca upstream." : `${result.total} ticket(s) semelhante(s) encontrado(s) na página.${result.truncated ? " A análise pode estar limitada pelo número de candidatos ou pela página solicitada." : ""}` }], structuredContent: result }; });
  server.registerTool("movidesk_detect_recurrent_issues", { title: "Detectar problemas recorrentes", description: "Agrupa tickets recorrentes por termos de problema, com tendência mensal e direção, evidências por campo, status, urgência, categoria, serviço, equipe, clientes distintos, exemplos e confiança. meta informa amostra, enriquecimento e truncamento; hasMore indica se há mais grupos após a página atual. Não afirma causa raiz.", inputSchema: recurrenceSchema, outputSchema: { groups: z.array(z.unknown()), total: z.number(), returned: z.number(), top: z.number(), skip: z.number(), hasMore: z.boolean(), meta: z.record(z.string(), z.unknown()).optional(), error: z.record(z.string(), z.unknown()).optional() }, securitySchemes: movideskSecuritySchemes, annotations: readOnlyAnnotations }, async (args: z.infer<typeof recurrenceSchema>) => { const result = await detectRecurrentIssues(client, args, accessToken); return { isError: Boolean(result.error), content: [{ type: "text" as const, text: result.error ? "Falha na busca upstream." : `${result.total} grupo(s) recorrente(s) encontrado(s).${result.hasMore ? " Há mais grupos em outras páginas." : ""}` }], structuredContent: result }; });
  server.registerTool("movidesk_search_people", { title: "Pesquisar pessoas", description: "Pesquisa pessoas autorizadas no Movidesk. truncated indica que a página atingiu o limite e pode haver mais resultados.", inputSchema: peopleSchema, outputSchema: { results: z.array(z.unknown()), truncated: z.boolean() }, securitySchemes: movideskSecuritySchemes, annotations: readOnlyAnnotations }, async (args: z.infer<typeof peopleSchema>) => collectionResult("Pessoas", await client.searchPeople({ ...apiParams(args), active: args.active }, accessToken), args.top ?? 25));
  server.registerTool("movidesk_list_services", { title: "Listar serviços", description: "Lista serviços autorizados no Movidesk. truncated indica que a página atingiu o limite e pode haver mais resultados.", inputSchema: servicesSchema, outputSchema: { results: z.array(z.unknown()), truncated: z.boolean() }, securitySchemes: movideskSecuritySchemes, annotations: readOnlyAnnotations }, async (args: z.infer<typeof servicesSchema>) => collectionResult("Serviços", await client.listServices({ ...apiParams(args), active: args.active, top: args.page_size ?? args.top, skip: args.page ? (args.page - 1) * (args.page_size ?? args.top ?? 25) : args.skip }, accessToken), args.page_size ?? args.top ?? 25));
}
