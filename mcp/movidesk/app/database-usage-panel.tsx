"use client";

import { useEffect, useState } from "react";
import type { DatabaseUsage } from "../worker/admin-database-usage";
import LoadingSpinner from "./loading-spinner";

export function formatDatabaseBytes(value: number | null): string {
  if (value === null) return "Indisponível";
  if (value === 0) return "0 B";
  const units = ["B", "KiB", "MiB", "GiB", "TiB"];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  return `${(value / 1024 ** index).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} ${units[index]}`;
}

export default function DatabaseUsagePanel({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<DatabaseUsage | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable" | "missing">("loading");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    setData(null);
    void fetch("/api/admin/database/usage", { cache: "no-store", signal: controller.signal }).then(async (response) => {
      if (!response.ok) {
        const error = await response.json().catch(() => null) as { diagnostic?: string } | null;
        if (!controller.signal.aborted) setStatus(error?.diagnostic === "rpc_not_found" ? "missing" : "unavailable");
        return;
      }
      const result = await response.json() as DatabaseUsage;
      if (!controller.signal.aborted) { setData(result); setStatus("ready"); }
    }).catch(() => { if (!controller.signal.aborted) setStatus("unavailable"); });
    return () => controller.abort();
  }, [refreshKey, retry]);

  const segments = data ? [
    { label: "Conhecimento compartilhado", bytes: data.sharedKnowledgeBytes, color: "knowledge" },
    { label: "Processos de trabalho", bytes: data.workProcessBytes, color: "processes" },
    { label: "Outros dados e estruturas", bytes: data.otherBytes, color: "other" },
  ] : [];
  const canChart = data && data.databaseBytes > 0 && segments.every((segment) => segment.bytes !== null);

  return <section className="database-usage" aria-labelledby="database-usage-title" aria-busy={status === "loading"}>
    <div className="database-usage-heading"><div><span className="panel-heading">ARMAZENAMENTO DO BANCO</span><h3 id="database-usage-title">Uso do PostgreSQL</h3></div></div>
    {status === "loading" ? <p className="quiet-message loading-message" role="status"><LoadingSpinner label="Medindo tamanho do banco" />Medindo tamanho do banco…</p>
      : status !== "ready" || !data ? <div className="database-alert" role="status">
        <strong>{status === "missing" ? "Medição ainda não disponível no banco" : "Não foi possível medir o banco"}</strong>
        <span>{status === "missing" ? "A função de medição ainda não está instalada." : "Confira a conexão e tente novamente."}</span>
        <button className="refresh-button" type="button" onClick={() => setRetry((value) => value + 1)}>Tentar novamente</button>
      </div> : <>
        <div className="database-usage-total"><div><span>Ocupado no banco</span><strong>{formatDatabaseBytes(data.databaseBytes)}</strong></div><div><span>Saldo estimado da quota do banco</span><strong>{formatDatabaseBytes(data.quota?.estimatedRemainingBytes ?? null)}</strong></div></div>
        {data.quota && <p className="database-usage-note">Quota da organização com projeto único configurada em {formatDatabaseBytes(data.quota.bytes)}. Saldo estimado pelo tamanho atual do banco, sem representar espaço livre do disco ou saldo de faturamento. Confirmada em {new Date(data.quota.confirmedAt).toLocaleDateString("pt-BR")}.</p>}
        {canChart && <div className="database-usage-bar" role="img" aria-label="Distribuição do tamanho físico do banco">
          {segments.map((segment) => <span key={segment.color} className={`usage-${segment.color}`} style={{ width: `${100 * (segment.bytes ?? 0) / data.databaseBytes}%` }} />)}
        </div>}
        <dl className="database-usage-list">
          {segments.map((segment) => <div key={segment.color}><dt><i className={`usage-${segment.color}`} aria-hidden="true" />{segment.label}</dt><dd>{formatDatabaseBytes(segment.bytes)}</dd></div>)}
          {(["movidesk", "clickup"] as const).map((source) => {
            const sample = data.sourceSamples?.[source];
            return <div key={source}><dt>{source === "movidesk" ? "Movidesk" : "ClickUp"}</dt>
              <dd>{sample ? <>{formatDatabaseBytes(sample.textBytesSampled)} de texto lógico
                <small className="database-usage-note">{sample.recordsSampled.toLocaleString("pt-BR")} registros · {sample.chunksSampled.toLocaleString("pt-BR")} trechos · {sample.complete ? "cobertura completa" : "amostra parcial"}</small></> : "Origem indisponível"}</dd></div>;
          })}
        </dl>
        <p className="database-usage-note">Movidesk e ClickUp compartilham tabelas. O texto lógico dos trechos é medido em UTF-8, sem índices e estruturas. Amostras parciais não são extrapoladas nem somadas ao total físico. O total inclui índices e TOAST. Espaço livre do disco e objetos Storage não são medidos aqui. A medição pode ser reutilizada por até 60 segundos.</p>
        <p className="database-usage-note">Medido em <time dateTime={data.measuredAt}>{new Date(data.measuredAt).toLocaleString("pt-BR")}</time>.</p>
      </>}
  </section>;
}
