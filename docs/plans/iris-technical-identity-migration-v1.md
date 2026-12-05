# Plano de migração da identidade técnica para Íris

- **Estado:** Lotes técnicos 1–2 concluídos localmente; fontes históricas normalizadas sob autorização; Lote 3 implementado localmente em código e regressões, com execução bloqueada por dependências ausentes; reauditoria estática do Lote 4 Supabase registrada em 2026-12-05, sem migration criada/aplicada; validação em cliente e distribuição pendentes
- **Data:** 2026-12-05
- **Escopo:** migração coordenada de identificadores de produto, pacote, skills e schema, preservando dados e endereço MCP.

## Objetivo

Consolidar a identidade técnica ativa em `iris`, sem o prefixo `suite-` e sem manter um segundo plugin com a identidade anterior. O plugin, a pasta principal e as skills usam nomes Íris. O schema e os dados Supabase e as interfaces MCP são migrados em etapas compatíveis, com verificação e rollback antes de retirar identificadores obsoletos.

O usuário informou que o marketplace atual contém somente Íris. Essa informação orienta o destino do plano; o estado remoto não foi consultado nem confirmado. No baseline local anterior ao Lote 1, catálogo e manifesto ainda identificavam `iris`; o lote local abaixo já alterou esses identificadores.

Este documento detalha a migração técnica dentro das subetapas 5.4–5.9 da **Fase 10** de [`iris-evolution.md`](./iris-evolution.md). Ele não cria uma nova sequência global nem substitui as 12 fases do plano mestre: a Fase 11 continua sendo a homologação/preparação de release e a Fase 12 continua sendo a revisão integral e autoavaliação. A Fase 12 deverá ser reexecutada para este escopo técnico, pois a revisão local registrada em 2026-12-02 antecede estas decisões.

## Decisões já confirmadas pelo usuário

- O único produto e plugin ativo deve ser Íris.
- O identificador canônico será `iris`, sem `suite-`.
- A pasta do pacote será `plugins/iris/`.
- A skill orquestradora será `iris`; skills de análise usarão `iris-anl-*`; skills de modelagem usarão `iris-mod-*`.
- As regras de criação e manutenção de skills devem exigir o padrão `iris-*`.
- O endereço de conexão MCP não muda. Preservar literalmente os hosts de Produção e Homologação e suas rotas atuais, incluindo `https://beta-mcp.thngrns.chatgpt.site/mcp/`.
- A gravação de tickets na base e o registro de feedback continuam automáticos, sem elicitação por operação.
- Não criar conector, servidor MCP, integração ou API nova para ClickUp. Conectores existentes, incluindo ClickUp e Figma, continuam disponíveis.

## Limites de proveniência e de infraestrutura

- Atualizar a narrativa dos documentos ativos para a identidade Íris. A nomenclatura anterior foi normalizada nas cópias históricas autorizadas; as versões originais continuam recuperáveis pelo histórico Git.
- Preservar snapshots, exports de conversa e registros históricos por padrão. Por pedido explícito do usuário em 2026-12-05, referências de marca e identificadores internos foram normalizados nos arquivos atuais de `docs/migration/source-documents/` e em um arquivo `origem-*`; as versões anteriores são recuperáveis no commit `73a32cddec3a1b1f6d6a3395959982696ec58756`. Essa exceção não renomeia identificadores reais de repositório, endpoint ou infraestrutura.
- Migrations antigas e seus rollbacks não serão editados. A alteração do schema será feita por migration nova, forward-only, com rollback complementar e ensaiado.
- O URL MCP é uma coordenada de conexão explicitamente preservada. O repositório remoto `gmtth/beta-all`, o project ref remoto do Supabase, credenciais, Sites, D1 e domínios não serão renomeados por consequência. Se o usuário decidir mudar algum desses recursos externos, isso requer plano próprio.
- Nenhuma migration remota, sync de marketplace ou publicação decorre da aprovação deste documento. Cada ação externa terá seu gate e autoridade próprios.

## Inventário estático local

A auditoria estática da worktree `iris-visual-identity-20261202` percorreu 368 arquivos de texto rastreados e encontrou as famílias abaixo. As contagens são por arquivo com pelo menos uma ocorrência e se sobrepõem; não representam objetos remotos nem estado publicado.

