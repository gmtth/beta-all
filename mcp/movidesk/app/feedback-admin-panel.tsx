"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import LoadingSpinner from "./loading-spinner";

type Group = { group_id: string; cluster_id: string | null; category: string; label: string; summary: string; status: string; event_count: number; last_recorded_at: string };
type Profanity = { normalized_term: string; target: string; reason_category: string; actor_email: string | null; identified: boolean; event_count: number };
type Event = {
  event_id: string; event_type: string; category: string; signal_source: string; feedback_polarity: string | null;
  friction_level: number; frustration_evidence: string; actor_email: string | null;
  context: { goal_summary?: string; observed_outcome?: string; identified_gap?: string; evidence_refs?: string[] };
  declared_reason: string | null; reason_category: string | null; reason_inference: string | null;
  reason_confidence: number | null; review_status: string; recorded_at: string;
  profanity: Array<{ exact_term: string; target: string }>;
};
type Summary = {
  months: number;
  by_category: Array<{ category: string; count: number }>;
  by_friction_level: Array<{ level: number; count: number }>;
  by_signal_source: Array<{ source: string; count: number }>;
  by_analyst: Array<{ user_id: string; email: string; count: number }>;
  unidentified_count: number;
  profanity_occurrences: number;
};

const categoryLabels: Record<string, string> = {
  answer_quality: "Qualidade da resposta", missing_context: "Contexto insuficiente", knowledge_coverage: "Cobertura de conhecimento",
  tool_capability: "Capacidade da ferramenta", tool_execution_follow_through: "Execução da ferramenta", latency_experience: "Lentidão",
  connection_experience: "Conexão", result_relevance: "Relevância do resultado", other_review_required: "Outros (revisar)",
};
const sourceLabels: Record<string, string> = { explicit_user: "Feedback explícito", user_confirmed_inference: "Inferência confirmada pelo usuário", agent_self_report: "Autodiagnóstico da Íris", observed_task_outcome: "Resultado observado" };
const statusLabels: Record<string, string> = { new: "Pendente", suggested: "Sugerido pela IA", reviewed: "Em revisão", resolved: "Resolvido", dismissed: "Descartado", confirmed: "Confirmado", merged: "Agrupado" };
const targetLabels: Record<string, string> = { beta: "Íris" };
const displayTarget = (target: string) => targetLabels[target] ?? target;
const formatDate = (value: string) => new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { cache: "no-store", signal });
  if (!response.ok) throw new Error(response.status === 503 ? "Supabase indisponível ou ainda sem as RPCs necessárias." : "Não foi possível carregar os registros.");
  return (await response.json() as { data: T }).data;
}

export type FeedbackRefreshControl = { refresh: () => void; loading: boolean };

