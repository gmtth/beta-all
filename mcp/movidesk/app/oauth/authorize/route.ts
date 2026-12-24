import { cenciResource, cenciSessionKeyAvailable, isCenciHmlOrigin, loginCenci, oauthScopesForOrigin, sealCenciSession } from "../cenci-session";
import { getChatGPTUser, chatGPTSignInPath } from "../../chatgpt-auth";
import { IRIS_TERMS_VERSION, canonicalResource, db, ensureSchema, getUserRole, grantedOAuthScopes, json, randomToken, hash, masterEmails, oauthClient, SUPPORTED_OAUTH_SCOPES, validateAuthorizationRequest } from "../_lib";
import { getEnabledUserScopes } from "../user-scopes";
import { summarizeOAuthScopes, supportsScopeRequest } from "../clients";

function escapeHtml(value: string) { return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[char] ?? char); }
function bad(message: string) { return json({ error: "invalid_request", error_description: message }, { status: 400 }); }
const scopeDescriptions: Record<string, string> = {
  "cencihub:read": "Consultar estoque e informações operacionais da Cencihub pela conexão separada",
  "movidesk:read": "Consultar chamados e informações do Movidesk",
  "movidesk:write": "Editar campos de chamados existentes no Movidesk quando uma ferramenta de edição estiver disponível",
  "knowledge:read": "Consultar fontes e registros da base de conhecimento",
  "knowledge:write": "Importar chamados solicitados e enviar propostas de processos de trabalho para revisão humana",
  "feedback:write": "Registrar feedback explícito e limitações observadas da Íris",
  "offline_access": "Manter a conexão ativa com renovação automática",
};

function renderScopePermissions(scope: string) {
  const scopes = [...new Set(scope.split(/\s+/).filter(Boolean))];
  return scopes.map((item) => `<li class="scope-item"><span class="scope-name">${escapeHtml(item)}</span><span class="scope-description">${escapeHtml(scopeDescriptions[item] ?? "Acesso solicitado por esta integração")}</span></li>`).join("");
}

