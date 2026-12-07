# Íris — monorepositório

Este repositório reúne o plugin e suas skills, o servidor MCP/OAuth Movidesk, o runtime publicado pelo Sites, a integração Supabase e a documentação. Este README é a entrada operacional principal; os `AGENTS.md` definem regras de trabalho e os `DOSSIER.md` registram estado, decisões, evidências e pendências.

## Estrutura e fontes de verdade

- `plugins/iris/`: plugin, manifesto, skills, referências, assets e validações.
- `mcp/movidesk/`: servidor MCP/OAuth, ferramentas, runtime e testes.
- `mcp/movidesk-environments/homolog/`: manifesto do Site de Homologação.
- `infra/supabase/`: schema, migrations, avaliações e instruções da base compartilhada.
- `docs/`: arquitetura, integração e fluxo detalhado de publicação Sites.
- `AGENTS.md` e `DOSSIER.md`: instruções transversais e índice de estado do monorepositório.
- O diretório histórico `legacy/` foi removido; sua proveniência permanece recuperável no histórico Git indicado em `docs/migration/`.

Para qualquer tarefa, leia primeiro [`AGENTS.md`](AGENTS.md) e [`DOSSIER.md`](DOSSIER.md), depois as instruções e o dossier do componente afetado. O estado atual do runtime MCP, histórico de publicações e pendências estão em [`mcp/movidesk/DOSSIER.md`](mcp/movidesk/DOSSIER.md); a operação Sites está detalhada em [`docs/components/sites.md`](docs/components/sites.md). Schema, retenção e estado da base ficam em [`infra/supabase/README.md`](infra/supabase/README.md) e [`infra/supabase/DOSSIER.md`](infra/supabase/DOSSIER.md).

O conteúdo operacional de Movidesk/ClickUp deve ser sincronizado para Supabase pelo pipeline de conhecimento. Não versione exportações reais, dados pessoais, credenciais, `.env` ou chaves.

## Fluxo de trabalho

O processo normativo e as permissões completas estão em [`AGENTS.md`](AGENTS.md). O fluxo resumido é:

1. Leia as instruções e o estado atual dos componentes afetados; confirme o pedido, os arquivos e os invariantes envolvidos.
2. Trabalhe em uma worktree e branch exclusivas, criadas a partir de `origin/main` atualizado. Preserve mudanças locais e de outras conversas.
3. Faça a menor alteração que atende ao pedido. Para código, rode verificações proporcionais ao impacto; para documentação, confira consistência, links e diff.
4. Revise e faça commit somente do escopo solicitado. Envie a branch e mantenha uma PR própria; commit, push e PR não significam merge.
5. Quando a mudança MCP estiver pronta e validada, publique primeiro em Homologação e registre build, SHA, versão, deployment e smokes. Produção só pode ser mesclada e publicada pelo agente Revisor, após a revisão e o pedido explícito de merge; ele publica o SHA integrado aprovado.
6. Confirme cada etapa de forma independente: commit, push, PR, merge, versão salva, deployment e disponibilidade ao cliente são estados diferentes.

Não faça commit direto em `main`. Push não autoriza merge ou publicação em Produção. Consulte o roteiro operacional completo do [Sites](docs/components/sites.md); o `AGENTS.md` prevalece em caso de diferença.

## MCP Movidesk

O componente expõe ferramentas MCP para consulta e análise factual no Movidesk, protegido por OAuth 2.0 Authorization Code com PKCE S256. A única gravação disponível é a importação explícita de um chamado para a base Supabase; nenhuma ferramenta altera tickets no Movidesk.

Cadastre Produção e Homologação como conexões MCP distintas no ChatGPT:

| Ambiente | Endpoint MCP | Descoberta OAuth | Manifesto do Site |
|---|---|---|---|
| Produção | `https://beta-mcp.thngrns.chatgpt.site/mcp/` | `https://beta-mcp.thngrns.chatgpt.site/.well-known/oauth-authorization-server` | `mcp/movidesk/.openai/hosting.json` |
| Homologação | `https://beta-mcp-homolog.thngrns.chatgpt.site/mcp/` | `https://beta-mcp-homolog.thngrns.chatgpt.site/.well-known/oauth-authorization-server` | `mcp/movidesk-environments/homolog/.openai/hosting.json` |

