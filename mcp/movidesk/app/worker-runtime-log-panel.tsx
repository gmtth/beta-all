"use client";

import { useCallback, useEffect, useState } from "react";
import LoadingSpinner from "./loading-spinner";

type WorkerLog = { occurredAt: number; routeClass: string; routePath: string; method: string; status: number; durationMs: number; category: string; exceptionName: string | null; exceptionFrames: string | null };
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
    <p className="worker-runtime-note">Eventos de falha disponíveis por até sete dias. Mostramos o caminho sem parâmetros, o tipo da exceção e até quatro localizações da pilha técnica, com padrões reconhecidos de identificadores e segredos redigidos; não armazenamos corpo da solicitação, cabeçalhos, identidade ou IP. A exclusão física ocorre na próxima gravação ou consulta e pode atrasar se não houver tráfego.</p>
    {error ? <p className="quiet-message" role="alert">Os registros do Worker estão indisponíveis. Tente atualizar novamente.</p> : loading && !data ? <p className="quiet-message loading-message"><LoadingSpinner label="Carregando eventos do Worker" />Carregando diagnóstico…</p> : data?.events.length ? <div className="recent-error-list" aria-label="Falhas recentes do Worker">{data.events.map((item, index) => <div className="recent-error-row" key={`${item.occurredAt}-${item.status}-${index}`}><div><strong>{routeTitles[item.routeClass] ?? "Outro"} · {item.method} · HTTP {item.status}</strong><code className="worker-runtime-route">{item.routePath}</code><span>{item.category === "worker_exception" ? `Exceção: ${item.exceptionName ?? "detalhe indisponível"}` : item.category === "http_5xx" ? "Falha do servidor" : "Solicitação recusada"} · {item.durationMs.toLocaleString("pt-BR")} ms</span>{item.exceptionFrames ? <details className="worker-runtime-exception"><summary>Localizações técnicas</summary><pre>{item.exceptionFrames}</pre></details> : null}</div><time dateTime={new Date(item.occurredAt).toISOString()}>{new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(item.occurredAt)}</time></div>)}</div> : <p className="quiet-message">Nenhuma falha do Worker registrada nos últimos sete dias.</p>}
    {data && data.total > data.events.length ? <p className="recent-import-count">Exibindo {data.events.length} de {data.total} eventos.</p> : null}
  </div>;
}