export default function FeedbackAdminPanel({ onRefreshControlChange }: { onRefreshControlChange: (control: FeedbackRefreshControl | null) => void }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [profanity, setProfanity] = useState<Profanity[]>([]);
  const [events, setEvents] = useState<Record<string, Event[]>>({});
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [currentGroupIndex, setCurrentGroupIndex] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busy, setBusy] = useState("");
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const pendingGetRequests = useRef(new Set<AbortController>());
  const mounted = useRef(false);

  const getPanelJson = useCallback(async <T,>(url: string): Promise<T> => {
    const controller = new AbortController();
    pendingGetRequests.current.add(controller);
    try { return await getJson<T>(url, controller.signal); }
    finally { pendingGetRequests.current.delete(controller); }
  }, []);

  const load = useCallback(async (reset = true, startOffset = 0): Promise<Group[]> => {
    if (!mounted.current) return [];
    setLoading(true); setLoadingMore(!reset); setError("");
    try {
      const nextOffset = reset ? 0 : startOffset;
      const [nextSummary, nextGroups, nextProfanity] = await Promise.all([
        getPanelJson<Summary>("/api/admin/feedback?view=summary&months=1"),
        getPanelJson<Group[]>(`/api/admin/feedback?view=groups&limit=25&offset=${nextOffset}`),
        getPanelJson<Profanity[]>("/api/admin/feedback?view=profanity&months=1&limit=25&offset=0"),
      ]);
      setSummary(nextSummary);
      setGroups((current) => reset ? nextGroups : [...current, ...nextGroups]);
      if (reset) {
        setCurrentGroupIndex(0);
        setExpanded(nextGroups[0] ? new Set([nextGroups[0].group_id]) : new Set());
      }
      setHasMore(nextGroups.length === 25);
      setOffset(nextOffset + nextGroups.length);
      setProfanity(nextProfanity);
      if (reset) setEvents({});
      if (reset && nextGroups[0]) {
        try {
          const firstGroupEvents = await getPanelJson<Event[]>(`/api/admin/feedback?view=events&group_id=${nextGroups[0].group_id}&limit=25&offset=0`);
          if (mounted.current) setEvents({ [nextGroups[0].group_id]: firstGroupEvents });
        } catch (cause) {
          if (mounted.current && !(cause instanceof DOMException && cause.name === "AbortError")) setError("Os detalhes deste grupo não puderam carregar. Use Atualizar para tentar novamente.");
        }
      }
      return nextGroups;
    } catch (cause) {
      if (mounted.current && !(cause instanceof DOMException && cause.name === "AbortError")) setError(cause instanceof Error ? cause.message : "Falha ao carregar o painel.");
      return [];
    }
    finally { if (mounted.current) { setLoading(false); setLoadingMore(false); } }
  }, [getPanelJson]);

  useEffect(() => {
    mounted.current = true;
    queueMicrotask(() => { void load(); });
    const requests = pendingGetRequests.current;
    return () => {
      mounted.current = false;
      requests.forEach((controller) => controller.abort());
      requests.clear();
    };
  }, [load]);

  useEffect(() => {
    onRefreshControlChange({ refresh: () => { void load(); }, loading });
  }, [loading, load, onRefreshControlChange]);

  useEffect(() => () => onRefreshControlChange(null), [onRefreshControlChange]);

  async function toggleGroup(group: Group) {
    if (expanded.has(group.group_id)) {
      setExpanded((current) => { const next = new Set(current); next.delete(group.group_id); return next; });
      return;
    }
    setExpanded((current) => new Set(current).add(group.group_id));
    if (events[group.group_id]) return;
    try {
      const groupEvents = await getPanelJson<Event[]>(`/api/admin/feedback?view=events&group_id=${group.group_id}&limit=25&offset=0`);
      setEvents((current) => ({ ...current, [group.group_id]: groupEvents }));
    }
    catch (cause) { if (!(cause instanceof DOMException && cause.name === "AbortError")) setError(cause instanceof Error ? cause.message : "Não foi possível abrir os detalhes."); }
  }

  async function focusGroup(index: number) {
    if (index < 0 || index >= groups.length) return;
    await openGroup(groups[index], index);
  }

  async function openGroup(group: Group, index: number) {
    setCurrentGroupIndex(index);
    setExpanded(new Set([group.group_id]));
    if (events[group.group_id]) return;
    try {
      const groupEvents = await getPanelJson<Event[]>(`/api/admin/feedback?view=events&group_id=${group.group_id}&limit=25&offset=0`);
      setEvents((current) => ({ ...current, [group.group_id]: groupEvents }));
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === "AbortError")) setError(cause instanceof Error ? cause.message : "Não foi possível abrir os detalhes.");
    }
  }

  async function moveGroup(direction: -1 | 1) {
    const nextIndex = currentGroupIndex + direction;
    if (nextIndex < 0) return;
    if (nextIndex >= groups.length) {
      if (!hasMore || loading) return;
      const previousCount = groups.length;
      const nextPage = await load(false, offset);
      if (nextPage.length) {
        await openGroup(nextPage[0], previousCount);
      }
      return;
    }
    await focusGroup(nextIndex);
  }

  async function review(objectType: "event" | "cluster", objectId: string, action: "review" | "resolve" | "dismiss" | "confirm") {
    setBusy(`${action}:${objectId}`); setError("");
    try {
      const response = await fetch("/api/admin/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ object_type: objectType, object_id: objectId, action }) });
      if (!response.ok) throw new Error("Não foi possível salvar a revisão.");
      setEvents({}); setExpanded(new Set()); await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Falha ao salvar a revisão."); }
    finally { setBusy(""); }
  }

  async function mutate(payload: Record<string, unknown>, message: string, key: string): Promise<boolean> {
    if (!window.confirm(message)) return false;
    setBusy(key); setError("");
    try {
      const response = await fetch("/api/admin/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!response.ok) throw new Error("Não foi possível aplicar a alteração.");
      setEvents({}); setExpanded(new Set()); await load();
      return true;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Falha ao aplicar a alteração."); return false; }
    finally { setBusy(""); }
  }

  return <div className="admin-content feedback-admin" aria-busy={loading}>
    <section className="admin-section feedback-overview">
      <div className="section-title"><div><span className="panel-heading">PANORAMA</span><h2>Último mês</h2><p className="feedback-summary-note">Contagens de ocorrências observadas; não representam taxas de frustração.</p></div></div>
      {error && <p className="form-message" role="alert">{error}</p>}
      {loading && !summary ? <p className="quiet-message loading-message"><LoadingSpinner label="Carregando registros de feedback" />Carregando registros…</p> : summary ? <>
        <div className="metric-grid feedback-metrics">
          <div className="metric-card"><span>EVENTOS</span><strong>{summary.by_category.reduce((total, item) => total + Number(item.count), 0)}</strong></div>
          <div className="metric-card"><span>SEM IDENTIFICAÇÃO</span><strong>{summary.unidentified_count}</strong></div>
          <div className="metric-card"><span>TERMOS OFENSIVOS</span><strong>{summary.profanity_occurrences}</strong></div>
        </div>
        <div className="admin-data-grid feedback-summary-grid">
          <div className="feedback-summary-item"><h3>Ocorrências por categoria</h3>{summary.by_category.length ? summary.by_category.map((row) => <div className="feedback-stat-row" key={row.category}><span>{categoryLabels[row.category] ?? row.category}</span><strong>{row.count}</strong></div>) : <p className="quiet-message">Nenhum evento neste período.</p>}</div>
          <div className="feedback-summary-item"><h3>Nível de fricção observado</h3>{summary.by_friction_level.length ? summary.by_friction_level.map((row) => <div className="feedback-stat-row" key={row.level}><span>Nível {row.level}</span><strong>{row.count}</strong></div>) : <p className="quiet-message">Nenhum evento neste período.</p>}</div>
          <div className="feedback-summary-item"><h3>Origem do sinal</h3>{summary.by_signal_source.length ? summary.by_signal_source.map((row) => <div className="feedback-stat-row" key={row.source}><span>{sourceLabels[row.source] ?? row.source}</span><strong>{row.count}</strong></div>) : <p className="quiet-message">Nenhum evento neste período.</p>}</div>
        </div>
        <details className="feedback-analyst-history"><summary>Registros por analista e gestão do histórico</summary><div>{summary.by_analyst.length ? summary.by_analyst.map((row) => <div className="feedback-analyst-row" key={row.user_id}><span>{row.email}<small>{row.count} ocorrência(s) no período</small></span><button className="feedback-delete" disabled={busy === `delete-analyst:${row.user_id}`} onClick={() => void mutate({ action: "delete_analyst_history", target_user_id: row.user_id }, `Apagar todo o histórico de feedback de ${row.email}? Serão removidos detalhes, contagens mensais identificadas, termos ofensivos e agrupamentos associados. Eventos de outras pessoas permanecem. Esta ação não pode ser desfeita.`, `delete-analyst:${row.user_id}`)}>{busy === `delete-analyst:${row.user_id}` && <LoadingSpinner label={`Apagando histórico de ${row.email}`} compact />}{busy === `delete-analyst:${row.user_id}` ? "Apagando…" : "Apagar histórico"}</button></div>) : <p className="quiet-message">Nenhuma frustração identificada no período.</p>}</div></details>
      </> : <p className="quiet-message">O resumo não está disponível.</p>}
    </section>

    <section className="admin-section">
      <div className="section-title"><div><span className="panel-heading">INVESTIGAÇÃO</span><h2>Grupos e eventos</h2></div></div>
      <p className="section-description">Um grupo em foco por vez: revise o resumo, abra os eventos e avance para o próximo quando terminar.</p>
      {groups.length ? <>
        <nav className="feedback-queue-nav" aria-label="Navegação dos grupos de feedback">
          <div className="feedback-queue-position" aria-live="polite"><strong>{currentGroupIndex + 1}</strong><span>de {groups.length} grupo(s) carregado(s){hasMore ? " · há mais grupos" : ""}</span></div>
          <div><button type="button" disabled={currentGroupIndex === 0 || loading} onClick={() => void moveGroup(-1)}>Anterior</button><button type="button" disabled={!hasMore && currentGroupIndex >= groups.length - 1 || loading} onClick={() => void moveGroup(1)}>{loadingMore ? "Carregando…" : currentGroupIndex >= groups.length - 1 && hasMore ? "Próximo grupo" : "Próximo"}</button></div>
        </nav>
        <div className="feedback-queue-progress" role="progressbar" aria-label="Posição entre os grupos de feedback" aria-valuemin={1} aria-valuemax={groups.length} aria-valuenow={currentGroupIndex + 1} aria-valuetext={`${currentGroupIndex + 1} de ${groups.length} grupos carregados${hasMore ? "; há mais na fila" : ""}`}><span style={{ width: `${((currentGroupIndex + 1) / groups.length) * 100}%` }} /></div>
        {(() => { const group = groups[currentGroupIndex]; return <article className="feedback-group" key={group.group_id}>
          <header className="feedback-group-header"><div><span className="feedback-group-kicker">{group.label && group.label !== group.category ? categoryLabels[group.category] ?? group.category : "Grupo de feedback"}</span><h3>{group.label && group.label !== group.category ? group.label : categoryLabels[group.category] ?? group.category}</h3></div><div className="feedback-group-meta"><span className={`feedback-status status-${group.status}`}>{statusLabels[group.status] ?? group.status}</span><time>{formatDate(group.last_recorded_at)}</time></div></header>
          <div className="feedback-group-summary"><span>{categoryLabels[group.category] ?? group.category} · {group.event_count} ocorrência(s)</span>{group.summary && <p>{group.summary}</p>}</div>
          <button className="feedback-details-toggle" type="button" aria-expanded={expanded.has(group.group_id)} aria-controls={`feedback-group-${group.group_id}`} onClick={() => void toggleGroup(group)}>{expanded.has(group.group_id) ? "Recolher eventos" : "Ver eventos e contexto"}<span className="admin-section-toggle" aria-hidden="true">{expanded.has(group.group_id) ? "−" : "+"}</span></button>
          {expanded.has(group.group_id) && <div id={`feedback-group-${group.group_id}`} className="feedback-group-body" aria-busy={!events[group.group_id]}>{(events[group.group_id] ?? []).map((event) => <FeedbackEventCard key={event.event_id} event={event} busy={busy} onReview={(action) => void review("event", event.event_id, action)} onCorrect={(patch) => mutate({ object_type: "event", object_id: event.event_id, action: "correct", patch }, "Salvar a correção deste resumo? O texto substituído não será guardado.", `correct:${event.event_id}`)} onDelete={() => void mutate({ object_type: "event", object_id: event.event_id, action: "delete" }, "Apagar este evento detalhado e seus termos ofensivos? A operação não pode ser desfeita.", `delete-event:${event.event_id}`)} />)}{!events[group.group_id] && <p className="quiet-message loading-message"><LoadingSpinner label="Carregando eventos do grupo" />Carregando detalhes…</p>}{events[group.group_id]?.length === 0 && <p className="quiet-message">Este grupo não tem eventos detalhados disponíveis.</p>}{group.cluster_id && <div className="feedback-actions"><button disabled={busy === `confirm:${group.cluster_id}` || busy === `dismiss:${group.cluster_id}`} onClick={() => void review("cluster", group.cluster_id!, "confirm")}>{busy === `confirm:${group.cluster_id}` && <LoadingSpinner label="Confirmando agrupamento" compact />}{busy === `confirm:${group.cluster_id}` ? "Salvando…" : "Confirmar agrupamento"}</button><button disabled={busy === `confirm:${group.cluster_id}` || busy === `dismiss:${group.cluster_id}`} onClick={() => void review("cluster", group.cluster_id!, "dismiss")}>{busy === `dismiss:${group.cluster_id}` && <LoadingSpinner label="Desfazendo agrupamento" compact />}{busy === `dismiss:${group.cluster_id}` ? "Salvando…" : "Desfazer agrupamento"}</button></div>}</div>}
        </article>; })()}
      </> : !loading && <p className="quiet-message">Nenhum evento registrado para exibir.</p>}
      {hasMore && <button className="refresh-button feedback-more" disabled={loading} onClick={() => void load(false, offset)}>{loadingMore && <LoadingSpinner label="Carregando mais grupos" compact />}{loadingMore ? "Carregando…" : "Carregar mais grupos"}</button>}
    </section>

    <section className="admin-section">
      <div className="section-title"><div><span className="panel-heading">REVISÃO</span><h2>Termos identificados</h2></div></div>
      <p className="section-description">A lista inclui apenas expressões presentes literalmente no sinal recebido; o contexto fica nos detalhes do evento.</p>
      <div className="feedback-profanity">{profanity.map((item, index) => <div className="feedback-stat-row" key={`${item.normalized_term}-${item.actor_email}-${index}`}><span><strong>{item.normalized_term}</strong><small>{item.actor_email ?? "Analista não identificado"} · alvo: {displayTarget(item.target)} · motivo: {item.reason_category}</small></span><strong>{item.event_count}</strong></div>)}{!profanity.length && <p className="quiet-message">Nenhum termo identificado neste período.</p>}</div>
    </section>
  </div>;
}

function FeedbackEventCard({ event, busy, onReview, onCorrect, onDelete }: {
  event: Event;
  busy: string;
  onReview: (action: "review" | "resolve" | "dismiss") => void;
  onCorrect: (patch: Record<string, string>) => Promise<boolean>;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [goal, setGoal] = useState(event.context?.goal_summary ?? "");
  const [outcome, setOutcome] = useState(event.context?.observed_outcome ?? "");
  const [gap, setGap] = useState(event.context?.identified_gap ?? "");
  const [reason, setReason] = useState(event.declared_reason ?? "");
  return <div className="feedback-event">
    <div className="feedback-event-heading"><strong>{event.actor_email ?? "Analista não identificado"}</strong><span>{formatDate(event.recorded_at)} · fricção {event.friction_level}/3 · {statusLabels[event.review_status] ?? event.review_status}</span></div>
    {editing ? <div className="feedback-correction-form">
      <label>Objetivo<textarea maxLength={500} value={goal} onChange={(e) => setGoal(e.target.value)} /></label>
      <label>Resultado observado<textarea maxLength={500} value={outcome} onChange={(e) => setOutcome(e.target.value)} /></label>
      <label>Lacuna identificada<textarea maxLength={500} value={gap} onChange={(e) => setGap(e.target.value)} /></label>
      <label>Motivo declarado<textarea maxLength={600} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      <div className="feedback-actions"><button disabled={busy === `correct:${event.event_id}`} onClick={async () => { if (await onCorrect({ goal_summary: goal, observed_outcome: outcome, identified_gap: gap, declared_reason: reason })) setEditing(false); }}>{busy === `correct:${event.event_id}` && <LoadingSpinner label="Salvando correção" compact />}{busy === `correct:${event.event_id}` ? "Salvando…" : "Salvar correção"}</button><button onClick={() => setEditing(false)}>Cancelar</button></div>
    </div> : <dl className="feedback-context">{[["Objetivo", event.context?.goal_summary], ["Resultado observado", event.context?.observed_outcome], ["Lacuna identificada", event.context?.identified_gap], ["Evidência de frustração", event.frustration_evidence], ["Motivo declarado", event.declared_reason], ["Hipótese da Íris", event.reason_inference]].filter((item) => item[1]).map(([label, value]) => <div key={String(label)}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
    {event.profanity.length > 0 && <p className="feedback-terms"><strong>Termo(s) identificado(s):</strong> {event.profanity.map((term) => `“${term.exact_term}” (${displayTarget(term.target)})`).join(" · ")}</p>}
    {event.context?.evidence_refs?.length ? <p className="feedback-refs">Referências: {event.context.evidence_refs.join(" · ")}</p> : null}
    {event.reason_confidence !== null && <p className="feedback-refs">Confiança da hipótese: {Math.round(event.reason_confidence * 100)}%</p>}
    <div className="feedback-actions">{!editing && <button disabled={busy.endsWith(event.event_id)} onClick={() => setEditing(true)}>Corrigir contexto</button>}{event.review_status === "new" && <button disabled={busy.endsWith(event.event_id)} onClick={() => onReview("review")}>{busy === `review:${event.event_id}` && <LoadingSpinner label="Atualizando revisão" compact />}{busy === `review:${event.event_id}` ? "Salvando…" : "Marcar em revisão"}</button>}{event.review_status !== "resolved" && <button disabled={busy.endsWith(event.event_id)} onClick={() => onReview("resolve")}>{busy === `resolve:${event.event_id}` && <LoadingSpinner label="Resolvendo evento" compact />}{busy === `resolve:${event.event_id}` ? "Salvando…" : "Resolver"}</button>}{event.review_status !== "dismissed" && <button disabled={busy.endsWith(event.event_id)} onClick={() => onReview("dismiss")}>{busy === `dismiss:${event.event_id}` && <LoadingSpinner label="Descartando evento" compact />}{busy === `dismiss:${event.event_id}` ? "Salvando…" : "Descartar"}</button>}<button className="feedback-delete" disabled={busy.endsWith(event.event_id)} onClick={onDelete}>{busy === `delete-event:${event.event_id}` && <LoadingSpinner label="Apagando evento" compact />}{busy === `delete-event:${event.event_id}` ? "Apagando…" : "Apagar evento"}</button></div>
  </div>;
}