Cada ambiente tem origem OAuth, tokens, permissões e D1 próprios. Ao mudar o host de uma conexão, refaça a autorização OAuth: os tokens estão vinculados à origem e ao URI do recurso usados na autorização. Mantenha a barra final de `/mcp/`.

O cliente MCP usa Client ID `movidesk-mcp-app` e PKCE `S256` obrigatório. Scopes disponíveis: `movidesk:read` para consulta ao Movidesk, `knowledge:read` para listar/buscar fontes, `knowledge:write` para importar explicitamente um chamado ao Supabase, `feedback:write` para registrar feedback autorizado e `offline_access` para renovação de sessão do cliente MCP. Os grants são pré-configurados por e-mail no painel; uma nova autorização atualiza os scopes do token. A ferramenta de importação exige `movidesk:read` e `knowledge:write`; o registro de feedback exige `feedback:write` e captura habilitada no ambiente. As consultas ao Movidesk são somente leitura: nenhuma ferramenta altera ticket, status, responsável ou comentário.

### Ferramentas disponíveis

**Consulta e busca:**

- `movidesk_get_ticket`: consulta um ticket por ID numérico.
- `movidesk_search_tickets`: busca por ID, palavra-chave, período e campo de data, equipe, status, categoria, serviço, cliente, responsável, urgência e filtro OData; aceita `top` e `skip`.
- `movidesk_list_open_tickets`: lista tickets não resolvidos por `created_date`, com filtro, ordenação e paginação.
- `movidesk_search_ticket_content`: busca `keyword` no assunto, descrição inicial e ações/interações; `matchedIn` distingue `subject`, `initialDescription` e `interactions`.
- `movidesk_search_people`: pesquisa pessoas autorizadas; para nome, prefira filtro OData, por exemplo `contains(businessName, 'Gedore')`.
- `movidesk_list_services`: lista serviços autorizados por `id`, `category`, `status`, `owner_team` ou filtro OData.
- `knowledge_list_sources`: lista até dez fontes do schema `beta` do Supabase; não lê o conteúdo dos documentos.
- `knowledge_search`: pesquisa lexical na cópia indexada de chamados e documentos, com trechos e referências rastreáveis. Não consulta Movidesk/ClickUp ao vivo e não usa embeddings nesta versão.
- `knowledge_import_movidesk_ticket`: importa ou atualiza somente o chamado explicitamente indicado, preservando ID e proveniência, removendo padrões detectáveis de dados pessoais e gravando trechos lexicais por RPC transacional auditada, sem DML direto nas tabelas.
- `record_feedback`: registra feedback explícito ou lacuna observada, com identidade derivada do OAuth e scope `feedback:write`. Só grava quando `FEEDBACK_CAPTURE_ENABLED=true`; não deve receber transcripts, raciocínio privado, credenciais, dados pessoais ou o conteúdo integral de chamados.

**Análise de tickets:**

- `movidesk_get_ticket_timeline`: organiza ações cronologicamente, preservando `sourceIndex`, autor, origem, tipo, status, anexos, `firstClientManifestation`, `lastTeamResponse` e `terminalStatus`. Aceita exatamente um entre `ticket_id` e `protocol`.
- `movidesk_summarize_ticket`: retorna relato, ações concluídas, pendências abertas, evidências, hipóteses explícitas, confiança e histórico incompleto. Aceita `ticket_id` ou `protocol`.
- `movidesk_classify_ticket_issue`: classifica sinais e contexto causal sem inventar causa raiz; preserva `officialCategory`. Aceita `ticket_id` ou `protocol`.
- `movidesk_find_similar_tickets`: encontra tickets por `ticket_id` ou `keyword`, usando assunto, descrição, ações técnicas e sinais estruturados; retorna `similarityScore`, `confidence`, `matchedSignals` e `signalDetails`, excluindo a referência.
- `movidesk_detect_recurrent_issues`: agrupa problemas em uma janela temporal e retorna sinais, evidências por campo, tendência mensal, direção, status, urgência, categoria, serviço, equipe, clientes distintos, concentração, exemplos e metadados da amostra. Não afirma causa raiz.

