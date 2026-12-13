import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import yaml from "js-yaml";

const root = new URL("../", import.meta.url);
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
  assert.ok((await stat(new URL("../public/iris-wireframe.svg", import.meta.url))).size > 0);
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
  assert.match(instructions, /name: "work_process_submit_proposal"/);
  assert.match(instructions, /name: "record_feedback"/);
  assert.doesNotMatch(instructions, /beta_record_feedback|iris_record_feedback/);
  assert.match(instructions, /propostas de processos para revisão humana/);
  assert.match(panel, /work_process_submit_proposal: "Enviar proposta de processo"/);
  assert.match(terms, /sem pedir uma confirmação separada de gravação/);
  assert.match(terms, /só passa a ser orientação ativa depois de aprovada/);
});

test("work-process admin proposal queue can page beyond the first 50 rows", async () => {
  const panel = await read("app/work-process-admin-panel.tsx");
  assert.match(panel, /fetchPendingProposals\(proposals\.length\)/);
  assert.match(panel, /setProposals\(\(current\) => \[\.\.\.current, \.\.\.rows\]\)/);
  assert.match(panel, /setHasMore\(rows\.length === proposalPageSize\)/);
  assert.match(panel, /Carregar mais propostas/);
});

test("feedback admin shows the Iris label while retaining the stored beta target", async () => {
  const panel = await read("app/feedback-admin-panel.tsx");
  const feedbackTools = await read("worker/feedback-tools.ts");
  assert.match(panel, /const targetLabels: Record<string, string> = \{ beta: "Íris" \}/);
  assert.match(panel, /alvo: \{displayTarget\(item\.target\)\}/);
  assert.match(panel, /\$\{displayTarget\(term\.target\)\}/);
  assert.match(feedbackTools, /target: z\.enum\(\["beta", "other_person", "unclear"\]\)/);
});

test("the consolidated docs page links its four sections and returns to access", async () => {
  const page = await read("app/docs/page.tsx");
  const home = await read("app/page.tsx");
  const header = await read("app/internal-page-header.tsx");
  assert.match(page, /getChatGPTUser\(\)/);
  assert.match(page, /user \? <ActionInstructionsPanel/);
  assert.match(page, /user \? <McpInstructionsPanel/);
  assert.match(page, /chatGPTSignInPath\("\/docs"\)/);
  assert.match(page, /<InternalPageHeader/);
  assert.match(header, /<a className="internal-page-back-link" href="\/">/);
  for (const section of ["action", "mcp", "terms", "privacy"]) assert.match(page, new RegExp(`id="${section}"`));
  assert.match(home, /href="\/docs">Documentação e políticas/);
  assert.match(home, /href="\/docs#terms"/);
  assert.match(home, /href="\/docs#privacy"/);
});

test("legacy documentation URLs redirect to the matching docs sections without changing MCP POST", async () => {
  const legacyRoutes = [
    ["app/action/page.tsx", "/docs#action"],
    ["app/setup/mcp/page.tsx", "/docs#mcp"],
    ["app/mcp/page.tsx", "/docs#mcp"],
    ["app/terms/page.tsx", "/docs#terms"],
    ["app/privacy/page.tsx", "/docs#privacy"],
  ];
  for (const [path, target] of legacyRoutes) assert.match(await read(path), new RegExp(`redirect\\("${target.replace(/[.*+?^${}()|[\\]\\]/g, "\\$&")}"\\)`));
  const worker = await read("worker/mcp.ts");
  assert.match(worker, /pathname !== "\/mcp" \|\| request\.method !== "POST"/);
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
  assert.match(authorize, /href="\/docs#terms"/);
  assert.match(authorize, /href="\/docs#privacy"/);
});

