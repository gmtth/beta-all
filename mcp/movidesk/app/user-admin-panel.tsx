"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_ACCESS_TOKEN_LIFETIME_MS, MAX_ACCESS_TOKEN_LIFETIME_MS, MIN_ACCESS_TOKEN_LIFETIME_MS } from "./oauth/token-lifetime";
import LoadingSpinner from "./loading-spinner";
import DatabaseBrowser, { type DatabaseBrowserRefreshControl } from "./database-browser";
import DatabaseUsagePanel from "./database-usage-panel";
import FeedbackAdminPanel, { type FeedbackRefreshControl } from "./feedback-admin-panel";
import WorkProcessAdminPanel, { type WorkProcessRefreshControl } from "./work-process-admin-panel";
import WorkerRuntimeLogPanel from "./worker-runtime-log-panel";

type User = { email: string; role: string; active: number; created_at: number; tokenScopes: string[]; enabledScopes: string[]; activeTokenCount: number; latestTokenExpiry: number | null };
type ConnectionDiagnostic = "configuration_missing" | "invalid_url" | "available" | "invalid_credentials" | "permission_denied" | "schema_unavailable" | "rate_limited" | "api_error" | "request_rejected" | "timeout" | "network_error";
type KnowledgeDiagnostic = "available" | "configuration_missing" | "invalid_credentials" | "rpc_not_found" | "permission_denied" | "rate_limited" | "service_error" | "request_rejected" | "timeout" | "network_error" | "invalid_response";
type ToolMetrics = {
  window: { start: string; end: string; days: number };
  periodComparison: { current: { calls: number; errors: number }; previous: { calls: number; errors: number } };
  totalCalls: number;
  usageByTool: Array<{ toolName: string; calls: number; errors: number; successRatePercent: number; averageLatencyMs: number | null }>;
  recentErrors: Array<{ toolName: string; errorCode: string; occurredAt: string; durationMs: number | null; httpStatus: number | null; userEmail: string | null }>;
  callsByDay: Array<{ date: string; calls: number; errors: number }>;
  httpErrorsByStatus: Array<{ status: number; count: number }>;
  errorsByCategory: Array<{ errorCode: string; count: number; previousCount: number }>;
  errorsByAccount: Array<{ userEmail: string; count: number }>;
  latencyByTool: Array<{ toolName: string; samples: number; p50Ms: number; p95Ms: number }>;
};
type Overview = {
  connection: { status: "online" | "offline"; configured: boolean; latencyMs: number | null; diagnostic: ConnectionDiagnostic };
  knowledge: { status: "available" | "unavailable"; diagnostic: KnowledgeDiagnostic; data: null | { sources: Array<{ id: string | null; code: string | null; name: string | null; active: boolean; recordCount: number; chunkCount: number }>; recordCount: number; chunkCount: number; recentImports: Array<{ ticketId: string | null; title: string | null; actorEmail: string | null; chunkCount: number; createdAt: string | null }> } };
};

const dateTime = (value: number | string | null) => value === null ? "—" : new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(typeof value === "number" ? new Date(value) : new Date(value));
const RECENT_IMPORTS_PAGE_SIZE = 3;
const MAX_RECENT_IMPORTS = 30;
const connectionDiagnostics: Record<ConnectionDiagnostic, string> = {
  configuration_missing: "Configuração do servidor ausente",
  invalid_url: "URL do Supabase inválida",
  available: "Data API da base de conhecimento acessível",
  invalid_credentials: "Credencial do servidor recusada",
  permission_denied: "A Data API recusou a leitura da fonte (HTTP 403); confira os grants de schema/tabela",
  schema_unavailable: "Schema de conhecimento ou tabela sem acesso",
  rate_limited: "Supabase limitou as consultas",
  api_error: "Erro no serviço Supabase",
  request_rejected: "Consulta recusada pela Data API",
  timeout: "Tempo limite da Data API excedido",
  network_error: "Não foi possível alcançar a Data API",
};
const knowledgeDiagnostics: Record<KnowledgeDiagnostic, string> = {
  available: "RPC de métricas acessível",
  configuration_missing: "Faltam variáveis de conexão no servidor",
  invalid_credentials: "Credencial do servidor recusada pela RPC de métricas",
  rpc_not_found: "RPC ausente; aplique a migration 20261020150000",
  permission_denied: "Sem permissão para executar a RPC; revise o grant de service_role",
  rate_limited: "Supabase limitou a consulta das métricas",
  service_error: "Erro temporário no serviço Supabase",
  request_rejected: "Consulta da RPC recusada pelo Supabase",
  timeout: "Tempo limite da RPC excedido",
  network_error: "Não foi possível alcançar a RPC do Supabase",
  invalid_response: "Resposta inesperada da RPC de métricas",
};
const toolTitles: Record<string, string> = {
  movidesk_get_ticket: "Consultar chamado",
  movidesk_get_ticket_timeline: "Linha do tempo do chamado",
  movidesk_list_ticket_attachments: "Listar anexos do chamado",
  movidesk_get_attachment: "Recuperar anexo do chamado",
  movidesk_summarize_ticket: "Resumir chamado",
  movidesk_classify_ticket_issue: "Classificar problema",
  movidesk_search_tickets: "Pesquisar chamados",
  movidesk_get_backlog: "Consultar backlog aberto",
  movidesk_get_ticket_metrics: "Calcular métricas de chamados",
  movidesk_list_open_tickets: "Listar chamados abertos",
  movidesk_search_ticket_content: "Pesquisar conteúdo",
  movidesk_find_similar_tickets: "Encontrar similares",
  movidesk_detect_recurrent_issues: "Detectar recorrências",
  movidesk_search_people: "Pesquisar pessoas",
  movidesk_list_statuses: "Listar status",
  movidesk_list_urgencies: "Listar urgências",
  movidesk_list_categories: "Listar categorias",
  movidesk_list_services: "Listar serviços",
  movidesk_probe_catalog: "Diagnosticar catálogos em homologação",
  movidesk_get_agent_teams: "Consultar equipes de um agente",
  movidesk_get_person_assets: "Consultar ativos de uma pessoa",
  movidesk_get_ticket_custom_fields: "Consultar campos adicionais do chamado",
  movidesk_list_metadata: "Consultar metadados do Movidesk",
  knowledge_list_sources: "Listar fontes de conhecimento",
  knowledge_search: "Pesquisar na base de conhecimento",
  knowledge_get_record: "Recuperar registro da base",
  knowledge_import_movidesk_ticket: "Importar chamado para a base",
  work_process_get: "Consultar processo de trabalho",
  work_process_list: "Listar processos de trabalho",
  work_process_get_proposal: "Consultar proposta de processo",
  work_process_list_proposals: "Listar propostas de processos",
  work_process_search: "Pesquisar processos de trabalho",
  work_process_submit_proposal: "Enviar proposta de processo",
  record_feedback: "Registrar feedback",
};
const errorTitles: Record<string, string> = {
  tool_error: "A ferramenta retornou uma falha",
  authorization: "Autorização ausente ou insuficiente",
  validation: "Entrada inválida",
  timeout: "Tempo limite excedido",
  upstream_4xx: "Serviço externo recusou a solicitação",
  upstream_5xx: "Serviço externo indisponível",
  invalid_upstream_response: "Resposta inválida da fonte externa",
  upstream_search_failed: "Falha na pesquisa da fonte externa",
  upstream_ticket_failed: "Falha ao consultar o chamado externo",
  handler_exception: "Falha durante a execução",
};
const scopeDescriptions: Record<string, string> = {
  "cencihub:read": "Permite consultar estoque, máquinas e produtos da Cencihub.",
  "movidesk:read": "Permite consultar chamados, pessoas, serviços e históricos no Movidesk.",
  "movidesk:write": "Permite editar campos de chamados existentes no Movidesk quando uma ferramenta de edição estiver disponível.",
  "knowledge:read": "Permite consultar as fontes e informações da base de conhecimento compartilhada.",
  "knowledge:write": "Permite importar chamados solicitados e enviar propostas de processos de trabalho para revisão humana.",
  "feedback:write": "Permite registrar feedback explícito e limitações observadas da Íris, conforme os Termos de Uso e o Aviso de Privacidade.",
  offline_access: "Permite renovar a sessão sem pedir autorização novamente, enquanto a autorização continuar válida.",
};
const editableScopes = ["movidesk:read", "movidesk:write", "knowledge:read", "knowledge:write", "feedback:write", "cencihub:read", "offline_access"];
const toolTitle = (name: string) => toolTitles[name] ?? name;
const shortDate = (value: string) => new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" }).format(new Date(`${value}T12:00:00Z`));
const comparisonLabel = (current: number, previous: number) => previous === 0 ? current === 0 ? "sem registros nos dois períodos" : "novo neste período" : `${current > previous ? "+" : ""}${((current - previous) / previous * 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% vs período anterior`;
const comparisonTone = (current: number, previous: number, lowerIsBetter: boolean) => current === previous ? "neutral" : lowerIsBetter ? current > previous ? "negative" : "positive" : "neutral";
type AdminSectionKey = "team" | "supabase" | "telemetry" | "feedback" | "workProcesses" | "workerLogs";
type SectionRequestKey = AdminSectionKey | "tokenLifetime";
const sectionTitles: Record<AdminSectionKey, string> = { team: "Acesso ao MCP", supabase: "Supabase", telemetry: "Uso e erros", feedback: "Feedback e autodiagnóstico", workProcesses: "Processos de trabalho", workerLogs: "Logs do Worker" };

