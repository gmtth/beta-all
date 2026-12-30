import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";

const root = new URL("../../../mcp/movidesk/", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");

test("the proxy renders its branded access page", async () => {
  const page = await read("app/page.tsx");
  const layout = await read("app/layout.tsx");
  assert.match(page, /Movidesk/);
  assert.match(page, /Enxergue além do chamado\./i);
  assert.match(page, /Encontre o próximo passo\./i);
  assert.match(page, /Íris significa Inteligência, Rastreabilidade, Investigação e Síntese/i);
  assert.match(page, /O acesso é individual e respeita as permissões da sua conta/i);
  assert.match(layout, /title: "Íris"/);
  assert.match(layout, /iris-wireframe\.svg/);
  assert.ok((await stat(new URL("../../../mcp/movidesk/public/iris-wireframe.svg", import.meta.url))).size > 0);
  assert.doesNotMatch(page, /codex-preview/);
});

test("database and feedback admin pages are consolidated into control panel accordions", async () => {
  const config = await read("next.config.ts");
  const panel = await read("app/user-admin-panel.tsx");
  const home = await read("app/page.tsx");
  assert.match(config, /source: "\/admin\/database", destination: "\/admin\/users#database"/);
  assert.match(config, /source: "\/admin\/feedback", destination: "\/admin\/users#feedback"/);
  assert.match(panel, /<div id="database-section-content"><DatabaseBrowser onRefreshControlChange=\{handleDatabaseRefreshControlChange\} \/><\/div>/);
  assert.doesNotMatch(panel, /openSections\.database|Expandir Banco de dados/);
  assert.match(panel, /databaseRefreshControl\?\.refresh\(\)/);
  assert.match(panel, /Atualizar painel"\}<\/button>/);
  assert.match(panel, /openSections\.feedback \? <div id="feedback-section-content"[^>]*><FeedbackAdminPanel onRefreshControlChange=\{handleFeedbackRefreshControlChange\} \/>/);
  assert.match(panel, /openSections\.workProcesses \? <div id="work-processes-section-content"[^>]*><WorkProcessAdminPanel onRefreshControlChange=\{handleWorkProcessRefreshControlChange\} \/>/);
  assert.match(panel, /id="work-processes"/);
  assert.doesNotMatch(home, /href="\/admin\/(database|feedback)"/);
});

test("process tools and feedback keep their public names and human approval boundary", async () => {
  const instructions = await read("app/mcp-instructions-panel.tsx");
  const panel = await read("app/user-admin-panel.tsx");
  const terms = await read("app/docs/legal-documents.tsx");
  assert.match(instructions, /name: "work_process_search"/);
  assert.match(instructions, /name: "work_process_get"/);
  assert.match(instructions, /name: "work_process_list"/);
  assert.match(instructions, /name: "work_process_get_proposal"/);
  assert.match(instructions, /name: "work_process_list_proposals"/);
  assert.match(instructions, /name: "work_process_submit_proposal"/);
  assert.match(instructions, /name: "record_feedback"/);
  assert.doesNotMatch(instructions, /beta_record_feedback|iris_record_feedback/);
  assert.match(instructions, /propostas de processos para revisão humana/);
  assert.match(panel, /work_process_submit_proposal: "Enviar proposta de processo"/);
  assert.match(panel, /work_process_get: "Consultar processo de trabalho"/);
  assert.match(panel, /work_process_list: "Listar processos de trabalho"/);
  assert.match(panel, /work_process_get_proposal: "Consultar proposta de processo"/);
  assert.match(panel, /work_process_list_proposals: "Listar propostas de processos"/);
  assert.match(terms, /sem pedir uma confirmação separada de gravação/);
  assert.match(terms, /só passa a ser orientação ativa depois de aprovada/);
});

test("proposal review is exposed to active support and master accounts without opening account administration", async () => {
  const page = await read("app/admin/users/page.tsx");
  const home = await read("app/page.tsx");
  const handlers = await read("app/api/admin/work-processes/handlers.ts");
  const usersPage = await read("app/admin/users/page.tsx");
  assert.match(home, /hasAccess && <a className="admin-link" href="\/admin\/users#work-processes">Revisar propostas/);
  assert.match(page, /if \(role === "support"\)/);
  assert.match(page, /id="work-processes"><WorkProcessAdminPanel \/>/);
  assert.match(handlers, /role !== "support" && !deps\.isMaster\(role\)/);
  assert.match(usersPage, /if \(!isMaster\(role\)\)/);
  await assert.rejects(read("app/work-processes/page.tsx"), { code: "ENOENT" });
});

test("work-process admin proposal queue presents one proposal and can page beyond the first 50 rows", async () => {
  const panel = await read("app/work-process-admin-panel.tsx");
  assert.match(panel, /fetchPendingProposals\(proposals\.length\)/);
  assert.match(panel, /setProposals\(\(current\) => \[\.\.\.current, \.\.\.rows\]\)/);
  assert.match(panel, /setHasMore\(rows\.length === proposalPageSize\)/);
  assert.match(panel, /setCurrentProposalIndex\(nextIndex\)/);
  assert.match(panel, /aria-label="Navegação das propostas"/);
  assert.match(panel, /Ex\.: 999 - Cenci/);
  assert.doesNotMatch(panel, /Ex\.: Librelato/);
});

test("feedback admin shows the Iris label while retaining the stored beta target", async () => {
  const panel = await read("app/feedback-admin-panel.tsx");
  const feedbackTools = await read("worker/feedback-tools.ts");
  assert.match(panel, /const targetLabels: Record<string, string> = \{ beta: "Íris" \}/);
  assert.match(panel, /alvo: \{displayTarget\(item\.target\)\}/);
  assert.match(panel, /\$\{displayTarget\(term\.target\)\}/);
  assert.match(feedbackTools, /target: z\.enum\(\["beta", "other_person", "unclear"\]\)/);
});

test("the consolidated docs page links its active sections and returns to access", async () => {
  const page = await read("app/docs/page.tsx");
  const home = await read("app/page.tsx");
  const header = await read("app/internal-page-header.tsx");
  assert.match(page, /getChatGPTUser\(\)/);
  assert.match(page, /user \? <McpInstructionsPanel/);
  assert.match(page, /chatGPTSignInPath\("\/docs"\)/);
  assert.match(page, /<InternalPageHeader/);
  assert.match(header, /<a className="internal-page-back-link" href="\/">/);
  for (const section of ["mcp", "terms", "privacy"]) assert.match(page, new RegExp(`id="${section}"`));
  assert.doesNotMatch(page, /GPT Action|#action/);
  assert.match(home, /href="\/docs">Documentação e políticas/);
  assert.match(home, /href="\/docs#terms"/);
  assert.match(home, /href="\/docs#privacy"/);
});

test("legacy documentation URLs redirect to the matching docs sections without changing MCP POST", async () => {
  const legacyRoutes = [
    ["app/setup/mcp/page.tsx", "/docs#mcp"],
    ["app/mcp/page.tsx", "/docs#mcp"],
    ["app/terms/page.tsx", "/docs#terms"],
    ["app/privacy/page.tsx", "/docs#privacy"],
  ];
  for (const [path, target] of legacyRoutes) assert.match(await read(path), new RegExp(`redirect\\("${target.replace(/[.*+?^${}()|[\\]\\]/g, "\\$&")}"\\)`));
  await assert.rejects(read("app/action/page.tsx"), { code: "ENOENT" });
  const worker = await read("worker/mcp.ts");
  assert.match(worker, /!cenciEndpoint && pathname !== "\/mcp"/);
  assert.match(worker, /request\.method !== "POST"/);
});

test("MCP instructions use the current origin and separate Cencihub HML", async () => {
  const panel = await read("app/mcp-instructions-panel.tsx");
  assert.match(panel, /setOrigin\(window\.location\.origin\)/);
  assert.match(panel, /makeMcpConfig\(origin\)/);
  assert.match(panel, /connectionItems\.map/);
  assert.match(panel, /\/cenci\/mcp\//);
  assert.match(panel, /cenci_health_check/);
});

test("legal documents preserve the consent version and link within docs", async () => {
  const docs = await read("app/docs/legal-documents.tsx");
  const authorize = await read("app/oauth/authorize/route.ts");
  assert.match(docs, /IRIS_TERMS_VERSION/);
  assert.match(docs, /href="\/docs#privacy"/);
  assert.match(docs, /href="\/docs#terms"/);
  assert.match(docs, /Uso autorizado/);
  assert.match(docs, /Base de conhecimento/);
  assert.match(docs, /Métricas de uso/);
  assert.match(docs, /no máximo 100 eventos/);
  assert.match(docs, /o mais antigo é removido/);
  assert.match(docs, /parâmetros ficam temporariamente armazenados em D1 enquanto ela está em andamento/);
  assert.match(docs, /resultado pode permanecer armazenado por até 15 minutos/);
  assert.match(docs, /limite de 1 MB/);
  assert.match(authorize, /href="\/docs#terms"/);
  assert.match(authorize, /href="\/docs#privacy"/);
});

test("feedback admin keeps a single review card with accessible queue navigation", async () => {
  const panel = await read("app/feedback-admin-panel.tsx");
  assert.doesNotMatch(panel, /feedback-page-heading|Feedback da Íris/);
  assert.match(panel, /className="panel-heading">PANORAMA/);
  assert.match(panel, /className="panel-heading">INVESTIGAÇÃO/);
  assert.match(panel, /className="panel-heading">REVISÃO/);
  assert.match(panel, /aria-label="Navegação dos grupos de feedback"/);
  assert.match(panel, /aria-label="Posição entre os grupos de feedback"/);
  assert.match(panel, /className="feedback-details-toggle"[^>]*aria-expanded=\{expanded\.has\(group\.group_id\)\}/);
  assert.match(panel, /setCurrentGroupIndex\(0\)/);
  assert.match(panel, /const nextPage = await load\(false, offset\)/);
  assert.match(panel, /className="feedback-analyst-history"/);
  assert.match(panel, /Apagar todo o histórico de feedback de \$\{row\.email\}/);
  assert.ok(panel.includes("className={`feedback-status status-${group.status}`}"));
});

test("admin tool metrics show friendly and technical tool names", async () => {
  const panel = await read("app/user-admin-panel.tsx");
  const titles = panel.match(/const toolTitles: Record<string, string> = \{([\s\S]*?)\n\};/)?.[1] ?? "";
  const registrations = await Promise.all([
    read("worker/mcp-tools.ts"),
    read("worker/knowledge-tools.ts"),
    read("worker/work-process-tools.ts"),
    read("worker/feedback-tools.ts"),
  ]);
  const toolNames = registrations.flatMap((source) => [...source.matchAll(/registerTool\(\s*"([a-z0-9_]+)"/g)].map((match) => match[1]));
  for (const name of toolNames) assert.match(titles, new RegExp(`${name}:`), `the admin dashboard has a friendly name for ${name}`);
  assert.match(panel, /className="tool-name-friendly"/);
  assert.match(panel, /className="tool-name-technical"/);
  assert.match(panel, /className="usage-tool-header"/);
  assert.match(panel, /{item\.calls\.toLocaleString\("pt-BR"\)\} calls/);
  assert.match(panel, /className="usage-metrics"/);
  assert.match(panel, /className="usage-bar-track"/);
  assert.match(panel, /className="usage-error-count"/);
  assert.match(panel, /className="latency-tool-header"/);
  assert.match(panel, /item\.samples\.toLocaleString\("pt-BR"\).*?medição/);
  assert.match(panel, /className="latency-values"/);
  assert.match(panel, /className="latency-track"/);
});

test("upstream response diagnostics retain their category and friendly dashboard labels", async () => {
  const [worker, metrics, panel] = await Promise.all([
    read("worker/mcp.ts"),
    read("app/admin-tool-metrics.ts"),
    read("app/user-admin-panel.tsx"),
  ]);
  for (const code of ["invalid_upstream_response", "upstream_search_failed", "upstream_ticket_failed"]) {
    assert.match(worker, new RegExp(`"${code}"`));
    assert.match(metrics, new RegExp(`"${code}"`));
    assert.match(panel, new RegExp(`${code}:`));
  }
  assert.match(worker, /if \(diagnostic && \(knowledgeImportDiagnostics\.has\(diagnostic\) \|\| telemetryDiagnostics\.has\(diagnostic\)\)\) return diagnostic;/);
  assert.ok(worker.indexOf("if (diagnostic &&") < worker.indexOf("const status = /\\bHTTP"));
});

test("OAuth metadata advertises the implemented MCP refresh and PKCE flow", async () => {
  const route = await read("app/.well-known/oauth-authorization-server/route.ts");
  const metadata = await read("app/oauth/metadata.ts");
  assert.match(route, /authorizationServerMetadata/);
  assert.match(metadata, /authorization_code.*refresh_token/);
  assert.match(metadata, /S256/);
  assert.match(metadata, /scopes_supported: \[\.\.\.scopes\]/);
  assert.match(metadata, /authorization_response_iss_parameter_supported: true/);
  assert.match(metadata, /client_id_metadata_document_supported: true/);
  await assert.rejects(read("app/.well-known/openid-configuration/route.ts"), { code: "ENOENT" });
});

test("OAuth authorization grants MCP request scopes within the active account grants", async () => {
  const route = await read("app/oauth/authorize/route.ts");
  assert.equal((route.match(/getEnabledUserScopes\(db\(\), user\.email, SUPPORTED_OAUTH_SCOPES\)/g) ?? []).length, 2);
  assert.equal((route.match(/grantedOAuthScopes\(scope, enabledScopes\)/g) ?? []).length, 2);
  assert.equal((route.match(/if \(!grantedScope\) return bad\(/g) ?? []).length, 2);
  assert.match(route, /const scopePermissions = renderScopePermissions\(grantedScope\)/);
  assert.match(route, /name="scope" value="\$\{escapeHtml\(grantedScope\)\}"/);
  assert.match(route, /user\.email\.toLowerCase\(\), grantedScope, resource/);
  assert.match(route, /if \(grantedScope !== requestedScope\) callback\.searchParams\.set\("scope", grantedScope\)/);
  assert.match(route, /Habilitadas na conta/);
  assert.match(route, /Solicitadas e não habilitadas/);
  assert.match(route, /scopeSummary\.enabledNotRequested/);
  assert.match(route, /scopeSummary\.requestedNotEnabled/);
  assert.doesNotMatch(route, /areUserScopesEnabled/);
});

test("scope account controls omit repeated explanatory copy and preserve master locking", async () => {
  const [panel, usersApi, scopeDefaults] = await Promise.all([
    read("app/user-admin-panel.tsx"),
    read("app/api/admin/users/route.ts"),
    read("app/oauth/user-scopes.ts"),
  ]);
  assert.match(panel, /Escopos em tokens ativos \(união\):/);
  assert.match(panel, /item\.tokenScopes\.join\(", "\)/);
  assert.match(panel, /Escopos habilitados para a conta/);
  assert.doesNotMatch(panel, /Cada token recebe apenas os escopos que o ChatGPT solicitou nesta conexão/);
  assert.doesNotMatch(panel, /Todos os escopos são habilitados automaticamente/);
  assert.match(panel, /const permanent = item\.role === "master" && scope !== "movidesk:write"/);
  assert.match(panel, /permanent \? "Escopo permanente"/);
  assert.match(panel, /disabled=\{locked\}/);
  assert.match(usersApi, /target\.role === "master" && scope !== MOVIDESK_WRITE_SCOPE && !body\.enabled/);
  assert.match(scopeDefaults, /account\?\.role === "master"/);
});

test("the REST proxy remains read-only and protects its token boundary", async () => {
  const route = await read("app/api/tickets/route.ts");
  assert.match(route, /authorization/);
  assert.match(route, /status: 401/);
  assert.match(route, /export async function GET/);
  assert.match(route, /ticket_not_found/);
  assert.doesNotMatch(route, /POST|PUT|PATCH|DELETE/);
});

test("ticket search exposes bounded read-only filters", async () => {
  const route = await read("app/api/tickets/route.ts");
  assert.match(route, /from_date/);
  assert.match(route, /responsible_id/);
  assert.match(route, /keyword/);
  assert.match(route, /include_past/);
  assert.match(route, /searchParams\.get\("include_past"\) === "true" \? "tickets\/past" : "tickets"/);
  assert.match(route, /\$\{dateField\} ge \$\{from\}/);
  assert.match(route, /\$\{dateField\} le \$\{to\}/);
  assert.match(route, /invalid_pagination/);
  assert.match(route, /search_criteria_required/);
  assert.doesNotMatch(route, /export async function POST|export async function PATCH|export async function DELETE/);
});

test("service catalog access is explicit, paginated, and limited to the metadata route", async () => {
  const route = await read("app/api/services/route.ts");
  const proxy = await read("app/api/_movidesk.ts");
  assert.match(route, /allowUnfiltered:\s*new URL\(request\.url\)\.searchParams\.get\("catalog"\) === "true"/);
  assert.match(proxy, /if \(!filters\.length && !options\.allowUnfiltered\) return json\(\{ error: "search_criteria_required"/);
  assert.match(proxy, /if \(!Number\.isInteger\(top\).*top > 100/);
  assert.match(proxy, /skip > 10000/);
});

test("[user] MCP setup remains discoverable after retired integration routes are removed", async () => {
  const tokenRoute = await read("app/oauth/token/route.ts");
  const clients = await read("app/oauth/clients.ts");
  const docs = await read("app/docs/page.tsx");
  const mcpPanel = await read("app/mcp-instructions-panel.tsx");
  assert.doesNotMatch(tokenRoute, /GPT_ACTION|gpt-action|OAUTH_GPT_ACTION/);
  assert.match(tokenRoute, /client_secret[\s\S]*?invalid_client/);
  assert.doesNotMatch(clients, /GPT_ACTION|gpt-action|OAUTH_GPT_ACTION/);
  assert.match(docs, /McpInstructionsPanel/);
  assert.match(mcpPanel, /movidesk_search_tickets/);
  assert.match(mcpPanel, /movidesk_search_ticket_content/);
  assert.doesNotMatch(docs, /GPT Action|#action/);
  assert.doesNotMatch(mcpPanel, /GPT Action/);
  await assert.rejects(read("app/action-instructions-panel.tsx"), { code: "ENOENT" });
  await assert.rejects(read("app/api/ticket-content/route.ts"), { code: "ENOENT" });
});

test("individual ticket lookups use Movidesk direct identifiers", async () => {
  const route = await read("app/api/tickets/route.ts");
  assert.match(route, /target\.searchParams\.set\("id", id\)/);
  assert.match(route, /target\.searchParams\.set\("protocol", protocol\)/);
  assert.match(route, /else target\.searchParams\.set\("\$filter", filters\.join\(" and "\)\)/);
});

test("ticket proxy sanitizes Movidesk authentication and rate-limit errors", async () => {
  const route = await read("app/api/tickets/route.ts");
  assert.match(route, /upstream\.status === 401 \? "movidesk_unauthenticated"/);
  assert.match(route, /upstream\.status === 429 \? "movidesk_rate_limited"/);
  assert.match(route, /movideskProxyFailure\("upstream_http", upstream\.status, upstream\.status, headers, code\)/);
  assert.match(route, /safeRetryAfter\(upstream\.headers\.get\("retry-after"\)\)/);
});

test("ticket date filters use the documented UTC literal", async () => {
  const route = await read("app/api/tickets/route.ts");
  assert.match(route, /23:59:59.*00:00:00.*Z/);
  assert.doesNotMatch(route, /23:59:59\.99.*00:00:00\.00.*z/);
});

test("MCP instructions document the published tools and ticket id search", async () => {
  const panel = await read("app/mcp-instructions-panel.tsx");
  assert.match(panel, /"serverUrl": "\$\{origin\}\/mcp\/"/);
  assert.match(panel, /"authorizationServer": "\$\{origin\}"/);
  assert.doesNotMatch(panel, /movidesk-oauth-proxy-pkce\.thngrns\.chatgpt\.site/);
  const registrations = await Promise.all([
    read("worker/mcp-tools.ts"),
    read("worker/knowledge-tools.ts"),
    read("worker/feedback-tools.ts"),
  ]);
  const toolNames = registrations.flatMap((source) => [...source.matchAll(/registerTool\(\s*"([a-z0-9_]+)"/g)].map((match) => match[1]));
  for (const tool of toolNames) assert.match(panel, new RegExp(tool), `the setup page documents ${tool}`);
  assert.match(panel, /id, filter, keyword/);
  assert.match(panel, /somente leitura/);
  assert.match(panel, /feedback:write offline_access/);
  assert.match(panel, /visualizar parâmetros/i);
  assert.match(panel, /A cópia foi bloqueada/);
  assert.doesNotMatch(panel, /barra final obrigatória/);
  const mcp = await read("worker/mcp.ts");
  assert.match(mcp, /const pathname = url\.pathname\.replace/);
});

test("MCP runs inside the OAuth proxy without a Worker-to-Worker HTTP hop", async () => {
  const entry = await read("worker/index.ts");
  const mcp = await read("worker/mcp.ts");
  const tools = await read("worker/mcp-tools.ts");
  assert.match(entry, /handleMcp/);
  assert.match(mcp, /LocalMovideskClient/);
  assert.match(mcp, /getTickets\(request\)/);
  assert.match(mcp, /server\/discover/);
  assert.doesNotMatch(mcp, /OAUTH_PROXY_URL|fetch\(.*api\//);
  for (const tool of ["movidesk_get_ticket", "movidesk_search_tickets", "movidesk_get_backlog", "movidesk_get_ticket_metrics", "movidesk_search_people", "movidesk_list_services", "movidesk_list_metadata"]) assert.match(tools, new RegExp(tool));
});

test("OAuth source does not log credentials", async () => {
  const files = await Promise.all([read("app/oauth/_lib.ts"), read("app/oauth/authorize/route.ts"), read("app/oauth/token/route.ts"), read("app/api/tickets/route.ts")]);
  assert.doesNotMatch(files.join("\n"), /console\.(log|info|debug|warn|error)/);
});
