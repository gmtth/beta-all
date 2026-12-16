# Plano de implantação das capacidades do Íris MCP

**Data:** 2026-12-15
**Estado:** execução iniciada por solicitação explícita do usuário em 2026-12-15. Ondas 1.1–1.3 passaram CI na PR #174. A Onda 1.4 foi adiada por falta de estrutura para detectar contradições com confiabilidade. As Ondas 2.1–2.3 passaram CI (#49608198332, #49613075382 e #49617545473). Fase 3/Onda 3.1 passou CI #49622204077 (8/8), Analyze e CodeQL na mesma PR. Onda 3.2 implementada no commit `fa2f366`; suíte Node 341/342 (um teste opcional pulado), typecheck/build/ESLint focado passaram; CI #49629922538 e rodada posterior #49630581512 passaram 8/8, Analyze e CodeQL também passaram. Revisão independente do SHA `25ab39e` não encontrou achados bloqueadores. Homologação v9 publicada em `appgdep_6b21a094eb68819180543b4e648308a0`, fonte Sites `dedd9da7d5cc54e33bed971930bfb655585c356b`, audiência pública preservada. Smokes públicos: discovery moderno 200, `tools/list` 25 ferramentas incluindo lista/download de anexos, chamada sem token retorna desafio OAuth. O endpoint oficial `/public/v1/storage/download?token=...&id=...` limita a API a 10 requisições/min e retorna 404 ambíguo entre arquivo/hash e credencial; o runtime limita payload a 10 MiB, preserva bytes e valida MIME apenas sintaticamente. **Atualização 2026-12-15:** a leitura read-only do ledger Supabase no project ref `ywqoanfqcbcdecmkguze` confirmou sete migrations da PR #174 sem versão remota. O health check profundo e os envelopes de erro das leituras de conhecimento/processos estão corrigidos localmente na branch `codex/iris-mcp-restoration-20261216`; typecheck, 373 testes (1 opcional ignorado), build/render 25/25, catálogo passaram. O lint focado não encontrou violações novas; reporta 10 usos `any` preexistentes nos arquivos antigos de conhecimento. Nenhuma migration foi aplicada. Falta smoke autenticado nos clientes Codex Windows e ChatGPT Web; a ação de SQL Editor é gate manual conforme `infra/supabase/AGENTS.md`. Nenhuma publicação ou deploy desta branch.

## Execução autorizada em 2026-12-15 — diagnóstico e restauração de leitura

**Fase 2/Onda 2.3 — ajuste do health check:** `iris_health_check` oferece `depth=basic|deep`; deep é o padrão. Além dos probes existentes de conectividade, deep verifica assinaturas/permissão das RPCs essenciais de conhecimento e processos usando entradas que suas validações rejeitam antes de consultar registros. Cada operação expõe somente nome, estado, diagnóstico estável e latência; nenhuma resposta de dado é retornada. Falha de RPC torna o módulo `degraded`/`unavailable`, mesmo com PostgREST acessível; `basic` marca módulos como dependência verificada, sem afirmar saúde funcional. Feedback não recebe gravação de teste. O campo de ambiente agora usa exclusivamente `IRIS_DEPLOYMENT_ENV` (`homologation`, `production`, `development`); `NODE_ENV=production` não distingue deployments e, sem marcador reconhecido, o resultado é `unknown`.

**Fase 5/Onda 5.1 — erro estruturado de conhecimento e processos:** as falhas de RPC preservam diagnóstico seguro (RPC ausente, autorização, rate limit, timeout, rede, resposta inválida), status quando conhecido, trace ID, retryabilidade e `partial=false`/`sideEffectsOccurred=false` para leituras. Responses de erro continuam `isError=true`; resultado vazio continua reservado a consultas concluídas sem correspondências. A origem mantém corpo upstream cancelado/descartado, sem mensagem bruta ou PII. Cobertura nova: RPC ausente no deep health check e nos contratos de `knowledge_list_sources` e `work_process_search`.

**Evidência e limites:** o conector denominado HML reportou `environment=production`, versão `1.1.0`, e conectividade saudável. Isso não prova qual projeto Sites/endpoint foi usado; `NODE_ENV=production` descreve modo de build. Health check e probes MCP sintéticos observados retornaram falhas nas RPCs. A CLI Supabase em modo somente leitura, com project ref explícito `ywqoanfqcbcdecmkguze`, mostrou as sete migrations `20261215100000`–`20261215160000` apenas no lado local. Esse ref corresponde à única base Beta de Produção. A revisão local integral das sete migrations e rollbacks concluiu que são aditivas; o rollback da importação restaura o contrato anterior, mas preserva a coluna aditiva `outcome` e o histórico. Não foi executado DDL, importação, consulta de conteúdo, `db push`, `migration repair` ou teste com fixture remoto. A disponibilidade real de cada RPC só será confirmada após aplicar as migrations pelo gate manual do SQL Editor e verificar o ledger somente leitura.

**Validação local:** `npm run typecheck`; suíte `tests/*.test.ts` 373 aprovados, 1 teste opcional ignorado, 0 falhas; `npm test` com build e renderização 25/25; `npm run validate:semantic-catalog`; ESLint direcionado dos arquivos alterados sem violações novas. O lint mais amplo que inclui arquivos antigos aponta somente 10 usos `any` já existentes em `knowledge-tools.ts`/testes, fora das mudanças desta onda. Não executado CI nem UAT remoto desta branch; não commitada, sem PR ou publicação.

**Próximos gates:** obter CI/revisão da branch; em seguida, orientar a aplicação de uma migration por vez no SQL Editor conforme `infra/supabase/AGENTS.md`, verificar o ledger sem escrita e executar health check deep e smokes MCP autenticados. UAT de arquivos e experiência dos clientes permanece no gate Codex Windows/ChatGPT Web. SLA permanece descritivo até validar regras/configuração real e fuso com os analistas; a decisão anterior proíbe inferir fórmula ou cumprimento. A Onda 1.4 continua adiada.
**Compatibilidade prioritária:** Codex no Windows e ChatGPT Web.
**Fonte de estado MCP:** [`mcp/movidesk/DOSSIER.md`](../../mcp/movidesk/DOSSIER.md). Este plano complementa, não substitui, [`iris-mcp-capability-evolution.md`](iris-mcp-capability-evolution.md), que trata de capacidades do protocolo MCP.

## Objetivo e ordem

Entregar primeiro ferramentas novas que preencham lacunas funcionais, começando por Processos de trabalho, cujo armazenamento e fluxo de propostas já existem. Depois entregar conhecimento, diagnóstico, anexos e relatórios. Só então corrigir e padronizar as ferramentas já publicadas. Não substituir arquitetura ou componentes que funcionam sem evidência de necessidade.

As ondas são aditivas e independentes sempre que possível. O plano não autoriza merge, publicação, escrita em produção nem migrations. Antes de cada onda, confirmar a baseline, os contratos efetivamente publicados e o estado da `main`.

## Decisões registradas

1. Começar pelas ferramentas mais simples e reutilizar stores/RPCs existentes.
2. Não adotar embeddings agora. Melhorar e medir a busca lexical; só reabrir busca híbrida após evidência de insuficiência e avaliação de custo/qualidade.
3. Métricas de SLA ficam na fase de relatórios e dependem da identificação e validação das regras reais; não presumir calendário, meta ou fórmula.
4. Todos os analistas Íris ativos nos papéis `support` ou `master` podem consultar e aprovar qualquer proposta, sem restrição por autoria. A API de revisão deriva autoria da sessão ChatGPT e o backend mantém controle de concorrência/auditoria; a submissão MCP continua exigindo `knowledge:write`, e a leitura MCP exige `knowledge:read`. Isso não remove o isolamento por cliente da consulta de processos aprovados.
5. Anexos devem permitir listar e recuperar qualquer arquivo acessível no Movidesk, sem lista arbitrária de extensões permitidas. Continuam necessários limites técnicos, autorização, validação do conteúdo e compatibilidade do transporte/cliente.
6. Não criar integração MCP ClickUp nesta iniciativa: a conexão existente é complementar e não foi identificada necessidade de duplicá-la.
7. Homologar principalmente Codex no Windows e ChatGPT Web. Tasks e extensões opcionais não podem ser requisito para o caminho básico.

## Baseline técnico considerado

- Worker TypeScript com handlers MCP moderno e legado, OAuth por escopos e tools atuais.
- Existem `work_process_search` e `work_process_submit_proposal`; há revisões, relações, escopo/classificação, store de propostas, aprovação humana, idempotência e conflito por revisão no backend. Consulta MCP completa e acompanhamento de proposta ainda não estão expostos.
- A busca de conhecimento atual é lexical e retorna trechos; não foi identificada geração/consulta de embeddings.
- A importação de ticket tem identidade de origem/hash e sanitização, mas não diferencia na resposta registro criado, atualizado ou inalterado.
- Movidesk tem consulta, timeline, busca e análise de recorrência. A lista de abertos não representa toda a carteira independentemente da idade; não há métricas SLA/atendimento nem consulta MCP de anexos.
- Há testes de contrato, OAuth, ferramentas, Tasks e integrações isoladas. Testes reais ponta a ponta em Codex Windows e ChatGPT Web são gate desta iniciativa.
- O caso de ticket inexistente foi caracterizado como erro genérico/retry indevido e será tratado na fase de correção das ferramentas existentes.