Ao usar buscas amplas, informe um período ou filtro; o detector de recorrências usa o ano corrente por padrão. `ticket_id` e `protocol` são alternativas e não devem ser enviados juntos. `top` e `skip` controlam paginação; em análises agrupadas, `total` representa grupos, não tickets brutos. Ausência de correspondência retorna lista vazia; falhas de validação, autenticação e indisponibilidade são distintas. Scopes são pré-configurados por e-mail no painel master; se um scope for ativado depois da última autorização, a pessoa precisa autorizar novamente. Regras semânticas ficam em `mcp/movidesk/config/movidesk_semantic_models.yaml` e em seu snapshot JSON validado. O histórico de validação e regressões por ferramenta está no [dossier MCP](mcp/movidesk/DOSSIER.md).

## Variáveis para uma nova publicação no Sites

Configure as variáveis no runtime do projeto Sites correto. Produção e Homologação não compartilham variáveis, segredos, D1, usuários ou tokens OAuth. Marque valores sensíveis como segredo; não grave valores no Git, em `hosting.json`, no bundle do navegador ou em logs. A tabela canônica das origens é `scripts/sites-environments.mjs`; se um domínio mudar, atualize-a e valide os painéis publicados nos dois ambientes.

| Nome | Tipo no Sites | Quando configurar | Uso |
|---|---|---|---|
| `MOVIDESK_TOKEN` | Segredo | Necessário para consultar o Movidesk. | Token de API do ambiente Movidesk correspondente ao Site. |
| `OAUTH_MASTER_EMAILS` | Variável de ambiente | No bootstrap de um D1 novo, para criar o primeiro acesso master. | Um ou mais e-mails separados por vírgula. O runtime os insere como masters ao inicializar o schema. Depois do bootstrap, gerencie usuários pelo painel; remover o endereço da variável não desativa uma conta existente. Restrinja o acesso administrativo a esse valor. |
| `SUPABASE_URL` | Variável de ambiente | Para as ferramentas de conhecimento e feedback que usam Supabase. | URL do projeto Supabase correspondente ao ambiente. |
| `SUPABASE_SECRET_KEY` | Segredo | Junto com `SUPABASE_URL` para as ferramentas de conhecimento e feedback. | Chave server-side do mesmo projeto. Pode ignorar RLS; restrinja seus privilégios ao mínimo e nunca a exponha. |
| `OAUTH_GPT_ACTION_CLIENT_SECRET` | Segredo | Se a GPT Action for usada. | Use o mesmo valor no segredo do Sites e no campo Client Secret da configuração OAuth da GPT Action. Não é usado pelo cliente MCP. |

Configurações opcionais e específicas:

- `OAUTH_MCP_REDIRECT_URIS` e `OAUTH_GPT_ACTION_REDIRECT_URIS`: listas de URIs exatos separadas por vírgula, para restringir callbacks. Se não houver essa necessidade, deixe-as ausentes. Para GPT Action, use o callback gerado pelo editor do ChatGPT; não invente nem reutilize o callback MCP.
- `FEEDBACK_CAPTURE_ENABLED`: deixe ausente ou `false` por padrão; use `true` apenas depois da aprovação e preparação do fluxo de feedback naquele ambiente.
- `MCP_V2_SPIKE_ENABLED`: habilita somente o endpoint experimental `/mcp-v2-spike` para testes explícitos de compatibilidade; deixe ausente ou `false` no uso normal.

O binding D1 `DB` não é variável de ambiente. Confirme que está configurado conforme o manifesto do ambiente. Um Site novo precisa de seu próprio D1; contas, scopes e tokens não são migrados junto com os segredos. Depois de alterar variáveis, salve e implante uma versão para aplicar a nova revisão de ambiente.