| Família | Evidência local | Consumidores e impacto |
|---|---|---|
| IDs e invocações de skills | 21 diretórios ativos em `plugins/iris/skills/`; referências a `iris`, `iris-anl-*`, `iris-mod-*`, `$iris` e `@iris` em 51 arquivos | Loader, invocação direta, orquestrador, handoffs, allowlists, prompts, fixtures e documentação. IDs incorretos podem impedir ativação ou encaminhar para skill inexistente. |
| Plugin e caminhos (baseline antes do Lote 1) | Identidade `iris`, caminho canônico atual `plugins/iris/` e catálogo local em `.agents/plugins/marketplace.json`; as referências inventariadas foram reconciliadas ao caminho atual. | Marketplace, instalação/sync, manifesto, scripts, testes, links e documentação. A identidade do plugin é exatamente `iris`; não usar `suite-iris`. |
| Schema Supabase | Referências qualificadas `beta.objeto` em 46 arquivos; 13 migrations locais com 30 declarações de tabelas/funções | Tabelas de conhecimento e feedback, RPCs, chaves/relacionamentos, RLS, grants, Data API/PostgREST, rotinas e ferramentas administrativas. O inventário local não confirma quais migrations estão aplicadas remotamente. |
| Perfil PostgREST e resposta do Worker | `Accept-Profile`/`Content-Profile` com `beta`; validador de resposta espera `schema.name === "beta"` | Listagem, leitura, ingestão, feedback, busca e painel de banco deixam de funcionar se cliente e schema divergirem. |
| API MCP | Ferramenta atual `iris_record_feedback`; o host MCP preservado contém `beta-mcp` | Clientes chamam ferramentas por nome. O host/rota permanecem iguais; a ferramenta usa o identificador atual sem alias público anterior. |
| Dados semânticos e OAuth | `feedback_event_profanity.target` ainda aceita o valor persistido `beta`; o símbolo de versão de termos foi renomeado para `IRIS_TERMS_VERSION` | Dados já gravados e aceites de termos não podem ser reinterpretados ou invalidados acidentalmente. Renomear símbolos não deve, por si só, forçar reaceite. |
| Governança e verificações | `plugins/iris/AGENTS.md`, validadores Python, casos de roteamento, testes de inventário/identidade e documentação de marketplace | Sem atualizar o padrão e seus testes, novas skills podem continuar sendo criadas com identificadores obsoletos ou verificações podem rejeitar `iris-*`. |
| Provas históricas | Dossiers, planos, snapshots, migrations e referências em arquivos de origem | Atualizar narrativa ativa sem falsificar o nome usado em uma versão histórica ou alterar proveniência original. |

Esta é cobertura estática do conteúdo versionado local. Instalações de usuários, estado do marketplace, PRs, Sites e catálogo/linhas do Supabase remoto não foram consultados; qualquer afirmação sobre eles é não verificada aqui.

## Baseline inicial e allowlist (2026-12-04)

**Resultado local:** concluído. A auditoria percorreu 368 arquivos de texto rastreados na worktree `iris-visual-identity-20261202`; os padrões da tabela acima foram contados por arquivo e as ocorrências de código, metadados, instruções, fixtures e documentação foram classificadas. O baseline técnico local usado para abrir esta worktree é o commit `8821cbc5049bd126c5f457e6eb133f67c7d7116a` (referência local `origin/main` no momento da criação); isto não afirma estado remoto atual nem integração.

**Decisões e exceções iniciais para a varredura de referências antigas:**