## Fases e ondas

### Fase 1 — Novas ferramentas de Processos de trabalho (P0)

#### Onda 1.1 — Busca identificável

**Entrega:** evoluir `work_process_search` para buscar título, resumo e conteúdo e retornar ID, título, resumo, revisão vigente, classificação/escopo visível ao usuário e evidências relevantes. Adotar cursor de continuação, ordenação determinística e sinalização de completude. A paginação não representa snapshot: se processos forem aprovados/retirados durante o percurso, reiniciar a busca.

**Política de metadados (decisão do usuário, 2026-12-15):** títulos e resumos são sempre genéricos e visíveis à equipe; detalhes de clientes ficam nos itens, que continuam sujeitos ao escopo por cliente. A submissão e a revisão humana devem orientar e verificar essa regra. A busca não expõe conteúdo de item fora do escopo selecionado.

**Componentes:** ferramenta MCP, store/RPC Supabase e índices se necessários.
**Aceite:** processo identificável sem abrir cada resultado; ordenação/cursor consistentes; escopo por cliente preservado; regras conflitantes apresentadas como possíveis, acompanhadas de evidências, nunca como decisão automática.
**Testes:** busca por cada campo, vazio, múltiplas páginas, cursor inválido/obsoleto, revisão, relações, cliente autorizado e negado, classificação compartilhada e concorrência.
**Risco/rollback:** índice ou RPC pode alterar ordenação/custo; manter contrato aditivo e reverter ferramenta/RPC sem excluir dados.
**Complexidade:** média/alta.

#### Onda 1.2 — Leitura integral e listagem

**Entrega:** adicionadas localmente `work_process_get(processId, client?, limit?, cursor?)` e `work_process_list(status?, limit?, cursor?)`. `get` retorna metadados globais, itens atuais aprovados sob o escopo exato do cliente (ou apenas itens gerais sem cliente), revisão e classificação, além das relações ativas de entrada/saída. Itens paginam por UUID estável; `list` retorna metadados genéricos e pagina por título/UUID. As respostas declaram `hasMore`, `nextCursor` e `complete`; cursores são vinculados aos parâmetros. Processos aposentados continuam consultáveis por UUID e no filtro, mas revisões antigas e itens aposentados não são retornados.

**Aceite:** conteúdo vigente é recuperável por páginas até `complete=true`; relações tipadas incluem direção e processos relacionados; metadados genéricos são visíveis à equipe; itens client-scoped permanecem isolados; scope mínimo `knowledge:read`.
**Testes:** testes MCP/store locais passaram (88/88 incluindo regressões); pgTAP novo cobre UUID existente/inexistente, metadados, itens gerais/client-scoped, revisão vigente, ambos os sentidos das relações, aposentadoria, lookahead e ACL. CI run #398 passou a suíte SQL no Supabase efêmero; 115 testes pgTAP passaram no conjunto (10 nesta suíte), assim como integração MCP/Supabase. Smoke real nos clientes e revisão independente permanecem pendentes.
**Risco/rollback:** respostas grandes; impor limite/paginação e permitir desregistrar as novas tools.
**Complexidade:** média/alta.

#### Onda 1.3 — Consultar e aprovar propostas

**Entrega:** `work_process_get_proposal(proposal_id)` e `work_process_list_proposals(status, limit, cursor)`. Expor pendente/aprovada/recusada, alterações, revisão-base, resultado e motivo de recusa quando disponível. Todos os analistas autorizados podem consultar qualquer proposta, independentemente do autor. Ajustar a autorização do fluxo humano de revisão existente para que esses analistas também possam aprovar/recusar; não criar uma ferramenta MCP de aprovação nesta onda.

**Aceite:** decisão e motivo rastreáveis; idempotência e controle otimista de revisão preservados; aprovação/recusa exige ação humana no fluxo de revisão por conta ativa `support`/`master`, sem restrição por autoria. A consulta MCP não aprova nada.
**Testes:** cada estado, motivo ausente, proposta inexistente, paginação, dois revisores concorrentes, retry/idempotência, revisão obsoleta e autorização de analistas não master.
**Dependência:** reutilizar fluxo humano de aprovação e RPC existente; ampliar só a superfície MCP.
**Risco/rollback:** mudança de visibilidade das propostas; conservar auditoria e escopos de autorização e remover as novas tools se necessário.
**Complexidade:** média.

#### Onda 1.4 — Sinalização consultiva de conflitos/duplicatas

**Estado (2026-12-15): adiada após análise da implementação atual.** Regras, condições e exceções são conteúdo textual livre, com `item_kind`, escopo de cliente e revisão, mas sem predicados estruturados ou modelo de negação/precedência. A busca atual é lexical. Ela consegue localizar termos compartilhados, mas isso não prova contradição; tratar sobreposição lexical como conflito criaria alertas potencialmente enganosos. O contrato de idempotência já cobre repetição da mesma tentativa, mas não propostas independentes com conteúdo parecido.

**Entrega futura, após definir sinais confiáveis:** identificar candidatos a duplicidade/sobreposição e possíveis conflitos de regra, sempre com referências e razões; resultado é aviso para analista, sem bloquear, promover ou aprovar automaticamente. Um match textual exato normalizado e no mesmo escopo pode ser investigado separadamente como sinal de duplicidade; nunca equivale a conclusão semântica.

**Aceite futuro:** cada alerta inclui evidências e limitações; falso positivo não altera fluxo.
**Testes futuros:** conflito confirmado, sem conflito, falso positivo, escopos distintos e repetição idempotente.
**Dependência:** ondas 1.1–1.3; decisão explícita sobre a semântica de duplicidade e sinais auditáveis.
**Complexidade:** média; sem heurística confiável, permanece adiada.

### Fase 2 — Novas ferramentas de conhecimento e diagnóstico (P1)

#### Onda 2.1 — Recuperação integral de conhecimento

**Entrega:** `knowledge_get_record(record_id)` e evolução de `knowledge_search`/`knowledge_list_sources` com filtros úteis, cursor, referência rastreável, origem, data de atualização, estado de indexação e indicação de truncamento/completude.

**Implementação na PR #174 (2026-12-15):** `knowledge_get_record` usa `knowledge:read`, pagina chunks por ordinal e vincula o cursor ao registro/limite. `get_knowledge_record_v1` só retorna registros não excluídos, de fontes ativas e classificados `internal`/`shareable`; não expõe `attributes`, hash ou URL. A leitura é do texto indexado, não de anexos ou versão atual da origem.

`knowledge_search` aceita filtros exatos de fonte e tipo e intervalo inclusivo de criação na origem; devolve ID da fonte, datas de atualização/importação, ordinal do trecho e `recordId` para leitura integral. O cursor é vinculado à consulta/filtros/limite, com no máximo 100 resultados de deslocamento. A ordem é estável enquanto o índice não muda; após importação/atualização, reinicie a busca porque páginas podem mudar. `knowledge_list_sources` pagina por ID e apresenta contagens de registros/trechos, estado do índice e datas conhecidas. Seu `syncStatus=not_checked` é deliberado: listar metadados não verifica a origem em tempo real. A ACL das três RPCs limita execução a `service_role`; o conteúdo recuperado é dado não confiável.

**Validação:** TypeScript 327/327 (um teste opcional pulado), typecheck, build/render 23/23, testes `.mjs` 27/27, catálogo semântico e `git diff --check` passaram localmente. CI #49603219759 validou a primeira migration da onda; CI #49608198332 passou 9/9 jobs, incluindo migrações/lint/pgTAP das duas RPCs novas, integração MCP/Supabase, testes de navegador, Node/build/typecheck, catálogo/plugin, scripts, actionlint e CodeQL. Nenhuma migration foi aplicada remotamente. Smokes autenticados em Codex Windows e ChatGPT Web permanecem pendentes.

**Aceite:** leitura integral só de registros autorizados; busca vazia significa ausência no índice consultado, não prova de ausência na fonte; registros desatualizados e sincronização pendente são identificáveis.
**Testes:** filtros de fonte/tipo/período, cursor ligado à consulta e páginas, vazio, registro ausente, acesso negado, timestamps, grande registro e índice indisponível. Localmente cobrem os contratos MCP; os novos SQL/pgTAP precisam passar no CI. Smokes Codex Windows e ChatGPT Web ainda são necessários.
**Dependência/risco:** confirmar modelo atual de escopo dos registros antes de introduzir filtros de cliente; não criar um filtro superficial que dê falsa garantia de isolamento.
**Rollback:** preservar busca atual e manter as tools novas aditivas.
**Complexidade:** média/alta.