## Publicação do MCP pelo Sites

O código-fonte do monorepositório e o repositório gerenciado pelo Sites são separados. Não basta integrar o código ao GitHub: a publicação exige sincronizar o SHA correto, gerar pacote, salvar versão e concluir o deployment. O fluxo completo e seus limites estão em [`docs/components/sites.md`](docs/components/sites.md) e em [`AGENTS.md`](AGENTS.md#ambientes-do-site-mcp-movidesk).

Para Homologação, confirme o manifesto e use os comandos de destino fixo:

```bash
npm run sites:sync:homolog -- "<checkout_path>" --dry-run
npm run sites:sync:homolog -- "<checkout_path>"
npm run sites:workflow:homolog -- --helper "<caminho-absoluto-site-workflow.mjs>" --project-id "<id-homolog>"
```

Revise a simulação e o diff antes de sincronizar. A sincronização de Homologação ajusta a origem de Produção para a origem de Homologação somente nos arquivos da aplicação; preserve `.git`, `.openai/hosting.json`, arquivos locais, documentação, testes e histórico do checkout. O helper oficial executa os checks/build informados, faz commit/push para a origem separada do Site e empacota. Depois, salve e implante exatamente o pacote e SHA verificados; preserve o checkout e pacote até concluir a validação. O comando genérico `sites:sync` mantém Produção como destino padrão por compatibilidade e é exclusivo do Revisor.

Somente o Revisor pode escolher o alvo `production`, mesclar PRs ou publicar Produção. Depois de uma revisão satisfatória e do pedido explícito de merge, ele confirma o SHA integrado, sincroniza esse estado, salva a versão e implanta no projeto indicado pelo manifesto de Produção. Nunca publique uma branch local ou um SHA diferente do integrado aprovado.

Após cada publicação, confirme versão salva, SHA-fonte, status terminal do deployment, URL, audiência e os smokes relevantes (raiz, OAuth e `/mcp/`). Uma resposta HTTP 200 ou o fato de uma variável aparecer no inventário não prova que uma ferramenta autenticada funciona; relate limites e evidências separadamente.

## Desenvolvimento local e verificações

Requisito: Node.js `>=22.13.0`. Execute os comandos a partir de `mcp/movidesk/`:

```bash
npm ci
npm run dev
npm run build
npm run typecheck
npm run validate:semantic-catalog
node_modules/.bin/tsx.cmd --test tests/semantic-catalog.test.ts tests/mcp-tools.characterization.test.ts tests/movidesk-analysis.test.ts tests/movidesk-timeline.test.ts tests/movidesk-insights.test.ts tests/feedback-tools.test.ts tests/tool-security-schemes.test.ts tests/rendered-html.test.mjs tests/oauth-clients.test.ts tests/knowledge-tools.test.ts tests/supabase-knowledge.test.ts tests/work-process-tools.test.ts tests/supabase-work-processes.test.ts tests/project-smoke.test.ts
```

O catálogo transversal de cenários, pré-requisitos e resultados não verificados fica em [`docs/plans/iris-project-smoke-scenarios-v1.md`](docs/plans/iris-project-smoke-scenarios-v1.md). Para mudanças nas ferramentas MCP, siga também a verificação mínima indicada em [`mcp/movidesk/AGENTS.md`](mcp/movidesk/AGENTS.md). Mudanças no catálogo semântico devem atualizar YAML e snapshot JSON, manter `schema_version` e `ruleset_version` e incluir casos positivos e negativos pertinentes. Não afirme validação de produção com base apenas em testes locais.

## Estado e histórico

Este README descreve uso e operação, não o estado corrente de cada ambiente. Consulte o [dossier raiz](DOSSIER.md), o [dossier MCP](mcp/movidesk/DOSSIER.md), o [dossier Supabase](infra/supabase/DOSSIER.md) e o [histórico Sites](docs/components/sites.md) para datas, SHAs, versões, deployments, evidências e pendências atualizados.

