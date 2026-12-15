import { requireChatGPTUser } from "../chatgpt-auth";
import InternalPageHeader from "../internal-page-header";
import WorkProcessAdminPanel from "../work-process-admin-panel";
import { ensureSchema, getUserRole, isMaster } from "../oauth/_lib";

export const dynamic = "force-dynamic";

export default async function WorkProcessesPage() {
  const user = await requireChatGPTUser("/work-processes");
  await ensureSchema();
  const role = await getUserRole(user.email);
  if (role !== "support" && !isMaster(role)) return <main className="shell"><section className="card"><h1>Acesso restrito</h1><p>Apenas analistas autorizados podem consultar e revisar propostas.</p></section></main>;
  return <main className="shell admin-shell"><div className="ambient ambient-one" /><div className="ambient ambient-two" /><section className="card admin-card">
    <InternalPageHeader eyebrow="REVISÃO HUMANA" title="Propostas de processos" description="Analistas autorizados podem revisar qualquer proposta, sem restrição por autoria. A aprovação continua sendo uma decisão humana auditada." />
    <WorkProcessAdminPanel />
  </section></main>;
}