| Ocorrência | Tratamento planejado | Razão / condição para remover |
|---|---|---|
| `beta-mcp.thngrns.chatgpt.site` e host de Homologação `beta-mcp-homolog.thngrns.chatgpt.site` | Preservar literalmente em configurações, instruções e testes | Coordenadas de conexão explicitamente preservadas pelo usuário. |
| `beta` em nomes de migrations/rollbacks já existentes e referências técnicas dentro de snapshots | Preservar nomes de migrations e identificadores técnicos ainda vigentes; normalizar somente marca/IDs internos nas cópias históricas por autorização explícita | Proveniência recuperável no histórico Git. Nova migration é aditiva; migrations aplicadas e seus rollbacks ficam imutáveis. |
| IDs e termos de identidade anteriores em documentação | Orientação vigente usa `iris-*`; as cópias históricas autorizadas foram normalizadas | A redação anterior pode ser recuperada pelo histórico Git. |
| Nome da ferramenta de feedback | Atualizado localmente para `iris_record_feedback`, sem alias público, conforme a opção recomendada depois de o usuário pedir para continuar | O nome legado não é exposto nem despachado no `tools/list`; cliente com chamada em cache pode precisar atualizar/reconectar. Confirmar compatibilidade no cliente antes da distribuição. |
| `IRIS_TERMS_VERSION` e valor de aceite armazenado em D1 | Renomear o símbolo no código sem alterar o valor já aceito | Preservar `2026-10-22-v2` para não provocar reaceite por mudança de nome; reaceite somente se os termos mudarem materialmente. |
| Schema `beta`, perfis PostgREST e valor `feedback_event_profanity.target = 'beta'` | Migrar em fase Supabase, com dados, constraints, RPCs, grants e rollback compatíveis | Não substituir por busca global; validar estado remoto somente com procedimento e autorização próprios. |
| Repo remoto `gmtth/beta-all`, project ref remoto Supabase, credenciais e identificadores Sites/D1 | Preservar neste plano | Não são paths/labels locais; mudança exigiria plano explícito e tratamento externo separado. |

**Não verificado no baseline:** conteúdo publicado do marketplace, instalações nos clientes, Sites e estado do Supabase remoto. O usuário informou que o marketplace atual contém somente Íris; isso é contexto fornecido pelo usuário, não consulta remota. O catálogo local com `iris` e o caminho `plugins/iris/` foi reconciliado no Lote técnico 1.

**Gate da Fase 0:** aprovado para trabalho local após revisão do usuário em 2026-12-04. O inventário de exceções está registrado; operações externas continuam bloqueadas pelos gates próprios das fases correspondentes.

## Lotes técnicos subordinados à Fase 10

Os lotes abaixo são etapas locais de implementação, não fases adicionais ao plano mestre. Cada lote termina com diff revisado, autotestes proporcionais, estado atualizado no dossier correspondente e decisão explícita de avançar ou corrigir. Não combinar a migration Supabase com uma troca ampla de IDs no mesmo passo. Alterações remotas ou distribuição permanecem sujeitas aos gates das Fases 11–12 e às autoridades de revisão/publicação do repositório.

### Lote técnico 0 — Baseline, mapa e política de exceções

**Objetivo:** transformar o inventário em uma lista exata de ocorrências ativas, aliases temporários, referências históricas preservadas e contratos externos.

**Arquivos previstos:** este plano; `docs/plans/iris-identity-reference-inventory-v1.md`; dossiers raiz, plugin, MCP e Supabase; catálogo `.agents/plugins/marketplace.json` somente na implementação.

**Trabalho:**

- Capturar baseline local do marketplace, manifesto, 21 IDs de skills, URL MCP, ferramentas, OAuth scopes, contratos PostgREST, migrations e testes.
- Criar allowlist com justificativa para ocorrências que devem continuar contendo `iris`: URL MCP obrigatório, proveniência/snapshots, nomes de migrations aplicadas e aliases compatíveis enquanto necessários.
- Distinguir strings de apresentação, IDs de pacote/skill, nomes de tools, nomes de schema, valores de dados e nomes locais de projeto.
- Obter evidência autorizada do estado remoto antes de qualquer operação externa; quando não houver consulta/estado autorizado, registrar `not_verified` e não inferir Produção a partir da referência local ou do relato sobre o marketplace.

**Validação prevista:** scanner de referências sobre arquivos rastreados e não rastreados; revisão manual de consumidores dinâmicos, caminhos calculados, CI/scripts e configurações; inventário fechado com exceções enumeradas. Gate: nenhuma alteração funcional até o mapa ser revisado.

### Lote técnico 1 — Pacote único `iris` e diretório canônico

**Objetivo:** alinhar a estrutura local ao catálogo que o usuário informou já ser somente Íris.

**Arquivos previstos:** `.agents/plugins/marketplace.json`; `plugins/iris/.codex-plugin/plugin.json` e conteúdo do pacote movido para `plugins/iris/`; `plugins/iris/.mcp.json` movido sem alterar seu URL; README, AGENTS, dossiers, scripts, testes e links que usam `plugins/iris/` ou `iris`.

**Trabalho:**