#### Onda 2.2 — Resultado de importação e atualização controlada

**Estado:** concluída na PR #174. A inspeção confirmou que a RPC substituía chunks a cada import e a tool retornava apenas `imported: true`. Agora a tool diferencia `created`/`updated`/`unchanged`, preserva chunks quando registro e índice conferem, repara índice parcial em import explícito e rejeita timestamp de origem mais antigo. CI #49613075382 passou 9/9 jobs; migration/lint/pgTAP e integração Supabase passaram no banco isolado. Nenhuma migration remota foi aplicada. A Fase 2/Onda 2.3 começou com inspeção de implementação.

**Entrega:** importação informa `created`, `updated` ou `unchanged`; hash idêntico evita regravar chunks. Definir estado de sincronização e procedimento controlado de reindexação, com checkpoint, auditoria e retomada.

**Aceite:** retries preservam o mesmo registro e não regravam chunks idênticos; resposta estruturada informa `created`, `updated` ou `unchanged`; revisões antigas não substituem conteúdo mais novo; falha não publica registro parcialmente indexado; auditoria preserva ator, hash e resultado. Atualização explícita repara chunks faltantes sem criar registro duplicado.
**Testes:** criação, atualização, conteúdo idêntico e IDs de chunks preservados, reparo de índice parcial/metadados, auditoria por resultado, revisão atrasada, payload inválido/ordinal duplicado, falha atômica e ACL. Testes TypeScript locais passaram; CI #49613075382 passou migration, lint SQL, 20 assertions pgTAP e integração MCP/Supabase em ambiente descartável.
**Migrations:** podem ser necessárias para estado de sincronização; schema expand/contract e revisão própria antes de aplicar.
**Complexidade:** alta.

#### Onda 2.3 — Health check sem dados de clientes

**Entrega:** `iris_health_check` retorna versão/ambiente, capacidades MCP, estado da autenticação e escopos do chamador, módulos/dependências disponíveis, degradação parcial e `traceId`, sem consultar tickets/conteúdo real nem expor segredos ou detalhes sensíveis.

**Aceite:** falhas parciais identificáveis; permissões refletem usuário atual; resposta e logs não contêm credenciais, tokens ou PII desnecessária.
**Testes:** dependências disponíveis/indisponíveis, usuário sem scope, falha parcial, sanitização e correlação.
**Complexidade:** média.

### Fase 3 — Recuperação de arquivos do Movidesk (P1/P2)

#### Onda 3.1 — Listagem de anexos

**Entrega:** `movidesk_list_ticket_attachments(ticket_id/protocol)` lista metadados por interação (hash `path`, nome e datas), com paginação e estado de completude. A API pública consultada não documenta tamanho ou MIME; ambos retornam `null` com disponibilidade explicitamente indicada. A ferramenta não baixa conteúdo. O id do anexo não confirma, por si só, que existe um endpoint de download.

**Aceite:** interações e metadados disponíveis cobertos; permissões OAuth `movidesk:read` aplicadas; vazio diferenciado de resposta inválida/incompleta; paginação vinculada ao ticket/modo/limite. Remoção do arquivo só poderá ser distinguida quando a API oferecer leitura do conteúdo.
**Testes:** ticket sem anexo, vários anexos/interações, metadados incompletos, autorização negada, cursor inválido/desatualizado e paginação; chamadas MCP sintéticas no transporte moderno e cliente local legado.
**Dependência/limite confirmado:** documentação oficial `https://support.movidesk.com/kb/pt-br/article/161485/tickets-api` descreve `actions[].attachments[]` com `fileName`, `path`, `createdBy` e `createdDate`, sem tamanho/MIME. O endpoint oficial de conteúdo e os limites foram confirmados na Onda 3.2; a listagem continua sem esses metadados.
**Complexidade:** média.

#### Onda 3.2 — Recuperação de qualquer arquivo

**Entrega:** `movidesk_get_attachment(ticket_id/protocol, attachment_id)` recupera os bytes originais pelo endpoint oficial `/public/v1/storage/download`. Confirma antes que o hash `path` está vinculado a uma interação do ticket consultado; exige `movidesk:read`; limita cada arquivo a 10 MiB e devolve resource MCP embutido com bytes base64 e metadados rastreáveis. A operação acessa diretamente o endpoint upstream pelo Worker, sem expor uma rota pública de download por hash. O conteúdo é dado não confiável. MIME upstream é validado sintaticamente e preservado; sua assinatura não é inspecionada, portanto não há garantia de consistência MIME/conteúdo.

**Compatibilidade:** testar abertura/recebimento no ChatGPT Web e Codex Windows. Quando a resposta binária não couber no cliente, definir mecanismo suportado e seguro para recuperar o original; não alegar suporte a download universal sem smoke real.
**Aceite:** conteúdo original disponível dentro do limite; hash precisa pertencer ao ticket; nenhum conteúdo é executado; arquivos acima do limite, rate limit, timeout/upstream e 404 ambíguo são distinguíveis. MIME não é prova do tipo real do arquivo.
**Testes locais (2026-12-15):** bytes binários preservados, associação ticket/hash, arquivo acima de 10 MiB, rate limit/retry-after, 404 ambíguo, transporte Streamable HTTP; suíte Node 341 aprovados, 1 opcional pulado, 0 falhas; typecheck e build passaram. Testes com arquivos reais dos formatos listados e smokes nos clientes não foram executados.
**Dependências/gates:** CI da nova alteração; revisão independente; validação de apresentação/limites no Codex Windows e ChatGPT Web. O Movidesk publica 10 requisições/min e usa token no query parameter; evitar retries automáticos. Cloudflare Worker impõe teto de memória de 128 MiB; a saída base64 aumenta o payload e os limites concretos dos clientes continuam sem medição.
**Rollback:** desativar recuperação mantendo listagem/metadados.
**Complexidade:** alta.

### Fase 4 — Novas ferramentas gerenciais Movidesk (P1)

#### Onda 4.1 — Backlog completo e métricas básicas

**Entrega a avaliar:** `movidesk_get_backlog`, `movidesk_get_ticket_metrics` e `movidesk_list_metadata`. Backlog deve listar tickets abertos sem depender da data de criação. Indicadores devem permitir período e grupos úteis (analista, equipe, cliente, categoria, serviço, urgência), com cobertura e limites explícitos.

**Aceite:** novos/resolvidos/encerrados/pendentes distinguíveis; carteira histórica aberta não é omitida; resposta declara período, fuso, filtros, população, completude e truncamento.
**Testes:** períodos 30/60/90 dias e maiores, chamado antigo aberto, transições de status, filtros, paginação, dados ausentes e grande volume.
**Dependência:** campos/filtros comprovados na API Movidesk e dicionário de status/metadados.
**Complexidade:** alta.