function validate(clientId: string, responseType: string, redirectUri: string, scope: string, challenge: string, method: string, resource: string, origin: string) {
  const client = oauthClient(clientId);
  if (!client || !validateAuthorizationRequest(clientId, responseType, redirectUri, scope, challenge, method, process.env)) return null;
  if (client.kind === "mcp" && resource !== canonicalResource(origin) &&
      !(isCenciHmlOrigin(origin) && resource === cenciResource(origin))) return null;
  if (resource === cenciResource(origin) && scope.split(/\s+/).some(s => !["cencihub:read", "offline_access"].includes(s))) return null;
  return client;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const requestedClient = url.searchParams.get("client_id") ?? "";
  const redirectUri = url.searchParams.get("redirect_uri") ?? "";
  const state = url.searchParams.get("state") ?? "";
  const scope = url.searchParams.get("scope") ?? "";
  const challenge = url.searchParams.get("code_challenge") ?? "";
  const method = url.searchParams.get("code_challenge_method") ?? "";
  const resource = url.searchParams.get("resource") || canonicalResource(url.origin);
  const client = validate(requestedClient, url.searchParams.get("response_type") ?? "", redirectUri, scope, challenge, method, resource, url.origin);
  if (!client) return bad("Invalid OAuth parameters.");
  await ensureSchema();
  const user = await getChatGPTUser();
  if (!user) return Response.redirect(new URL(chatGPTSignInPath(`/oauth/authorize${url.search}`), url), 302);
  if (!(await getUserRole(user.email))) return bad("This account is not authorized.");
  const accountScopes = oauthScopesForOrigin(await getEnabledUserScopes(db(), user.email, SUPPORTED_OAUTH_SCOPES), url.origin);
  const separateCenci = resource !== cenciResource(url.origin);
  const enabledScopes = accountScopes.filter(scope => separateCenci ? scope !== "cencihub:read" : ["cencihub:read", "offline_access"].includes(scope));
  if (!enabledScopes.length) return bad("Esta conta não tem escopos habilitados para esta integração. Solicite ao administrador que revise as permissões no painel.");
  const grantedScope = grantedOAuthScopes(scope, enabledScopes).join(" ");
  if (!grantedScope) return bad("Esta conta não tem nenhum dos escopos solicitados habilitado para esta integração.");
  const scopePermissions = renderScopePermissions(grantedScope);
  const visibleRequestedScopes = oauthScopesForOrigin(scope.split(/\s+/).filter(Boolean), url.origin).join(" ");
  const scopeSummary = summarizeOAuthScopes(visibleRequestedScopes, accountScopes);
  const separatePermissions = separateCenci && accountScopes.includes("cencihub:read") && visibleRequestedScopes.split(/\s+/).includes("cencihub:read")
    ? `<div class="permission"><strong>Cencihub em conexão separada</strong><small>Permissão habilitada na conta. Conecte o MCP Cencihub HML separadamente para concedê-la.</small><ul class="scope-list">${renderScopePermissions("cencihub:read")}</ul></div>`
    : "";
  const additionalScopes = scopeSummary.enabledNotRequested;
  const additionalPermissions = additionalScopes.length
    ? `<div class="permission"><strong>Habilitadas na conta e não solicitadas</strong><small>O cliente ainda não solicitou estes escopos. Eles não serão concedidos nesta conexão.</small><ul class="scope-list">${renderScopePermissions(additionalScopes.join(" "))}</ul></div>`
    : "";
  const unavailablePermissions = scopeSummary.requestedNotEnabled.length
    ? `<div class="permission"><strong>Solicitadas e não habilitadas</strong><small>Peça ao administrador para revisar as permissões da conta se precisar destes acessos.</small><ul class="scope-list">${renderScopePermissions(scopeSummary.requestedNotEnabled.join(" "))}</ul></div>`
    : "";
  const needsCenci = grantedScope.split(/\s+/).includes("cencihub:read");
  if (needsCenci && !isCenciHmlOrigin(url.origin)) return bad("Cencihub está disponível apenas em homologação.");
  const masterAutoAuthorize = !needsCenci && masterEmails().includes(user.email.trim().toLowerCase());
  const consentChecked = masterAutoAuthorize ? " checked" : "";
  const requestedPermissionNote = "A conexão concede os escopos solicitados pelo cliente e habilitados para esta conta. As demais permissões aparecem separadamente.";
  const authorizationMessage = masterAutoAuthorize
    ? `${requestedPermissionNote} O aceite está marcado para validação; a conexão será autorizada em 10 segundos. Desmarque o aceite ou cancele para interromper.`
    : `${requestedPermissionNote} Para conectar, leia e aceite os Termos de Uso e o Aviso de Privacidade.`;
  const authorizeButtonText = masterAutoAuthorize ? "Autorizar agora · 10 s" : "Aceitar e autorizar";
  const autoAuthorizeScript = masterAutoAuthorize ? `<script>
(() => {
  const form = document.getElementById("authorization-form");
  const button = document.getElementById("authorize-button");
  const consent = form?.querySelector('input[name="terms_accepted"]');
  if (!(form instanceof HTMLFormElement) || !(button instanceof HTMLButtonElement) || !(consent instanceof HTMLInputElement)) return;
  let seconds = 10;
  let timer = 0;
  const stop = () => { if (timer) window.clearInterval(timer); timer = 0; };
  const update = () => {
    button.textContent = "Autorizar agora · " + seconds + " s";
  };
  update();
  timer = window.setInterval(() => {
    seconds -= 1;
    if (seconds <= 0) {
      stop();
      if (!consent.checked) return;
      button.textContent = "Autorizando…";
      button.disabled = true;
      form.requestSubmit();
      return;
    }
    update();
  }, 1000);
  consent.addEventListener("change", () => {
    if (!consent.checked) {
      stop();
      button.textContent = "Aceitar e autorizar";
    }
  });
  form.addEventListener("submit", stop, { once: true });
})();
</script>` : "";
  const challengeFields = client.requiresPkce
    ? `<input type="hidden" name="code_challenge" value="${escapeHtml(challenge)}"><input type="hidden" name="code_challenge_method" value="S256">`
    : "";
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Íris</title><style>
  :root{color-scheme:dark}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;background:#111015;color:#f8f7f5;display:grid;place-items:center;min-height:100vh;margin:0;padding:28px 20px;overflow-x:hidden}.shell{width:100%;position:relative;display:grid;place-items:center}.ambient{position:fixed;width:360px;height:360px;border-radius:50%;filter:blur(80px);opacity:.16;pointer-events:none}.one{top:-180px;left:-100px;background:#8f34cb}.two{right:-140px;bottom:-190px;background:#b465d8}.card{width:min(600px,100%);position:relative;padding:clamp(24px,5vw,46px);border:1px solid rgba(255,255,255,.12);border-radius:28px;background:linear-gradient(145deg,rgba(34,30,39,.95),rgba(20,18,26,.98));box-shadow:0 30px 100px rgba(0,0,0,.45),inset 0 1px rgba(255,255,255,.05)}.brandbar{display:flex;align-items:center;justify-content:space-between;gap:18px}.brand{display:flex;align-items:center;gap:10px;font-size:21px;font-weight:800;letter-spacing:-.06em}.brand img{width:112px;height:32px;object-fit:contain}.brand-product{margin-left:-5px;padding:4px 7px;border:1px solid rgba(143,52,203,.32);border-radius:999px;color:#c99ae6;font-size:9px;letter-spacing:.12em}.secure{color:#87838a;font-size:10px;font-weight:700;letter-spacing:.14em}.dot{display:inline-block;width:6px;height:6px;margin-right:6px;border-radius:50%;background:#8f34cb;box-shadow:0 0 12px #8f34cb}.hero{padding:8px 0 28px}.eyebrow{display:flex;align-items:center;gap:10px;color:#c99ae6;font-size:10px;font-weight:800;letter-spacing:.18em}.pulse{width:8px;height:8px;border-radius:50%;background:#8f34cb;box-shadow:0 0 0 5px rgba(143,52,203,.14),0 0 18px #8f34cb}.hero h1{margin:0 0 18px;font-size:clamp(38px,7vw,64px);line-height:.94;letter-spacing:-.075em}.hero h1 em{color:#bb79df;font-style:normal}.lead{max-width:520px;margin:0;padding:14px 16px;border:1px solid rgba(143,52,203,.2);border-radius:12px;background:rgba(143,52,203,.07);color:#d1ccd3;font-size:14px;line-height:1.55}.panel{padding:20px;border:1px solid rgba(255,255,255,.12);border-radius:18px;background:rgba(255,255,255,.065)}.panel-label{display:flex;align-items:center;justify-content:space-between;color:#aaa6ad;font-size:10px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}.status{padding:6px 8px;border-radius:999px;color:#d2b0e9;background:rgba(143,52,203,.12);font-size:9px;letter-spacing:.1em}.account{display:flex;align-items:center;gap:13px;padding:20px 0;border-bottom:1px solid rgba(255,255,255,.12)}.avatar{display:grid;place-items:center;width:40px;height:40px;border-radius:12px;background:linear-gradient(135deg,#8f34cb,#b465d8);font-weight:800}.account strong,.permission strong{display:block;color:#f8f7f5;font-size:14px}.account small,.permission small{display:block;margin-top:4px;color:#8f8b92;font-size:12px;line-height:1.4}.permission{padding-top:18px}.scope-list{display:grid;gap:9px;margin:14px 0 0;padding:0;list-style:none}.scope-item{display:flex;align-items:flex-start;gap:11px;padding:10px 12px;border:1px solid rgba(255,255,255,.08);border-radius:10px;background:rgba(0,0,0,.12)}.scope-name{flex:0 0 auto;padding:4px 7px;border-radius:999px;color:#d2b0e9;background:rgba(143,52,203,.13);font:700 10px/1.2 Arial,Helvetica,sans-serif}.scope-description{color:#c2bdc5;font-size:12px;line-height:1.45}.actions{display:flex;align-items:center;gap:14px;margin-top:28px}.actions button{border:0;border-radius:11px;padding:14px 18px;color:#fff;background:linear-gradient(135deg,#8f34cb,#b465d8);font-weight:800;cursor:pointer;box-shadow:0 10px 24px rgba(143,52,203,.2)}.actions button:hover{filter:brightness(1.08)}.actions button:disabled{opacity:.75;cursor:wait}.authorization-countdown{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}.cancel{color:#a3a0a4;font-size:12px;text-decoration:none}.cancel:hover{color:#c99ae6}.footer{display:flex;justify-content:space-between;gap:16px;margin-top:28px;color:#817c84;font-size:10px;letter-spacing:.1em}.footer strong{color:#c99ae6;font-size:10px}.footer span:last-child{color:#69646d}@media(max-width:600px){.brandbar{align-items:flex-start;flex-direction:column}.secure{order:-1}.actions{align-items:stretch;flex-direction:column}.actions button{width:100%}.cancel{text-align:center}.footer{align-items:flex-start;flex-direction:column}}
  .cenci-error{padding:12px;border:1px solid #b85c79;border-radius:10px;color:#ffd4df;background:#402432}.cenci-panel{border:1px solid rgba(190,125,225,.35);border-radius:16px;padding:18px;margin:16px 0;background:rgba(160,75,205,.08)}.cenci-panel legend{color:#d6a2f1;font-weight:700;padding:0 6px}.cenci-panel p{color:#c9c3ce;font-size:14px;line-height:1.5}.cenci-panel label{display:grid;gap:7px;margin-top:14px;font-size:13px;color:#e0d9e6}.cenci-panel input{width:100%;padding:12px;border:1px solid #51465b;border-radius:10px;background:#201a27;color:#fff;font:inherit}.cenci-panel input:focus-visible{outline:2px solid #bb79df;outline-offset:2px}
</style><style>.terms-consent{display:flex;align-items:flex-start;gap:11px;margin-top:20px;padding:14px;border:1px solid rgba(255,255,255,.12);border-radius:12px;background:rgba(0,0,0,.14);color:#d1ccd3;font-size:12px;line-height:1.55}.terms-consent input{flex:0 0 auto;width:17px;height:17px;margin:1px 0 0;accent-color:#bb79df}.terms-consent a{color:#c99ae6;text-decoration:underline;text-underline-offset:2px}</style><style>.oauth-brand{display:flex;align-items:center;margin-bottom:22px}.oauth-brand img{display:block;width:40px;height:40px;object-fit:contain;filter:drop-shadow(0 0 12px rgba(180,103,216,.2))}</style></head><body><div class="shell"><div class="ambient one"></div><div class="ambient two"></div><main class="card" aria-labelledby="page-title"><div class="oauth-brand"><img src="/iris-wireframe.svg" alt="Logo da Íris" /></div><section class="hero"><h1 id="page-title">${resource === cenciResource(url.origin) ? "Conectar à<br><em>Cencihub.</em>" : "Conectar à<br><em>Íris.</em>"}</h1><p class="lead">${escapeHtml(authorizationMessage)}</p></section><section class="panel" aria-label="Detalhes da autorização"><div class="panel-label"><span>Conta conectada</span></div><div class="account"><span class="avatar">${escapeHtml(user.email.slice(0, 1).toUpperCase())}</span><div><strong>${escapeHtml(user.email)}</strong><small>Usuário autenticado pelo ChatGPT</small></div></div><div class="permission"><strong>Permissões para esta conexão</strong><small>O que cada acesso permite:</small><ul class="scope-list">${scopePermissions}</ul></div>${additionalPermissions}${separatePermissions}${unavailablePermissions}</section><form id="authorization-form" method="post" action="/oauth/authorize"><input type="hidden" name="client_id" value="${escapeHtml(requestedClient)}"><input type="hidden" name="redirect_uri" value="${escapeHtml(redirectUri)}"><input type="hidden" name="state" value="${escapeHtml(state)}"><input type="hidden" name="scope" value="${escapeHtml(grantedScope)}"><input type="hidden" name="requested_scope" value="${escapeHtml(scope)}"><input type="hidden" name="resource" value="${escapeHtml(resource)}">${challengeFields}${resource === cenciResource(url.origin) && url.searchParams.get("cenci_error") === "1" ? `<p class="cenci-error" role="alert">Não foi possível autenticar. Confira os dados e tente novamente.</p>` : ""}${needsCenci ? `<fieldset class="cenci-panel"><legend>Conectar Cencihub</legend><p>Entre com sua conta da Cencihub de homologação. A senha será usada apenas para autenticar.</p><label>E-mail Cencihub <input name="cenci_email" type="email" autocomplete="username" required maxlength="254"></label><label>Senha Cencihub <input name="cenci_password" type="password" autocomplete="current-password" required maxlength="1024"></label></fieldset>` : ""}<label class="terms-consent"><input type="checkbox" name="terms_accepted" value="accepted" required${consentChecked}><span>${masterAutoAuthorize ? "Aceite pré-marcado para validação da conta administradora. " : ""}Li e concordo com os <a href="/docs#terms" target="_blank" rel="noreferrer">Termos de Uso</a> e com o tratamento descrito no <a href="/docs#privacy" target="_blank" rel="noreferrer">Aviso de Privacidade</a>, inclusive o registro de feedback e limitações da Íris quando esse recurso estiver habilitado.</span></label><div class="actions"><button id="authorize-button" type="submit">${authorizeButtonText}</button><a class="cancel" href="${escapeHtml(redirectUri)}?error=access_denied&amp;state=${encodeURIComponent(state)}">Cancelar</a></div></form></main></div>${autoAuthorizeScript}</body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "same-origin", "X-Frame-Options": "DENY", "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'self' https://chatgpt.com http://127.0.0.1:*" } });
}

export async function POST(request: Request) {
  const form = await request.formData();
  const requestedClient = String(form.get("client_id") ?? "");
  const redirectUri = String(form.get("redirect_uri") ?? "");
  const state = String(form.get("state") ?? "");
  const scope = String(form.get("scope") ?? "");
  const requestedScope = String(form.get("requested_scope") ?? scope);
  const challenge = String(form.get("code_challenge") ?? "");
  const method = String(form.get("code_challenge_method") ?? "");
  const termsAccepted = form.get("terms_accepted") === "accepted";
  const origin = new URL(request.url).origin;
  const resource = String(form.get("resource") ?? canonicalResource(origin));
  const client = validate(requestedClient, "code", redirectUri, scope, challenge, method, resource, origin);
  const requested = new Set(requestedScope.split(/\s+/).filter(Boolean));
  if (!supportsScopeRequest(requestedClient, requestedScope) || scope.split(/\s+/).some(item => !requested.has(item)))
    return bad("Invalid authorization.");
  const user = await getChatGPTUser();
  await ensureSchema();
  if (!client || !user || !(await getUserRole(user.email))) return bad("Invalid authorization.");
  const enabledScopes = (await getEnabledUserScopes(db(), user.email, SUPPORTED_OAUTH_SCOPES)).filter(item => resource === cenciResource(origin) ? ["cencihub:read", "offline_access"].includes(item) : item !== "cencihub:read");
  if (!enabledScopes.length) return bad("Esta conta não tem escopos habilitados para esta integração. Solicite ao administrador que revise as permissões no painel.");
  const grantedScope = grantedOAuthScopes(scope, enabledScopes).join(" ");
  if (!grantedScope) return bad("Esta conta não tem nenhum dos escopos solicitados habilitado para esta integração.");
  if (!termsAccepted) return bad("Aceite os Termos de Uso e o Aviso de Privacidade antes de autorizar.");
  const needsCenci = grantedScope.split(/\s+/).includes("cencihub:read");
  const acceptedAt = Date.now();
  let code = randomToken();
  if (needsCenci) {
    if (client.kind !== "mcp" || !client.requiresPkce || !isCenciHmlOrigin(origin) || request.headers.get("origin") !== origin)
      return bad("Conexão Cencihub inválida. Reinicie a autorização.");
    const secret = process.env.CENCI_SESSION_KEY;
    if (!cenciSessionKeyAvailable(secret)) return bad("A conexão Cencihub ainda não está configurada neste ambiente.");
    const email = String(form.get("cenci_email") ?? "").trim();
    const password = String(form.get("cenci_password") ?? "");
    const session = await loginCenci(email, password, fetch, acceptedAt);
    if (!session) {
      const retry = new URL("/oauth/authorize", origin);
      for (const [key, value] of Object.entries({
        response_type: "code", client_id: requestedClient, redirect_uri: redirectUri, state, scope: requestedScope,
        resource, code_challenge: challenge, code_challenge_method: method, cenci_error: "1",
      })) retry.searchParams.set(key, value);
      return Response.redirect(retry, 303);
    }
    code = await sealCenciSession({ ...session, userId: user.userId, clientId: requestedClient, resource }, "code", secret);
  }
  await db().batch([
    db().prepare("INSERT INTO oauth_terms_acceptances (user_id, user_email, terms_version, client_id, accepted_at) VALUES (?, ?, ?, ?, ?)")
      .bind(user.userId, user.email.trim().toLowerCase(), IRIS_TERMS_VERSION, requestedClient, acceptedAt),
    db().prepare("INSERT INTO oauth_codes (code_hash, client_id, redirect_uri, user_id, user_email, scope, resource, code_challenge, code_challenge_method, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(await hash(code), requestedClient, redirectUri, user.userId, user.email.toLowerCase(), grantedScope, resource, client.requiresPkce ? challenge : null, client.requiresPkce ? method : null, acceptedAt + 300000),
  ]);
  const callback = new URL(redirectUri);
  callback.searchParams.set("code", code);
  if (state) callback.searchParams.set("state", state);
  if (grantedScope !== requestedScope) callback.searchParams.set("scope", grantedScope);
  if (client.kind === "mcp") callback.searchParams.set("iss", origin);
  return Response.redirect(callback, 302);
}

