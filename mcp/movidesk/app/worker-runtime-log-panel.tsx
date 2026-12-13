"use client";

import { useCallback, useEffect, useState } from "react";
import LoadingSpinner from "./loading-spinner";

type WorkerLog = { occurredAt: number; routeClass: string; method: string; status: number; durationMs: number; category: string };
type WorkerLogs = { retentionDays: number; total: number; serverErrors: number; events: WorkerLog[] };
const routeTitles: Record<string, string> = { mcp: "MCP", oauth: "OAuth e descoberta", admin_api: "API administrativa", api: "API", image: "Imagem", page: "Página", other: "Outro" };

export default function WorkerRuntimeLogPanel() {
  const [data, setData] = useState<WorkerLogs | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const refresh = useCallback(async () => {
    setLoading(true); setError(false);
    try {
      const response = await fetch("/api/admin/worker-logs", { cache: "no-store" });
      if (!response.ok) throw new Error("unavailable");
      const payload = await response.json() as { status: string; data: WorkerLogs | null };
      if (payload.status !== "available" || !payload.data) throw new Error("unavailable");
      setData(payload.data);
    } catch { setError(true); } finally { setLoading(false); }
  }, []);
  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) void refresh(); });
    return () => { active = false; };
  }, [refresh]);

  return <div className="worker-runtime-panel" aria-busy={loading}>
    <div className="worker-runtime-summary"><div className="metric-card"><span>FALHAS · 7 DIAS</span><strong>{data?.total ?? "—"}</strong></div><div className="metric-card"><span>ERROS DO SERVIDOR</span><strong>{data?.serverErrors ?? "—"}</strong></div><button className="refresh-button" type="button" onClick={() => void refresh()} disabled={loading}>{loading && <LoadingSpinner label="Atualizando eventos" compact />}{loading ? "Atualizando…" : "Atualizar"}</button></div>
    <p className="worker-runtime-note">Eventos estruturados da aplicação, visíveis por uma janela móvel de sete dias. A exclusão física ocorre na próxima atividade do Worker e pode atrasar sem tráfego. Não são logs brutos do console da Cloudflare; não guardamos URL, conteúdo da solicitação, identidade ou mensagem da exceção.</p>
    {error ? <p className="quiet-message" role="alert">Os registros do Worker estão indisponíveis. Tente atualizar novamente.</p> : loading && !data ? <p className="quiet-message loading-message"><LoadingSpinner label="Carregando eventos do Worker" />Carregando diagnóstico…</p> : data?.events.length ? <div className="recent-error-list" aria-label="Falhas recentes do Worker">{data.events.map((item, index) => <div className="recent-error-row" key={`${item.occurredAt}-${item.status}-${index}`}><div><strong>{routeTitles[item.routeClass] ?? "Outro"} · {item.method} · HTTP {item.status}</strong><span>{item.category === "worker_exception" ? "Exceção interna (detalhes omitidos)" : item.category === "http_5xx" ? "Falha do servidor" : "Solicitação recusada"} · {item.durationMs.toLocaleString("pt-BR")} ms</span></div><time dateTime={new Date(item.occurredAt).toISOString()}>{new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(item.occurredAt)}</time></div>)}</div> : <p className="quiet-message">Nenhuma falha do Worker registrada nos últimos sete dias.</p>}
    {data && data.total > data.events.length ? <p className="recent-import-count">Exibindo {data.events.length} de {data.total} eventos.</p> : null}
  </div>;
}
