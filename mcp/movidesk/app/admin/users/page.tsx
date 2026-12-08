import { requireChatGPTUser } from "../../chatgpt-auth";
import { ensureSchema, getUserRole, isMaster } from "../../oauth/_lib";
import InternalPageHeader from "../../internal-page-header";
import UserAdminPanel from "../../user-admin-panel";
export const dynamic = "force-dynamic";
export default async function UsersPage() {
  const user = await requireChatGPTUser("/admin/users");
  await ensureSchema();
  const role = await getUserRole(user.email);
  if (!isMaster(role)) return <main className="shell"><section className="card"><h1>Acesso restrito</h1><p>Apenas contas master podem gerenciar usuários.</p></section></main>;
  return <main className="shell admin-shell"><div className="ambient ambient-one" /><div className="ambient ambient-two" /><section className="card admin-card">
    <InternalPageHeader eyebrow="PAINEL DE CONTROLE" title="Painel de controle" description="Gerencie acessos, integrações e atividade da Íris em um só lugar." />
    <UserAdminPanel />
  </section></main>;
}
