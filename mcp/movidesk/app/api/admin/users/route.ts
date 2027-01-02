import { rejectCrossOriginAdminMutation } from "../../../admin-mutation-origin";
import { getChatGPTUser } from "../../../chatgpt-auth";
import { db, ensureSchema, getUserRole, isMaster, json, SUPPORTED_OAUTH_SCOPES } from "../../../oauth/_lib";
import { MOVIDESK_WRITE_SCOPE } from "../../../oauth/clients";
import { ensureUserScopeDefaults, getUserScopeGrants } from "../../../oauth/user-scopes";

export async function GET() {
  const user = await getChatGPTUser(); await ensureSchema();
  if (!user) return json({ error: "unauthorized" }, { status: 401 });
  if (!isMaster(await getUserRole(user.email))) return json({ error: "forbidden" }, { status: 403 });
  const users = (await db().prepare("SELECT email, role, active, created_at FROM oauth_users WHERE active = 1 ORDER BY role, email").all<{ email: string; role: string; active: number; created_at: number }>()).results ?? [];
  const tokens = (await db().prepare("SELECT user_email, scope, expires_at FROM oauth_tokens WHERE expires_at > ? AND user_email IS NOT NULL").bind(Date.now()).all<{ user_email: string; scope: string; expires_at: number }>()).results ?? [];
  const byEmail = new Map<string, { scopes: Set<string>; tokenCount: number; latestExpiry: number }>();
  for (const token of tokens) {
    const key = token.user_email.trim().toLowerCase();
    const entry = byEmail.get(key) ?? { scopes: new Set<string>(), tokenCount: 0, latestExpiry: 0 };
    token.scope.split(/\s+/).filter(Boolean).forEach((scope) => entry.scopes.add(scope));
    entry.tokenCount += 1; entry.latestExpiry = Math.max(entry.latestExpiry, token.expires_at); byEmail.set(key, entry);
  }
  return json(await Promise.all(users.map(async (item) => {
    const token = byEmail.get(item.email.trim().toLowerCase());
    const grants = await getUserScopeGrants(db(), item.email);
    return { ...item, tokenScopes: token ? [...token.scopes].sort() : [], enabledScopes: SUPPORTED_OAUTH_SCOPES.filter((scope) => grants[scope]), activeTokenCount: token?.tokenCount ?? 0, latestTokenExpiry: token?.latestExpiry ?? null };
  })));
}

export async function POST(request: Request) {
  const originRejection = rejectCrossOriginAdminMutation(request);
  if (originRejection) return originRejection;
  const user = await getChatGPTUser(); await ensureSchema();
  if (!user || !isMaster(await getUserRole(user.email))) return json({ error: "forbidden" }, { status: 403 });
  const body = await request.json().catch(() => null) as { email?: string } | null;
  const email = body?.email?.trim().toLowerCase() ?? "";
  if (!/^\S+@\S+\.\S+$/.test(email)) return json({ error: "Informe um e-mail válido." }, { status: 400 });
  await db().prepare("INSERT INTO oauth_users (email, role, active, created_at) VALUES (?, 'support', 1, ?) ON CONFLICT(email) DO UPDATE SET role = CASE WHEN oauth_users.role = 'master' THEN 'master' ELSE 'support' END, active = 1").bind(email, Date.now()).run();
  await ensureUserScopeDefaults(db(), email);
  const role = await getUserRole(email);
  return json({ email, role, active: true }, { status: 201 });
}

export async function PUT(request: Request) {
  const originRejection = rejectCrossOriginAdminMutation(request);
  if (originRejection) return originRejection;
  const user = await getChatGPTUser(); await ensureSchema();
  if (!user || !isMaster(await getUserRole(user.email))) return json({ error: "forbidden" }, { status: 403 });
  const body = await request.json().catch(() => null) as { email?: string; scope?: string; enabled?: boolean } | null;
  const email = body?.email?.trim().toLowerCase() ?? "";
  const scope = body?.scope ?? "";
  if (!/^\S+@\S+\.\S+$/.test(email) || typeof body?.enabled !== "boolean" || !(SUPPORTED_OAUTH_SCOPES as readonly string[]).includes(scope)) {
    return json({ error: "Informe conta, escopo e estado válidos." }, { status: 400 });
  }
  const target = await db().prepare("SELECT email, role FROM oauth_users WHERE lower(trim(email)) = ? AND active = 1").bind(email).first<{ email: string; role: string }>();
  if (!target) return json({ error: "Usuário não encontrado ou sem acesso ativo." }, { status: 404 });
  if (target.role === "master" && scope !== MOVIDESK_WRITE_SCOPE && !body.enabled) return json({ error: "Os escopos permanentes da conta master permanecem habilitados." }, { status: 409 });
  await ensureUserScopeDefaults(db(), target.email);
  await db().prepare("UPDATE oauth_user_scopes SET enabled = ?, updated_at = ? WHERE user_email = ? AND scope = ?")
    .bind(body.enabled ? 1 : 0, Date.now(), target.email.trim().toLowerCase(), scope).run();
  return json({ email: target.email, scope, enabled: body.enabled });
}

export async function DELETE(request: Request) {
  const originRejection = rejectCrossOriginAdminMutation(request);
  if (originRejection) return originRejection;
  const user = await getChatGPTUser(); await ensureSchema();
  if (!user || !isMaster(await getUserRole(user.email))) return json({ error: "forbidden" }, { status: 403 });
  const body = await request.json().catch(() => null) as { email?: string } | null;
  const email = body?.email?.trim().toLowerCase() ?? "";
  if (!/^\S+@\S+\.\S+$/.test(email)) return json({ error: "Informe um e-mail válido." }, { status: 400 });
  if (email === user.email.trim().toLowerCase()) return json({ error: "A conta atualmente conectada não pode ser removida." }, { status: 400 });
  const target = await db().prepare("SELECT role FROM oauth_users WHERE email = ? AND active = 1").bind(email).first<{ role: string }>();
  if (!target) return json({ error: "Usuário não encontrado ou já removido." }, { status: 404 });
  await db().prepare("UPDATE oauth_users SET active = 0 WHERE email = ?").bind(email).run();
  return json({ email, active: false });
}
