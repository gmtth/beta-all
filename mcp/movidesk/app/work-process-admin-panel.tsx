"use client";

import { useCallback, useEffect, useState } from "react";
import LoadingSpinner from "./loading-spinner";
import { clientScopeKeyToLabel, normalizeClientScopeKey } from "./client-scope-key";

type Change = {
  id: string; ordinal: number; operation: string; target_item_id?: string; base_revision_number?: number;
  item_kind?: string; content?: string; classification?: "internal" | "shareable"; client_scope_key?: string | null;
  base_revision_content: string | null; related_process_id?: string; related_process_title: string | null; relation_type?: string;
};
type Proposal = {
  proposalId: string; targetProcessId: string | null; processTitle: string; processSummary: string;
  changeSummary: string; status: "pending" | "approved" | "rejected"; createdByEmail: string;
  createdAt: string; decidedByEmail: string | null; decidedAt: string | null; decisionNote: string | null; changes: Change[];
};
type Draft = {
  classification: "internal" | "shareable";
  client_scope_key: string;
  initial_client_scope_key: string | null;
  initial_label: string;
};

const operationLabels: Record<string, string> = {
  add_item: "Adicionar item", update_item: "Revisar item", retire_item: "Aposentar item",
  confirm_item: "Confirmar item", retire_process: "Aposentar processo", link_process: "Relacionar processo",
  unlink_process: "Remover relação",
};
const formatDate = (value: string) => new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
const editable = (change: Change) => change.operation === "add_item" || change.operation === "update_item";
const proposalPageSize = 50;
export type WorkProcessRefreshControl = { refresh: () => void; loading: boolean };
const storeDiagnosticMessages: Record<string, string> = {
  configuration_missing: "As variáveis de acesso ao Supabase não estão configuradas no servidor.",
  invalid_credentials: "O Supabase recusou a credencial configurada no servidor.",
  permission_denied: "A Data API recusou a execução desta RPC (HTTP 403). Confira o grant EXECUTE de service_role.",
  rpc_not_found: "A RPC de processos não foi encontrada. Confira se as migrations estão aplicadas e o cache da Data API atualizado.",
  rate_limited: "O Supabase limitou as consultas. Tente novamente em instantes.",
  service_error: "O Supabase encontrou um erro temporário.",
  timeout: "A consulta ao Supabase excedeu o tempo limite.",
  network_error: "Não foi possível alcançar o Supabase.",
  rpc_unavailable: "Não foi possível consultar a RPC de processos. Tente novamente em instantes.",
  invalid_response: "A resposta da fila de processos veio em formato inesperado. Tente atualizar; se persistir, peça suporte.",
};
async function responseError(response: Response, fallback: string) {
  if (response.status === 503) {
    const payload: unknown = await response.json().catch(() => null);
    if (payload && typeof payload === "object" && "diagnostic" in payload && typeof payload.diagnostic === "string") {
      return storeDiagnosticMessages[payload.diagnostic] ?? fallback;
    }
    return fallback;
  }
  return fallback;
}
const draftsForProposals = (proposals: Proposal[]) => Object.fromEntries(proposals.flatMap((proposal) => proposal.changes.filter(editable).map((change) => [change.id, {
  classification: change.classification ?? "internal",
  client_scope_key: clientScopeKeyToLabel(change.client_scope_key),
  initial_client_scope_key: change.client_scope_key ?? null,
  initial_label: clientScopeKeyToLabel(change.client_scope_key),
}])));