test("feedback group disclosures use the admin plus/minus toggle pattern", async () => {
  const panel = await read("app/feedback-admin-panel.tsx");
  assert.doesNotMatch(panel, /feedback-page-heading|Feedback da Íris/);
  assert.match(panel, /className="panel-heading">PANORAMA/);
  assert.match(panel, /className="panel-heading">INVESTIGAÇÃO/);
  assert.match(panel, /className="panel-heading">REVISÃO/);
  assert.doesNotMatch(panel, /className="data-card"><h3>(Ocorrências por categoria|Nível de fricção observado|Frustrações por analista|Origem do sinal)/);
  assert.match(panel, /className="feedback-group-toggle"[^>]*aria-expanded=\{expanded\.has\(group\.group_id\)\}/);
  assert.match(panel, /className="admin-section-toggle" aria-hidden="true"/);
  assert.match(panel, /expanded\.has\(group\.group_id\) \? "−" : "\+"/);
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

test("OAuth metadata advertises the implemented MCP refresh and PKCE flow", async () => {
  const route = await read("app/.well-known/oauth-authorization-server/route.ts");
  const metadata = await read("app/oauth/metadata.ts");
  const actionMetadata = await read("app/.well-known/openid-configuration/route.ts");
  assert.match(route, /authorizationServerMetadata/);
  assert.match(metadata, /authorization_code.*refresh_token/);
  assert.match(metadata, /S256/);
  assert.match(metadata, /scopes_supported: \[\.\.\.scopes\]/);
  assert.match(metadata, /authorization_response_iss_parameter_supported: true/);
  assert.match(metadata, /client_id_metadata_document_supported: true/);
  assert.match(actionMetadata, /authorization_code/);
  assert.doesNotMatch(actionMetadata, /refresh_token|offline_access/);
});

test("OAuth authorization grants MCP request scopes within the active account grants", async () => {
  const route = await read("app/oauth/authorize/route.ts");
  assert.equal((route.match(/getEnabledUserScopes\(db\(\), user\.email, clientScopes\)/g) ?? []).length, 2);
  assert.equal((route.match(/grantedOAuthScopes\(client\.kind, scope, enabledScopes\)/g) ?? []).length, 2);
  assert.equal((route.match(/if \(!grantedScope\) return bad\(/g) ?? []).length, 2);
  assert.match(route, /const scopePermissions = renderScopePermissions\(grantedScope\)/);
  assert.match(route, /name="scope" value="\$\{escapeHtml\(grantedScope\)\}"/);
  assert.match(route, /user\.email\.toLowerCase\(\), grantedScope, resource/);
  assert.match(route, /if \(grantedScope !== scope\) callback\.searchParams\.set\("scope", grantedScope\)/);
  assert.doesNotMatch(route, /areUserScopesEnabled/);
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
  assert.match(route, /invalid_pagination/);
  assert.match(route, /search_criteria_required/);
  assert.doesNotMatch(route, /export async function POST|export async function PATCH|export async function DELETE/);
});

test("GPT Action documents ticket content search", async () => {
  const panel = await read("app/action-instructions-panel.tsx");
  const route = await read("app/api/ticket-content/route.ts");
  assert.match(panel, /searchTicketContent/);
  assert.match(panel, /\/api\/ticket-content/);
  assert.match(panel, /case_sensitive/);
  assert.match(route, /export async function GET/);
  assert.match(route, /initial_action/);
  assert.match(route, /actions/);
  assert.match(route, /\$select/);
  assert.doesNotMatch(route, /export async function POST|export async function PATCH|export async function DELETE/);
});

test("GPT Action OpenAPI schema parses and matches the OAuth client and read-only routes", async () => {
  const panel = await read("app/action-instructions-panel.tsx");
  const match = panel.match(/const schema = `([\s\S]*?)`;/);
  assert.ok(match, "OpenAPI schema literal should be present");
  const schema = yaml.load(match[1]);
  assert.equal(schema.openapi, "3.1.0");
  assert.deepEqual(schema.servers, [{ url: "https://beta-mcp.thngrns.chatgpt.site" }]);
  assert.deepEqual(Object.keys(schema.paths).sort(), ["/api/ticket-content", "/api/tickets"]);
  for (const [path, item] of Object.entries(schema.paths)) {
    assert.deepEqual(Object.keys(item), ["get"], `${path} remains read-only`);
    assert.equal(item.get.security[0].MovideskOAuth[0], "movidesk:read");
  }
  assert.deepEqual(schema.components.securitySchemes.MovideskOAuth.flows.authorizationCode.scopes, {
    "movidesk:read": "Consultar tickets (somente leitura).",
  });
  assert.equal(schema.components.securitySchemes.MovideskOAuth.flows.authorizationCode.authorizationUrl, "https://beta-mcp.thngrns.chatgpt.site/oauth/authorize");
  assert.equal(schema.components.securitySchemes.MovideskOAuth.flows.authorizationCode.tokenUrl, "https://beta-mcp.thngrns.chatgpt.site/oauth/token");
});

test("GPT Action setup reports secret readiness without exposing the secret", async () => {
  const page = await read("app/docs/page.tsx");
  const panel = await read("app/action-instructions-panel.tsx");
  const tokenRoute = await read("app/oauth/token/route.ts");
  const clients = await read("app/oauth/clients.ts");
  assert.match(page, /clientSecretFor\(GPT_ACTION_CLIENT_ID, process\.env\)/);
  assert.match(page, /clientSecretConfigured=\{clientSecretConfigured\}/);
  assert.match(panel, /clientSecretConfigured: boolean/);
  assert.match(panel, /OAUTH_GPT_ACTION_CLIENT_SECRET/);
  assert.match(panel, /O editor do GPT pede um Client Secret/);
  assert.match(panel, /Authorization Code e envio das credenciais no corpo da requisição \(POST\)/);
  assert.doesNotMatch(panel, /process\.env|clientSecretFor/);
  assert.match(tokenRoute, /request\.formData\(\)/);
  assert.match(tokenRoute, /form\.get\("client_secret"\)/);
  assert.match(clients, /id === GPT_ACTION_CLIENT_ID[\s\S]*?kind: "gpt-action", requiresPkce: false/);
});

test("individual ticket lookups use Movidesk direct identifiers", async () => {
  const route = await read("app/api/tickets/route.ts");
  assert.match(route, /target\.searchParams\.set\("id", id\)/);
  assert.match(route, /target\.searchParams\.set\("protocol", protocol\)/);
  assert.match(route, /else target\.searchParams\.set\("\$filter", filters\.join\(" and "\)\)/);
});

test("ticket date filters use the documented UTC literal", async () => {
  const route = await read("app/api/tickets/route.ts");
  assert.match(route, /23:59:59.*00:00:00.*Z/);
  assert.doesNotMatch(route, /23:59:59\.99.*00:00:00\.00.*z/);
});

test("MCP instructions document the published tools and ticket id search", async () => {
  const panel = await read("app/mcp-instructions-panel.tsx");
  assert.match(panel, /"serverUrl": "https:\/\/beta-mcp\.thngrns\.chatgpt\.site\/mcp\/"/);
  assert.match(panel, /"authorizationServer": "https:\/\/beta-mcp\.thngrns\.chatgpt\.site"/);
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
  for (const tool of ["movidesk_get_ticket", "movidesk_search_tickets", "movidesk_search_people", "movidesk_list_services"]) assert.match(tools, new RegExp(tool));
});

test("OAuth source does not log credentials", async () => {
  const files = await Promise.all([read("app/oauth/_lib.ts"), read("app/oauth/authorize/route.ts"), read("app/oauth/token/route.ts"), read("app/api/tickets/route.ts")]);
  assert.doesNotMatch(files.join("\n"), /console\.(log|info|debug|warn|error)/);
});