- Manter o plugin em `plugins/iris/` sem criar uma segunda entrada com a identidade anterior.
- Definir o campo de identidade do manifesto e do catálogo como `iris`, sem `suite-`; validar contra o formato de plugin aceito pelo cliente antes de empacotar.
- Atualizar o catálogo local para uma única entrada Íris e paths canônicos novos.
- Preservar o endereço MCP byte a byte e manter scopes, ferramentas, OAuth e conectores inalterados nesta fase.
- Transportar mudanças visuais/textuais já existentes na worktree `codex/iris-visual-identity` de forma rastreável, sem descartá-las nem alegar que foram mescladas/publicadas.
- Planejar atualização ou reinstalação para usuários cujo cliente ainda mantenha uma cópia antiga identificada por `iris`; o comportamento do importador precisa ser testado antes da distribuição.

**Validação prevista:** JSON/schema de manifesto e marketplace; nomes únicos; exatamente uma entrada `iris`; todos os paths/assets resolvidos; empacotamento oficial; teste de atualização/reinstalação no cliente suportado; URL MCP idêntico antes/depois. Gate: pacote instalável e MCP visível no cliente-alvo.

**Execução local (2026-12-04):** diretório movido para `plugins/iris/`; `name` do manifesto e marketplace alterados para `iris`; o marketplace local aponta para `./plugins/iris` e contém uma única entrada; versão do plugin incrementada de `1.0.39` para `1.0.40`. Atualizadas as referências operacionais ao caminho em 22 arquivos rastreados, sem reescrever `docs/migration/source-documents/` nem `SOURCE_IMPORTS.tsv`. Os 195 caminhos versionados do pacote estão presentes após a movimentação. O `.mcp.json` manteve SHA-256 `225F7A7BEA30F17B0CF7E0EFE66C03E8A20EC367CA5F9AF49B10912E07792F50` antes/depois. Corrigido `validate_iris_identity_cases.py`, que ainda montava o caminho antigo; após a correção, a suíte passou 35/35, os validadores de skills e roteamento passaram (21 skills, 26 cenários) e o catálogo comportamental permaneceu em `10 not_run` / `not_assessed`. Os dois JSONs passaram no parse local. Uma verificação de 113 arquivos Markdown/376 links relativos não encontrou quebras novas; os dois alvos ausentes em `CENCIHUB_KNOWLEDGE_MASTER__2026-08-10__v001.md` já não existiam no baseline e o conteúdo do snapshot permanece idêntico após normalização de CRLF.