async function fetchPendingProposals(offset: number): Promise<Proposal[]> {
  const response = await fetch(`/api/admin/work-processes?status=pending&limit=${proposalPageSize}&offset=${offset}`, { cache: "no-store" });
  if (!response.ok) throw new Error(await responseError(response, "A base ou as RPCs de processos ainda não estão disponíveis."));
  const payload = await response.json() as { data: Proposal[] };
  return payload.data;
}
export default function WorkProcessAdminPanel({ onRefreshControlChange = () => undefined }: { onRefreshControlChange?: (control: WorkProcessRefreshControl | null) => void }) {
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [currentProposalIndex, setCurrentProposalIndex] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [decisionNote, setDecisionNote] = useState("");

  const load = useCallback(async () => {
    try {
      const rows = await fetchPendingProposals(0);
      setProposals(rows);
      setCurrentProposalIndex((current) => Math.min(current, Math.max(rows.length - 1, 0)));
      setDrafts(draftsForProposals(rows));
      setHasMore(rows.length === proposalPageSize);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha ao carregar a fila.");
    } finally { setLoading(false); }
  }, []);

  const refresh = useCallback(() => {
    setLoading(true);
    setError("");
    void load();
  }, [load]);

  async function loadMore(): Promise<boolean> {
    if (loadingMore || loading || busy) return false;
    setLoadingMore(true);
    setError("");
    try {
      const rows = await fetchPendingProposals(proposals.length);
      setProposals((current) => [...current, ...rows]);
      setDrafts((current) => ({ ...current, ...draftsForProposals(rows) }));
      setHasMore(rows.length === proposalPageSize);
      return rows.length > 0;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Falha ao carregar mais propostas.");
      return false;
    } finally {
      setLoadingMore(false);
    }
  }

  async function moveProposal(direction: -1 | 1) {
    if (busy || loading || loadingMore) return;
    const nextIndex = currentProposalIndex + direction;
    if (nextIndex >= 0 && nextIndex < proposals.length) {
      setCurrentProposalIndex(nextIndex);
      return;
    }
    if (direction === 1 && hasMore) {
      const nextIndexAfterCurrentPage = proposals.length;
      if (await loadMore()) setCurrentProposalIndex(nextIndexAfterCurrentPage);
    }
  }

  useEffect(() => {
    let active = true;
    fetchPendingProposals(0).then((rows) => {
      if (!active) return;
      setProposals(rows);
      setCurrentProposalIndex((current) => Math.min(current, Math.max(rows.length - 1, 0)));
      setDrafts(draftsForProposals(rows));
      setHasMore(rows.length === proposalPageSize);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Falha ao carregar a fila.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    onRefreshControlChange({ refresh, loading: loading || loadingMore || Boolean(busy) });
  }, [busy, loading, loadingMore, onRefreshControlChange, refresh]);

  useEffect(() => () => onRefreshControlChange(null), [onRefreshControlChange]);

  const currentProposal = proposals[currentProposalIndex];

  function updateDraft(id: string, patch: Partial<Draft>) {
    setDrafts((current) => ({ ...current, [id]: { ...current[id], ...patch } }));
  }

  async function decide(proposal: Proposal, decision: "approved" | "rejected") {
    const question = decision === "approved"
      ? `Aprovar a proposta “${proposal.processTitle}” com os ajustes exibidos? Os itens passarão a compor a base ativa.`
      : `Recusar a proposta “${proposal.processTitle}”? A decisão será registrada e o conteúdo não ficará ativo.`;
    if (!window.confirm(question)) return;
    setBusy(proposal.proposalId); setError("");
    try {
      const classificationEdits = proposal.changes.filter(editable).flatMap((change) => {
        const label = clientScopeKeyToLabel(change.client_scope_key);
        const draft = drafts[change.id] ?? {
          classification: change.classification ?? "internal", client_scope_key: label,
          initial_client_scope_key: change.client_scope_key ?? null, initial_label: label,
        };
        const scopeChanged = draft.client_scope_key !== draft.initial_label;
        const clientScopeKey = draft.classification === "shareable" || !draft.client_scope_key.trim()
          ? null
          : scopeChanged ? normalizeClientScopeKey(draft.client_scope_key) : draft.initial_client_scope_key;
        if (draft.classification === "internal" && draft.client_scope_key.trim() && !clientScopeKey) {
          throw new Error("O escopo do cliente é longo demais ou inválido. Revise o nome antes de aprovar.");
        }
        if (draft.classification === change.classification && clientScopeKey === (change.client_scope_key ?? null)) return [];
        return [{
          id: change.id,
          classification: draft.classification,
          client_scope_key: clientScopeKey,
        }];
      });
      const response = await fetch("/api/admin/work-processes", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proposal_id: proposal.proposalId, decision, decision_note: decisionNote.trim() || null, classification_edits: classificationEdits }),
      });
      if (!response.ok) throw new Error(response.status === 409
        ? "Esta proposta ou o processo relacionado mudou desde o carregamento. Atualize a fila e revise novamente antes de decidir."
        : await responseError(response, response.status === 503
          ? "Não foi possível registrar a decisão; confira a disponibilidade da base."
          : "A proposta não pôde ser decidida. Atualize a fila e tente novamente."));
      setLoading(true);
      setDecisionNote("");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Falha ao registrar a decisão."); }
    finally { setBusy(""); }
  }

  return <div className="admin-content work-process-admin" aria-busy={loading || loadingMore}>
    <div className="section-title"><div><span className="panel-heading">CONHECIMENTO ENSINADO</span><h2>Propostas de processos</h2></div></div>
    <p className="section-description">Somente propostas pendentes aparecem aqui. Antes de aprovar, confira se títulos e resumos são genéricos e visíveis à equipe, sem detalhes de clientes; esses detalhes devem ficar nos itens com escopo. Você pode ajustar classificação e escopo antes de decidir. <strong>Shareable</strong> é geral para todos os clientes; informação específica fica como <strong>internal</strong> e vinculada ao cliente. A aprovação ativa os itens sem apagar versões anteriores.</p>
    {error && <p className="form-message" role="alert">{error}</p>}
    {loading ? <p className="quiet-message loading-message"><LoadingSpinner label="Carregando propostas de processo" />Carregando propostas…</p>
      : proposals.length === 0 ? error
        ? <p className="quiet-message">A fila não pôde ser verificada. Tente atualizar.</p>
        : <p className="quiet-message">Não há propostas pendentes.</p>
        : !currentProposal ? <p className="quiet-message">Não foi possível abrir esta proposta. Atualize a fila para continuar.</p>
        : <div className="work-process-proposal-list">
          <nav className="work-process-queue-nav" aria-label="Navegação das propostas">
            <div className="work-process-queue-position" aria-live="polite" aria-atomic="true"><strong>{currentProposalIndex + 1}</strong><span>de {hasMore ? `${proposals.length}+ carregadas` : `${proposals.length} propostas pendentes`}</span></div>
            <div className="work-process-queue-controls"><button type="button" className="refresh-button" disabled={currentProposalIndex === 0 || Boolean(busy) || loadingMore} onClick={() => void moveProposal(-1)}>Anterior</button><button type="button" className="refresh-button" disabled={Boolean(busy) || loadingMore || (currentProposalIndex === proposals.length - 1 && !hasMore)} onClick={() => void moveProposal(1)}>{loadingMore ? <><LoadingSpinner label="Carregando próxima proposta" compact />Carregando…</> : "Próxima"}</button></div>
          </nav>
          <div className="work-process-queue-progress" role="progressbar" aria-label="Posição entre propostas carregadas" aria-valuemin={1} aria-valuemax={proposals.length} aria-valuenow={currentProposalIndex + 1} aria-valuetext={`${currentProposalIndex + 1} de ${proposals.length} propostas carregadas${hasMore ? "; há mais na fila" : ""}`}><span style={{ width: `${((currentProposalIndex + 1) / proposals.length) * 100}%` }} /></div>
          <article className="work-process-proposal" key={currentProposal.proposalId}>
          <header className="work-process-proposal-header">
            <div className="work-process-proposal-heading">
              <span className="work-process-proposal-kicker">{currentProposal.targetProcessId ? "Atualização de processo" : "Novo processo"}</span>
              <h3>{currentProposal.processTitle}</h3>
              <p className="work-process-proposal-meta">Enviada por {currentProposal.createdByEmail}<span aria-hidden="true">·</span><time dateTime={currentProposal.createdAt}>{formatDate(currentProposal.createdAt)}</time></p>
            </div>
            <span className="proposal-status">Pendente de decisão</span>
          </header>
          <div className="work-process-proposal-summaries">
            {currentProposal.processSummary && <section className="work-process-summary-block"><h4>Processo</h4><p>{currentProposal.processSummary}</p></section>}
            <section className="work-process-summary-block work-process-summary-change"><h4>O que muda</h4><p>{currentProposal.changeSummary}</p></section>
          </div>
          <section className="work-process-changes" aria-label="Alterações propostas">
            <div className="work-process-changes-heading"><h4>Itens para revisar</h4><span>{currentProposal.changes.length} {currentProposal.changes.length === 1 ? "item" : "itens"}</span></div>
            <ol className="work-process-change-list">{currentProposal.changes.map((change, changeIndex) => <li className="work-process-change" key={change.id}>
              <div className="work-process-change-heading">
                <span className="work-process-change-number" aria-hidden="true">{changeIndex + 1}</span>
                <span className="work-process-operation">{operationLabels[change.operation] ?? "Alteração"}</span>
                {change.item_kind && <span className="work-process-item-kind">{change.item_kind}</span>}
                {change.target_item_id && <small>Item {change.target_item_id}{change.base_revision_number !== undefined ? ` · revisão-base ${change.base_revision_number}` : ""}</small>}
              </div>
              {change.target_item_id && change.base_revision_number !== undefined && <div className="work-process-content-block work-process-content-previous"><h5>Conteúdo atual</h5><p>{change.base_revision_content ?? "O conteúdo da revisão-base não está disponível."}</p></div>}
              {change.content && <div className="work-process-content-block work-process-content-proposed"><h5>Conteúdo proposto</h5><p className="work-process-content">{change.content}</p></div>}
              {change.related_process_id && <p className="work-process-related-process">Processo relacionado: <strong>{change.related_process_title ?? "título indisponível"}</strong><span>ID {change.related_process_id} · {change.relation_type}</span></p>}
              {editable(change) && <div className="work-process-classification">
                <div className="work-process-classification-heading"><h5>Classificação e escopo</h5><p>Revise quem pode usar este item depois da aprovação.</p></div>
                <label>Classificação<select value={drafts[change.id]?.classification ?? change.classification ?? "internal"} onChange={(event) => {
                  const classification = event.target.value as Draft["classification"];
                  updateDraft(change.id, { classification, ...(classification === "shareable" ? { client_scope_key: "" } : {}) });
                }}><option value="internal">Internal · somente equipe</option><option value="shareable">Shareable · todos os clientes</option></select></label>
                {(drafts[change.id]?.classification ?? change.classification) === "internal" && <label>Cliente específico (opcional)<input value={drafts[change.id]?.client_scope_key ?? change.client_scope_key ?? ""} maxLength={120} placeholder="Ex.: 999 - Cenci" onChange={(event) => updateDraft(change.id, { client_scope_key: event.target.value })} /><small>Preencha somente quando a orientação se aplicar a um cliente específico.</small></label>}
              </div>}
            </li>)}</ol>
          </section>
          <footer className="work-process-actions"><label>Observação da decisão (opcional)<textarea value={decisionNote} maxLength={1200} rows={3} onChange={(event) => setDecisionNote(event.target.value)} placeholder="Registre o motivo da recusa ou uma observação para auditoria." /></label><p>Aprovar ativa os itens com a classificação e o escopo acima. Recusar encerra esta proposta sem ativar o conteúdo. A decisão e a observação ficam registradas.</p><div><button type="button" className="feedback-delete" disabled={Boolean(busy)} onClick={() => void decide(currentProposal, "rejected")}>{busy === currentProposal.proposalId && <LoadingSpinner label="Registrando recusa" compact />}{busy === currentProposal.proposalId ? "Salvando…" : "Recusar proposta"}</button><button type="button" disabled={Boolean(busy)} onClick={() => void decide(currentProposal, "approved")}>{busy === currentProposal.proposalId && <LoadingSpinner label="Aprovando proposta" compact />}{busy === currentProposal.proposalId ? "Salvando…" : "Aprovar e ativar"}</button></div></footer>
          </article>
        </div>}
  </div>;
}
