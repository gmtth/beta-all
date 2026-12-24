"use client";

import { useEffect, useState } from "react";

const makeMcpConfig = (origin: string) => `{
  "serverUrl": "${origin}/mcp/",
  "oauth": {
    "authorizationServer": "${origin}",
    "scope": "movidesk:read movidesk:write knowledge:read knowledge:write feedback:write offline_access",
    "pkce": "S256"
  }
}`;

const tools = [
  { name: "cenci_health_check", title: "Diagnosticar Cencihub", detail: "Verifica sessão e alcance da origem no MCP separado.", input: "sem parâmetros; requer cencihub:read" },
  { name: "cenci_consultar_estoque", title: "Consultar estoque Cencihub", detail: "Consulta estoque com filtros operacionais.", input: "grupo_produto, tipo_produto, marca ou estoque; requer cencihub:read" },
  { name: "cenci_listar_maquinas", title: "Pesquisar máquinas Cencihub", detail: "Pesquisa por local e status com paginação.", input: "page, per_page, status, search; requer cencihub:read" },
  { name: "cenci_consultar_produtos_maquina", title: "Consultar produtos da máquina", detail: "Consulta produtos e posições da máquina.", input: "maquinaId; requer cencihub:read" },
  { name: "cenci_consultar_maquina", title: "Consultar máquina", detail: "Consulta dados operacionais da máquina.", input: "maquinaId; requer cencihub:read" },
  { name: "cenci_consultar_estoque_maquina", title: "Consultar estoque da máquina", detail: "Consulta posições e totais.", input: "maquinaId; requer cencihub:read" },
  { name: "cenci_consultar_avarias", title: "Consultar avarias", detail: "Consulta avarias da máquina.", input: "maquinaId; requer cencihub:read" },
  { name: "cenci_consultar_ultimo_ressuprimento", title: "Consultar último ressuprimento", detail: "Consulta o último ressuprimento.", input: "maquinaId; requer cencihub:read" },
  { name: "cenci_consultar_dashboard_maquina", title: "Consultar dashboard", detail: "Consulta o resumo da máquina.", input: "maquinaId; requer cencihub:read" },
  { name: "cenci_listar_cadastros", title: "Listar cadastros Cencihub", detail: "Lista cadastros operacionais documentados.", input: "cadastro; requer cencihub:read" },
  { name: "cenci_consultar_cadastro", title: "Consultar cadastro Cencihub", detail: "Consulta detalhes de um cadastro por ID.", input: "cadastro, id; requer cencihub:read" },
  { name: "cenci_listar_operacao", title: "Listar operação Cencihub", detail: "Lista máquinas, estoques ou entradas de estoque.", input: "operacao; requer cencihub:read" },
  { name: "cenci_listar_produtos", title: "Listar produtos", detail: "Consulta produtos e limites da origem.", input: "sem parâmetros; requer cencihub:read" },
  { name: "movidesk_get_ticket", title: "Consultar ticket", detail: "Consulta um ticket autorizado pelo identificador numérico.", input: "ticket_id numérico" },
  { name: "movidesk_get_ticket_timeline", title: "Obter linha do tempo", detail: "Ordena ações e interações, preserva metadados e identifica manifestações do cliente e respostas públicas da equipe.", input: "ticket_id ou protocol" },
  { name: "movidesk_list_ticket_attachments", title: "Listar anexos do ticket", detail: "Lista metadados dos arquivos por interação e retorna cursor quando houver outra página; não baixa o conteúdo. A API não fornece tamanho nem MIME.", input: "ticket_id ou protocol, include_past, limit/cursor; requer movidesk:read" },
  { name: "movidesk_get_attachment", title: "Recuperar anexo do ticket", detail: "Recupera bytes do arquivo vinculado ao ticket como recurso MCP; limite de 10 MiB e sujeito ao limite de requisições do Movidesk.", input: "ticket_id ou protocol, attachment_id/hash path; requer movidesk:read" },
  { name: "movidesk_summarize_ticket", title: "Resumir ticket", detail: "Separa fatos, ações, pendências, evidências e hipóteses sem inventar causas.", input: "ticket_id ou protocol" },
  { name: "movidesk_classify_ticket_issue", title: "Classificar problema", detail: "Classifica o problema com evidências e confiança sem substituir a categoria oficial.", input: "ticket_id ou protocol" },
  { name: "movidesk_search_tickets", title: "Pesquisar tickets", detail: "Pesquisa tickets com filtros, consulta por id e paginação.", input: "id, keyword, período, responsável, status, categoria, serviço, cliente e filtros OData" },
  { name: "movidesk_get_backlog", title: "Consultar backlog aberto", detail: "Consulta sem limite de data de criação as rotas de tickets atuais e históricos; informa truncamento e offset separado para cada fonte.", input: "top, current_skip e historical_skip; requer movidesk:read" },
  { name: "movidesk_get_ticket_metrics", title: "Calcular métricas de tickets", detail: "Conta tickets criados, marcados como resolvidos/fechados em intervalo ou pendentes agora; agrupa e informa limites/completude.", input: "metric, datas para created/resolved/closed, group_by e offsets; requer movidesk:read" },
  { name: "movidesk_list_open_tickets", title: "Listar tickets abertos", detail: "Lista tickets não resolvidos em uma data e retorna results estruturado.", input: "created_date, filtro e paginação" },
  { name: "movidesk_search_ticket_content", title: "Pesquisar conteúdo", detail: "Pesquisa no assunto, descrição inicial e interações do ticket.", input: "keyword + escopo, paginação e case_sensitive" },
  { name: "movidesk_find_similar_tickets", title: "Encontrar semelhantes", detail: "Compara conteúdo e sinais estruturados com pontuação explicável.", input: "ticket_id ou keyword, filtros e paginação" },
  { name: "knowledge_list_sources", title: "Listar fontes da base", detail: "Lista fontes em páginas com contagens do índice, últimas datas conhecidas e syncStatus=not_checked quando não houve verificação ao vivo.", input: "limit e cursor opcionais; requer knowledge:read" },
  { name: "knowledge_search", title: "Pesquisar na base de conhecimento", detail: "Pesquisa lexicalmente chamados e documentos já copiados; filtros por sourceId, tipo e data; devolve referências, datas e cursor. Não consulta as fontes ao vivo.", input: "query, filtros opcionais, limite e cursor; requer knowledge:read" },
  { name: "knowledge_get_record", title: "Recuperar registro completo", detail: "Recupera os trechos integrais atualmente indexados para um recordId da busca, com paginação e datas de origem/importação.", input: "recordId interno, limite e cursor opcional; requer knowledge:read" },
  { name: "knowledge_import_movidesk_ticket", title: "Adicionar chamado à base", detail: "Importa explicitamente um chamado, informa se criou, atualizou ou confirmou conteúdo já indexado, e registra a operação.", input: "ticket_id; requer movidesk:read e knowledge:write" },
  { name: "work_process_search", title: "Pesquisar processos de trabalho", detail: "Pesquisa itens de processos aprovados e aplica escopo exato do cliente quando informado.", input: "query, cliente opcional, limite; requer knowledge:read" },
  { name: "work_process_list", title: "Listar processos de trabalho", detail: "Lista metadados genéricos por status, com cursor de continuação; use para descobrir IDs.", input: "status, limite, cursor opcional; requer knowledge:read" },
  { name: "work_process_get", title: "Consultar processo de trabalho", detail: "Recupera itens vigentes e relações ativas por UUID; conteúdo de cliente exige escopo exato.", input: "processId, cliente opcional, limite, cursor; requer knowledge:read" },
  { name: "work_process_get_proposal", title: "Consultar proposta de processo", detail: "Recupera estado, alterações, revisão-base e decisão registrada de qualquer proposta.", input: "proposalId; requer knowledge:read" },
  { name: "work_process_list_proposals", title: "Listar propostas de processos", detail: "Lista propostas por estado com cursor, incluindo decisões e motivos quando disponíveis.", input: "status, limite, cursor; requer knowledge:read" },
  { name: "work_process_submit_proposal", title: "Propor processo de trabalho", detail: "Envia automaticamente uma proposta pendente para o painel; só fica ativa após aprovação humana.", input: "processo, mudanças e revisão-base; requer knowledge:write" },
  { name: "record_feedback", title: "Registrar feedback ou lacuna", detail: "Quando habilitado, aceita feedback explícito e autodiagnóstico automático apenas diante de baixa confiabilidade junto de uma lacuna material observada; não presume frustração por score baixo ou linguagem ríspida. Não envia transcript nem raciocínio interno.", input: "evento estruturado; requer feedback:write e aceite vigente dos termos" },
  { name: "iris_health_check", title: "Diagnosticar a saúde da Íris", detail: "Verifica runtime, autenticação, permissões e conexões sem consultar dados de clientes; retorna diagnóstico sanitizado e traceId para suporte.", input: "sem parâmetros; requer movidesk:read" },
  { name: "movidesk_detect_recurrent_issues", title: "Detectar recorrências", detail: "Agrupa problemas com evidências por campo, tendência, status, urgência, clientes, concentração e qualidade da amostra.", input: "período, filtros, mínimo de ocorrências e paginação" },
  { name: "movidesk_search_people", title: "Pesquisar pessoas", detail: "Pesquisa pessoas autorizadas usando filtros e paginação.", input: "filtros compartilhados + active" },
  { name: "movidesk_list_statuses", title: "Listar status", detail: "Consulta paginada do cadastro Movidesk, com atributos informados pela origem.", input: "top, skip e order_by_id" },
  { name: "movidesk_list_urgencies", title: "Listar urgências", detail: "Consulta paginada do cadastro Movidesk, com atributos informados pela origem.", input: "top, skip e order_by_id" },
  { name: "movidesk_list_categories", title: "Listar categorias", detail: "Consulta paginada do cadastro Movidesk, com atributos informados pela origem.", input: "top, skip e order_by_id" },
  { name: "movidesk_list_services", title: "Listar serviços", detail: "Lista serviços autorizados usando filtros e paginação.", input: "filtros compartilhados + active" },
  { name: "movidesk_probe_catalog", title: "Diagnosticar catálogos em homologação", detail: "Ferramenta temporária, exclusiva da Homologação. Consulta uma rota fixa e retorna até cinco itens sanitizados. A amostra não comprova cobertura completa.", input: "route: statuses, urgencies, categories ou services; requer movidesk:read" },
  { name: "movidesk_get_agent_teams", title: "Consultar equipes de um agente", detail: "Consulta as equipes vinculadas a uma pessoa; não é o catálogo global de equipes.", input: "person_id; requer movidesk:read" },
  { name: "movidesk_get_person_assets", title: "Consultar ativos de uma pessoa", detail: "Consulta os ativos vinculados à pessoa; não é o catálogo global de ativos.", input: "person_id; requer movidesk:read" },
  { name: "movidesk_get_ticket_custom_fields", title: "Consultar campos adicionais do chamado", detail: "Consulta valores retornados no chamado; não lista definições ou opções disponíveis.", input: "ticket_id; requer movidesk:read" },
  { name: "movidesk_list_metadata", title: "Consultar metadados do Movidesk", detail: "Consulta serviços, categorias configuradas por serviço, urgência padrão e valores fixos de baseStatus; não inventaria status customizados nem todas as urgências.", input: "top e skip para paginação; requer movidesk:read" },
];