A documentação oficial atual descreve `source.path` do marketplace como caminho relativo à raiz do marketplace e mantém `.codex-plugin/plugin.json` como formato de compatibilidade suportado ([formato de marketplace e empacotamento](https://developers.openai.com/plugins/build/plugins)). Não foi gerado pacote oficial nem testada importação/atualização em cliente; esses resultados ficam `not_run` para os gates das Fases 11–12. O lote fecha a validação estrutural local e não declara o pacote instalável em cliente.

### Lote técnico 2 — IDs `iris-*` e padrão para novas skills

**Objetivo:** tornar Íris a única identidade técnica de skills ativas e impedir a reintrodução de identificadores obsoletos.

**Padrão vigente:** `iris`; `iris-anl-<função>`; `iris-mod-<função>`.

**Arquivos previstos:** os 21 pares `SKILL.md`/`agents/openai.yaml`; diretórios e scripts/assets das skills; `plugins/iris/AGENTS.md`; orquestrador e control planes; arquivos de roteamento/handoffs/referências; fixtures em `plugins/iris/tests/`; validadores em `plugins/iris/scripts/`; testes Python e metadados.

**Trabalho:**

- Renomear as 21 pastas e `name` de frontmatter na mesma mudança coordenada.
- Atualizar invocação direta, handoffs, allowlists, `default_prompt`, caminhos relativos, links Markdown, fixtures e validadores.
- Alterar as regras de criação para reservar `iris` à orquestradora e exigir `iris-anl-*`/`iris-mod-*` nas demais skills.
- Tratar caminhos e identificadores técnicos ainda vigentes por allowlist, mantendo separadas as instruções atuais e os dados de infraestrutura.
- Incrementar versão de cada skill afetada e o patch do plugin exatamente conforme a política de versionamento aplicável ao novo pacote; não zerar histórico de versão sem decisão documentada.

**Validação prevista:** 21 pastas ↔ 21 `name` ↔ 21 metadados; resolução integral de links; zero identificador obsoleto ativo; testes de invocação direta, prompts próximos, handoffs e transições ANL↔MOD; validadores de skills/roteamento; avaliação humana dos 10 casos de identidade. Gate: todos os IDs resolvem e o roteador mantém os mesmos resultados funcionais.

**Execução local (2026-12-04):** renomeadas as 21 pastas ativas e respectivos `name` de frontmatter; atualizados invocação, roteamento, handoffs, prompts, caminhos, fixtures, testes, validadores e instruções do padrão de criação. Os dois validadores Python também adotaram nomes `validate_iris_*`; os casos de roteamento passaram a `iris-routing-cases.json`. Cada `metadata.version` avançou exatamente um nível e o plugin foi atualizado de `1.0.40` para `1.0.41`. Suíte Python: 35/35; validadores: 21 skills/21 links/zero erros, 26 cenários/zero erros e catálogo de identidade com 10 casos `not_run`/gate `not_assessed`. Não restaram referências aos IDs antigos nas instruções e consumidores ativos fora da lista de fontes preservadas e referências históricas explicitamente identificadas. URL MCP e schema/enum Supabase permaneceram intactos. Empacotamento e importação no cliente não executados.

### Lote técnico 3 — Compatibilidade do contrato MCP e OAuth

**Objetivo:** migrar nomes internos sem interromper o mesmo endpoint ou gravações automáticas.

**Arquivos previstos:** `mcp/movidesk/worker/feedback-tools.ts`, registro/dispatch de ferramentas, testes wire MCP, `mcp-instructions-panel.tsx`, `user-admin-panel.tsx`, `oauth/clients.ts`, `oauth/_lib.ts`, rotas e documentação MCP; arquivo `.mcp.json` do plugin novo sem mudança no URL.

**Trabalho:**

- Renomear a ferramenta para `iris_record_feedback` e não expor alias antigo, alinhado à decisão de manter somente o nome Íris; o cliente MCP deve descobrir o nome atual pelo `tools/list`.
- Atualizar instruções e labels visíveis; não mudar scopes OAuth (`feedback:write`, `knowledge:read`, `knowledge:write`, `movidesk:read`) nem o resource/host.
- Renomear o símbolo `IRIS_TERMS_VERSION` em código e interface sem mudar o valor de aceite já vigente, a menos que os termos materiais sejam alterados e exista decisão explícita de reaceite.
- Manter gravação de ticket e feedback sem elicitação adicional, conforme decisão anterior do usuário.

**Progresso local (2026-12-05):** o símbolo de versão dos termos foi renomeado para `IRIS_TERMS_VERSION` em código/interface; a ferramenta está identificada como `iris_record_feedback`, sem alias público. O valor persistido `2026-10-22-v2` foi preservado. Foram adicionadas regressões para o valor de aceite e o nome/scope no `tools/list`. Execução das suítes segue bloqueada pela ausência de `tsx` e `js-yaml`; nenhuma dependência foi instalada. Endpoint, scopes, autorização e gravação automática seguem sem mudanças.

**Validação prevista:** `tools/list` wire-format; teste antigo e novo chamando a mesma função e autorização; sem gravação duplicada; aceite OAuth prévio continua válido; scopes e resource permanecem iguais; regressões MCP e build. Gate: caminho de ferramenta preservado para clientes atualizados e compatibilidade demonstrada para qualquer alias mantido.

### Lote técnico 4 — Migração do schema Supabase atual para `iris`

**Objetivo:** trocar o namespace sem perda de registros, segurança, função ou possibilidade de rollback.

**Arquivos previstos:** nova migration em `infra/supabase/migrations/` e rollback correspondente; Worker `supabase-knowledge.ts`/`supabase-feedback.ts`; `app/integration-status.ts`; contratos e testes do navegador de dados; `infra/supabase/config.toml`, README, AGENTS e dossier.

**Trabalho:**

- Não editar as 13 migrations locais existentes nem assumir que todas estão aplicadas no projeto remoto.
- Antes da execução remota, comparar catálogo e estado de migrations; capturar contagens/IDs, dependências, policies/RLS, grants, índices, chaves, RPCs, rotinas `pg_cron`, schema exposto na Data API e configuração de ambiente.
- Escolher após prova em ambiente isolado entre renomeação transacional do schema e migração shadow/cópia. Documentar dependências de funções com SQL dinâmico e PostgREST, que podem não acompanhar uma troca nominal automaticamente.
- Recriar/validar tabelas, RPCs, grants e segurança sob `iris`; atualizar `Accept-Profile`/`Content-Profile` e validadores do Worker.
- Migrar o valor `feedback_event_profanity.target = 'beta'` para `'iris'` preservando eventos e agregados; conferir constraints, relatórios, rotinas e rollback.
- Preservar janela de rollback; não remover o namespace/alias antigo até validar a nova versão e confirmar que o rollback funciona.
- Manter credenciais e project ref remoto intocados. Renomear o rótulo local `project_id = "beta-knowledge"` somente depois de comprovar que a mudança não cria/vincula outro projeto.

**Validação prevista:** aplicar migration em Supabase local/isolado; comparar row counts e chaves antes/depois; testes de busca, listagem, importação, feedback, dashboard e navegador administrativo; autorização negativa, RLS/grants, jobs agendados, smoke MCP com dados sintéticos e ensaio de rollback. Execução remota exige autorização própria, backup/restore comprovados e revisão pelo responsável competente. Gate: nenhuma perda/duplicação e operação segura dos caminhos de leitura/escrita.

#### Reauditoria estática local do Lote 4 — 2026-12-05

Esta contagem foi refeita na worktree atual, após a normalização documental e a renomeação da identidade local. A busca cobriu fontes SQL/TypeScript/JavaScript, configuração e Markdown presentes no checkout, excluindo dependências, arquivos lock, binários e arquivos de `legacy/`. Resultado: **35 arquivos e 340 ocorrências qualificadas como `beta.objeto`**; o conjunto inclui **13 migrations históricas, 12 rollbacks e o teste SQL de busca**, além do Worker, painel, contratos e documentação. As quantidades contam referências textuais, não objetos confirmados no banco remoto.

| Contrato local observado | Evidência e consumidor | Efeito da migração |
|---|---|---|
| Objetos PostgreSQL | 10 tabelas: `source_system`, `source_record`, `record_chunk`, `knowledge_ingest_audit`, `feedback_cluster`, `feedback_event`, `feedback_event_profanity`, `feedback_monthly_aggregate`, `feedback_monthly_profanity` e `feedback_review_audit`; 15 RPCs/funções distribuídas entre conhecimento, painel administrativo, importação, busca e feedback. | Preservar linhas, IDs, chaves, índices, constraints, RLS/grants, assinaturas e permissões; recriar ou validar corpos que qualificam `beta.*`. |
| Perfil PostgREST | O Worker e a verificação de integração têm oito headers `Accept-Profile`/`Content-Profile: beta`; o parser do navegador exige `schema.name === "beta"`. Os testes verificam os mesmos contratos. | Mudar perfil, parser, configuração de schemas expostos e testes como um corte coordenado; atualizar apenas um lado interromperia leituras/escritas. |
| Feedback persistido | Dois `CHECK` constraints aceitam `target = 'beta'` em eventos e agregados; o validador do Worker também aceita esse valor. | Migrar valores existentes e constraints/validação no mesmo plano, preservando eventos e agregados; não editar retroativamente a migration que os criou. |
| Retenção agendada | A migration histórica nomeia `beta-feedback-retention-hourly` e `beta-cron-history-cleanup-daily`; o SQL do job horário chama `beta.aggregate_and_expire_feedback_events()`. | Migration nova deve identificar/remover os jobs antigos com segurança, criar os nomes e chamadas novos e preservar o agendamento; o rollback deve restaurar estado sem criar duplicatas. |
| Configuração local | `infra/supabase/config.toml` usa `project_id = "beta-knowledge"`; isto é um rótulo local, distinto do project ref remoto. | Não renomear até provar que a CLI continua vinculada ao mesmo projeto; nunca inferir o destino de deploy pelo novo nome. |

**RPCs identificadas no SQL local:** `upsert_movidesk_knowledge_record`, `get_knowledge_admin_overview`, `get_admin_database_schema`, `get_admin_database_page`, `search_knowledge`, `record_feedback_event`, `list_feedback_groups`, `list_feedback_group_events`, `get_feedback_summary`, `list_feedback_profanity`, `review_feedback_item`, `correct_feedback_event`, `delete_feedback_event`, `delete_feedback_analyst_history` e `aggregate_and_expire_feedback_events`. As três primeiras famílias de busca/admin/importação possuem revisões em migrations posteriores; a migration nova deve instalar a definição final de cada função uma vez, preservando assinatura, owner, grants, SECURITY DEFINER e `search_path` conforme o estado efetivamente encontrado.

**Limites e decisão:** esta reauditoria é estática e não consultou schema remoto, histórico de migrations remoto, dados, grants, schemas expostos nem `cron.job`. Ela não confirma que todas as 13 migrations estejam aplicadas ou que o ambiente remoto corresponda aos dossiers. Migrations/rollbacks antigos permanecem imutáveis. A próxima etapa é conferir os consumidores e dependências no SQL fonte e preparar um ensaio isolado de `ALTER SCHEMA` versus cópia shadow; a escolha depende do comportamento real de corpos PL/pgSQL/PostgREST e do resultado do ensaio. Docker/PostgreSQL isolado não foi usado nesta etapa; nenhuma migration local ou remota foi criada/aplicada e nenhum dado foi alterado.

### Lote técnico 5 — Reconciliação de instruções, documentação e histórico ativo

**Objetivo:** fazer o projeto e as regras de manutenção ensinarem o padrão correto, sem destruir proveniência.

**Arquivos previstos:** `AGENTS.md`, `README.md`, `DOSSIER.md`; `plugins/iris/AGENTS.md`/`DOSSIER.md`; dossiers `mcp/movidesk` e `infra/supabase`; `docs/components/plugin-and-skills.md`, `docs/components/plugin-marketplace.md`, arquitetura ativa e `docs/plans/iris-identity-reference-inventory-v1.md`/planos de compatibilidade.

**Trabalho:**

- Substituir nos textos ativos a orientação de criar identificadores obsoletos pelo padrão `iris-*` e atualizar caminhos/links para `plugins/iris/`.
- Marcar recomendações antigas de “manter IDs beta” como supersedidas pela decisão do usuário, indicando data e evidência, sem apagar o registro da decisão anterior.
- Descrever a relação temporal da identidade anterior onde essencial para interpretar snapshots, releases ou dados legados.
- Normalizar as referências de marca/IDs internos em fontes históricas quando explicitamente autorizado pelo usuário; registrar escopo e commit de recuperação em `docs/migration/document-reconciliation.md`. Não alterar migrations aplicadas ou identificadores técnicos de infraestrutura ainda vigentes por substituição textual.

**Validação prevista:** verificação de links internos; busca de referências atuais fora da allowlist; revisão de terminologia, estado e autoridade; teste documental que impede regressão da convenção em novos exemplos/arquivos ativos.

### Lote técnico 6 — Compatibilidade integrada, distribuição e encerramento

**Objetivo:** comprovar o pacote único Íris da instalação ao uso e retirar compatibilidade antiga somente com evidência.

**Arquivos previstos:** testes/CI do plugin e MCP; matriz de inventário com estado atualizado; dossiers e procedimento de release. Nenhuma mudança de domínio ou conector.

**Validação prevista:**

- Validadores estruturais das 21 skills, roteamento e identidade; suíte Python integral.
- Suíte TypeScript/Node MCP, semantic catalog, build e testes do manifesto/empacotamento oficial.
- Instalação/sync do marketplace, atualização do pacote existente e invocação de todas as skills no cliente suportado.
- OAuth no host já configurado, scopes por ferramenta, busca/leitura, gravação autorizada de ticket e gravação automática de feedback.
- Supabase com dados de referência, permissões, RLS, tarefas programadas, contagens e rollback.
- Inspeção de ausência de referências técnicas ativas não permitidas; allowlist auditável para host MCP, proveniência, migrations antigas e aliases temporários.
- Relatório independente do Revisor antes de merge ou Produção; o executor não declara merge/deployment sem evidência correspondente.

**Critério de conclusão:** marketplace/manifesto identificam apenas `iris`; caminho e IDs ativos são `plugins/iris/` e `iris-*`; o cliente conserva o endpoint MCP exato; ferramentas automáticas funcionam; todo dado Supabase foi reconciliado; testes passam; rollback está comprovado; referências históricas continuam fiéis. Compatibilidade antiga só é removida depois de evidência de que nenhum cliente ainda a consome.

## Riscos e controles

| Risco | Nível | Controle/gate |
|---|---|---|
| Marketplace/clientes tratam `iris` como pacote novo e não como update do pacote antes identificado por `iris` | Alto | Testar comportamento real de importação, coexistência e reinstalação antes do sync; comunicar plano de atualização e não alegar compatibilidade por suposição. |
| Renomeação de IDs deixa links, handoffs ou fixtures apontando a skills inexistentes | Alto | Mapa um-para-um das 21 skills, scanner de símbolos/caminhos, validação estrutural e cenários de roteamento/direct invocation. |
| Worker usa schema errado ou PostgREST não expõe o namespace novo | Crítico | Migration isolada, atualização coordenada de perfis e validação end-to-end sem segredo no cliente. |
| Perda/duplicação de conhecimento ou eventos durante schema/enum migration | Crítico | Backup restaurável, contagens/IDs e agregados antes/depois, transação/backfill testados, rollback ensaiado. |
| Dados de feedback deixam de satisfazer CHECKs/relatórios após a migração do valor persistido atual para `iris` | Alto | Atualizar constraints, eventos e rollups consistentemente; testar escrita, leitura, correção e expiração. |
| Reaceite OAuth involuntário por renomear constante/termo | Alto | Separar nome de símbolo de versão material dos termos; manter versão persistida até decisão jurídica de mudança. |
| Cliente antigo invoca ferramenta MCP antiga no mesmo host | Alto | Alias com dispatch para função única e testes do contrato wire; remoção somente após adoção comprovada. |
| Nome antigo reaparece em skills futuras ou conteúdo ativo | Médio | Atualizar AGENTS, templates/validadores e CI para exigir `iris-*`, com exceções históricas explícitas. |
| Domínio MCP alterado por substituição textual em `beta-mcp` | Crítico | Regra de preservação literal do host e comparação automatizada antes/depois. |

## Arquivos e comandos de validação a preparar

Os comandos definitivos serão registrados após localizar os scripts e comandos canônicos no estado-base da implementação. A lista-alvo inclui:

- `python -m unittest discover -s plugins/iris/tests -v` e validadores de skills/roteamento/identidade;
- suíte MCP `node --import tsx --test tests/*.test.ts`, testes de renderização, `npm run validate:semantic-catalog` e build Vinext a partir de `mcp/movidesk/`;
- validação oficial do manifesto e pacote contra o formato suportado pelo marketplace/cliente;
- Supabase local/isolado: migration up, asserts de schema/rows/RLS/grants, operações sintéticas e rollback;
- busca rastreável por identificadores ativos (`iris`, `plugins/iris`, `iris-anl-*`, `iris-mod-*`, `iris_record_feedback`) e pelos contratos de infraestrutura preservados, com relatório de ocorrências autorizadas;
- busca de preservação do endpoint MCP exato em `plugins/iris/.mcp.json`, interfaces, scripts e testes.

Build MCP/instalação, OAuth real e Supabase remoto são gates separados; ausência de dependência, ambiente ou autorização será registrada como `not_run`, nunca tratada como aprovação.

## Estado e próximo passo

O baseline estático local e os Lotes técnicos 1–2 foram concluídos: o pacote usa `plugins/iris/` e as 21 skills usam `iris`, `iris-anl-*` e `iris-mod-*`. Em 2026-12-05, por autorização explícita, marcas e referências internas nas cópias históricas citadas em `docs/migration/document-reconciliation.md` também foram normalizadas; versões anteriores continuam recuperáveis pelo Git. O manifesto local está em `1.0.43`; `iris-mod-sites` agora instrui usar `IRIS_SITES_CONTEXTO.md` sem fallback ao nome anterior. No Lote 3, `IRIS_TERMS_VERSION` preserva o valor de aceite `2026-10-22-v2` e `iris_record_feedback` é o único nome MCP público no código local, sem alias. O nome e as regressões estruturais foram atualizados; o teste MCP executável segue `not_run` por dependências ausentes, e o comando canônico foi ajustado para incluí-lo. O Lote 4 Supabase exige prova em ambiente isolado, backup/restore e revisão antes de qualquer execução remota. Compatibilidade no cliente, sincronização, merge e publicação continuam gates separados; a Fase 12 do plano mestre será repetida após validação integrada.