export default function UserAdminPanel() {
  const [databaseUsageRefresh, setDatabaseUsageRefresh] = useState(0);
  const [email, setEmail] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [toolMetricsResponse, setToolMetricsResponse] = useState<{ status: "available" | "unavailable"; data: ToolMetrics | null } | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" } | null>(null);
  const [tokenLifetimeDraft, setTokenLifetimeDraft] = useState(String(DEFAULT_ACCESS_TOKEN_LIFETIME_MS));
  const [savingTokenLifetime, setSavingTokenLifetime] = useState(false);
  const [busy, setBusy] = useState("");
  const [openSections, setOpenSections] = useState<Record<AdminSectionKey, boolean>>({ team: true, supabase: false, telemetry: false, feedback: false, workProcesses: false, workerLogs: false });
  const [workProcessRefreshControl, setWorkProcessRefreshControl] = useState<WorkProcessRefreshControl | null>(null);
  const [databaseRefreshControl, setDatabaseRefreshControl] = useState<DatabaseBrowserRefreshControl | null>(null);
  const [feedbackRefreshControl, setFeedbackRefreshControl] = useState<FeedbackRefreshControl | null>(null);
  const openSectionsRef = useRef(openSections);
  const [loadingSections, setLoadingSections] = useState<Record<SectionRequestKey, boolean>>({ team: false, supabase: false, telemetry: false, tokenLifetime: false, feedback: false, workProcesses: false, workerLogs: false });
  const [sectionErrors, setSectionErrors] = useState<Partial<Record<SectionRequestKey, string>>>({});
  const requests = useRef<Partial<Record<SectionRequestKey, AbortController>>>({});
  const [addingUser, setAddingUser] = useState(false);
  const [recentImportsPage, setRecentImportsPage] = useState(0);

  const notify = useCallback((message: string, tone: "success" | "error") => setToast({ message, tone }), []);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), toast.tone === "error" ? 6500 : 4500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const beginRequest = useCallback((section: SectionRequestKey) => {
    requests.current[section]?.abort();
    const controller = new AbortController();
    requests.current[section] = controller;
    setLoadingSections((current) => ({ ...current, [section]: true }));
    setSectionErrors((current) => ({ ...current, [section]: undefined }));
    return controller;
  }, []);

  const finishRequest = useCallback((section: SectionRequestKey, controller: AbortController) => {
    if (controller.signal.aborted) return;
    if (requests.current[section] === controller) requests.current[section] = undefined;
    setLoadingSections((current) => ({ ...current, [section]: false }));
  }, []);

  const loadUsers = useCallback(async () => {
    if (!openSectionsRef.current.team) return;
    const controller = beginRequest("team");
    try {
      const response = await fetch("/api/admin/users", { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("Não foi possível carregar as contas autorizadas.");
      const data = await response.json() as User[];
      if (!controller.signal.aborted) setUsers(data);
    } catch {
      if (!controller.signal.aborted) { setSectionErrors((current) => ({ ...current, team: "Não foi possível carregar as contas autorizadas." })); notify("Não foi possível carregar as contas autorizadas.", "error"); }
    } finally { finishRequest("team", controller); }
  }, [beginRequest, finishRequest, notify]);

  const loadOverview = useCallback(async () => {
    if (!openSectionsRef.current.supabase) return;
    const controller = beginRequest("supabase");
    try {
      const response = await fetch("/api/admin/overview", { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("Não foi possível atualizar o painel Supabase.");
      const data = await response.json() as Overview;
      if (!controller.signal.aborted) { setOverview(data); setRecentImportsPage(0); }
    } catch {
      if (!controller.signal.aborted) { setSectionErrors((current) => ({ ...current, supabase: "Não foi possível carregar os dados do Supabase." })); notify("Não foi possível atualizar o painel Supabase.", "error"); }
    } finally { finishRequest("supabase", controller); }
  }, [beginRequest, finishRequest, notify]);

  useEffect(() => {
    if (!openSections.team) return;
    let active = true;
    queueMicrotask(() => { if (active) void loadUsers(); });
    return () => { active = false; };
  }, [openSections.team, loadUsers]);

  useEffect(() => {
    const openHashSection = () => {
      const section = window.location.hash.slice(1);
      if (section === "database") {
        if (!openSectionsRef.current.supabase) {
          const next = { ...openSectionsRef.current, supabase: true };
          openSectionsRef.current = next;
          setOpenSections(next);
          void loadOverview();
        } else {
          window.requestAnimationFrame(() => document.getElementById("database")?.scrollIntoView({ block: "start" }));
        }
        return;
      }
      if (section !== "feedback" && section !== "work-processes") return;
      const key = section === "work-processes" ? "workProcesses" : section;
      const next = { ...openSectionsRef.current, [key]: true };
      openSectionsRef.current = next;
      setOpenSections(next);
    };
    openHashSection();
    window.addEventListener("hashchange", openHashSection);
    return () => window.removeEventListener("hashchange", openHashSection);
  }, [loadOverview]);

  useEffect(() => {
    if (!openSections.supabase || window.location.hash !== "#database") return;
    const frame = window.requestAnimationFrame(() => document.getElementById("database")?.scrollIntoView({ block: "start" }));
    return () => window.cancelAnimationFrame(frame);
  }, [openSections.supabase]);

  async function loadToolMetrics() {
    if (!openSectionsRef.current.telemetry) return;
    const controller = beginRequest("telemetry");
    try {
      const response = await fetch("/api/admin/tool-metrics", { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("Métricas indisponíveis.");
      const data = await response.json() as { status: "available" | "unavailable"; data: ToolMetrics | null };
      if (!controller.signal.aborted) setToolMetricsResponse(data);
    } catch {
      if (!controller.signal.aborted) { setSectionErrors((current) => ({ ...current, telemetry: "As métricas do MCP estão indisponíveis no momento." })); setToolMetricsResponse({ status: "unavailable", data: null }); }
    } finally { finishRequest("telemetry", controller); }
  }

  const loadTokenLifetime = useCallback(async () => {
    if (!openSectionsRef.current.team) return;
    const controller = beginRequest("tokenLifetime");
    try {
      const response = await fetch("/api/admin/token-lifetime", { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("Não foi possível carregar a configuração de expiração.");
      const settings = await response.json() as { accessTokenLifetimeMs?: number };
      if (!controller.signal.aborted && Number.isSafeInteger(settings.accessTokenLifetimeMs)) setTokenLifetimeDraft(String(settings.accessTokenLifetimeMs));
    } catch {
      if (!controller.signal.aborted) { setSectionErrors((current) => ({ ...current, tokenLifetime: "Não foi possível carregar a configuração de expiração." })); notify("Não foi possível carregar a configuração de expiração.", "error"); }
    } finally { finishRequest("tokenLifetime", controller); }
  }, [beginRequest, finishRequest, notify]);

  useEffect(() => {
    if (openSections.team) {
      void loadTokenLifetime();
      return;
    }
    requests.current.tokenLifetime?.abort();
    requests.current.tokenLifetime = undefined;
    setLoadingSections((current) => ({ ...current, tokenLifetime: false }));
    setSectionErrors((current) => ({ ...current, tokenLifetime: undefined }));
    setTokenLifetimeDraft(String(DEFAULT_ACCESS_TOKEN_LIFETIME_MS));
  }, [loadTokenLifetime, openSections.team]);

  function clearSectionData(section: AdminSectionKey) {
    setSectionErrors((current) => ({ ...current, [section]: undefined }));
    if (section === "team") setUsers([]);
    if (section === "supabase") { setOverview(null); setRecentImportsPage(0); }
    if (section === "telemetry") setToolMetricsResponse(null);
  }

  function toggleSection(section: AdminSectionKey) {
    const willOpen = !openSectionsRef.current[section];
    const next = { ...openSectionsRef.current, [section]: willOpen };
    openSectionsRef.current = next;
    setOpenSections(next);
    if (willOpen) {
      if (section === "supabase") void loadOverview();
      if (section === "telemetry") void loadToolMetrics();
      return;
    }
    requests.current[section]?.abort();
    requests.current[section] = undefined;
    setLoadingSections((current) => ({ ...current, [section]: false }));
    clearSectionData(section);
  }

  const handleWorkProcessRefreshControlChange = useCallback((control: WorkProcessRefreshControl | null) => setWorkProcessRefreshControl(control), []);
  const handleDatabaseRefreshControlChange = useCallback((control: DatabaseBrowserRefreshControl | null) => setDatabaseRefreshControl(control), []);
  const handleFeedbackRefreshControlChange = useCallback((control: FeedbackRefreshControl | null) => setFeedbackRefreshControl(control), []);

  useEffect(() => () => { Object.values(requests.current).forEach((controller) => controller?.abort()); }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setToast(null); setAddingUser(true);
    try {
      const response = await fetch("/api/admin/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) { notify(data.error ?? "Não foi possível cadastrar.", "error"); return; }
      setEmail(""); notify("Acesso liberado. A pessoa deverá autorizar as permissões no ChatGPT.", "success"); await loadUsers();
    } catch {
      notify("Não foi possível cadastrar. Tente novamente.", "error");
    } finally {
      setAddingUser(false);
    }
  }

  async function remove(target: User) {
    if (!window.confirm(`Remover o acesso de ${target.email}?`)) return;
    setBusy(`remove:${target.email}`); setToast(null);
    try {
      const response = await fetch("/api/admin/users", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: target.email }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) { notify(data.error ?? "Não foi possível remover.", "error"); return; }
      notify("Acesso removido.", "success"); await loadUsers();
    } catch {
      notify("Não foi possível remover. Tente novamente.", "error");
    } finally {
      setBusy("");
    }
  }

  async function logout(target: User) {
    if (!window.confirm(`Deslogar ${target.email}? Todos os access tokens, refresh tokens e autorizações pendentes serão invalidados. A conta continuará autorizada e precisará conectar novamente.`)) return;
    setBusy(`logout:${target.email}`); setToast(null);
    try {
      const response = await fetch("/api/admin/users/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: target.email }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) { notify(data.error ?? "Não foi possível deslogar a conta.", "error"); return; }
      notify(`Sessões de ${target.email} encerradas. A conta deverá se autenticar novamente.`, "success");
      await loadUsers();
    } catch {
      notify("Não foi possível deslogar a conta. Tente novamente.", "error");
    } finally {
      setBusy("");
    }
  }

  async function setScope(target: User, scope: string, enabled: boolean) {
    const key = `scope:${target.email}:${scope}`;
    setBusy(key); setToast(null);
    try {
      const response = await fetch("/api/admin/users", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: target.email, scope, enabled }) });
      const data = await response.json() as { error?: string };
      if (!response.ok) { notify(data.error ?? "Não foi possível atualizar a permissão.", "error"); return; }
      const reconnect = enabled && !target.tokenScopes.includes(scope);
      notify(enabled ? reconnect ? `Permissão ativada. ${target.email} precisa reconectar para recebê-la no token.` : "Permissão ativada." : "Permissão desativada imediatamente.", "success");
      await loadUsers();
    } catch {
      notify("Não foi possível atualizar a permissão. Tente novamente.", "error");
    } finally {
      setBusy("");
    }
  }

  async function saveTokenLifetime(event: React.FormEvent) {
    event.preventDefault(); setToast(null);
    const accessTokenLifetimeMs = Number(tokenLifetimeDraft);
    if (!Number.isSafeInteger(accessTokenLifetimeMs) || accessTokenLifetimeMs < MIN_ACCESS_TOKEN_LIFETIME_MS || accessTokenLifetimeMs > MAX_ACCESS_TOKEN_LIFETIME_MS) {
      notify(`Informe um inteiro entre ${MIN_ACCESS_TOKEN_LIFETIME_MS} e ${MAX_ACCESS_TOKEN_LIFETIME_MS} ms.`, "error");
      return;
    }
    setSavingTokenLifetime(true);
    try {
      const response = await fetch("/api/admin/token-lifetime", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accessTokenLifetimeMs }) });
      const data = await response.json() as { accessTokenLifetimeMs?: number; error?: string };
      if (!response.ok) { notify(data.error ?? "Não foi possível salvar a expiração.", "error"); return; }
      setTokenLifetimeDraft(String(data.accessTokenLifetimeMs ?? accessTokenLifetimeMs));
      notify("Validade salva. Será aplicada aos próximos access tokens emitidos.", "success");
    } catch {
      notify("Não foi possível salvar a configuração. Tente novamente.", "error");
    } finally {
      setSavingTokenLifetime(false);
    }
  }

  const knowledge = overview?.knowledge.data;
  const recentImports = knowledge?.recentImports.slice(0, MAX_RECENT_IMPORTS) ?? [];
  const recentImportsPageCount = Math.ceil(recentImports.length / RECENT_IMPORTS_PAGE_SIZE);
  const visibleRecentImports = recentImports.slice(recentImportsPage * RECENT_IMPORTS_PAGE_SIZE, (recentImportsPage + 1) * RECENT_IMPORTS_PAGE_SIZE);
  const toolMetrics = toolMetricsResponse?.data;
  const maxToolCalls = Math.max(1, ...(toolMetrics?.usageByTool.map((item) => item.calls) ?? []));
  const maxDailyCalls = Math.max(1, ...(toolMetrics?.callsByDay.map((item) => item.calls) ?? []));
  const maxHttpErrors = Math.max(1, ...(toolMetrics?.httpErrorsByStatus.map((item) => item.count) ?? []));
  const maxLatencyP95 = Math.max(1, ...(toolMetrics?.latencyByTool.map((item) => item.p95Ms) ?? []));
  const currentToolErrorRate = toolMetrics?.periodComparison.current.calls ? toolMetrics.periodComparison.current.errors / toolMetrics.periodComparison.current.calls * 100 : 0;
  const previousToolErrorRate = toolMetrics?.periodComparison.previous.calls ? toolMetrics.periodComparison.previous.errors / toolMetrics.periodComparison.previous.calls * 100 : 0;
  return <div className="admin-content">
    {toast ? <div className={`toast toast-${toast.tone}`} role={toast.tone === "error" ? "alert" : "status"} aria-atomic="true">
      <span className="toast-icon" aria-hidden="true">{toast.tone === "success" ? "✓" : "!"}</span>
      <p className="toast-message">{toast.message}</p>
      <button className="toast-dismiss" type="button" onClick={() => setToast(null)} aria-label="Fechar aviso">×</button>
    </div> : null}
    <section className={`admin-section admin-section-collapsible${openSections.team ? " is-open" : ""}`} aria-labelledby="team-title">
      <div className="section-title"><div><span className="panel-heading">PERMISSÕES</span><h2 id="team-title">Acesso ao MCP</h2></div><button className="admin-section-toggle" type="button" aria-expanded={openSections.team} aria-controls="team-section-content" aria-label={`${openSections.team ? "Recolher" : "Expandir"} ${sectionTitles.team}`} onClick={() => toggleSection("team")}><span aria-hidden="true">{openSections.team ? "−" : "+"}</span></button></div>
      {openSections.team ? <div id="team-section-content" className="admin-section-body" aria-busy={loadingSections.team}>
      <p className="section-description">Gerencie separadamente as permissões de cada conta. Desativar um escopo bloqueia seu uso imediatamente; ativar um escopo ausente do token exige reconexão no ChatGPT.</p>
      <form onSubmit={submit} className="user-form"><div className="input-wrap"><span>+</span><input aria-label="E-mail do suporte" type="email" placeholder="analista@empresa.com" value={email} onChange={(event) => setEmail(event.target.value)} required /></div><button type="submit" disabled={addingUser}>{addingUser && <LoadingSpinner label="Liberando acesso" compact />}{addingUser ? "Liberando…" : "Liberar acesso"}</button></form>
      <div className="user-list"><div className="table-heading"><div><strong>Contas autorizadas</strong><span>{users.length} {users.length === 1 ? "pessoa" : "pessoas"}</span></div><span className="table-label">PAPEL / ESCOPOS / AÇÃO</span></div><div className="user-table">{loadingSections.team && users.length === 0 ? <div className="loading-message team-loading-message"><span className="team-loading-icon"><LoadingSpinner label="Carregando contas autorizadas" /></span><span>Carregando contas…</span></div> : sectionErrors.team ? <div className="empty-state" role="alert">{sectionErrors.team} <button type="button" onClick={() => void loadUsers()}>Tentar novamente</button></div> : users.map((item) => <div className="user-row" key={item.email}><span className="table-avatar">{item.email.slice(0, 1).toUpperCase()}</span><div className="user-info"><strong>{item.email}</strong><span>{item.activeTokenCount} token(s) ativo(s) · expira {dateTime(item.latestTokenExpiry)}</span>{item.activeTokenCount > 0 ? <span className="user-token-scopes">Escopos em tokens ativos (união): {item.tokenScopes.length ? item.tokenScopes.join(", ") : "nenhum"}</span> : null}<div className="user-scope-controls" aria-label={`Permissões de ${item.email}`}><strong>Escopos habilitados para a conta</strong>{editableScopes.map((scope) => { const enabled = item.enabledScopes.includes(scope); const busyKey = `scope:${item.email}:${scope}`; const saving = busy === busyKey; const description = scopeDescriptions[scope]; const permanent = item.role === "master" && scope !== "movidesk:write"; const locked = Boolean(busy) || permanent; return <label className={`scope-toggle${saving ? " is-saving" : ""}${permanent ? " is-locked" : ""}`} key={scope} title={description} data-tooltip={description}><input type="checkbox" checked={enabled} disabled={locked} aria-label={`${permanent ? "Escopo permanente" : enabled ? "Desativar" : "Ativar"} ${scope} para ${item.email}`} onChange={(event) => void setScope(item, scope, event.target.checked)} /><span className="scope-name">{scope}</span>{saving ? <LoadingSpinner label={`Salvando ${scope}`} compact /> : null}</label>; })}</div></div><span className={`role-badge ${item.role === "master" ? "role-master" : "role-support"}`}>{item.role === "master" ? "MASTER" : "ANALISTA"}</span><div className="user-actions"><button className="logout-button" type="button" onClick={() => void logout(item)} disabled={Boolean(busy)} aria-label={busy === `logout:${item.email}` ? `Deslogando ${item.email}` : `Deslogar ${item.email}`}>{busy === `logout:${item.email}` && <LoadingSpinner label={`Deslogando ${item.email}`} compact />}Deslogar</button><button className="remove-button" type="button" onClick={() => void remove(item)} disabled={Boolean(busy)} aria-label={busy === `remove:${item.email}` ? `Removendo ${item.email}` : `Remover ${item.email}`}>{busy === `remove:${item.email}` && <LoadingSpinner label={`Removendo ${item.email}`} compact />}Remover</button></div></div>)}{!loadingSections.team && !sectionErrors.team && users.length === 0 ? <div className="empty-state">Nenhuma pessoa autorizada.</div> : null}</div></div>

      <div className="token-lifetime-settings" aria-labelledby="token-lifetime-title">
        <div className="section-title"><div><span className="panel-heading">SEGURANÇA DA SESSÃO</span><h3 id="token-lifetime-title">Expiração do access token</h3></div></div>
        <div id="token-lifetime-section-content" aria-busy={loadingSections.tokenLifetime}>
          {loadingSections.tokenLifetime ? <p className="quiet-message loading-message"><LoadingSpinner label="Carregando validade do access token" />Carregando configuração…</p> : sectionErrors.tokenLifetime ? <p className="quiet-message" role="alert">{sectionErrors.tokenLifetime} <button type="button" onClick={() => void loadTokenLifetime()}>Tentar novamente</button></p> : <>
          <p className="section-description">Define a validade em milissegundos para access tokens novos e renovados. Tokens já emitidos mantêm a expiração atual; refresh tokens continuam com validade própria de até 90 dias.</p>
          <form onSubmit={saveTokenLifetime} className="user-form">
            <div className="input-wrap"><input aria-label="Validade do access token em milissegundos" type="number" min={MIN_ACCESS_TOKEN_LIFETIME_MS} max={MAX_ACCESS_TOKEN_LIFETIME_MS} step="1" value={tokenLifetimeDraft} onChange={(event) => setTokenLifetimeDraft(event.target.value)} required /><span aria-hidden="true">ms</span></div>
            <button type="submit" disabled={savingTokenLifetime}>{savingTokenLifetime && <LoadingSpinner label="Salvando validade" compact />}{savingTokenLifetime ? "Salvando…" : "Salvar validade"}</button>
          </form>
          <p className="quiet-message">Limite permitido: {MIN_ACCESS_TOKEN_LIFETIME_MS.toLocaleString("pt-BR")} a {MAX_ACCESS_TOKEN_LIFETIME_MS.toLocaleString("pt-BR")} ms. O padrão é {DEFAULT_ACCESS_TOKEN_LIFETIME_MS.toLocaleString("pt-BR")} ms.</p>
          </>}
        </div>
      </div>
      </div> : <div id="team-section-content" hidden />}
    </section>
    <section className={`admin-section admin-section-collapsible${openSections.telemetry ? " is-open" : ""}`} aria-labelledby="telemetry-title">
      <div className="section-title"><div><span className="panel-heading">ATIVIDADE DO MCP</span><h2 id="telemetry-title">Uso e erros</h2></div><button className="admin-section-toggle" type="button" aria-expanded={openSections.telemetry} aria-controls="telemetry-section-content" aria-label={`${openSections.telemetry ? "Recolher" : "Expandir"} ${sectionTitles.telemetry}`} onClick={() => toggleSection("telemetry")}><span aria-hidden="true">{openSections.telemetry ? "−" : "+"}</span></button></div>
      {openSections.telemetry ? <div id="telemetry-section-content" className="admin-section-body" aria-busy={loadingSections.telemetry}>
      <p className="section-description">Métricas das chamadas processadas pelo MCP neste Site.</p>
      {loadingSections.telemetry && !toolMetrics ? <p className="quiet-message loading-message"><LoadingSpinner label="Carregando métricas do MCP" />Carregando métricas do MCP…</p> : toolMetricsResponse?.status === "unavailable" ? <p className="quiet-message" role="alert">{sectionErrors.telemetry ?? "As métricas do MCP estão indisponíveis no momento."} <button type="button" onClick={() => void loadToolMetrics()}>Tentar novamente</button></p> : !toolMetrics ? <p className="quiet-message">As métricas ainda não foram carregadas.</p> : <div className="admin-data-grid telemetry-grid">
        <div className="period-comparison-grid" aria-label="Comparação dos últimos 30 dias com os 30 dias anteriores">
          <div className="period-metric"><span>CHAMADAS · 30 DIAS</span><strong>{toolMetrics.periodComparison.current.calls.toLocaleString("pt-BR")}</strong><small className="comparison-neutral">{comparisonLabel(toolMetrics.periodComparison.current.calls, toolMetrics.periodComparison.previous.calls)}</small><small>{toolMetrics.periodComparison.previous.calls.toLocaleString("pt-BR")} no período anterior</small></div>
          <div className="period-metric"><span>ERROS · 30 DIAS</span><strong>{toolMetrics.periodComparison.current.errors.toLocaleString("pt-BR")}</strong><small className={`comparison-${comparisonTone(toolMetrics.periodComparison.current.errors, toolMetrics.periodComparison.previous.errors, true)}`}>{comparisonLabel(toolMetrics.periodComparison.current.errors, toolMetrics.periodComparison.previous.errors)}</small><small>{toolMetrics.periodComparison.previous.errors.toLocaleString("pt-BR")} no período anterior</small></div>
          <div className="period-metric"><span>TAXA DE ERRO</span><strong>{currentToolErrorRate.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</strong><small className={`comparison-${comparisonTone(currentToolErrorRate, previousToolErrorRate, true)}`}>{currentToolErrorRate === previousToolErrorRate ? "estável vs período anterior" : `${currentToolErrorRate > previousToolErrorRate ? "+" : ""}${(currentToolErrorRate - previousToolErrorRate).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} p.p. vs período anterior`}</small><small>{previousToolErrorRate.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% no período anterior</small></div>
        </div>
        <div className="telemetry-error-grid">
          <section className="data-card telemetry-card" aria-labelledby="activity-trend-title">
          <div className="telemetry-heading"><div><h3 id="activity-trend-title">Atividade diária</h3><span>Chamadas e falhas nos últimos 30 dias</span></div><strong>{toolMetrics.callsByDay.reduce((sum, day) => sum + day.errors, 0)} erros</strong></div>
          <div className="activity-chart" role="img" aria-label="Chamadas diárias, divididas entre sucesso e erro, nos últimos 30 dias">
            {toolMetrics.callsByDay.map((day) => {
              const barHeight = day.calls ? Math.max(3, day.calls / maxDailyCalls * 100) : 0;
              const successes = Math.max(0, day.calls - day.errors);
              return <div className="activity-chart-column" key={day.date} title={`${shortDate(day.date)}: ${day.calls} chamadas, ${successes} sucessos, ${day.errors} erros`}><span className="activity-count" aria-hidden="true" style={{ bottom: `calc(${barHeight}% + 3px)` }}>{day.calls > 0 && (day.calls >= maxDailyCalls * 0.45 || day.errors > 0) ? day.calls : ""}</span><span className="activity-bar" style={{ height: `${barHeight}%` }}><span className="activity-errors-segment" style={{ flexGrow: day.errors }} /><span className="activity-success-segment" style={{ flexGrow: successes }} /></span><span className="sr-only">{shortDate(day.date)}: {day.calls} chamadas, {successes} sucessos e {day.errors} erros</span></div>;
            })}
          </div>
          <div className="chart-axis-labels"><span>{toolMetrics.callsByDay[0] ? shortDate(toolMetrics.callsByDay[0].date) : ""}</span><span>Hoje</span></div>
          <div className="activity-legend"><span><i className="legend-success" />Sucesso</span><span><i className="legend-error" />Erro</span></div>
          </section>
          <section className="data-card telemetry-card" aria-labelledby="http-errors-title">
            <div className="telemetry-heading"><div><h3 id="http-errors-title">Retornos HTTP de erro</h3><span>Códigos reportados pelas ferramentas · últimos 30 dias</span></div><strong>{toolMetrics.httpErrorsByStatus.reduce((sum, item) => sum + item.count, 0)}</strong></div>
            {toolMetrics.httpErrorsByStatus.length ? <div className="http-status-chart" role="img" aria-label="Retornos HTTP de erro por código nos últimos 30 dias">
              {toolMetrics.httpErrorsByStatus.map((item) => <div className="http-status-row" key={item.status} title={`HTTP ${item.status}: ${item.count} ${item.count === 1 ? "retorno" : "retornos"}`}>
                <strong className="http-status-code">{item.status}</strong><span className="usage-bar-track"><span className="http-status-fill" style={{ width: `${Math.max(2, item.count / maxHttpErrors * 100)}%` }} /></span><strong>{item.count.toLocaleString("pt-BR")}</strong>
              </div>)}
            </div> : <p className="quiet-message">Nenhum código HTTP de erro identificado neste período.</p>}
            <p className="http-status-note">Inclui erros que informaram um status HTTP; as demais falhas aparecem nas categorias e na lista recente.</p>
          </section>
          <section className="data-card telemetry-card" aria-labelledby="error-category-title">
            <div className="telemetry-heading"><div><h3 id="error-category-title">Causas registradas</h3><span>Tipos de falha · últimos 30 dias</span></div><strong>{toolMetrics.errorsByCategory.reduce((sum, item) => sum + item.count, 0)}</strong></div>
            {toolMetrics.errorsByCategory.length ? <div className="error-category-list">{toolMetrics.errorsByCategory.map((item) => <div className="error-category-row" key={item.errorCode}><span>{errorTitles[item.errorCode] ?? "Falha na ferramenta"}<small>{item.count.toLocaleString("pt-BR")} atual · {item.previousCount.toLocaleString("pt-BR")} anterior · {comparisonLabel(item.count, item.previousCount)}</small></span><strong>{item.count.toLocaleString("pt-BR")}</strong></div>)}</div> : <p className="quiet-message">Nenhuma falha registrada neste período.</p>}
          </section>
          <section className="data-card telemetry-card" aria-labelledby="error-account-title">
            <div className="telemetry-heading"><div><h3 id="error-account-title">Contas mais afetadas</h3><span>Somente erros com identidade validada · 30 dias</span></div></div>
            {toolMetrics.errorsByAccount.length ? <div className="error-category-list">{toolMetrics.errorsByAccount.map((item) => <div className="error-category-row error-account-row" key={item.userEmail}><span title={item.userEmail}>{item.userEmail}</span><strong>{item.count.toLocaleString("pt-BR")}</strong></div>)}</div> : <p className="quiet-message">Sem erros associados a uma conta neste período.</p>}
          </section>
          <section className="data-card telemetry-card recent-errors-card" aria-labelledby="recent-errors-title">
          <div className="telemetry-heading"><div><h3 id="recent-errors-title">Dez erros mais recentes</h3><span>Retenção de até 90 dias</span></div></div>
          {toolMetrics.recentErrors.length ? <div className="recent-error-list">{toolMetrics.recentErrors.map((item, index) => <div className="recent-error-row" key={`${item.occurredAt}-${item.toolName}-${index}`}><div><strong className="tool-name-line"><span className="tool-name-friendly">{toolTitle(item.toolName)}</span><code className="tool-name-technical">{item.toolName}</code></strong><span>{errorTitles[item.errorCode] ?? "Falha na ferramenta"}</span><span>{item.userEmail ?? "Conta não identificada"} · {item.durationMs === null ? "Duração indisponível" : `${item.durationMs.toLocaleString("pt-BR")} ms`}{item.httpStatus ? ` · HTTP ${item.httpStatus}` : ""}</span></div><time dateTime={item.occurredAt}>{dateTime(item.occurredAt)}</time></div>)}</div> : <p className="quiet-message">Nenhum erro registrado.</p>}
          </section>
        </div>
        <section className="data-card telemetry-card usage-telemetry-card" aria-labelledby="tool-usage-title">
          <div className="telemetry-heading"><div><h3 id="tool-usage-title">Uso por ferramenta</h3><span>Últimos 30 dias · latência média das medições disponíveis</span></div><strong>{toolMetrics.totalCalls.toLocaleString("pt-BR")}</strong></div>
          {toolMetrics.usageByTool.length ? <div className="usage-chart" role="img" aria-label="Chamadas às ferramentas da Íris nos últimos 30 dias">
            {toolMetrics.usageByTool.map((item) => <div className="usage-bar-row" key={item.toolName} title={`${toolTitle(item.toolName)} (${item.toolName}): ${item.calls} calls, ${item.errors} erros`}>
              <div className="usage-tool-header"><span className="tool-name-line"><span className="tool-name-friendly">{toolTitle(item.toolName)}</span><code className="tool-name-technical">{item.toolName}</code></span><strong>{item.calls.toLocaleString("pt-BR")} calls</strong></div>
              <div className="usage-metrics"><span>{item.successRatePercent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% sucesso</span><span>{item.averageLatencyMs === null ? "latência indisponível" : `${item.averageLatencyMs.toLocaleString("pt-BR")} ms méd.`}</span></div>
              <span className="usage-bar-track"><span className="usage-bar-fill" style={{ width: `${Math.max(2, item.calls / maxToolCalls * 100)}%` }} /></span><small className="usage-error-count">{item.errors} erros</small>
            </div>)}
          </div> : <p className="quiet-message">Ainda não há chamadas registradas neste período.</p>}
        </section>
        <section className="data-card telemetry-card latency-telemetry-card" aria-labelledby="latency-title">
          <div className="telemetry-heading"><div><h3 id="latency-title">Ferramentas com maior latência</h3><span>P95 e P50 das execuções medidas · últimos 30 dias</span></div></div>
          {toolMetrics.latencyByTool.length ? <>
            <div className="latency-legend"><span><i className="latency-p95-key" />Faixa até P95</span><span><i className="latency-p50-key" />P50 (típica)</span></div>
            <div className="latency-chart">{toolMetrics.latencyByTool.map((item) => <div className="latency-row" key={item.toolName} title={`${toolTitle(item.toolName)} (${item.toolName}): P50 ${item.p50Ms.toLocaleString("pt-BR")} ms, P95 ${item.p95Ms.toLocaleString("pt-BR")} ms em ${item.samples} execuções medidas`}>
              <div className="latency-tool-header"><span className="tool-name-line"><span className="tool-name-friendly">{toolTitle(item.toolName)}</span><code className="tool-name-technical">{item.toolName}</code></span><strong>{item.samples.toLocaleString("pt-BR")} {item.samples === 1 ? "medição" : "medições"}</strong></div>
              <span className="latency-values"><strong>P95 {item.p95Ms.toLocaleString("pt-BR")} ms</strong><small>P50 {item.p50Ms.toLocaleString("pt-BR")} ms</small></span>
              <span className="latency-track"><span className="latency-p95" style={{ width: `${Math.max(2, item.p95Ms / maxLatencyP95 * 100)}%` }}><span className="latency-p50" style={{ width: `${item.p95Ms ? Math.min(100, item.p50Ms / item.p95Ms * 100) : 0}%` }} /></span></span>
            </div>)}</div>
            <p className="http-status-note">P95 ajuda a perceber lentidão que a média pode esconder. Considere o número de execuções ao comparar ferramentas; amostras pequenas variam mais.</p>
          </> : <p className="quiet-message">Ainda não há durações suficientes registradas neste período.</p>}
        </section>
      </div>}
      </div> : <div id="telemetry-section-content" hidden />}
    </section>
    <section className={`admin-section admin-section-collapsible${openSections.supabase ? " is-open" : ""}`} aria-labelledby="connection-title">
      <div className="section-title"><div><span className="panel-heading">CONEXÃO E CONHECIMENTO</span><h2 id="connection-title">Supabase</h2></div><div className="admin-section-actions">{openSections.supabase ? <button className="refresh-button" type="button" onClick={() => { void loadOverview(); databaseRefreshControl?.refresh(); setDatabaseUsageRefresh((value) => value + 1); }} disabled={loadingSections.supabase || Boolean(databaseRefreshControl?.loading)}>{(loadingSections.supabase || databaseRefreshControl?.loading) && <LoadingSpinner label="Atualizando painel e catálogo" compact />}{loadingSections.supabase || databaseRefreshControl?.loading ? "Atualizando…" : "Atualizar painel"}</button> : null}<button className="admin-section-toggle" type="button" aria-expanded={openSections.supabase} aria-controls="supabase-section-content" aria-label={`${openSections.supabase ? "Recolher" : "Expandir"} ${sectionTitles.supabase}`} onClick={() => toggleSection("supabase")}><span aria-hidden="true">{openSections.supabase ? "−" : "+"}</span></button></div></div>
      {openSections.supabase ? <div id="supabase-section-content" className="admin-section-body" aria-busy={loadingSections.supabase}>
      {sectionErrors.supabase && !overview ? <p className="quiet-message" role="alert">{sectionErrors.supabase} <button type="button" onClick={() => void loadOverview()}>Tentar novamente</button></p> : !overview && loadingSections.supabase ? <p className="quiet-message loading-message"><LoadingSpinner label="Consultando conexão e indicadores" />Consultando Supabase…</p> : overview ? <><div className="connection-card">
        <span className={`connection-indicator ${overview?.connection.status === "online" ? "is-online" : "is-offline"}`} />
        <div className="connection-copy"><strong>{!overview ? "Verificando conexão" : overview.connection.status === "online" ? "Conexão disponível" : "Conexão indisponível"}</strong><span>{overview ? connectionDiagnostics[overview.connection.diagnostic] : "Consultando a base de conhecimento da Íris"}</span></div>
        <span className="connection-latency">{overview?.connection.latencyMs === null || !overview ? "—" : `${overview.connection.latencyMs} ms`}</span>
      </div>
      {overview ? <div className="diagnostic-row"><span>Diagnóstico dos indicadores</span><strong className={overview.knowledge.status === "available" ? "diagnostic-ok" : "diagnostic-attention"}>{knowledgeDiagnostics[overview.knowledge.diagnostic]}</strong></div> : null}
      {knowledge ? <>
        <div className="metric-grid"><div className="metric-card"><span>FONTES ATIVAS</span><strong>{knowledge.sources.filter((source) => source.active).length}</strong></div><div className="metric-card"><span>REGISTROS INDEXADOS</span><strong>{knowledge.recordCount.toLocaleString("pt-BR")}</strong></div><div className="metric-card"><span>TRECHOS INDEXADOS</span><strong>{knowledge.chunkCount.toLocaleString("pt-BR")}</strong></div></div>
        <div className="admin-data-grid">
          <section className="data-card"><h3>Fontes cadastradas</h3>{knowledge.sources.length ? knowledge.sources.map((source) => <div className="source-row" key={source.id ?? source.code}><div><strong>{source.name ?? source.code ?? "Fonte"}</strong><span>{source.active ? "Ativa" : "Inativa"}</span></div><span>{source.recordCount} registros · {source.chunkCount} trechos</span></div>) : <p className="quiet-message">Nenhuma fonte cadastrada.</p>}</section>
          <section className="data-card recent-imports-card"><h3>Importações recentes</h3>{recentImports.length ? <>
            {visibleRecentImports.map((item, index) => <div className="source-row import-row" key={`${item.ticketId}-${item.createdAt}-${recentImportsPage}-${index}`}><div><strong>{item.title ?? `Chamado ${item.ticketId ?? ""}`}</strong><span>Movidesk {item.ticketId ? `· ${item.ticketId}` : ""} · {item.chunkCount} trechos · por {item.actorEmail ?? "analista"}</span></div><span>{dateTime(item.createdAt)}</span></div>)}
            {recentImportsPageCount > 1 ? <nav className="recent-import-pagination" aria-label="Paginação das importações recentes"><span>Mostrando {recentImportsPage * RECENT_IMPORTS_PAGE_SIZE + 1}–{Math.min((recentImportsPage + 1) * RECENT_IMPORTS_PAGE_SIZE, recentImports.length)} de {recentImports.length} · página {recentImportsPage + 1} de {recentImportsPageCount}</span><div><button type="button" aria-label="Página anterior de importações" onClick={() => setRecentImportsPage((page) => Math.max(0, page - 1))} disabled={recentImportsPage === 0}>Anterior</button><button type="button" aria-label="Próxima página de importações" onClick={() => setRecentImportsPage((page) => Math.min(recentImportsPageCount - 1, page + 1))} disabled={recentImportsPage >= recentImportsPageCount - 1}>Próxima</button></div></nav> : <p className="recent-import-count">Últimas {recentImports.length} importações · máximo de 30</p>}
          </> : <p className="quiet-message">Nenhuma importação registrada.</p>}</section>
        </div>
      </> : <p className={overview?.knowledge.status === "unavailable" ? "quiet-message" : "quiet-message loading-message"}>{overview?.knowledge.status === "unavailable" ? "Os indicadores ainda não estão disponíveis. Consulte o diagnóstico acima para identificar o próximo passo." : <><LoadingSpinner label="Carregando indicadores do conhecimento" />Carregando indicadores do conhecimento…</>}</p>}
      </> : null}
      <DatabaseUsagePanel refreshKey={databaseUsageRefresh} />
      <section id="database" className="database-admin-section" aria-labelledby="database-title">
        <div className="database-admin-heading"><span className="panel-heading">CATÁLOGO E PRÉVIAS</span><h3 id="database-title">Banco de dados</h3></div>
        <div id="database-section-content"><DatabaseBrowser onRefreshControlChange={handleDatabaseRefreshControlChange} /></div>
      </section>
      </div> : <div id="supabase-section-content" hidden />}
    </section>

    <section id="work-processes" className={`admin-section admin-section-collapsible${openSections.workProcesses ? " is-open" : ""}`} aria-labelledby="work-processes-title">
      <div className="section-title"><div><span className="panel-heading">PROCESSOS ENSINADOS À ÍRIS</span><h2 id="work-processes-title">Processos de trabalho</h2></div><div className="admin-section-heading-actions">{openSections.workProcesses ? <button className="refresh-button" type="button" disabled={workProcessRefreshControl?.loading ?? true} onClick={() => workProcessRefreshControl?.refresh()}>{workProcessRefreshControl?.loading && <LoadingSpinner label="Atualizando propostas" compact />}{workProcessRefreshControl?.loading ? "Atualizando…" : "Atualizar"}</button> : null}<button className="admin-section-toggle" type="button" aria-expanded={openSections.workProcesses} aria-controls="work-processes-section-content" aria-label={`${openSections.workProcesses ? "Recolher" : "Expandir"} ${sectionTitles.workProcesses}`} onClick={() => toggleSection("workProcesses")}><span aria-hidden="true">{openSections.workProcesses ? "−" : "+"}</span></button></div></div>
      {openSections.workProcesses ? <div id="work-processes-section-content" className="admin-section-body"><WorkProcessAdminPanel onRefreshControlChange={handleWorkProcessRefreshControlChange} /></div> : <div id="work-processes-section-content" hidden />}
    </section>

    <section id="feedback" className={`admin-section admin-section-collapsible${openSections.feedback ? " is-open" : ""}`} aria-labelledby="feedback-title">
      <div className="section-title"><div><span className="panel-heading">FRUSTRAÇÕES E AUTODIAGNÓSTICO</span><h2 id="feedback-title">Feedback e autodiagnóstico</h2></div><div className="admin-section-heading-actions">{openSections.feedback ? <button className="refresh-button" type="button" disabled={feedbackRefreshControl?.loading ?? true} onClick={() => feedbackRefreshControl?.refresh()}>{feedbackRefreshControl?.loading && <LoadingSpinner label="Atualizando painel de feedback" compact />}{feedbackRefreshControl?.loading ? "Atualizando…" : "Atualizar"}</button> : null}<button className="admin-section-toggle" type="button" aria-expanded={openSections.feedback} aria-controls="feedback-section-content" aria-label={`${openSections.feedback ? "Recolher" : "Expandir"} ${sectionTitles.feedback}`} onClick={() => toggleSection("feedback")}><span aria-hidden="true">{openSections.feedback ? "−" : "+"}</span></button></div></div>
      {openSections.feedback ? <div id="feedback-section-content" className="admin-section-body"><FeedbackAdminPanel onRefreshControlChange={handleFeedbackRefreshControlChange} /></div> : <div id="feedback-section-content" hidden />}
    </section>

    <section id="worker-logs" className={`admin-section admin-section-collapsible${openSections.workerLogs ? " is-open" : ""}`} aria-labelledby="worker-logs-title">
      <div className="section-title"><div><span className="panel-heading">DIAGNÓSTICO DO RUNTIME</span><h2 id="worker-logs-title">Logs do Worker</h2></div><button className="admin-section-toggle" type="button" aria-expanded={openSections.workerLogs} aria-controls="worker-logs-section-content" aria-label={`${openSections.workerLogs ? "Recolher" : "Expandir"} ${sectionTitles.workerLogs}`} onClick={() => toggleSection("workerLogs")}><span aria-hidden="true">{openSections.workerLogs ? "−" : "+"}</span></button></div>
      {openSections.workerLogs ? <div id="worker-logs-section-content" className="admin-section-body"><WorkerRuntimeLogPanel /></div> : <div id="worker-logs-section-content" hidden />}
    </section>
  </div>;
}