const sharedFilters = "id, filter, keyword, from_date, to_date, date_field, responsible_id, responsible_email, owner_team, status, base_status, urgency, category, service, client_id, include_past, select, expand, orderby, top e skip";

const items = [
  { label: "Endpoint MCP", value: "https://beta-mcp.thngrns.chatgpt.site/mcp/" },
  { label: "OAuth discovery", value: "https://beta-mcp.thngrns.chatgpt.site/.well-known/oauth-authorization-server" },
  { label: "Client ID", value: "movidesk-mcp-app" },
  { label: "Escopos disponíveis", value: "movidesk:read movidesk:write knowledge:read knowledge:write feedback:write offline_access" },
  { label: "PKCE", value: "S256 obrigatório" },
];

function CopyField({ label, value }: { label: string; value: string }) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }
    window.setTimeout(() => setCopyStatus("idle"), 2400);
  }
  return <div className="copy-field"><label>{label}</label><div className="copy-row"><code title={value}>{value}</code><button type="button" aria-label={`Copiar ${label}`} onClick={copy}>{copyStatus === "copied" ? "Copiado" : copyStatus === "error" ? "Tente novamente" : "Copiar"}</button></div><span className="copy-status" role="status" aria-live="polite">{copyStatus === "error" ? "A cópia foi bloqueada. Selecione o valor para copiá-lo manualmente." : copyStatus === "copied" ? `${label} copiado.` : ""}</span></div>;
}