**Execução local — subonda 4.1a, metadados (2026-12-15):** adicionada `movidesk_list_metadata`, paginada por `top` (1–100) e `skip`, com `movidesk:read`. A leitura limitada usa o endpoint `/services` e retorna hierarquia, atividade, categorias permitidas e categoria/urgência padrão do serviço, além dos valores fixos `baseStatus` documentados. A resposta declara que a API de serviços não expõe todos os status customizados nem todas as urgências; portanto, esses campos não podem ser inferidos como catálogos completos. O proxy continua bloqueando listagem sem filtro para pesquisas normais; somente a chamada explícita do catálogo habilita a leitura não filtrada, ainda limitada por página. Fonte oficial: [API do Movidesk — Serviços](https://atendimento.movidesk.com/kb/pt-br/article/7440/api-servicos), que documenta os campos, filtros/paginação e limite de 10 requisições por minuto. Testes locais focados de ferramenta/catálogo: 56/56; suíte TypeScript integral: 344 aprovados, 1 teste opcional pulado, 0 falhas; renderização: 24/24; build, typecheck e `git diff --check` passaram. A primeira execução de CI encontrou inventário de ordem do catálogo desatualizado no teste do wrapper OAuth; a expectativa foi corrigida. CI #49648895161 passou integralmente no commit `77779e5` (build, typecheck, 344 testes Node, integração MCP/Supabase descartável, migrations/pgTAP, regressão de navegador, catálogo, scripts e análises). A revisão independente apontou uma lacuna P2 (descrições ausentes no `outputSchema`), que foi corrigida e aprovada sem novos achados. Na execução seguinte, o job de integração Supabase falhou antes dos testes porque o runner não pôde ocupar a porta `54324`; execução no container das migrações e testes de aplicação não começou. CI #49650197582 passou integralmente no commit `55ecbbd`, incluindo Node/build/typecheck, integração MCP/Supabase descartável, migrations/pgTAP, regressão de navegador, catálogo, scripts e análises. Smoke autenticado no Codex Windows/ChatGPT Web ainda pendente. A subonda segue parcial; backlog completo e métricas continuam sem implementação.

**Execução local — subonda 4.1b, backlog (2026-12-15):** adicionada `movidesk_get_backlog` com scope `movidesk:read`, consultando os endpoints atuais `/tickets` e históricos `/tickets/past` sem limitar data de criação e excluindo estados terminais (`Resolved`, `Closed`, `Canceled`). A resposta preserva páginas por fonte (`current`/`historical`) com offsets e truncamento próprios; `complete` só é true quando ambas terminam. Falha ou resposta malformada em uma fonte não retorna sucesso parcial. Não há ordenação global nem snapshot atômico; consumidores que consolidarem páginas precisam deduplicar por ID. `movidesk_list_open_tickets` e seu contrato por data não foram alterados. O inventário de 27 ferramentas corresponde ao commit de implementação `dc88a56`. Testes focados passaram 89/89; suíte TypeScript integral: 374 aprovados, 1 teste opcional ignorado, 0 falhas; build/render 24/24; typecheck, validador semântico e `git diff --check` passaram. ESLint direcionado encontrou somente erros preexistentes em trechos não introduzidos neste ajuste. CI workflow #424 (`49653519161`) passou integralmente; revisão independente e smokes autenticados Codex Windows/ChatGPT Web seguem pendentes. Nenhum ticket real ou Site foi consultado. Referências oficiais: [Movidesk Ticket API](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api) e [Movidesk Ticket API Past](https://atendimento.movidesk.com/kb/pt-br/article/446011/movidesk-ticket-api-past).

**Execução local — subonda 4.1c, métricas (2026-12-15):** adicionada `movidesk_get_ticket_metrics`. A API documenta datas `createdDate`, `resolvedIn` e `closedIn`, estados base, responsável/equipe, categoria, serviço, urgência e clientes, mas não agregações; usa filtros OData e páginas `$top/$skip`, com limite de 10 requisições/minuto. A ferramenta recebe uma métrica por chamada: `created`, `resolved`, `closed` ou snapshot `pending`. Eventos usam dias UTC inclusivos via limite superior exclusivo e consultam `/tickets` mais `/tickets/past`; `resolvedIn` é a última indicação disponível, não cada transição histórica. Agrupamentos são valores atuais. As saídas agregam apenas as páginas lidas, deduplicam IDs e indicam offsets, completude e teto `skip=10000`; eventos podem se sobrepor e não devem ser somados como população única. Cada chamada consome duas requisições upstream. Um ticket ligado a múltiplos clientes entra em cada grupo; PII de contato não é retornada. Referências oficiais: [API de tickets do Movidesk](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api) e [API de tickets históricos](https://atendimento.movidesk.com/kb/pt-br/article/446011/movidesk-ticket-api-past). Suíte TypeScript passou 380/381 (1 teste opcional ignorado); build/render 24/24; typecheck, validador semântico, `git diff --check` e ESLint dos arquivos novos passaram. CI, revisão e smokes Codex Windows/ChatGPT Web ainda pendentes. Nenhum ticket real ou Site foi consultado.

#### Onda 4.2 — Atendimento e SLA

**Entrega a avaliar:** `movidesk_get_attendance_metrics` e `movidesk_get_sla_metrics` com tempos e cumprimento/descumprimento.

**Condição de início:** a investigação documental confirmou campos de prazo e resultado por ticket (`slaResponseTime`, `slaSolutionTime`, `slaResponseDate`, `slaRealResponseDate`, `slaSolutionDate`, `stoppedTimeWorkingTime` e `lifetimeWorkingTime`). A documentação também confirma que contrato, regra, calendário/feriados, horas úteis/corridas e pausas variam por configuração. Ainda falta verificar a configuração efetiva deste ambiente e a completude dos campos em tickets atuais e arquivados; não recalcular prazo nem classificar descumprimento sem essa verificação. Métricas descritivas diretamente reportadas pelo Movidesk podem avançar sem reinterpretar regras, desde que valores ausentes e cobertura sejam explícitos.
**Aceite:** fórmula, fonte, fuso, população e exclusões documentados e aprovados por analistas.
**Testes:** fronteiras de horário útil/fuso, pausas e status, urgência/categoria, tickets históricos e configuração ausente.
**Decisão/validação pendente:** origem autorizada para consultar a configuração efetiva do ambiente e validação dos analistas sobre população, pausas e classificação de cumprimento. Referências: [parâmetros de SLA na API](https://atendimento.movidesk.com/kb/pt-br/article/486412/parametros-de-sla-na-api-de-tickets) e [regras dentro do contrato SLA](https://atendimento.movidesk.com/kb/pt-br/article/150270/regra-dentro-do-contrato-de-sla).
**Complexidade:** muito alta.

#### Onda 4.3 — Escala e análise de recorrência

**Entrega:** explicitar candidatos analisados, enriquecidos, falhos, população elegível, amostra, período e evidências por grupo em `movidesk_detect_recurrent_issues`; permitir paginação/partições para grandes volumes. A paginação separa candidatos de grupos de saída; cada página de candidatos constitui uma análise isolada e não pode ser tratada como frequência/tendência consolidada.

**Tasks:** opcionais. Só considerar aceitas após testes reais nos clientes; sempre manter fallback síncrono funcional em Codex Windows e ChatGPT Web.
**Testes:** população/amostra, truncamento, falha parcial, paginação, alto volume, cancelamento, expiração, retomada e cliente sem Tasks.
**Complexidade:** alta.

**Execução local — primeira entrega da Onda 4.3 (2026-12-15):** `movidesk_detect_recurrent_issues` agora seleciona `/tickets` ou `/tickets/past` com `candidate_source`, pagina candidatos separadamente (`candidate_top` até 8, `candidate_skip`) e passa a origem correta também ao enriquecimento por ID. A limitação de até oito detalhes por chamada reduz o pico desta consulta a uma busca de candidatos mais oito leituras, diante do rate limit oficial de 10 req/min; chamadas concorrentes ainda dependem do rate limiting global do Movidesk. A resposta registra fonte, período, offset, tamanho, truncamento, próximo offset, teto de paginação, candidatos enriquecidos, elegíveis por evidência textual, exclusões e que páginas devem ser consolidadas antes de inferir tendências globais. Suíte TypeScript integral 382 aprovados, 1 teste opcional ignorado, 0 falhas; build/render 24/24; typecheck, validador semântico e `git diff --check` passaram. ESLint focado sinalizou sete `any` preexistentes nos arquivos abrangidos; ESLint de `movidesk-recurrence.ts` passou. CI da nova alteração, revisão independente e smokes autenticados ainda pendentes. Não houve chamada remota, publicação ou merge.

### Fase 5 — Correção das ferramentas existentes (P0/P2)

#### Onda 5.1 — Corrigir erros e o 404 de ticket

**Entrega:** envelope estruturado comum: código, mensagem, origem, HTTP status quando aplicável, retryabilidade, intervalo sugerido, trace ID, detalhes sanitizados, processamento parcial e efeitos colaterais. Mapear ao menos `INVALID_ARGUMENT`, `NOT_FOUND`, `UNAUTHENTICATED`, `PERMISSION_DENIED`, `RATE_LIMITED`, `UPSTREAM_UNAVAILABLE`, `REVISION_CONFLICT`, `TIMEOUT` e `INTERNAL_ERROR`.

O ticket inexistente deve retornar `NOT_FOUND` sem retry. Falha de API, timeout e rate limit permanecem erros; nenhum deles pode virar lista vazia. Separar erro MCP da ferramenta de erro do protocolo JSON-RPC. Preservar `isError: true` e mensagem compatível com clientes que não consomem structured content.

**Aceite:** todos os caminhos são distinguíveis e sanitizados; uma consulta bem-sucedida sem correspondências é a única que representa ausência normal.
**Testes:** matriz de códigos, 404 real do proxy, atual/histórico, erro de autorização, indisponibilidade, timeout, rate limit, parcial, corpo malformado, trace e regressão de todas as tools.
**Complexidade:** alta.

**Execução local — subonda 5.1a (2026-12-15):** `movidesk_get_ticket` agora preserva o código seguro `ticket_not_found` do proxy como `NOT_FOUND`, com envelope estruturado (`origin`, `status`, `retryable`, `retryAfterSeconds`, `traceId`, `details`, `partial` e `sideEffectsOccurred`) e mensagem textual compatível. A rota também converte 401 upstream em `movidesk_unauthenticated`; assim, erro de credencial do Movidesk não é tratado como token OAuth inválido do ChatGPT, enquanto OAuth inválido da Íris continua gerando seu desafio. A rota normaliza `Retry-After` numérico ou HTTP-date para no máximo 3600 segundos; `movidesk_get_ticket` expõe 429 como `RATE_LIMITED` com intervalo seguro e registra a categoria na telemetria. O escopo desta entrega cobre `movidesk_get_ticket`; a normalização dos outros handlers segue pendente. Runtime integrado 33/33 confirma 404 sem retry, 401 upstream sem desafio OAuth, 429 com intervalo de 120 segundos, sem vazamento, e desafio mantido para token OAuth inválido. Suíte TypeScript completa (`tests/*.test.ts`) 356 aprovados, 1 teste opcional ignorado, 0 falhas; build/render 24/24; typecheck, catálogo semântico e `git diff --check` passaram. CI #49663378501 passou integralmente no commit `3a5bff4`. Nenhuma consulta real, publicação ou merge.

**Execução local — subonda 5.1b (2026-12-15):** `movidesk_get_ticket_timeline`, `movidesk_summarize_ticket` e `movidesk_classify_ticket_issue` agora compartilham o envelope tipado de erro estruturado da consulta direta. Falhas 404 retornam `NOT_FOUND` sem retry e são distinguidas de sucesso com histórico vazio; falhas 503 retornam `UPSTREAM_UNAVAILABLE` retryable. Todos preservam os erros de autorização MCP, sanitizam respostas do provedor e mantêm mensagens/diagnósticos legados necessários aos clientes existentes. Argumentos mutuamente exclusivos inválidos são classificados como `INVALID_ARGUMENT`. A rota HTTP também sanitiza corpo upstream em 429 e preserva somente `Retry-After` validado. Testes integrados verificam as três ferramentas em 404 e 503, e os testes de caracterização e smoke passaram 103/103. Runtime integrado 34/34; suíte TypeScript completa (`tests/*.test.ts`) 357 aprovados, 1 teste opcional ignorado, 0 falhas; build/render 25/25; typecheck, catálogo semântico, lint focado e `git diff --check` passaram. A CI cobre o commit 5.1a e passou; CI e revisão desta subonda pendentes. Nenhuma consulta real, publicação ou merge.

**Execução local — subonda 5.1c (2026-12-15):** `movidesk_search_tickets`, `movidesk_list_open_tickets`, `movidesk_search_people` e `movidesk_list_services` agora padronizam respostas malformadas e falhas HTTP através do envelope estruturado; falhas 5xx indicam `UPSTREAM_UNAVAILABLE`, sem serem confundidas com coleções vazias. A ausência de critério seletivo em buscas de pessoas/serviços retorna `INVALID_ARGUMENT` antes de acessar o Movidesk. Filtros, paginação e formato de sucesso permanecem inalterados. Runtime integrado 34/34, smoke/caracterização 79/79, suíte TypeScript 357 aprovados/1 teste opcional ignorado/0 falhas, typecheck, validador semântico e `git diff --check` passaram. Build/render já passou 25/25 na 5.1b. CI #49666248919 passou integralmente no commit `ec6001f`. Nenhuma consulta real, publicação ou merge.

**Execução local — subonda 5.1d (2026-12-15):** `movidesk_get_backlog` e `movidesk_get_ticket_metrics` agora publicam o envelope de erro tipado para respostas malformadas, falhas de API e rate limit; datas inválidas viram `INVALID_ARGUMENT`. Os dois endpoints são aguardados até conclusão antes de reportar uma falha, preservando o comportamento fail-closed sem deixar leituras paralelas pendentes contaminarem a chamada seguinte. Os testes verificam erro da fonte histórica, 429 com `Retry-After` e ausência de vazamento. Runtime integrado 35/35; suíte TypeScript completa (`tests/*.test.ts`) 358 aprovados, 1 opcional ignorado, 0 falhas; caracterização de backlog/métricas e esquema MCP 66/66; build/render 25/25; typecheck, validador semântico, lint focado e `git diff --check` passaram. CI desta subonda pendente. Nenhuma consulta real, publicação ou merge.

**Execução local — subonda 5.1e (2026-12-15):** `movidesk_list_ticket_attachments`, `movidesk_get_attachment` e `movidesk_list_metadata` agora incluem o schema `error` e convertem falhas de execução para o envelope comum tipado. Arquivo só é baixado após confirmar que o hash pertence ao ticket; hash não associado retorna `NOT_FOUND` sem download. Rate limit conserva o `Retry-After` validado; limite local de tamanho é `INVALID_ARGUMENT`, e falha 404 do upstream permanece `NOT_FOUND`. Erros de cursor passam como `INVALID_ARGUMENT`; payload de fornecedor malformado não se confunde com catálogo vazio. Testes direcionados 58/58; suíte TypeScript completa 359 testes, 358 aprovados, 1 opcional ignorado, 0 falhas; build/render 25/25, typecheck, validador semântico, lint focado do normalizador e `git diff --check` passaram. ESLint de `mcp-tools.ts` e do teste de caracterização ainda acusa somente usos `any` preexistentes, em linhas fora deste diff. CI desta subonda pendente; sem consulta real, publicação ou merge.

**Execução local — subonda 5.1f (2026-12-15):** `movidesk_search_ticket_content`, `movidesk_find_similar_tickets` e `movidesk_detect_recurrent_issues` agora usam o schema comum de erro estruturado. Resposta malformada é `INTERNAL_ERROR`, falha upstream mantém status e origem, rate limit conserva `Retry-After`, e referências/escopo inválidos são `INVALID_ARGUMENT`. Erros não retornam resultados como se a busca estivesse vazia; recorrência parcial causada por falha de enriquecimento permanece sucesso explicitamente parcial via `meta`. Os caminhos de sucesso preservam `isError: false`, necessário ao formato de Tasks MCP. Testes focados 60/60; runtime de Tasks e smoke de parcialidade passaram; suíte TypeScript completa 361 testes, 360 aprovados, 1 opcional ignorado, 0 falhas; build/render 25/25, typecheck, validador semântico, lint focado do normalizador e `git diff --check` passaram. Uma falha inicial da regressão revelou a perda de `isError: false` no resultado de Tasks; foi corrigida e a suíte completa repetida ficou verde. CI desta subonda pendente. Sem consulta real, publicação ou merge.

#### Onda 5.2 — Busca, identificação e paginação

Revisar `movidesk_search_tickets`, `movidesk_list_open_tickets`, `movidesk_search_ticket_content`, `movidesk_search_people`, `movidesk_list_services`, `movidesk_find_similar_tickets` e `movidesk_detect_recurrent_issues`.

**Ajustes:** distinguir candidatos paginados de matches textuais; explicar atual/histórico e combinar intervalos sem duplicatas; buscar tickets abertos sem filtro de criação quando requisitado; pesquisar pessoa por nome e serviço por trecho se API permitir; padronizar ID/protocolo; explicitar limites, truncamento e completude; tornar método de similaridade e evidências claros.

**Aceite/testes:** nome exato/parcial, ID/protocolo, atual/histórico, intervalo, ticket antigo aberto, zero resultados, paginação, cap de candidatos, overflow, falha de enriquecimento, PII mínima e isolamento.

**Execução local — subonda 5.2a (2026-12-15):** `movidesk_search_people` aceita `name` e gera filtro exato escapado para `businessName` ou `corporateName`, podendo ser combinado com filtro OData adicional; a ferramenta continua recusando chamadas sem critério seletivo. Filtros combinados acima de 1.000 caracteres são rejeitados localmente como `INVALID_ARGUMENT`. O campo/descrição deixam claro que não é busca parcial. `movidesk_list_services` mantém correspondência exata em `name`: a documentação oficial descreve apenas operadores OData de comparação (eq, ne, gt, lt, ge, le), não `contains`. Não adicionamos varredura de todo o catálogo porque teria custo/latência não limitados pelo número total de serviços, seria sujeita ao limite de 10 req/min e não garantiria snapshot completo. Testes focados 61/61; suíte TypeScript 362 testes, 361 aprovados, 1 opcional ignorado, 0 falhas; build/render 25/25; typecheck, validador semântico, lint focado e `git diff --check` passaram. CI #49673129035 passou integralmente em todos os jobs. Smokes Codex/ChatGPT Web permanecem pendentes. Fonte: [API de Pessoas do Movidesk](https://atendimento.movidesk.com/kb/pt-br/article/189/movidesk-person-api) e [guia oficial de filtros OData](https://atendimento.movidesk.com/kb/pt-br/article/304284/filter-operadores-quantitativos-expressoes-lambda-requisicoes-ap). Nenhum dado real foi consultado; sem publicação ou merge.

**Execução local — subonda 5.2b (2026-12-15):** identificado que a descrição de `movidesk_search_tickets` proibia combinar ID e protocolo, mas o handler não aplicava a regra. O handler agora retorna `INVALID_ARGUMENT` antes da consulta ao Movidesk quando ambos forem enviados. Testes focados 62/62; suíte TypeScript 363 testes, 362 aprovados, 1 opcional ignorado, 0 falhas; typecheck passou; build/render 25/25; `git diff --check` passou. CI desta subonda pendente. Sem consulta real, publicação ou merge.

**Execução local — subonda 5.2c (2026-12-15):** busca textual e similaridade agora expõem `candidateCount`, `candidateSkip`, `candidatePageSize`, `candidateTruncated` e `candidatePageIsolated`. Descrições e schemas esclarecem que `total` conta somente resultados daquela página analisada, e que `skip` pagina candidatos do Movidesk. Testes focados e contrato MCP HTTP passaram; suíte TypeScript 363 testes, 362 aprovados, 1 opcional ignorado, 0 falhas; typecheck; build/render 25/25; `git diff --check` passaram. CI #49675359501 passou integralmente. Sem consulta real, publicação ou merge.

#### Onda 5.3 — Evidências e classificações

Revisar `movidesk_get_ticket_timeline`, `movidesk_summarize_ticket` e `movidesk_classify_ticket_issue`: relacionar resumo/classificação a interações; datas/fuso consistentes; distinguir evidência, hipótese, classificação oficial e classificação analítica; sinalizar timeline incompleta e anexos apenas listados, sem fingir que seu conteúdo foi lido.

**Testes:** ordem/autoria, dados ausentes, histórico parcial, evidência sem interação, classificação oficial não alterada e regressões dos contratos existentes.

**Execução local — subonda 5.3a (2026-12-15):** análise do contrato demonstrou que timeline, resumo e classificação consultavam somente `/tickets`, mesmo para tickets arquivados. `timelineSchema` agora expõe `include_past`; IDs e protocolos são buscados no conjunto escolhido e o modo é mantido ao carregar o ticket completo. Testes direcionados 76/76; suíte TypeScript 364 testes, 363 aprovados, 1 opcional ignorado, 0 falhas; typecheck; build/render 25/25; `git diff --check` passaram. CI #49676107816 passou integralmente. Referências: [API de Tickets](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api) e [API de Tickets/Past](https://atendimento.movidesk.com/kb/pt-br/article/446011/movidesk-ticket-api-past).

**Execução local — subonda 5.3b (2026-12-15):** `movidesk_summarize_ticket` e `movidesk_classify_ticket_issue` agora devolvem `evidenceReferences`, ligando cada trecho de `evidence` à origem e, para interações, ao ID/índice e data quando disponíveis. IDs numéricos de ação são normalizados para texto; os campos de evidência existentes permanecem. Testes focados 76/76; suíte TypeScript 364 testes, 363 aprovados, 1 opcional ignorado, 0 falhas; typecheck; build/render 25/25; `git diff --check` passaram. CI #49676810399 passou integralmente.

**Execução local — subonda 5.3c (2026-12-15):** timeline retorna `returnedActionCount`, `expectedActionCount` e `complete`; `complete=null` quando não há contador de origem, e `false` quando a quantidade recebida difere. Resumo passa a marcar `incomplete=true` quando `actionCount` da API supera as ações retornadas. Testes direcionados 87/87; suíte TypeScript 366 testes, 365 aprovados, 1 opcional ignorado, 0 falhas; typecheck; build/render 25/25; `git diff --check` passaram. CI #49677422742 passou integralmente. Fonte: [API oficial de Tickets/Past](https://atendimento.movidesk.com/kb/pt-br/article/446011/movidesk-ticket-api-past) (campo `actionCount`).

#### Onda 5.4 — Conhecimento e feedback

Revisar `knowledge_list_sources`, `knowledge_search`, `knowledge_import_movidesk_ticket` e `record_feedback`: tipagem explícita, origem/data, atualização inalterada, dedupe, completude e referências. Preservar scopes, minimização de PII e moderação humana. Nenhum feedback passa automaticamente a fato ou regra.

**Execução local — subonda 5.4a (2026-12-15):** ferramentas de leitura/importação da base agora incluem o envelope de erro MCP tipado (`code`, `message`, `origin`, status quando disponível, retry, `traceId`, detalhes sanitizados, parcialidade e efeitos colaterais). Erros de backend e cursor/argumentos inválidos não se confundem com resultado vazio; timeout de gravação sinaliza que o resultado pode ter sido persistido. Testes focados 36/36; suíte TypeScript 367 testes, 366 aprovados, 1 opcional ignorado, 0 falhas; typecheck; build/render 25/25; `git diff --check` passaram. CI #49678519658 passou integralmente.

**Execução local — subonda 5.4b (2026-12-15):** `record_feedback` agora retorna erros estruturados para argumentos inválidos, ferramenta desabilitada e falhas de persistência. Timeout é retryable e marca `sideEffectsOccurred=true`; descrição orienta repetir somente com a mesma chave de idempotência. Testes focados 45/45; suíte TypeScript 368 testes, 367 aprovados, 1 opcional ignorado, 0 falhas; typecheck; build/render 25/25; `git diff --check` passaram. CI #49679213554 passou integralmente.

#### Onda 5.5 — Anotações, instruções e catálogo das 28 tools atuais

Revisar `securitySchemes`, `readOnlyHint`, `destructiveHint`, `idempotentHint` e `openWorldHint` contra a semântica MCP real. Tornar descrições autossuficientes sobre objetivo, parâmetros, limites, permissão e quando não usar. Tipar outputs hoje genéricos e manter exemplos úteis de sucesso, vazio, parcial e erro. Verificar ambas as rotas/versões de protocolo.

**Critério de aceite da fase:** catálogo e schemas são coerentes entre handlers; testes MCP verificam a descoberta e os contratos das 28 ferramentas no wire. A descoberta e o uso reais no Codex Windows e ChatGPT Web ficam como UAT explícito da Fase 6; os testes automatizados não substituem essa validação dos clientes.

**Execução local — subonda 5.5a (2026-12-15):** revisão das anotações do catálogo revelou que `idempotentHint` não era publicado e que ferramentas somente leitura do Movidesk estavam marcadas como mundo fechado. Todas as 28 ferramentas agora declaram `idempotentHint` explicitamente; operações somente leitura e writes com chave idempotente são `true`, enquanto ingestão/sincronização declara `false`. Leitores Movidesk declaram `openWorldHint=true`; leituras do catálogo interno e writes internos mantêm `false`. O teste MCP via Streamable HTTP verifica os quatro hints e a equivalência do catálogo SDK/wire. Testes focados 68/68; suíte TypeScript 368 testes, 367 aprovados, 1 opcional ignorado, 0 falhas; typecheck; build/render 25/25; testes JS 29/29 passaram. CI #49679885258 passou integralmente. Sem alterações de comportamento ou de permissões. Referência: [esquema MCP 2025-11-25](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/schema/2025-11-25/schema.ts).

**Execução local — subonda 5.5b (2026-12-15):** `movidesk_detect_recurrent_issues` deixou de anunciar grupos e `meta` como tipos genéricos. O contrato agora explicita tendência, distribuição de contagens, sinais, amostras, cobertura de candidatos e enriquecimento parcial; um teste inspeciona o schema serializado em `tools/list`. Testes direcionados 66/66; suíte TypeScript 368 testes, 367 aprovados, 1 opcional ignorado, 0 falhas; typecheck e `git diff --check` passaram. CI #49680445801 passou integralmente.

**Execução local — subonda 5.5c (2026-12-15):** timeline passou de registros genéricos a eventos explícitos (data, autor, origem, tipo, status, justificativa, texto, anexos e índice); resumo/classificação tipam ID/protocolo como identificadores textuais ou numéricos; similaridade tipa candidatos, pontuação, sinais e confiança. O teste de catálogo via Streamable HTTP confere campos-chave desses schemas. Testes direcionados 66/66; suíte TypeScript 368 testes, 367 aprovados, 1 opcional ignorado, 0 falhas; typecheck e `git diff --check` passaram. CI #49680944708 passou integralmente.

**Execução local — subonda 5.5d (2026-12-15):** saídas de `movidesk_get_ticket`, pesquisa/listagem de tickets, pessoas, serviços e busca textual passaram de `unknown` para objetos com campos conhecidos e tipos JSON explícitos. Schemas permitem propriedades adicionais para preservar seleções e expansões OData; o contrato Streamable HTTP verifica descrições e essa extensão aberta. A saída de backlog também usa o schema de ticket. Testes direcionados 66/66; suíte TypeScript 368 testes, 367 aprovados, 1 opcional ignorado, 0 falhas; typecheck; build/render 25/25; `git diff --check` passaram. CI #49681762404 passou integralmente.

**Subonda 5.5e:** auditar retornos ainda genéricos fora de `mcp-tools.ts` (knowledge/process/health e metadados) e padronizar exemplos de vazio, parcialidade e erro onde o wire efetivamente suporta.

**Execução local — subonda 5.5e (2026-12-15):** a auditoria não encontrou outros retornos `z.unknown()` nas ferramentas knowledge, processos ou health; os registros genéricos restantes eram apenas `details` dos envelopes de erro. Esses campos agora usam valores JSON recursivos, sanitizados, serializáveis e descritos no wire, em vez de valores arbitrários. O contrato MCP verifica a referência ao schema JSON. Testes focados 50/50; suíte TypeScript 368 testes, 367 aprovados, 1 opcional ignorado, 0 falhas; typecheck e `git diff --check` passaram. CI pendente.

**Fechamento técnico da Onda 5.5:** inventário final encontrou 30 declarações `outputSchema` e nenhuma ocorrência de `z.unknown()`, `z.any()` ou records de unknown no runtime das tools. Os campos abertos restantes usam schemas JSON para conteúdo variável e preservam extensões OData; UAT Codex Windows/ChatGPT Web continua obrigatório na Fase 6.

### Fase 6 — Homologação e liberação por ondas

1. Confirmar branch/main e baseline; revisar cada diff e migration propostos separadamente.
2. Rodar testes unitários, integração com D1 efêmero/Supabase isolado, contratos MCP moderno/legado, autorização, segurança e regressão.
3. Fazer UAT em Homologação com Codex Windows e ChatGPT Web: discovery, OAuth/reauth, ferramentas, erros, paginação, arquivos e respostas grandes.
4. Analistas validam resultados de processos, propostas, classificação e métricas antes da produção.
5. Liberar ondas aditivas de forma progressiva; observar taxa de erro, latência, respostas parciais, limites e completude por ferramenta.
6. Para rollback, desregistrar tool/flag e reverter código sem remover dados. Migrations devem ser expand/contract, com backup e rollback documentados; nunca aplicar a produção durante planejamento.

## Contratos preliminares das novas ferramentas

Todos os contratos devem usar schemas Zod tipados, descrições independentes e anotações verificadas com o wire MCP. `traceId`, `complete`, `truncated`, `hasMore` e cursores aparecem onde aplicável.

| Ferramenta | Entrada principal | Saída principal | Permissão e efeito |
|---|---|---|---|
| `work_process_get` | `processId` UUID | Processo, itens, revisão vigente, escopo e relações | `knowledge:read`; leitura, idempotente |
| `work_process_list` | filtros autorizados, `limit`, `cursor` | resumo dos processos, `nextCursor`, completude | `knowledge:read`; leitura |
| `work_process_search` (evoluída) | `query`, `limit`, `cursor` | hits identificados e evidências | `knowledge:read`; leitura |
| `work_process_get_proposal` | `proposalId` UUID | estado, alterações, revisão, decisão e motivo disponível | autorização de leitura de propostas; leitura |
| `work_process_list_proposals` | status, `limit`, `cursor` | propostas e decisão; todos os analistas autorizados | autorização de leitura; leitura |
| `knowledge_get_record` | `recordId` | conteúdo integral autorizado, fonte e datas | `knowledge:read`; leitura |
| `iris_health_check` | sem dado de cliente | componente/status, versão, escopos do usuário e trace | OAuth atual; leitura diagnóstica |
| `movidesk_list_ticket_attachments` | ID/protocolo e paginação | metadados vinculados às interações | `movidesk:read`; leitura |
| `movidesk_get_attachment` | `attachmentId` | bytes originais ou referência compatível, metadados e completude | `movidesk:read`; leitura |
| Métricas/backlog/metadados | período/fuso, filtros, limite/cursor | valores, fórmulas, fonte e cobertura | `movidesk:read`; leitura |

Erro preliminar comum: `error { code, message, origin, httpStatus?, retryable, retryAfterMs?, traceId, details?, partial, sideEffects }`. `details` não pode conter resposta bruta do fornecedor, credenciais, tokens ou PII desnecessária. Ausência normal é resultado tipado vazio; falha usa `isError: true`.

## Matriz resumida de cobertura das ferramentas atuais

| Tool existente | Onda de revisão |
|---|---|
| `movidesk_get_ticket` | 5.1 — ID/protocolo, NOT_FOUND, erro upstream |
| `movidesk_get_ticket_timeline` | 5.3 — evidências, datas, timeline parcial e referências de anexos |
| `movidesk_summarize_ticket` | 5.3 — referências de interação e incompletude |
| `movidesk_classify_ticket_issue` | 5.3 — cobertura analítica e rótulo oficial preservado |
| `movidesk_search_tickets` | 5.2 — atual/histórico, datas, filtros e dedupe |
| `movidesk_list_open_tickets` | 5.2 — backlog sem limite de idade, sem quebrar consulta por dia |
| `movidesk_search_ticket_content` | 5.2 — candidatos versus correspondências, cap e parcialidade |
| `movidesk_find_similar_tickets` | 5.2 — método, cobertura e evidência |
| `movidesk_detect_recurrent_issues` | 4.3 e 5.2 — amostra, escala, Tasks/fallback |
| `movidesk_search_people` | 5.2 — nome e minimização de dados pessoais |
| `movidesk_list_services` | 5.2 — busca parcial e paginação |
| `knowledge_list_sources` | 2.1/5.4 — estado e atualização da fonte |
| `knowledge_search` | 2.1/5.4 — filtros, cursor, completude e referências |
| `knowledge_import_movidesk_ticket` | 2.2/5.4 — created/updated/unchanged e idempotência |
| `work_process_search` | 1.1 — título, resumo, revisão, evidência e cursor |
| `work_process_submit_proposal` | 1.3/1.4 — aprovação humana, idempotência e concorrência |
| `record_feedback` | 5.4 — evidências permitidas, privacidade e tipagem |

## Gate de testes por onda

- Unitários de validação, mapeamento de erros, paginação, completude e sanitização.
- Integração com stores/API e fixtures; mutações somente em Supabase isolado, nunca na base de produção para teste.
- Contrato MCP de `tools/list` e `tools/call` em ambos handlers, schemas e `isError`.
- Autorização por OAuth/scope, isolamento de clientes para registros de processo e dados, e acesso universal às propostas segundo a decisão registrada.
- Negativos: argumento inválido, vazio, não encontrado, sem permissão, timeout, rate limit, indisponibilidade e resposta externa malformada.
- Concorrência/idempotência em proposta e importação; paginação e grandes volumes.
- Segurança de anexos e prompt injection em material recuperado.
- Ponta a ponta no Codex Windows e ChatGPT Web antes de declarar compatibilidade ou disponibilidade.
- Regressão da ferramenta antes de promover qualquer onda; CI e revisão exigidos pelo fluxo do projeto.

## Decisões ainda necessárias antes das ondas dependentes

1. **SLA:** identificar configuração e fórmula oficial com analistas; sem aprovação, onda 4.2 não calcula SLA.
2. **Arquivos grandes/representação no cliente:** limites do endpoint Movidesk e dos clientes Codex Windows/ChatGPT Web; escolher entrega binária, recurso ou referência segura após smoke real.
3. **Knowledge scope:** verificar o modelo atual dos registros importados antes de criar filtros de cliente; não expandir visibilidade por suposição.
4. **Aprovação universal:** decisão registrada: todos os analistas autorizados podem consultar e aprovar propostas; sem restrição por autoria. A implementação depende da onda 1.3 e deve preservar autorização por conta e auditoria.

## Registro de execução

**2026-12-15 — Fase 1/Onda 1.2, implementação local na PR #174:** adicionadas `work_process_get` e `work_process_list`, RPCs `get_work_process_v1` e `list_work_processes_v1`, schemas MCP, store tipado, scope mínimo, cursores ligados a filtros, contratos de catálogo, testes MCP/store e pgTAP. Leitura exclui revisões anteriores e itens aposentados, mas permite consultar processo aposentado e metadados globais sem itens visíveis. Relações ativas incluem direção de entrada/saída. Testes locais: 88/88. Migration aditiva e rollback estão preparados, sem execução remota; CI SQL, revisão independente e smokes em Codex Windows/ChatGPT Web pendentes.

**CI run #397, primeira rodada:** sete jobs passaram, incluindo lint/migration Supabase, typecheck/build/testes MCP e navegador; pgTAP falhou no arquivo novo porque as dez assertions estavam dentro de `DO`, o que não gera casos TAP visíveis (planejou 10, executou 0). Corrigi para assertions `SELECT` de nível superior; aguarda repetição. Nenhum banco remoto foi usado.

**CI run #398 — Onda 1.2 validada:** todos os 8 jobs passaram. Migration, lint SQL e 115 assertions pgTAP no conjunto (10 novas nesta onda) executaram no Supabase efêmero; integração MCP/Supabase e regressão de navegador também passaram. Nenhuma migration foi aplicada remotamente. A revisão independente e os smokes no Codex Windows/ChatGPT Web seguem pendentes.

**2026-12-15 — Fase 1/Onda 1.3, PR #174:** adicionadas `work_process_get_proposal` e `work_process_list_proposals` com scope `knowledge:read`, schemas tipados, cursor keyset estável e saída para estados, alterações, revisão-base, autoria e decisão/motivo registrados. Migration `20261215120000_read_work_process_proposals.sql` e rollback acrescentam RPCs `get_work_process_proposal_v1` e `list_work_process_proposals_v1`, restritas a `service_role`; pgTAP foi ampliado de 10 para 17 assertions. O painel humano ganhou acesso para contas ativas `support` e `master`, link dedicado e observação opcional de decisão; administração geral segue master-only. Suíte TypeScript passou 320/321 (um teste opcional de integração pulado), `npm run typecheck` passou, build e 23/23 testes de renderização passaram, assim como 27/27 testes `.mjs` e o validador semântico. CI #49596899194 passou integralmente: testes de navegador, migration/lint/pgTAP em banco Supabase efêmero, integração MCP/Supabase, workflow lint, regressão de scripts e catálogo/plugin. Sem migration remota, merge, homologação ou publicação.

**2026-12-15 — Fase 1/Onda 1.4, análise de viabilidade:** adiada porque o modelo atual armazena regras e condições como texto livre e a busca existente mede correspondência lexical; não há campos estruturados de predicado, negação ou precedência para distinguir contradição de simples assunto compartilhado. Nenhum alerta será apresentado como conflito factual com esses sinais. A possibilidade de identificar duplicidade textual exata no mesmo escopo fica para uma decisão de escopo e critério auditável; não implementada nesta etapa.

**2026-12-15 — Fase 1/Onda 1.1, implementação local parcial:** `work_process_search` consulta RPC v2 aditiva, busca lexicalmente título/resumo/conteúdo, identifica o campo correspondente e pagina com cursor limitado e vinculado à consulta/escopo. Decisão do usuário: títulos e resumos são genéricos e visíveis à equipe; detalhes de clientes ficam nos itens, cujo conteúdo mantém filtro por escopo. A ferramenta de proposta e a fila de aprovação orientam que o revisor confira essa regra. O Resource MCP não expõe metadados. Migration e rollback estão criados e não aplicados. Typecheck passou; os testes focados passaram 78/78 (mais um teste de integração opcional pulado); navegador passou 21/21; build Vinext e `git diff --check` passaram, com avisos do Vite/Vinext. O pgTAP foi atualizado, mas não pôde rodar localmente porque Supabase CLI e Docker não estão instalados neste executor. O job SQL isolado do CI, revisão independente, homologação em Codex Windows/ChatGPT Web e publicação continuam pendentes; a onda segue parcial.

**Atualização do CI — PR #174:** o job `supabase-sql` aplicou todas as migrations no banco isolado, mas `supabase db lint` identificou erro em `pg_catalog.greatest(real, real, real)`: `GREATEST` é uma expressão SQL, não função qualificável no catálogo. A migration foi corrigida para usar `GREATEST` sem schema. O linter interrompeu o job antes do pgTAP; nenhuma migration foi aplicada em Produção. O CI precisa rodar novamente para validar a correção e executar os testes SQL.

**CI atualizado da PR #174:** após corrigir `GREATEST`, lint passou e a integração MCP/Supabase em Supabase descartável passou. pgTAP encontrou somente o caso 26, que combinava metadado global com evidência de texto exclusivamente client-scoped e não produziu a linha prevista. A fixture foi ajustada para comprovar metadados genéricos numa consulta com cliente que tem evidência geral; a asserção separada de conteúdo foi reforçada para negar cliente ausente e outro cliente. Lint e pgTAP precisam rodar novamente; não houve alteração em Produção.

**Resultado da rodada final do CI (commit `94fd517`, PR #174):** todos os 11 checks passaram. `supabase-sql` validou a migration, lint e 33 asserções pgTAP neste arquivo (105 testes SQL no total); a integração MCP/Supabase descartável também passou. As correções intermediárias foram: usar `GREATEST` sem qualificação de schema e desacoplar a prova de metadados genéricos da asserção de conteúdo exclusivo de cliente. Onda 1.1: implementação validada em CI, aguardando revisão independente e homologação no Codex Windows/ChatGPT Web. Não houve merge, aplicação remota de migration ou publicação.

**2026-12-15 — Fase 3/Onda 3.1, PR #174, commit `bb0a226`:** ferramenta `movidesk_list_ticket_attachments` lista hash `path`, nome e datas associados à interação, aceita ID ou protocolo, consulta tickets atuais/arquivados e pagina com cursor vinculado ao ticket, modo e limite. A API oficial não documenta tamanho/MIME; esses campos permanecem `null`. Lista vazia é sucesso; resposta sem coleção de ações é erro; metadados incompletos são sinalizados. Testes focados dos contratos e transportes moderno/local passaram 104/104; suíte Node passou 338 testes, com 1 teste opcional pulado e nenhuma falha; typecheck, build e `git diff --check` passaram. CI #49622204077 passou 8/8; Analyze e CodeQL também passaram. ESLint passou nos testes e UI elegíveis; nos workers, a checagem precisou desativar somente `no-explicit-any` devido a usos preexistentes, e `user-admin-panel.tsx` mantém alerta preexistente `react-hooks/set-state-in-effect`. Revisão independente e validação autenticada nos clientes ainda pendentes. Sem acesso a ticket real, download, migration remota, publicação ou teste autenticado nos clientes. A Onda 3.2 começa pela confirmação do endpoint de conteúdo e dos limites, antes de definir a ferramenta de recuperação.

## Atualização de execução — Fase 3/Onda 3.2 (2026-12-15)

O smoke autenticado da Homologação via conector Íris Hml passou em `iris_health_check`. Em seguida, a chamada com ticket sintético inexistente expôs que o 404 durante lookup de ticket em `movidesk_get_attachment` era convertido em erro genérico de busca/retryable. Corrigido na PR #174: 404 de lookup retorna `ticket_not_found`, `retryable=false`, e a ferramenta não tenta baixar o arquivo. Um teste de regressão verifica erro e ausência de download. A suíte local tem 342 passados, 1 opcional pulado, 0 falhas; typecheck e build passaram. Lint global falhou com 31 erros preexistentes em múltiplos componentes; não indicou erro introduzido pelo diff. `main` foi consultada; branch está 0 atrás. Revisão independente, CI da correção e republicação Hml aguardam conclusão. A versão v9 Hml permanece publicada e contém comportamento anterior; Produção não foi alterada.

### Encerramento de validação Hml — Fase 3/Onda 3.2 (2026-12-15)

A PR #174, commit corretivo `849ca5221e71d826d27cce7b8cb23da38457aa11`, passou todos os checks e recebeu aprovação independente sem achados funcionais. A branch continua 0 atrás de `main`; PR aberta e sem merge. Homologação v10 publicada com sucesso: Site `appgprj_6b1d6e73142c8191b258adbbe464b01e`, versão 10, deployment `appgdep_6b21a5fda4f48191adee8fb8e63f5ceb`, fonte Sites `a8d163648b7c4c0503758f4f7fa7e9c404c69116`, audiência pública preservada e revisão de ambiente 10. Smoke autenticado confirma `iris_health_check` saudável; ID sintético inexistente retorna `ticket_not_found`, 404, não retryable e nenhum download. Não houve acesso a conteúdo de tickets/arquivos reais. O smoke de apresentação de arquivo binário nos clientes Codex Windows e ChatGPT Web permanece por fazer; CUA não inicializou nesta sessão. Produção não alterada.

### Reconciliação da interface Hml — 2026-12-15

Comparação entre as fontes Sites v9/v10 mostra que v10 só mudou o Worker de anexos; a diferença visual veio do conteúdo cumulativo da PR #174 em relação à `main`, especificamente da Onda 1.3. Na revisão de propostas havia uma duplicação: o painel antigo continuava na seção “Processos de trabalho” do Painel de Controle master, enquanto uma nova rota `/work-processes` e um atalho na página inicial criavam outra entrada para support. Reconciliei para manter uma localidade: `/admin/users#work-processes`. Masters mantêm o painel completo; support vê somente a fila de propostas nessa rota. A administração de contas continua master-only. A rota `/work-processes` separada foi removida. As demais mudanças visuais da PR são o campo opcional de observação da decisão, orientação sobre títulos/resumos genéricos, rótulos de ferramentas e catálogo de instruções MCP. Renderização 46/46, typecheck e build passaram localmente; CI e publicação Hml atualizada pendentes. Produção inalterada.

### Publicação da reconciliação de interface — 2026-12-15

A reconciliação da proposta de processos foi publicada em Homologação v11: fonte Sites `a1956bcbed977c39e4329b9145fad49aeab5fee6`, deployment `appgdep_6b21a959f1b48191a4f2a2568c458744` (`succeeded`), público. O código consolidado passou todos os checks da PR #174 e revisão independente. Smokes HTTP sem sessão: `/` e `/admin/users` retornam redirect de login, `/work-processes` 404, `/api/admin/work-processes` 401. A checagem confirma remoção da rota duplicada e bloqueio anônimo, mas não equivale à inspeção visual autenticada; essa segue pendente. Branch local limpa antes dos registros e PR permanece aberta, sem merge. Produção não alterada.