export default function McpInstructionsPanel() {
  const [cenciAvailable, setCenciAvailable] = useState(false);
  const [origin, setOrigin] = useState("https://beta-mcp.thngrns.chatgpt.site");
  useEffect(() => {
    setOrigin(window.location.origin);
    setCenciAvailable(window.location.hostname === "beta-mcp-homolog.thngrns.chatgpt.site");
  }, []);
  const mcpConfig = makeMcpConfig(origin);
  const connectionItems = items.map(item => ({ ...item, value: item.value.replace("https://beta-mcp.thngrns.chatgpt.site", origin) }));
  const [configCopyStatus, setConfigCopyStatus] = useState<"idle" | "copied" | "error">("idle");
  async function copyConfig() {
    try {
      await navigator.clipboard.writeText(mcpConfig);
      setConfigCopyStatus("copied");
    } catch {
      setConfigCopyStatus("error");
    }
    window.setTimeout(() => setConfigCopyStatus("idle"), 2400);
  }
  return <div className="instructions-content mcp-instructions">
    <section className="instruction-block mcp-connection"><div className="section-kicker">CONECTOR MCP</div><h2>Conectar a Íris ao ChatGPT</h2><p>No ChatGPT, adicione um servidor MCP personalizado e informe o endpoint abaixo. Depois, escolha OAuth e conclua a autorização. O ChatGPT usa a descoberta do servidor para localizar as ferramentas disponíveis.</p><div className="copy-grid">{connectionItems.map((item) => <CopyField key={item.label} {...item} />)}</div><div className="notice"><span aria-hidden="true">✓</span><div><strong>Endpoint de conexão</strong><small>O endereço recomendado termina em <code>/mcp/</code>. O servidor também aceita a rota sem a barra final.</small></div></div></section>
    {cenciAvailable && <section className="instruction-block"><div className="section-kicker">CENCIHUB HML</div><h2>Conexão independente</h2><p>Adicione um segundo servidor MCP com OAuth. A sessão Cencihub é independente da Íris e deve ser reconectada quando expirar.</p><CopyField label="MCP Cencihub HML" value="https://beta-mcp-homolog.thngrns.chatgpt.site/cenci/mcp/" /><p className="hint">Escopo: cencihub:read. Use cenci_health_check para diagnosticar a conexão.</p></section>}
    <section className="instruction-block"><div className="section-kicker">AUTORIZAÇÃO</div><h2>OAuth com PKCE S256</h2><p>Este conector usa Authorization Code com <strong>PKCE S256 obrigatório</strong>. O escopo concedido depende das permissões habilitadas para sua conta; <code>knowledge:write</code> permite importações solicitadas e envio automático de propostas de processos para revisão humana. <code>offline_access</code> permite renovar a sessão.</p></section>
    <section className="instruction-block"><div className="section-kicker">FERRAMENTAS</div><h2>O que a Íris pode fazer</h2><p>Consultas ao Movidesk são somente leitura. No Supabase, a Íris pode pesquisar a cópia indexada, propor processos que ficam pendentes até aprovação humana, importar chamados quando autorizado e registrar feedback quando essa permissão estiver habilitada. O autodiagnóstico não pede autorização a cada ocorrência, mas só se aplica a baixa confiabilidade com lacuna material observada; a captura deste ambiente está desligada. Consulte os <a href="/docs#terms">Termos de Uso</a> e o <a href="/docs#privacy">Aviso de Privacidade</a> para conhecer o escopo, os dados registrados e a retenção. Nenhuma ferramenta altera o ticket original.</p><details className="mcp-tool-disclosure"><summary>Ver {tools.filter(tool => cenciAvailable || !tool.name.startsWith("cenci_")).length} ferramentas e permissões</summary><div className="tool-list">{tools.filter(tool => cenciAvailable || !tool.name.startsWith("cenci_")).map((tool) => <div className="tool-row" key={tool.name}><div><strong>{tool.title}</strong><code>{tool.name}</code><small>{tool.detail}</small></div><span>{tool.input}</span></div>)}</div></details><p className="hint">Filtros compartilhados de tickets: <code>{sharedFilters}</code>.</p></section>
    <section className="instruction-block"><div className="section-kicker">REFERÊNCIA TÉCNICA</div><div className="schema-heading"><div><h2>Parâmetros do conector</h2><p>Resumo informativo; não é um arquivo para importar no ChatGPT.</p></div><button className="schema-copy" type="button" aria-label="Copiar parâmetros do conector" onClick={copyConfig}>{configCopyStatus === "copied" ? "Copiado" : configCopyStatus === "error" ? "Tente novamente" : "Copiar"}</button></div><span className="copy-status mcp-config-copy-status" role="status" aria-live="polite">{configCopyStatus === "error" ? "A cópia foi bloqueada; tente novamente neste navegador." : configCopyStatus === "copied" ? "Parâmetros copiados." : ""}</span><details className="mcp-config-disclosure"><summary>Visualizar parâmetros</summary><pre className="schema-box config-box"><code>{mcpConfig}</code></pre></details></section>
    <section className="instruction-block"><div className="section-kicker">TESTE</div><h2>Confirme a conexão</h2><p>Depois de autorizar, aguarde a descoberta de ferramentas no ChatGPT e teste uma consulta somente leitura, por exemplo:</p><div className="prompt-example">“Consulte o ticket 12345 e resuma os fatos, as ações registradas e as pendências.”</div><p className="hint">Se as ferramentas não aparecerem, confira o resultado da descoberta OAuth, a autorização e o escopo exigido pela ferramenta.</p></section>
  </div>;
}
