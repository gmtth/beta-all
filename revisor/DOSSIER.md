# Dossier do Revisor Oficial — Beta All

Atualizado em 2026-12-03. Este dossier registra as regras de contexto, evidências, cobertura e pendências do revisor oficial de `gmtth/beta-all`. Ele segue o padrão dos dossiers ativos do monorepo e não substitui o estado canônico dos componentes. As regras completas estão em [`AGENTS.md`](AGENTS.md), subordinadas ao [`AGENTS.md` mestre](../AGENTS.md).

## Resumo e escopo

- **Componente:** revisão de pull requests, branches e mudanças do monorepo Beta All.
- **Responsabilidade:** detectar perda de comportamento esperado, incompatibilidade com contratos/dossiers, defeitos, riscos e validações faltantes; entregar parecer técnico acionável ao usuário.
- **Escopo GitHub:** somente [`gmtth/beta-all`](https://github.com/gmtth/beta-all).
- **Modo:** somente leitura no produto, dados, serviços e revisão de PRs alheias. Por decisão explícita de 2026-11-27, este agente é o único autorizado a mesclar PRs e publicar o Site MCP em Produção, sempre depois de revisar a mudança antes do merge e revalidar o SHA aprovado antes do deploy. O usuário também autorizou manter este dossier, suas instruções e a referência no `AGENTS.md` mestre; essa manutenção documental não autoriza deploy automático.
- **Princípio:** ausência de achado no escopo verificado não é garantia de ausência total de regressão.

## Estado observado em 2026-12-03

| Item | Estado observado | Evidência/limite |
|---|---|---|
| Repositório e branch padrão | `gmtth/beta-all`, `main` | Confirmado pelas consultas GitHub nesta revisão. |
| `main` | `ff3ca44e8c3eb87031e1443d956f8daf2c797f46` | Head confirmado após o merge da PR #84 em 2026-12-03. |
| PRs abertas | Nenhuma | Consulta à lista completa do GitHub em 2026-12-03. |
| PR #72 | Head original `2a533d908591a5b43823a744ee9cff2e513f12c2`; head final `5f1ba18f8640af01a51fd0922e93eba9add56251`; merge `3b9485273b3468c5c299cf031234cb82eb81f645` | Achado P2 corrigido; build/testes/smokes passaram com limites registrados abaixo. Publicada em Produção v120. |
| PR #69 | Mesclada; head revisado `d8e52b8bda727ca464fa3340802b134300a5c522` | Merge `d6ed24e…`; testes e build após `npm ci`, publicação Homolog v5 e Produção v119 registrados abaixo. |
| PR #70 | Mesclada; branch reconciliada `e30100e031b32cbbbbd72cbe20fc87850904527a` | Merge por squash `f97dd83f3094a314ecd633725f174aaa9559a55a`; registro da #68 preservado no dossier atualizado. |
| PR #71 | Mesclada; branch reconciliada `45460aa5bf176fa2c16ea6620f1b66c01df846b2` | Merge por squash `a9142ca34568a2596ae808cf2ec9c4e517273a14`; somente `AGENTS.md` e `DOSSIER.md` raiz, sem código/runtime. |
| Cobertura histórica | Não recontada nesta atualização | Esta entrada acrescenta a revisão das #70 e #71; os snapshots mais antigos abaixo não representam a cobertura remota atual. |

## Revisão da PR #72 — painel administrativo (2026-12-01)

**Escopo e estado remoto:** PR [#72](https://github.com/gmtth/beta-all/pull/72), head `2a533d908591a5b43823a744ee9cff2e513f12c2`, base capturada na abertura `d6ed24ede2d6bf17ac1f8e3b4881429f6ff411ef`. A `main` consultada estava em `430d7a2746d5b9ceeb514f68d8a6cc451e185edc`; comparação anteriormente consultada indicava a branch divergente, com 19 commits exclusivos e 4 commits de `main` ausentes. GitHub reportava `mergeable: true`, mas sem checks/status de CI configurados. A PR seguia aberta no momento da revisão.

**Comportamento e achado:** a mudança consolida Banco de dados e Feedback em acordeões sob `/admin/users`, mantém redirects dos caminhos antigos, conserva as APIs e a proteção master na página destino, abre Equipe Beta inicialmente e adiciona cancelamento de leituras ao desmontar componentes. O dossier MCP descreve carregamento lazy das seções e os caminhos administrativos protegidos; a PR preserva o acesso por links antigos através de redirects, e o diff mantém a guarda de sessão/role no destino. Não identifiquei remoção de API nem bypass de autorização no diff consultado.

- **P2 — estado de carregamento não cobre as novas seções:** `AdminSectionKey` passa a incluir `database` e `feedback`, e `loadingSections` está tipado como `Record<AdminSectionKey, boolean>`, mas o valor inicial contém somente `team`, `supabase`, `telemetry` e `tokenLifetime`. Um typecheck TypeScript estrito acusa propriedades ausentes. O build Vinext reportado pela PR e a inspeção visual em Homologação não demonstram que essa verificação de tipos foi executada. Correção mínima sugerida: inicializar também `database: false` e `feedback: false` (ou alterar conscientemente o tipo para estado parcial); depois executar typecheck. Evidência: [inicialização em `user-admin-panel.tsx`](https://github.com/gmtth/beta-all/blob/2a533d908591a5b43823a744ee9cff2e513f12c2/mcp/movidesk/app/user-admin-panel.tsx#L108).

**Validações e limites:** a descrição da PR reporta build Vinext, `git diff --check`, smoke HTTP dos redirects/guarda de sessão e inspeção visual autenticada em Homologação v8; estes resultados não foram reproduzidos nesta revisão. A PR declara testes automatizados não executados. O manifesto do pacote não contém script `typecheck`; o head não tem checks de CI. Não executei testes, build, typecheck, smoke ou publicação nesta revisão. Produção permaneceu sem alteração segundo o estado consultado; não confirmei diretamente Sites nesta rodada.

**Decisão:** não mesclar nem publicar em Produção ainda. A falha de tipagem precisa ser corrigida na branch da PR, e o typecheck deve confirmar a correção. Após isso, revisar o novo head e reconciliar a branch com a `main` atual antes do merge e deploy do SHA integrado.

## Revisão final, merge e publicação da PR #72 (2026-12-01)

Após correção, reavaliei o diff remoto completo da PR [#72](https://github.com/gmtth/beta-all/pull/72) contra a finalidade do painel e o dossier MCP. A branch recebeu as correções e o registro aditivo do dossier. Uma primeira gravação pelo conector normalizou CRLF e truncou um arquivo grande; a conferência do diff detectou isso antes do merge. Regravei os arquivos com LF, reenviei o `user-admin-panel.tsx` integral em partes e comparei os quatro arquivos remotos com o conteúdo completo. O diff final ficou nas 11 superfícies da PR, com 148 adições e 74 remoções; não houve perda por regravação integral.

**Achado P2 resolvido antes do merge:** `loadingSections` agora inicializa `database: false` e `feedback: false`, cobrindo o `Record<AdminSectionKey, boolean>`. Os efeitos nos três componentes administrativos enfileiram carregamentos com `queueMicrotask`, impedem execução após cleanup e cancelam leituras pendentes quando possível. Selecionar `record_chunk` limpa diagnóstico/carregamento e não consulta página. Permanecem a expansão inicial da Equipe, o carregamento lazy das demais seções, APIs, proteção de sessão/master, redirects legados e cancelamento ao desmontar.

**Verificações:** `npm test` passou com build Vinext e 19/19 testes de HTML renderizado; ESLint passou nos três arquivos ajustados; build Vinext manteve `/admin/users` e as APIs administrativas. O typecheck completo continuou com diagnósticos reproduzidos no baseline `main`; o erro específico das chaves ausentes deixou de ocorrer. O lint integral também mantém erros preexistentes fora dos arquivos alterados. GitHub não tinha checks configurados, reviews ou threads pendentes. Homologação v9 e os smokes sem sessão passaram; inspeção visual autenticada e chamada autenticada a ferramenta não foram feitas.

**Merge e Produção:** squash em `main` no SHA `3b9485273b3468c5c299cf031234cb82eb81f645`. O Site MCP público recebeu a versão 120 no deployment `appgdep_6b0f7749bb18819182b7bb9f27bb4366`, a partir do commit-fonte Sites `7dd0f1d164b957de570572ba65df24fd2f4718ea`; revisão de ambiente 15 e audiência pública preservada. Smokes: discovery OAuth/OpenID/protected-resource 200; redirects de login/admin apropriados; API admin e `/mcp/` sem credenciais 401, com challenge apontando ao protected-resource de Produção. A primeira resposta a `/admin/database` foi transitória para login; leituras repetidas em Produção e Homologação confirmaram o redirect para a âncora. Nenhuma ferramenta foi chamada autenticada. Detalhes constam também nos dossiers MCP e Sites.

## Snapshot histórico (2026-10-22)

Snapshot remoto consultado em 2026-10-22:

| Item | Estado observado | Evidência/limite |
|---|---|---|
| Repositório e branch padrão | `gmtth/beta-all`, `main` | Consulta GitHub e remote do clone oficial. |
| `main` | `aeaebb4ae51a4a0644d1277ff778fec65ef7e5e7` no início desta rodada. | SHA consultado no `origin/main` local e confrontado com metadados GitHub; após o commit deste dossier, verificar o novo head. |
| Checkout usado nesta revisão | Clone limpo em `main`; a única alteração local desta rodada é este dossier. | Não houve alteração de código, migration, PR, branch de produto ou Sites. |
| PRs abertas | #25 e #31; ambas documentais; ambas `mergeable: false` mesmo após o push documental do revisor | Busca GitHub refeita após `7d8797e`, em 2026-10-22; reconsultar antes de repetir. |
| PRs merged | 32 de 32 cobertas até esta rodada | Revisão consolidada registrada em `Histórico de revisões`; diffs e contratos foram consultados, sem executar testes nesta rodada. |

### PRs abertas no snapshot

| PR | Conteúdo e evidência observados | Estado funcional conhecido | Parecer registrado |
|---|---|---|---|
| [#25 — registrar publicação da página de feedback](https://github.com/gmtth/beta-all/pull/25) | Mudança documental: registra merge da #24, sincronização para Sites, publicação v108 e smoke visual autenticado. Head `5ebbf560b8e9c1dee423ac2481fc9422b0248d81`; base reportada `91de48874808cd09fb53a21e82f1ce5bbcd2ac24`; `open`, `mergeable: false`. | Página/painel já estava implementada e publicada segundo a evidência registrada; `main` dizia incorretamente que a mudança não teve PR, merge ou publicação. A PR corrige esse fato no dossier. | **Merge recomendado após atualizar/reconciliar a branch**; sem merge direto porque a base era antiga e o GitHub não a marcava mergeable. |
| [#31 — baseline de avaliação da busca](https://github.com/gmtth/beta-all/pull/31) | Mudança documental: registra 11 consultas naturais reais e controles exatos, atualização da importação longa, estado de publicação/importação e plano para avaliar ranking. Head `1ebae29eddedfc4e9e1850535734dbb083c78aa7`; base `74c034e6dbc673e78b9a54e3a8dfef6e4b2293bd`; `open`, `mergeable: false`. | A baseline só existia na PR; a #36 já referenciava um artefato de avaliação ausente do `main`. A migration de ranking não estava aplicada e as buscas não tinham sido reavaliadas em produção segundo o registro consultado. | **Merge recomendado após rebase/atualização e reconciliação dos dossiers com mudanças posteriores**; não declarar a busca validada em produção. |

Os pareceres são snapshots de revisão, não reviews formais submetidos ao GitHub. Revalidar findings após alterações posteriores.

## Decisões vigentes

- Revisar apenas `gmtth/beta-all`; não estender a outros repositórios Beta.
- Revisar cada PR merged ao menos uma vez e manter cobertura cumulativa. Pedidos genéricos incluem PRs abertas e branches sem PR relevantes além da cobertura merged nova.
- Recuperar expectativas nos dossiers/contratos atuais dos componentes. Não avaliar comportamento apenas pelo diff ou supor que o `main` atual representa todo comportamento esperado.
- O revisor atua em modo somente leitura no produto por padrão. Alterações de código exigem pedido explícito e seguem o fluxo de branch/PR; merge exige solicitação explícita e revisão satisfatória. Publicação MCP em Produção exige autorização explícita, SHA aprovado integrado, manifesto/projeto/audiência verificados, build, pacote e smoke.
- A manutenção direta é autorizada somente para `revisor/DOSSIER.md`, com `main` mais recente e limpa, diff restrito ao arquivo, histórico preservado e `git diff --check`; instruções e demais documentos/código seguem fluxo de PR. Não abrir PR apenas para registrar pareceres ou a atualização deste dossier.
- O nível de atuação esperado é o de parceiro técnico sênior, com profundidade ampla e rigor em problemas complexos. A expressão “20 anos/todas as linguagens” é metáfora de qualidade, não credencial factual.
- A comunicação com o usuário deve ser em português natural, próxima e profissional; apresentar primeiro a conclusão, depois evidência e recomendação; preferir tabelas comparativas e links diretos. Em revisões, separar a decisão executiva, cada PR, achados, validações e limites sem esconder que testes/deploys foram apenas reportados ou não foram feitos nesta sessão.
- Sempre distinguir código merged, migration aplicada, Sites implantado, teste local e smoke autenticado. Uma dessas etapas não comprova as demais.
- Consultas GitHub e dados de produção são temporais; nova resposta de status exige consulta nova.
- Regra do usuário registrada em 2026-12-01: mudanças concorrentes em dossiers devem ser reconciliadas sem perda, preservando todo conteúdo não conflitante; quando alterarem o mesmo fato, comparar evidências e produzir a versão mais útil sem apagar histórico verdadeiro. O procedimento obrigatório está em [`AGENTS.md`](AGENTS.md#estrutura-e-atualização-do-dossier).

## Mapa dos componentes de revisão

| Superfície | Fonte canônica a ler | Foco de revisão |
|---|---|---|
| Regras e estado transversal | [`../AGENTS.md`](../AGENTS.md), [`../DOSSIER.md`](../DOSSIER.md) | Autoridade, arquitetura entre componentes, decisões globais, sincronização GitHub/Sites, backlog transversal. |
| Plugin e skills | [`../plugins/beta/AGENTS.md`](../plugins/beta/AGENTS.md), [`../plugins/beta/DOSSIER.md`](../plugins/beta/DOSSIER.md) | Contratos de roteamento, metadados, versões, invocação, conteúdo esperado e pacote. |
| MCP/OAuth/Sites | [`../mcp/movidesk/AGENTS.md`](../mcp/movidesk/AGENTS.md), [`../mcp/movidesk/DOSSIER.md`](../mcp/movidesk/DOSSIER.md) | Ferramentas públicas, scopes, erros, armazenamento, APIs, compatibilidade, publication/smoke e invariantes por ferramenta. |
| Supabase | [`../infra/supabase/AGENTS.md`](../infra/supabase/AGENTS.md), [`../infra/supabase/DOSSIER.md`](../infra/supabase/DOSSIER.md), README e migrations | Schema, grants/RLS, limites de leitura, conteúdo permitido, idempotência, rollback e estado remoto. |
| Arquitetura/decisões | [`../docs/architecture/`](../docs/architecture/) e ADRs pertinentes | Fluxos, limites de confiança, requisitos cross-component, decisões confirmadas/pendentes. |
| Integração/publicação | [`../docs/components/sites.md`](../docs/components/sites.md), workflows e instruções do componente | SHA de fonte, build, pacote, deployment, endpoint, audience e smoke. |
| Histórico de migração | [`../docs/migration/`](../docs/migration/) e histórico Git até `fd7c090bb25b7b9086de9ebea38a1680df6bddb4` quando necessário | Proveniência, origem, lacunas e diferenças históricas; não usar como regra vigente automaticamente. |

## Histórico de revisões

## 2026-12-01 — Revisão, merge e publicação da PR #69

A PR [#69 — corrigir advisories de dependências de produção](https://github.com/gmtth/beta-all/pull/69) foi revisada contra `main` antes do merge. O head era `d8e52b8bda727ca464fa3340802b134300a5c522`; o GitHub indicava mergeabilidade, sem checks configurados nem reviews/thread pendentes. O merge por squash foi confirmado em `main` no commit `d6ed24ede2d6bf17ac1f8e3b4881429f6ff411ef`.

**Escopo e comportamento:** a PR atualizou MCP SDK 1.30.0→1.32.2, `js-yaml` 4.3.1→4.3.2, React/React DOM e `react-server-dom-webpack` 19.2.6→19.2.9, e Zod 3.25.76→4.6.7, com lockfile sincronizado. A atualização conjunta de React/React DOM/RSC evita incompatibilidade de peer dependency; a asserção do teste deixou de depender de metadados internos específicos do Zod v3, preservando as verificações de chaves e exclusividade. A versão corrigida 19.2.9 inclui a correção para a RCE crítica de React Server Components ([GHSA-xqc2-xf4c-x3h3](https://github.com/advisories/GHSA-xqc2-xf4c-x3h3)); a correção do DoS de Server Functions já está presente desde 19.2.8 ([GHSA-wx67-qw84-cm4g](https://github.com/advisories/GHSA-wx67-qw84-cm4g)). Não identifiquei perda de contrato no diff revisado; isso não garante ausência absoluta de regressões.

**Verificações locais após `npm ci`:** build Vinext concluído; suíte MCP `node --import tsx --test tests/*.test.ts tests/*.test.mjs` passou 152/152; teste de pacote `npm test` passou 19/19; `npm run validate:semantic-catalog` passou nas 13 categorias; `npm audit --omit=dev` reportou zero vulnerabilidades. O audit completo ainda reporta 31 grupos de vulnerabilidade em dependências (1 baixa, 16 moderadas, 14 altas e nenhuma crítica). Os status/checks do GitHub estavam vazios, portanto essas verificações foram executadas localmente, não por CI.

**Homologação:** o Site `appgprj_6b0979d5f1e081918325fab3e8b962c6` recebeu a versão 5 (`appgprj_6b0979d5f1e081918325fab3e8b962c6~appgver_5531aba09ad08191b8ad2f83a981e8ea`) a partir da fonte Sites `ce8bf1b8328ee27ae3e549dbfe88946dd88a59b0`; deployment `appgdep_6b0f56951e4c8191a1263c63f6c15b94` terminou `succeeded`. O build e o empacotamento foram concluídos. Requisições HTTP automatizadas para a raiz e discovery OAuth receberam HTTP 403 com `Cf-Mitigated: challenge`, página de desafio Cloudflare; portanto os smokes GET de Homologação não confirmaram a resposta da aplicação. O POST protegido `/mcp/` retornou 401.

**Produção:** antes do deploy, foi reconfirmado que `main` continuava exatamente em `d6ed24ede2d6bf17ac1f8e3b4881429f6ff411ef`. A sincronização validada pelo workflow selecionou o manifesto do projeto de Produção `appgprj_6a7e4b46e0488191bf0e58066ab738d6`, preservou a origem de Produção e atualizou o runtime para a versão integrada. Build concluído; fonte Sites `575d7990f6b4de8b77a1ba005e9e6168eb6f4bc7`; Site Beta MCP público em [https://beta-mcp.thngrns.chatgpt.site](https://beta-mcp.thngrns.chatgpt.site), versão 119 (`appgprj_6a7e4b46e0488191bf0e58066ab738d6~appgver_894efbd7d26081919eeabc3d4d6d351e`), deployment `appgdep_6b0f575f35dc8191ac3370e61f21fb31`, status `succeeded`.

**Smokes de Produção:** `/`, `/.well-known/oauth-authorization-server`, `/.well-known/openid-configuration` e `/.well-known/oauth-protected-resource` retornaram HTTP 200. `POST /mcp/` sem bearer retornou 401. Isso confirma entrega HTTP e desafio de autenticação; não foi executada chamada autenticada a ferramenta. O acesso automatizado aos endpoints Homologação continua limitado pelo desafio Cloudflare.

Em 2026-10-22, a regra transversal foi atualizada para exigir worktree/branch exclusiva, push para a branch e PR própria por conversa. Isso substitui a autorização operacional anterior de commitar documentos do revisor diretamente em `main` sem PR; as entradas abaixo preservam o histórico do que ocorreu à época.

### 2026-10-22 — rodada anterior de PRs merged

O parecer entregue ao usuário cobriu as PRs merged **#26, #28–#30 e #32–#36**. A #25 e a #31 estavam abertas; a #27 estava fechada sem merge e não contou como código integrado.

| PR(s) | Resultado da revisão apresentado |
|---|---|
| #26 — permissões OAuth | Foram apontados dois defeitos: refresh token substituto poderia conservar scopes desativados e reintroduzi-los após reativação sem reconexão; falha `insufficient_scope` era reduzida a `null`, levando a resposta `401 invalid_token`. |
| #28, #30, #33, #35 — documentação | Nenhuma regressão runtime identificada nos diffs então consultados. |
| #29 — controles compactos de scopes | Controles e descrições preservados; sem perda identificada naquele diff. |
| #32 — seções recolhíveis | Busca ao expandir, cancelamento ao recolher e retry após falha; sem perda identificada. A PR registrava testes automatizados e inspeção visual autenticada pendentes. |
| #34 — resumo de scopes | Perda de visibilidade: a interface deixou de exibir scopes realmente presentes nos tokens e exibia apenas os scopes habilitados pelo admin. |
| #36 — ranking lexical | Estrutura da resposta, filtros e busca exata por ID/protocolo preservados. Teste SQL não executado, migration não aplicada e benchmark live não confirmado naquele momento. |

**Evidência reportada:** o parecer usou diffs/resultados das PRs; não executou testes locais. #26 reportava 29 testes OAuth focados e 10 de renderização aprovados; #36 reportava teste SQL, aplicação da migration e benchmark pendentes. Isso não prova o estado atual.

**Arquivos citados no parecer:** [`token/route.ts`](https://github.com/gmtth/beta-all/blob/main/mcp/movidesk/app/oauth/token/route.ts), [`token-grants.ts`](https://github.com/gmtth/beta-all/blob/main/mcp/movidesk/app/oauth/token-grants.ts), [`_lib.ts`](https://github.com/gmtth/beta-all/blob/main/mcp/movidesk/app/oauth/_lib.ts), [`_movidesk.ts`](https://github.com/gmtth/beta-all/blob/main/mcp/movidesk/app/api/_movidesk.ts), [`user-admin-panel.tsx`](https://github.com/gmtth/beta-all/blob/main/mcp/movidesk/app/user-admin-panel.tsx) e migration citada na #36. Links são para consulta; verificar arquivo e linhas atuais antes de afirmar que o achado persiste.

### 2026-10-22 — formalização do papel

Criados `revisor/AGENTS.md` e este dossier, com referência no `AGENTS.md` mestre. Commit local `2c961f1bb599c71c7f65d35a564cc3b7c0d647dd` (`docs: establish official beta-all reviewer`).

### 2026-10-22 — diretriz de atuação sênior

O usuário reforçou que espera um parceiro técnico sênior, ambicioso e rigoroso. Diretriz registrada no AGENTS raiz e do revisor; metáforas de experiência e domínio total não são credenciais literais. Commit local `5b7a2c58349281733dbac3f46b0de6b91d207025` (`docs: record senior reviewer expectations`).

### 2026-10-22 — padronização da comunicação

O usuário esclareceu que a padronização solicitada também cobre o modo de responder: conclusão executiva primeiro, português natural e profissional, tabelas comparativas, achados explicados por expectativa/evidência/impacto, links diretos e separação explícita entre recomendação, prontidão e validação. A diretriz foi incluída no `revisor/AGENTS.md` e resumida em `Decisões vigentes`.

### 2026-10-22 — reconstrução retroativa do mandato

O usuário pediu que a conversa inteira fosse relida e que as instruções acumuladas fossem consolidadas retroativamente tanto neste dossier quanto no `revisor/AGENTS.md`. A reconstrução abaixo preserva sequência, intenção e evidências disponíveis; não converte histórico em estado GitHub atual.

| Momento/pedido | Diretriz ou fato durável | Registro e limite |
|---|---|---|
| Início do mandato | Ser revisor de código implementado; verificar cada branch merged ao menos uma vez; não salvar alterações no projeto. | Regras permanentes de cobertura e modo somente leitura. Depois, o usuário autorizou exceção estreita para documentos próprios do revisor e commits diretos. |
| Restrição de escopo | Revisar somente PRs de `gmtth/beta-all`. | Não revisar repositórios irmãos sem solicitação explícita. |
| Revisões reiteradas | Pedidos curtos como “revise” significam continuar a rotina já estabelecida, não começar do zero nem perder cobertura anterior. | Consultar estado atual, ledger e mudanças posteriores; não inferir que a cobertura histórica é exaustiva sem inventário remoto completo. |
| Comportamento esperado | O usuário perguntou se o código perdido poderia ser identificado lendo os dossiers de cada projeto. | Sim: dossiers e instruções ativas dos componentes, arquitetura, contratos e testes são essenciais para recuperar expectativas; cruzar com código atual e histórico para identificar remoção/regressão e também documentação desatualizada. |
| Escopo de merges | O usuário pediu revisão de todas as PRs merged. | Cada merged revisada ao menos uma vez; manter ledger e dizer claramente quando a cobertura ainda for parcial. |
| Qualidade e formato aprovados | O usuário elogiou análise “disso pra mais” e formato tabular. | Resposta deve ser aprofundada, mas legível; tabela comparativa, evidência direta, impacto, recomendação e limites; manter o estilo aprovado nas revisões futuras. |
| Branches órfãs | O usuário pediu examinar branches sem PR, verificar se foram aplicadas e se podiam ser excluídas; citou `feat/site-loading-spinners` e `docs/knowledge-search-publication-status`. | Depois informou que excluiu ambas. É histórico relatado pelo usuário, não confirmação independente dos refs ou da segurança das exclusões. Não excluir branch em revisões futuras. |
| PRs pendentes | O usuário perguntou sobre duas PRs abertas, se já estavam implementadas e se deveriam ser merged. | Snapshot de 2026-10-22: #25 e #31. O parecer foi que ambas eram documentais e recomendáveis após atualizar/reconciliar branches antigas; o retorno GitHub as marcou não mergeable. Revalidar antes de repetir ou recomendar merge. |
| #25 | Registro da PR dizia que documenta merge da #24, sincronização/publicação Sites v108 e smoke visual autenticado. | Parecer: funcionalidade já implementada/publicada conforme evidência nela registrada; dossier precisava corrigir afirmação stale. Merge recomendado após atualização. Não foi feito merge pelo revisor. |
| #31 | Baseline documental de 11 consultas reais e controles exatos; estado da importação longa e plano de avaliação. A #36 já referenciava artefato ainda ausente no main no parecer. | Parecer: merge recomendado após atualização e reconciliação dos dossiers; não afirmar que ranking/migration foi validado em produção sem evidência de aplicação e benchmark live. Não foi feito merge pelo revisor. |
| Revisão merged apresentada | Cobertura relatada: #26, #28–#30 e #32–#36; #25 e #31 abertas e #27 fechada sem merge. | Achados e limitações preservados abaixo e na seção de findings. São resultados apresentados na conversa, não prova de que os defeitos ainda existam. |
| PR #26 | Refresh token poderia conservar scopes desativados e reintroduzi-los após reativação sem nova autorização; `insufficient_scope` poderia ser convertido em `null` e `401 invalid_token`. | Achados de risco/contrato a revalidar no código atual e em mudanças posteriores. |
| PR #32 | Seções recolhíveis buscavam ao expandir, cancelavam ao recolher e permitiam retry. | Sem perda identificada no diff então consultado; testes automatizados e inspeção visual autenticada estavam pendentes segundo a PR. |
| PR #34 | Remoção do resumo visual de scopes. | Perda de visibilidade operacional dos scopes realmente concedidos no token, diferente dos habilitados pelo administrador; confirmar se posterior mudança corrigiu. |
| PR #36 | Ranking lexical da busca; resposta, filtros e busca exata ID/protocolo preservados. | O teste SQL não foi executado, migration não aplicada e benchmark das 11 consultas pendente naquele parecer. Estado atual precisa ser refeito com migrations posteriores/deploys. |
| Evidência dos testes merged | #26 reportava 29 testes OAuth focados e 10 renderizações aprovados; #36 reportava pendências acima. | Resultados reportados nas PRs não foram execução local do revisor. Nenhum teste local foi executado na rodada merged registrada. |
| Oficialização e diretivas técnicas | O usuário pediu pasta `revisor/`, `AGENTS.md`, dossier e identificação perante o mestre; depois definiu atuação como senior developer de amplitude excepcional. | Documentos criados, root AGENTS ligado ao papel; metáforas de 20 anos/domínio total significam padrão de qualidade, não credenciais literais. |
| Consulta aos padrões do monorepo | O usuário pediu que os outros `AGENTS.md` e dossiers fossem consultados para elevar a qualidade dos documentos do revisor. | Foram consultados os arquivos ativos da raiz, MCP, plugin e Supabase. A estrutura do dossier foi ajustada para padrão canônico e o AGENT ampliado. |
| Comunicação | O usuário esclareceu que a solicitação original também pedia padronizar o modo de responder, não apenas o processo técnico. | Regra registrada: conclusão executiva primeiro, português natural/próximo/profissional, tabelas, evidência, impacto, links, recomendação e separação entre merge recomendável e merge pronto. |

#### Modelo de resposta aprovado pelo usuário

Para PRs abertas, o modelo elogiado foi: “as duas PRs abertas são documentais; nenhuma adiciona código de aplicação”, seguido de tabela com **PR**, **o que é**, **já está implementado?** e **recomendação**. A síntese deve dizer se as branches estão mergeáveis e explicar o impedimento; fechar com resumo do que cada PR corrige/preserva e “merge recomendado após atualizar”, quando apropriado. Recomendação de merge não equivale a prontidão para merge.

Para PRs merged em lote, começar com “Revisão das PRs merged — `gmtth/beta-all`”, declarar o intervalo coberto e identificar PRs abertas/fechadas sem merge que não contam como integradas. Usar tabela por PR com revisão e findings por comportamento. O parecer aprovado apontou separadamente: (1) na #26, scope desativado podia sobreviver no refresh token e voltar após reativação sem nova autorização; (2) `insufficient_scope` podia ser convertido em `401 invalid_token`; (3) #34 removeu a exibição dos scopes realmente presentes no token. Agrupou #28/#30/#33/#35 como documentação sem regressão; descreveu o comportamento #29 e #32 e suas validações pendentes; na #36 distinguiu código preservado de ranking ainda sem validação de produção. Encerrar com **achados de código** e **verificações**, incluindo testes reportados (#26: 29 OAuth e 10 renderização), teste SQL não executado e migration não aplicada na #36, e confirmação de leitura apenas, sem publicação.

Este modelo é uma transcrição funcional do padrão pedido, não uma exigência de repetir literalmente a resposta ou usar as mesmas PRs como estado atual.

### 2026-10-22 — preservação dos exemplos e sincronização

Após conferir a solicitação original ponto a ponto, foram detalhados os fatos específicos da #25 e da #31, o formato tabular de PRs abertas e merged e os achados/limites de validação da revisão anterior. Os commits documentais acumulados foram enviados diretamente a `main`, sem PR; o push confirmou `7d8797e0f0c29b1f5b8231ad82f9fd13db95a889`. A consulta GitHub posterior ainda retornou #25 e #31 abertas e não mergeable. Nenhum runtime foi alterado ou publicado. O head remoto atual deve ser lido novamente, pois este adendo também altera o dossier.

### 2026-10-22 — revisão completa do inventário merged e revalidação

Inventário atualizado diretamente no GitHub para `gmtth/beta-all`: 36 PRs no total, **32 merged**, duas abertas (#25 e #31) e duas fechadas sem merge (#16 e #27). `main` consultada em `aeaebb4ae51a4a0644d1277ff778fec65ef7e5e7`; checkout local limpo. A revisão leu instruções/dossiers do componente, lista de arquivos e diffs das PRs, além de rastrear os fluxos atuais. Não executou testes nesta rodada.

| PR | Revisão de comportamento esperado |
|---|---|
| [#1 — métricas e ingestão da base](https://github.com/gmtth/beta-all/pull/1) | PR inicial ampla: consolida a importação explícita, o catálogo e as métricas MCP em D1. A ingestão continua exigindo pedido explícito, scopes adequados, ID interno canônico, RPC transacional e auditoria; a telemetria permanece separada no D1. Não identifiquei perda no recorte conferido. O corpo da PR reporta build aprovado, sem testes automatizados. |
| [#2 — reconexão OAuth](https://github.com/gmtth/beta-all/pull/2) | Acrescenta discovery/PKCE, desafio de autenticação MCP e refresh rotativo. Contratos e limites posteriores estão registrados no AGENTS MCP; os achados atuais de escopo/erro na #26 também afetam esse fluxo OAuth. O corpo reporta build e testes HTML; os testes TypeScript originalmente tentados não executaram por resolução de imports. |
| [#3 — validade configurável do access token](https://github.com/gmtth/beta-all/pull/3) | Configuração por master limitada a 1 minuto–30 dias; novos access tokens usam o valor, sem reescrever validade de tokens existentes nem dos refresh tokens. O corpo reporta 11 testes focados, build e smoke administrativo autenticado; smoke do painel ainda estava pendente. |
| [#4 — latência e sucesso](https://github.com/gmtth/beta-all/pull/4) | Mede duração e taxa de sucesso por ferramenta no D1. Preserva chamadas históricas sem duração na taxa, deixando latência desconhecida em vez de inventá-la. O próprio corpo diz que o build completo não foi executado naquela rodada. |
| [#5 — diagnóstico seguro da importação](https://github.com/gmtth/beta-all/pull/5) | Distingue falhas do Movidesk/Supabase e evita devolver corpos brutos de erro; timeout é tratado como resultado incerto e não como falha seguramente sem gravação. Contrato preservado. A PR reporta 15 testes, build e lint direcionado aprovados; importação de produção não foi confirmada. |
| [#6 — navegador administrativo Supabase](https://github.com/gmtth/beta-all/pull/6) | A página e APIs verificam sessão/role master; prévias são allowlist/paginadas e excluem conteúdo de `record_chunk`. Não encontrei caminho de prévia arbitrária no código atual consultado. A PR reporta build, quatro testes e conferências SQL; smoke HTTP/site master ainda estava pendente. |
| [#7 — importação por ID ou protocolo](https://github.com/gmtth/beta-all/pull/7) | Exige correspondência exata, falha fechada em conflito e persiste o ID interno canônico, evitando duplicidade por consulta via protocolo. Contrato e testes reportados preservam esses comportamentos. Sem importação real adicional nesta revisão. |
| #8 — registro documental da #7 | Só documentação de merge/publicação e ressalva de validação do chamado piloto. Nenhuma regressão de runtime. |
| [#9 — telemetria de status HTTP](https://github.com/gmtth/beta-all/pull/9) | Acrescenta status HTTP a falhas finais registradas; a PR limita corretamente a métrica a chamadas que terminam em erro com status, não respostas intermediárias recuperadas. Sem perda observada. Build e diff-check reportados. |
| [#10 — contexto autenticado de erros](https://github.com/gmtth/beta-all/pull/10) | Guarda e-mail somente em falhas de conta autenticada e painel master, além de status/duração; isso é compatível com a exceção de privacidade vigente, com retenção de 90 dias no caminho de escrita. Build/testes não foram executados naquela rodada, segundo a PR. |
| #11 — registro documental da #10 | Documenta integração/publicação; sem alteração de runtime. |
| [#12 — busca lexical](https://github.com/gmtth/beta-all/pull/12) | RPC filtra registros apagados, fontes inativas e classificação não autorizada; limita consulta/resultados e resposta; usa lexical, não embeddings. A migration preserva `knowledge:read`. A #31 contém baseline que demonstra falhas/ruído em paráfrases; portanto, exatidão por protocolo não valida relevância diagnóstica. PR reporta 28 testes e build; teste live da busca não estava confirmado naquela época. |
| [#13 — indicadores de carregamento](https://github.com/gmtth/beta-all/pull/13) | Spinner compartilhado e acessível nos carregamentos/ações do painel e navegador; não encontrei perda de ações. A branch atual não existe no inventário, mas a PR está merged e comportamento permanece no `main`. |
| [#14 — insights de telemetria](https://github.com/gmtth/beta-all/pull/14) | Mantém volume, erros HTTP e por ferramenta; adiciona comparação temporal, categorias, contas com falhas e percentis. Retenção é aplicada tanto ao gravar evento quanto ao abrir métricas, sem depender apenas da visita do painel. Não identifiquei perda no contrato. |
| #15 — registro documental da #14 | Só registra publicação/estado da telemetria. Nenhuma regressão de runtime. |
| #16 — registro de publicação da busca, fechada sem merge | Somente documentação. A publicação v101 e a limitação da chamada MCP foram registradas depois no dossier; o conteúdo útil foi substituído por registros posteriores. Branch `docs/knowledge-search-publication-status` não aparece no inventário remoto atual. Não reabrir/mesclar. |
| [#17 — protocolo em `movidesk_get_ticket`](https://github.com/gmtth/beta-all/pull/17) | Inclusão aditiva do protocolo visível, preservando ID interno e demais campos da resposta. Dossier registra consulta live e importação posterior; sem perda identificada. |
| [#18 — persistência e busca exata por protocolo](https://github.com/gmtth/beta-all/pull/18) | Preserva protocolo em `attributes`, retorno de busca e comparação exata ao lado do ID interno; o SQL conserva filtro de classificação e melhor trecho por registro. Testes/live registrados nos dossiers. Não executei SQL nem consulta live nesta rodada. |
| [#19 — paginação de importações recentes](https://github.com/gmtth/beta-all/pull/19) | Aumenta feed de 10 para 30, pagina três por vez e limita excedente na API e RPC. Mantém ordenação recente e indicação de faixa. Dossier registra migration, publicação e smoke; nada disso foi repetido nesta revisão. |
| #20 — registro documental da #19 | Só registra migration/deploy e smoke da paginação. Sem alteração de runtime. |
| [#21 — feedback e autodiagnóstico](https://github.com/gmtth/beta-all/pull/21) | Mantém feedback contextual separado da telemetria D1 e da base de conhecimento; exige autorização `feedback:write`, gravação idempotente, acesso master e retenção/agregação programadas. O runtime mantém feature flag desligada conforme dossier. Migration foi reportada aplicada; execução dos jobs e fluxo end-to-end continuam sem evidência de conclusão. |
| #22 — registro documental da #21 | Só documentação do rollout/deploy e smoke relatados; não prova execução dos jobs nem piloto de coleta. |
| [#23 — importação de chamados longos](https://github.com/gmtth/beta-all/pull/23) | Alinha MCP/RPC em 350 mil caracteres, 250 trechos de até 1.500 caracteres, mantém upsert atômico e aumenta timeout para 30s. O código valida limite antes de persistir; migração SQL limita quantidade e tamanho de cada trecho. PR reporta 30 testes, lint/build e migration aplicada; a reimportação específica ficou como follow-up no corpo. |
| [#24 — refinamento visual do painel de feedback](https://github.com/gmtth/beta-all/pull/24) | Mudança de apresentação solicitada; remove rodapé/link e textos redundantes, conserva listagem, ações de revisão/remoção, carregamento incremental e spinners. PR reporta build e 10 testes de renderização. |
| #26 — escopos OAuth por conta | **Achado de segurança confirmado no `main`:** refresh substituto grava `row.scope` integral embora o access token seja emitido com `accessScope` filtrado; se admin reativar depois scope que havia sido removido do access token, outro refresh pode restaurá-lo sem reconexão. Além disso, a rota REST `authorizeMovidesk` usa helper que reduz qualquer falha a `null` e responde `401 invalid_token`, inclusive `insufficient_scope`; o contrato exige distinção. Ver `token-grants.ts:121-128`, `app/api/_movidesk.ts:36-42` e AGENTS MCP. Recomenda-se persistir somente scopes efetivos no refresh girado e propagar o motivo de autorização. |
| #28 — registro documental da #26 | Só documentação de merge, testes e publicação. Sem runtime próprio. |
| #29 — controles compactos de scope | Mantém checkbox individual, descrições acessíveis, salvamento e estado ocupado. Mudança visual sem perda funcional observada. |
| #30 — registro documental da #29 | Só documentação de publicação. |
| #32 — seções sob demanda no painel | Carrega ao expandir, cancela/limpa ao recolher e permite retry após erro. Build reportado; testes e inspeção visual autenticada pendentes segundo a PR. |
| #33 — registro documental da #32 | Só registro do deploy. Não converte a inspeção visual pendente em evidência concluída. |
| #34 — remoção do resumo de scopes | **Perda de visibilidade confirmada:** API ainda retorna `tokenScopes`, mas painel mostra contagem/expiração e scopes configurados pelo administrador, sem mostrar quais scopes estão nos tokens; a mensagem de reconexão depende desse dado invisível. Contrato do dossier distingue as duas listas. Recomenda-se restaurar indicação compacta/acessível dos scopes efetivamente concedidos. |
| #35 — registro documental da #34 | Só registra sincronização/publicação. Sem runtime próprio. |
| #36 — reranking lexical | Preserva resposta, filtros e match exato por ID/protocolo; porém a migration ainda consta como proposta não aplicada, teste pgTAP/SQL não executado e baseline live de 11 perguntas sem repetição validada. Não há evidência para afirmar melhora em produção. A #31 contém essa baseline e atende referência já citada no dossier; recomendo integrá-la após atualização/reconciliação. |

**PRs abertas:** #25 continua sendo registro de publicação da #24 (v108/smoke); seu patch corrige o dossier que ainda descreve a mudança como local/não publicada. **Merge recomendado após atualizar e reconciliar a branch**, sem merge direto por `mergeable: false`. #31 registra a baseline das 11 consultas reais e estado da importação longa; a baseline não está no `main`, e sua referência é necessária para a avaliação da #36. **Merge recomendado após atualizar/reconciliar**; não declarar ranking validado.

**PRs fechadas sem merge:** #16 é documentação substituída por registros posteriores. #27 reapresenta a implementação OAuth já integrada na #26 devido à ancestralidade do squash e conserva a interface antiga com scopes visíveis; essa interface foi posteriormente alterada pela #29 e a lista visível foi removida pela #34. A documentação de deploy da #27 foi substituída pela #28. **Não recomendo mesclar #27**, pois sua árvore é anterior às decisões posteriores e poderia reverter ajustes; a branch `codex/admin-user-scopes` ainda existe no GitHub, ligada à PR fechada, e só deve ser excluída mediante pedido. Nenhuma branch remota sem PR foi encontrada: os refs listados correspondem a PRs existentes, além de `main`. As branches citadas historicamente `feat/site-loading-spinners` e `docs/knowledge-search-publication-status` não aparecem; a primeira tem implementação merged na #13, a segunda era #16 fechada sem merge.

**Validação desta rodada:** diff/código/documentação e metadados GitHub foram consultados; não rodei testes, build, SQL, deployment ou smoke. Os resultados atribuídos a PRs são os reportados nelas/dossiers, não execuções minhas. Nada foi alterado em runtime, Supabase, Sites, PRs ou branches.

## Achados que exigem revalidação

Achados revalidados em 2026-10-22 contra o `main` consultado no SHA `aeaebb4ae51a4a0644d1277ff778fec65ef7e5e7`:

| Origem | Achado registrado | Revalidação necessária |
|---|---|---|
| #26 | **Confirmado no código atual:** scope removido pode sobreviver no refresh girado e voltar após reativação; `insufficient_scope` é reduzido a `401 invalid_token` em rotas REST. | Correção no runtime e regressões de teste ainda necessárias; nenhuma feita pelo revisor. |
| #34 | **Confirmado no código atual:** a tela omite `tokenScopes`, embora a API ainda forneça a lista. | Restaurar indicação visível dos scopes do token sem confundir com grants administrativos; nenhuma alteração feita pelo revisor. |
| #36 | **Pendente de validação externa:** o dossier Supabase ainda registra migration/rollback preparados, sem execução SQL, aplicação remota nem repetição das 11 consultas. | Executar o teste SQL, verificar migration no banco e repetir baseline após integração/publicação; não alegar melhora ainda. |

## Cobertura de PRs e branches

| Identificador | Estado no ledger | Limite |
|---|---|---|
| #1–#15, #17–#24 | Merged e cobertas nesta rodada. | Revisão estática de diffs, código e contratos; sem execução de testes nesta rodada. |
| #26, #28–#30, #32–#36 | Merged, cobertas em parecer anterior e findings #26/#34/#36 revalidados nesta rodada. | #26 e #34 persistem; #36 continua sem validação live. |
| #25, #31 | Abertas no snapshot de 2026-10-22; análise executiva registrada. | Diff/checks precisam de reconsulta antes de nova recomendação. |
| #16 | Fechada sem merge; era documental e o conteúdo útil foi substituído por registros posteriores. | Não conta como merged; branch correspondente ausente na consulta de 2026-10-22. |
| #27 | Fechada sem merge; código de escopos deriva da #26 já merged; branch conserva apresentação anterior à remoção da lista de scopes na #34 e documentação substituída pela #28. | Não mesclar; `codex/admin-user-scopes` ainda aparece como ref remota associada a PR fechada. Reavaliar exclusão apenas se solicitada. |
| #25 e #31 | Abertas e não mergeable no inventário de 2026-10-22. | Recomendações registradas acima; reconsultar base, diff e checks na próxima rodada. |
| Branches remotas sem PR | Nenhuma encontrada na busca de 2026-10-22. | Os refs listados pertencem a PRs conhecidas, além de `main`; `feat/site-loading-spinners` e `docs/knowledge-search-publication-status` não aparecem. |

## Próximos passos

| Prioridade | Trabalho | Contexto/evidência | Condição de conclusão |
|---|---|---|---|
| Alta | Corrigir os dois defeitos de autorização identificados na #26. | Refresh token conserva `row.scope` em vez dos scopes efetivos; rota REST colapsa `insufficient_scope`. | Correção de runtime com testes de regressão e preservação dos demais grants/contratos. |
| Alta | Restaurar visibilidade dos scopes efetivamente concedidos nos tokens. | #34 removeu sua apresentação, embora a API e o aviso de reconexão ainda dependam deles. | Painel distingue visualmente scopes do token dos scopes ativados pelo administrador e mantém acessibilidade. |
| Alta | Validar reranking #36 em SQL e no corpus live. | Migração/teste SQL e repetição das 11 consultas continuam pendentes segundo os dossiers e a PR. | Teste SQL aprovado, migration remota comprovada e benchmark repetido com resultados comparáveis. |
| Média | Repetir os smokes GET de Homologação em um cliente que consiga concluir o desafio Cloudflare ou identificar uma forma aprovada de bypass de teste. | Em 2026-12-01, raiz e discovery OAuth responderam `403 Cf-Mitigated: challenge`; a aplicação não foi alcançada por essas requisições. | `/` e os metadados OAuth retornam respostas da aplicação, e o protected-resource/challenge OAuth são verificados no host de Homologação. |
| Média | Homologar a identidade no cliente. | Os 10 casos continuam `not_run`/`not_assessed`; renderização/contraste no cliente e sincronização/publicação do pacote do plugin não foram verificadas. | Registrar evidência de renderização e versão instalada antes de marcar a etapa concluída. |
| Média | Validar operações autenticadas MCP. | Os smokes desta publicação foram sem sessão; nenhuma ferramenta autenticada foi chamada. | Executar smoke autenticado quando sessão e segredos do ambiente de teste estiverem disponíveis. |

## Fontes de verdade

1. Pedido atual do usuário e autorização desta tarefa.
2. [`../AGENTS.md`](../AGENTS.md) e `AGENTS.md` ativo do componente afetado.
3. Contratos, arquitetura/ADRs, testes e critérios de aceite canônicos.
4. Código e estado remoto atual; checks/CI e evidência direta de execução/deploy, sempre identificados por SHA/data.
5. Dossiers ativos atualizados com proveniência.
6. Histórico de PRs, comentários, snapshots, branches antigas e legado, somente como evidência contextual.

PR mergeada não prova deployment. Status verde não prova teste de contrato não incluído. Arquivo de migration não prova aplicação. Ausência de teste não prova defeito, mas limita a confiança. Quando as fontes não permitirem conclusão, registrar como inconclusivo e indicar a evidência exata que falta.

## Revisão das PRs abertas — 2026-10-22

Inventário consultado novamente no GitHub em `gmtth/beta-all`: há duas PRs abertas (#25 e #31), ambas documentais e `mergeable: false`. `main` estava em `bd77027ed832f7ecaa17391d4794f71c1485fcd7`. Não revisei PRs merged ou branches sem PR nesta rodada.

| PR | Conteúdo e estado atual | Avaliação e recomendação |
|---|---|---|
| [#25 — registro da publicação da página de feedback](https://github.com/gmtth/beta-all/pull/25) | Altera somente `mcp/movidesk/DOSSIER.md`. Registra merge da #24, sincronização da fonte Sites, v108 e smoke autenticado. O `main` ainda afirma que a mudança está sem commit/PR/merge/publicação. | Corrige uma afirmação comprovadamente desatualizada; nenhuma mudança de aplicação. **Merge recomendado após atualizar/reconciliar a branch**, porque a PR ainda é `mergeable: false`. |
| [#31 — baseline de avaliação da busca](https://github.com/gmtth/beta-all/pull/31) | Atualiza cinco documentos e acrescenta uma tabela com resultados observados nas 11 consultas antes do reranking. A baseline observada continua sendo citada pelo dossier Supabase no `main`, mas o arquivo de resultados da PR não existe no `main`. A PR #42 já integrou um conjunto de avaliação v1 adjudicado em `infra/supabase/evaluations/knowledge-search-v1.md` e uma comparação pós-reranking: houve melhora em 2 consultas, regressão dos alvos em 4 e nenhuma melhora nas demais. | O artefato novo da #42 não substitui os resultados observados pré-reranking da #31, que ainda dão proveniência à comparação; porém, várias atualizações de estado/plano da #31 ficaram superadas pela #42 e por mudanças posteriores em `main`. **Não recomendo merge direto da #31 como está.** Recomendo atualizar e reconciliar os dossiers, preservando a baseline anterior apenas onde ela acrescentar evidência não duplicada; então reavaliar a integração. O reranking permanece sem ganho geral demonstrado. |

**Validações e limites:** consultei metadados e diffs atuais das duas PRs, o `main` em `bd77027ed832f7ecaa17391d4794f71c1485fcd7`, os dossiers MCP/Supabase/Sites e o conjunto de avaliação já integrado pela #42. Não executei testes, migration, consulta live nem smoke; resultados de runtime foram lidos nos registros existentes. A revisão foi somente leitura no produto e nas PRs.

## Conteúdo que se perde ao fechar a #31 sem integrar — 2026-10-22

Revalidei a PR #31 aberta (`codex/knowledge-evaluation-results`, head `1ebae29eddedfc4e9e1850535734dbb083c78aa7`) contra `main` em `0c5cdf74e1d3c2a72d202975880a4ad82fa962f1`. A PR continua `mergeable: false`. Esta é uma avaliação do conteúdo que deixaria de entrar no `main`; fechar a PR, por si só, não apaga o branch nem o diff remoto.

| Conteúdo da #31 | Já está no `main`? | Efeito de fechar sem integrar |
|---|---|---|
| Artefato `docs/plans/knowledge-search-evaluation-2026-10-22.md`: onze perguntas exatas usadas no MCP de produção com `limit=5`, protocolo esperado, posição/resultado observado e interpretação pré-reranking. | Não. O arquivo não existe no `main`. A #42 acrescentou outro arquivo, `infra/supabase/evaluations/knowledge-search-v1.md`, com casos adjudicados e protocolos esperados; ele não conserva as mesmas formulações nem os resultados observados do baseline. O dossier Supabase registra apenas posições-alvo resumidas e aponta para a PR #31. | Perde-se a fonte reproduzível da comparação anterior ao reranking: omissões de status e paráfrase de duplicidade, falso positivo no caso negativo, alvo de reposição ausente, posições parciais de DHCP/entrega e os controles por protocolo exato. A medição pós-reranking ainda pode ser lida no dossier, mas a formulação original das consultas não. |
| Resultado da amostra de 55 tickets. | Não localizei no dossier atual a conclusão completa de que os 55 protocolos já estavam indexados, nenhum foi reimportado e não havia candidato ausente nessa amostra. | Perde-se a evidência de deduplicação e o limite operacional para o próximo piloto de até cinco tickets novos, fechados/resolvidos e ainda não indexados, sem importar para atingir quota. |
| Confirmação documental da importação longa: protocolo `20260918000000203`, registro Movidesk `6667`, 54 trechos, busca do protocolo e conferência da Interação 1 e da Interação 16. | Parcial/divergente. O dossier Supabase registra depois o conjunto de avaliação e o mesmo protocolo como precedente, mas o dossier MCP ainda mantém passos antigos dizendo que a migration/runtime/importação aguardavam conclusão. A confirmação de importação e extremidades da linha do tempo não está consolidada nos trechos ativos consultados. | Perdem-se a atualização que fecharia os passos de ingestão pendentes e a trilha concisa que conecta migration, deploy v107 e conteúdo persistido. Permanecem registros contraditórios no MCP/Supabase. |
| Publicação Sites v107 e fonte `734b4684…`, além de deployment `appgdep_6ad9c1a145cc8191aa8b2ddcf9c04370`. | Não como estado atual; o Sites evoluiu para v112. O dossier atual conserva v103 e v112, mas não localizei o marco v107 no trecho canônico de produção. | Perde-se um marco histórico de publicação, não o estado corrente. A linha “v107 atual” da PR não pode ser integrada literalmente porque está superada. |
| Atualização do índice raiz e dos backlogs MCP/Supabase. | Parcialmente. A #41 reestruturou o dossier raiz e a #42 alterou o dossier Supabase; o patch da #31 parte de estrutura anterior e inclui estados agora obsoletos. | Fechar sem salvamento mantém backlog/documentação contraditórios. Integrar a PR inteira sem reconciliação também é incorreto; o conteúdo deve ser portado seletivamente para a estrutura atual. |

**Conclusão de revisão:** não há perda de código, runtime, migration ou dado de produção ao fechar a #31, pois ela é documental. Há perda de rastreabilidade e reprodutibilidade da baseline pré-reranking, da deduplicação dos 55 tickets e da confirmação da ingestão longa se o conteúdo não for preservado em outro local. Recomendar fechar somente depois de salvar esses itens em documentos ativos atuais; não mesclar a branch inteira sem reconciliação.

**Atualização posterior neste mesmo ciclo:** a PR #25 foi mesclada por squash em `0c5cdf74e1d3c2a72d202975880a4ad82fa962f1`; essa alteração confirma o registro documental da publicação v108 e não afeta o escopo nem a conclusão da #31.

## Desfecho da reconciliação da #31 — 2026-10-22

A evidência exclusiva foi preservada seletivamente nos dossiers atuais e no artefato [`infra/supabase/evaluations/knowledge-search-baseline-2026-10-22.md`](../infra/supabase/evaluations/knowledge-search-baseline-2026-10-22.md). A PR de reconciliação [#43](https://github.com/gmtth/beta-all/pull/43) foi integrada por squash em `main` no commit `2fe83dba56af2a56d1f3dfa0e45a0f833a111b8c`; depois disso, a PR original [#31](https://github.com/gmtth/beta-all/pull/31) foi **fechada sem merge**. Assim, a perda descrita na seção anterior foi evitada para a baseline das 11 consultas, a amostra dos 55 registros e o registro de importação longa. A #31 era somente documental; nenhum código, migration ou dado de produção foi integrado por seu fechamento. A validação live descrita na origem não foi repetida durante a reconciliação.

## Autoridade de integração e Produção (2026-11-27)

Por decisão explícita do usuário, este agente é o único autorizado a mesclar PRs do repositório e publicar o Site MCP em Produção. A autorização só se exerce após pedido explícito de merge e revisão independente satisfatória; um pedido de push não é gatilho. Após integrar, confirmar SHA em `main`, validar o estado integrado e publicar exatamente esse SHA em Produção, com smoke e registro da evidência. Implementadores mantêm a responsabilidade de publicar Homologação. Esta decisão atualiza a regra anterior de modo somente leitura: revisão de código continua somente leitura; merge e publicação em Produção são as únicas exceções operacionais, delimitadas no [`AGENTS.md`](AGENTS.md). Nenhum merge/deploy foi executado nesta atualização documental.

## 2026-12-01 — Revisão, integração e publicação da PR #67

A PR [#67 — tornar Homologação o alvo explícito](https://github.com/gmtth/beta-all/pull/67) foi revisada após a correção e integrada por squash. A revisão final cobriu o head `c734b46b296e0633f5b03f36f5e3b28e8e7ba2b0` contra a `main` em `c80952c8a78dc9fb7e98be554206f85041751dd2`; a comparação mostrava 8 commits à frente e nenhum atrás. Não havia reviews ou threads pendentes nem status checks/workflows configurados.

**Achado corrigido antes do merge:** `scripts/sync-sites-checkout.mjs` chamava `realpathSync` sem importá-la. A falha fazia a sincronização válida de ambos os alvos terminar com `realpathSync is not defined`. Depois de acrescentar o import, os testes revelaram duas expectativas antigas (`Simulação:`) incompatíveis com a saída atual que informa alvo e URL; elas foram ajustadas para conferir as origens canônicas de Homologação e Produção.

**Verificações:** `node --check scripts/sync-sites-checkout.mjs`, `node --check scripts/run-sites-workflow.mjs`, `node --check scripts/sites-environments.mjs`, `git diff --check` e `node --test scripts/tests/sites-sync.test.mjs scripts/tests/windows-env.test.mjs` passaram; suíte de scripts 6/6. O build Vinext do checkout Sites também concluiu.

**Integração e Produção:** merge por squash em `main`, SHA `117c1d0a39c3d3d3f9f03a92a33f88cb46288584`. O Site `appgprj_6a7e4b46e0488191bf0e58066ab738d6` permaneceu ativo e público em `https://beta-mcp.thngrns.chatgpt.site`. Após sincronizar a árvore integrada, o helper Sites criou o commit-fonte `8aaa88473f853848496a2e321d306b3c74a12e8a`; a versão 118 (`appgprj_6a7e4b46e0488191bf0e58066ab738d6~appgver_8444725e25708191b81b29ced89dca88`) foi publicada no deployment `appgdep_6b0f1299741c819185feb74b31e2c855`, com status `succeeded`.

**Smokes pós-deploy:** `/`, `/.well-known/oauth-authorization-server`, `/.well-known/openid-configuration` e `/.well-known/oauth-protected-resource` retornaram HTTP 200. `POST /mcp/` sem bearer retornou HTTP 401 e um challenge `WWW-Authenticate` com `resource_metadata` apontando para o protected-resource do mesmo host. Nenhuma chamada autenticada a ferramenta foi feita.

> O inventário abaixo é um snapshot anterior à PR #69 e não descreve o estado atual das dependências. A revisão e o audit posteriores estão registrados na seção “Revisão, merge e publicação da PR #69”.

**Inventário de dependências do build:** consulta `npm audit --omit=dev` no checkout Sites da versão 118, fonte `8aaa88473f853848496a2e321d306b3c74a12e8a`; lockfile canônico em `mcp/movidesk/package-lock.json`, blob Git `14e78eb47f459b901af8026595f77ded75afb726` na árvore integrada. O resumo do npm contém 11 grupos de pacotes vulneráveis (2 críticos, 5 altos e 4 moderados), com várias advisories por pacote. `@modelcontextprotocol/sdk` e `zod` são dependências diretas usadas pelo Worker; `js-yaml` é direta, mas não localizei import dela em `app/`/`worker/`. Os demais pacotes listados são transitivos no grafo. Não tratei a ausência de import direto de um pacote transitivo como prova de não alcançabilidade.

| Pacote instalado | Gravidade do grupo | Dependência | Advisories e classes reportadas | Correção indicada pelo audit |
|---|---|---|---|---|
| `cross-spawn@7.0.6` | Crítica | Transitiva via SDK (também aparece no ESLint de desenvolvimento) | [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) — injeção ao executar batch files no Windows | Disponível; versão corrigida indicada pela advisory: 7.1.0 |
| `proxy-addr@2.0.7` | Crítica | Transitiva via Express/SDK | [GHSA-jqcg-44mw-7w3h](https://github.com/advisories/GHSA-jqcg-44mw-7w3h) — spoofing de IP com subnet IPv4-mapped IPv6 mal configurada | Disponível; a advisory corrige em 2.0.8 |
| `@hono/node-server@2.1.1` | Moderada | Transitiva via SDK | [GHSA-rmxm-3fg6-px4f](https://github.com/advisories/GHSA-rmxm-3fg6-px4f) — double decode em `serveStatic`; [GHSA-jpvv-r467-5p4w](https://github.com/advisories/GHSA-jpvv-r467-5p4w) — backslash bypass de controle por caminho; [GHSA-qv5m-9pm6-hqp3](https://github.com/advisories/GHSA-qv5m-9pm6-hqp3) — crash em `ECONNRESET` durante upgrade WebSocket | Disponível no grafo |
| `@modelcontextprotocol/sdk@1.30.0` | Alta (4 altas, 2 moderadas) | Direta; importada pelo Worker | [GHSA-22jm-h49p-29qw](https://github.com/advisories/GHSA-22jm-h49p-29qw) — isolamento de tasks; [GHSA-46jr-4wx8-v453](https://github.com/advisories/GHSA-46jr-4wx8-v453) — exaustão de memória na validação HTTP; [GHSA-rvq5-wwqv-78pq](https://github.com/advisories/GHSA-rvq5-wwqv-78pq) — validação de audience de bearer; [GHSA-f897-62hf-6gxq](https://github.com/advisories/GHSA-f897-62hf-6gxq) — limite de body/batch HTTP; [GHSA-6prh-2h8m-c8cw](https://github.com/advisories/GHSA-6prh-2h8m-c8cw) — redirects cross-origin no client; [GHSA-6qxp-vccf-f47h](https://github.com/advisories/GHSA-6qxp-vccf-f47h) — OAuth client envia credenciais ao servidor escolhido pelo MCP | Disponível em 1.32.2, atualização sem major segundo npm; exige revisão dos transportes usados |
| `body-parser@2.3.0` | Alta | Transitiva via Express/SDK | [GHSA-27r3-jxmh-p828](https://github.com/advisories/GHSA-27r3-jxmh-p828) — DoS com bytes finais após body comprimido | Disponível no grafo; confirmar versão resolvida na correção |
| `fast-uri@3.1.2` | Alta (7 altas, 2 moderadas, 2 baixas) | Transitiva por AJV no SDK e tooling | [GHSA-v2hh-gcrm-f6hx](https://github.com/advisories/GHSA-v2hh-gcrm-f6hx), [GHSA-7p8r-x3mc-p8w7](https://github.com/advisories/GHSA-7p8r-x3mc-p8w7), [GHSA-f65p-4m7j-42xc](https://github.com/advisories/GHSA-f65p-4m7j-42xc), [GHSA-fph4-wmhf-6fwf](https://github.com/advisories/GHSA-fph4-wmhf-6fwf), [GHSA-jqff-g426-hqxp](https://github.com/advisories/GHSA-jqff-g426-hqxp), [GHSA-4c8g-83qw-93j6](https://github.com/advisories/GHSA-4c8g-83qw-93j6), [GHSA-qw65-cvwx-89v3](https://github.com/advisories/GHSA-qw65-cvwx-89v3), [GHSA-hrr3-gc8f-f4qj](https://github.com/advisories/GHSA-hrr3-gc8f-f4qj), [GHSA-w74x-v6f9-j3xg](https://github.com/advisories/GHSA-w74x-v6f9-j3xg), [GHSA-xhq7-xmqj-769h](https://github.com/advisories/GHSA-xhq7-xmqj-769h), [GHSA-333x-w4r6-6crp](https://github.com/advisories/GHSA-333x-w4r6-6crp) — confusão de host, SSRF, authority/scheme injection e normalização URI | Disponível no grafo |
| `hono@4.13.2` | Moderada (9 moderadas, 1 baixa) | Transitiva via SDK | [GHSA-gqvv-2mrq-wpjv](https://github.com/advisories/GHSA-gqvv-2mrq-wpjv), [GHSA-g6gw-c38x-mqfc](https://github.com/advisories/GHSA-g6gw-c38x-mqfc), [GHSA-crvj-82cr-hjcx](https://github.com/advisories/GHSA-crvj-82cr-hjcx), [GHSA-hxh3-vqpv-xpqv](https://github.com/advisories/GHSA-hxh3-vqpv-xpqv), [GHSA-5r4p-p66f-jhc7](https://github.com/advisories/GHSA-5r4p-p66f-jhc7), [GHSA-4m76-xfj5-7975](https://github.com/advisories/GHSA-4m76-xfj5-7975), [GHSA-h7mg-cq63-vhpq](https://github.com/advisories/GHSA-h7mg-cq63-vhpq), [GHSA-46wx-v44x-9hh2](https://github.com/advisories/GHSA-46wx-v44x-9hh2), [GHSA-4h7h-rv7c-7m2v](https://github.com/advisories/GHSA-4h7h-rv7c-7m2v), [GHSA-3gg2-335m-rxc6](https://github.com/advisories/GHSA-3gg2-335m-rxc6) — path/middleware bypass, DoS, XSS, CSRF e validação | Disponível no grafo |
| `ip-address@10.5.0` | Moderada | Transitiva via `express-rate-limit`/SDK | [GHSA-rpw4-54j3-4h4q](https://github.com/advisories/GHSA-rpw4-54j3-4h4q), [GHSA-2vr4-cq9g-pvrc](https://github.com/advisories/GHSA-2vr4-cq9g-pvrc), [GHSA-j6r3-76f7-8jcv](https://github.com/advisories/GHSA-j6r3-76f7-8jcv), [GHSA-h3mg-xc3c-68pw](https://github.com/advisories/GHSA-h3mg-xc3c-68pw), [GHSA-rxp7-6hxx-x8q5](https://github.com/advisories/GHSA-rxp7-6hxx-x8q5) — classificação de IP/subnet, SSRF e custo de parsing | Disponível no grafo |
| `js-yaml@4.3.1` | Alta | Direta; sem import encontrado em `app/`/`worker/` | [GHSA-2883-xcg3-v3hh](https://github.com/advisories/GHSA-2883-xcg3-v3hh) — CPU excessiva com fontes merge vazias | 4.3.2, atualização patch |
| `qs@6.15.3` | Moderada | Transitiva via Express/body-parser/SDK | [GHSA-x5fp-wj9c-mxmx](https://github.com/advisories/GHSA-x5fp-wj9c-mxmx), [GHSA-4mjr-xmp4-gh2g](https://github.com/advisories/GHSA-4mjr-xmp4-gh2g), [GHSA-6pq8-jhm2-2vcw](https://github.com/advisories/GHSA-6pq8-jhm2-2vcw) — parsing de arrays e DoS | Disponível no grafo |
| `zod@3.25.76` | Alta | Direta; importada pelo Worker | [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) — exaustão de memória em coleções com restrições de tamanho | `4.6.7`; atualização major (v3 → v4) segundo npm |

Os advisories de SDK/Zod incluem caminhos diretamente usados pelo runtime, então não concluo que todos os achados sejam somente ferramentas de build. `cross-spawn` é específico de Windows/batch, e o cenário de `proxy-addr` exige determinada configuração de trust subnet; a alcançabilidade de cada advisory ao código implantado ainda precisa de triagem. O PR #67 não alterou dependências e nenhuma correção de pacote foi aplicada.

## 2026-12-01 — Revisão e merge da PR #68

A PR [#68 — consolidar o README e documentar o fluxo Sites](https://github.com/gmtth/beta-all/pull/68) foi revisada após a correção de uma gravação truncada e normalização dos fins de linha. Revisão final contra `main` em `8cbecf3a873c228feeaaa4111cc766f5a1c80790`, head aprovado `a8304175cb15f6c706e5f907db6f5986fe3c6b1f`. O escopo contém apenas documentação: README raiz, dossiers e referências MCP/Sites, e remoção do README duplicado de `mcp/movidesk/`. Comparei os documentos longos com a base após normalizar finais de linha: as instruções MCP preservavam o conteúdo, com uma troca de link; o dossier MCP preservava o histórico, com atualização do estado/link e registro de verificação Sites. O diff final normalizado ficou restrito às alterações pretendidas, sem remoções materiais fora da consolidação.

A PR estava 15 commits à frente e zero atrás da base; GitHub reportou `mergeable=true`. O status combinado não tinha checks configurados, não havia reviews nem threads pendentes. Para esta mudança documental, conferi o diff completo, conteúdo consolidado, referências relativas e estado dos Sites; `git diff --check` passou na preparação da PR. Não executei testes de aplicação, pois nenhum código foi alterado. A PR foi integrada por squash em `main` no commit `1ec1f55cb3f71f59f5c283ccfba08498fbf526ee`; a comparação posterior confirmou o commit como head de `main`. Nenhuma configuração ou publicação Sites foi alterada nesta revisão.

## 2026-12-01 — Revisão e integração das PRs #70 e #71

**PR #70 — registro da revisão da #68:** somente documentação em `revisor/DOSSIER.md`. A branch original tinha base antiga (`1ec1f55…`) e divergira da `main` após #69/#73; como o mesmo dossier já continha atualizações posteriores, não integrei a cópia antiga. Reapliquei apenas o registro histórico da #68 sobre o dossier corrente, preservando integralmente as seções e evidências já existentes. Comparei a árvore reconciliada com a `main`: a diferença final ficou limitada ao registro da #68 e à normalização do fim de arquivo. A branch reconciliada `e30100e031b32cbbbbd72cbe20fc87850904527a` ficou limpa/mergeable e a PR foi integrada por squash em `f97dd83f3094a314ecd633725f174aaa9559a55a`.

**PR #71 — coordenação com subagentes:** somente `AGENTS.md` e `DOSSIER.md` raiz; não muda runtime ou comportamento de produto. A orientação limita delegação a frentes com ganho material, exige briefing, respeito às autoridades do agente coordenador, isolamento de escrita e revisão integrada pelo agente responsável. Verifiquei que, ao remover somente o novo bloco do `AGENTS.md` e a nova referência do `DOSSIER.md`, ambos os arquivos da branch correspondiam exatamente à `main` anterior à PR #71; portanto, a reconciliação preservou o conteúdo completo atual e acrescentou somente as mudanças revisadas. A branch reconciliada `45460aa5bf176fa2c16ea6620f1b66c01df846b2` ficou `ahead` da base, sem commits atrás; a PR foi integrada por squash em `a9142ca34568a2596ae808cf2ec9c4e517273a14`.

**Verificações e limites:** ambas as PRs não tinham reviews, comentários ou threads pendentes; nenhum check-run/status check estava configurado. Os diffs finais ficaram em documentação, sem alteração de código que justificasse suíte de runtime ou publicação Sites. A busca atual encontrou apenas a PR #72 aberta, fora deste escopo. Nenhum deploy foi necessário ou executado para as #70/#71.


## Revisão da PR #75 — Plano de evolução da Beta para Íris (2026-12-02)

**Escopo e estado remoto:** revisei o head b645b58279f640f0abcb4df6922173ba7d4e9c8d contra a main aaff401cbf7de133b7a3ebc671527b76c0407206. PR [#75](https://github.com/gmtth/beta-all/pull/75) permanece aberta e em rascunho; GitHub reporta mergeable: true, 53 commits à frente, nenhum atrás, 10 arquivos alterados (1.991 adições e 8 remoções). Nenhuma review, comentário ou thread pendente; não há checks/status de CI configurados.

**Superfícies:** além dos planos e da cópia integral dos requisitos, a PR altera o dossier raiz e do plugin, corrige duas contagens de skills (19 → 20), atualiza o manifesto local de 1.0.18 para 1.0.21, acrescenta 17 linhas ao protocolo canônico e amplia o validador estrutural com verificações de marcadores e link direto para o protocolo. Nenhum SKILL.md, fluxo MCP, ferramenta, escopo, integração ou arquivo de runtime MCP foi removido ou alterado. O diff de protocolo é aditivo; as remoções materiais são atualização de data/versão/contagens e uma linha em branco no dossier raiz. A matriz do plano cobre explicitamente as seções numeradas §1–§43 do documento-fonte.

**Achado documental — estado contraditório:** em docs/plans/iris-evolution.md, a seção “Estado conhecido e limite do plano” diz “Nenhuma funcionalidade de Íris foi implementada.” Entretanto, o protocolo nesta mesma PR já recebeu regra de conteúdo não confiável e uma síntese da identidade Íris; os dossiers da PR registram essas mudanças como fatias parcialmente aplicadas. A frase pode induzir leitores a acreditar que nenhuma regra já entrou no pacote. Corrigir para distinguir “fatia instrucional inicial aplicada” de “fases/funcionalidades completas”.

**Risco de processo e validação, não regressão funcional demonstrada:** a execução parcial da identidade é registrada como Fase 4, mas o estado do plano ainda deixa a Etapa 0 em andamento e a Fase 1 em auditoria; o próprio plano condiciona Fases 3–4 à estabilização da Fase 2. A divergência precisa ser reconciliada no status/plano e não avançar silenciosamente para fatias dependentes. A revisão estática não encontrou remoção de comportamento nas skills, e o protocolo preserva explicitamente precedência, evidência, autorização, estilo e capacidades existentes. Ainda assim, o protocolo altera instruções que afetam respostas; a semântica em cliente, acionamentos diretos/indiretos e consistência entre ambientes não foram validados.

**Qualidade dos testes/evidência:** a PR relata 7 testes Python do plugin, validação de 21 skills/21 links e cinco marcadores de identidade, 26 casos de roteamento, 152/152 testes MCP e build aprovado. Esses resultados são registros da PR, não execução independente nesta revisão; o GitHub não apresenta checks configurados. O teste positivo novo constrói o protocolo sintético a partir das próprias constantes REQUIRED_PROTOCOL_RULES/REQUIRED_IDENTITY_RULES, então pode continuar passando se os marcadores implementados mudarem juntos com a fixture; é evidência de funcionamento do validador, mas não uma especificação independente do conteúdo esperado. O teste pgTAP Supabase foi pulado por indisponibilidade de Docker conforme registrado. A cópia dos requisitos foi adicionada integralmente (1.294 linhas) e não há deleções desse arquivo; a comparação do SHA com o anexo original é declarada pela PR, mas não foi reproduzida nesta sessão.

**Conclusão:** não identifiquei perda funcional concreta nas mudanças atuais. Não concluo “sem regressões”: a alteração é principalmente instrucional e não houve avaliação comportamental no cliente, e há um status factual contraditório no plano. Recomendo corrigir a frase desatualizada e reconciliar a ordem/status das fases antes de marcar a etapa como concluída; manter a PR em rascunho enquanto os gates de cliente e validações pendentes não forem feitos. Nenhum teste, merge ou deploy foi executado nesta revisão.


## Nova revisão da PR #75 — atualização incremental (2026-12-02)

**Head e estado:** revalidei a PR [#75](https://github.com/gmtth/beta-all/pull/75) no head `522567cbee0292f5696410a656a7277cd43de6fd`, contra `main` `aaff401cbf7de133b7a3ebc671527b76c0407206`. A branch está 90 commits à frente, nenhum atrás; 17 arquivos, 2.830 adições e 7 remoções. GitHub reporta `mergeable: true`, mas a PR segue em rascunho. Não há reviews, comentários, threads, checks ou statuses configurados.

**Delta desde a revisão anterior:** a atualização acrescenta casos/tabelas de avaliação e um gate estrutural para identidade, auditoria de gravações internas MCP e mais testes de `beta_record_feedback`, incluindo a flag desligada. O arquivo MCP novo contém somente testes; não houve alteração do runtime MCP, ferramentas, escopos, integração ou escrita em produção. A maior parte do restante é documentação, protocolo instrucional, manifestos e validadores locais. O protocolo afeta respostas do plugin; por isso, ausência de alterações em código MCP não equivale a validação comportamental completa.

**Achados ainda abertos:**

1. **Status do plano contradiz o trabalho registrado.** `docs/plans/iris-evolution.md` ainda informa Fase 1 em auditoria e afirma que nenhuma funcionalidade de Íris foi implementada. A mesma PR já adiciona regras de identidade e conteúdo não confiável ao protocolo, catálogo/validadores da Fase 5 e auditoria MCP das Fases 7–8 nos dossiers. Reconciliar estado e ordem das fases antes de usar o plano como guia atual.
2. **Versão obsoleta no modelo de avaliação.** `plugins/beta/tests/iris-identity-human-evaluation-template-v1.md` preenche a versão do plugin como `1.0.25`, enquanto o manifesto nesta PR está em `1.0.27`. Como o template serve de evidência de homologação, deixar a versão como campo a preencher ou atualizá-la para a versão realmente avaliada; não presumir que o exemplo continuará válido.
3. **Novo teste de feedback fora do comando padrão documentado.** `mcp/movidesk/tests/feedback-tools.test.ts` não aparece no comando de verificação padrão de `mcp/movidesk/AGENTS.md`; o `npm test` do pacote roda build e apenas `tests/rendered-html.test.mjs`. A PR registra execução manual do conjunto combinado (115/115), mas o novo teste não protege o caminho padrão de futuras revisões. Incluir o teste em comando canônico/script dedicado.

**Preservação e verificação:** o diff completo segue sem remoção de skills, roteamento, handoffs, ferramentas ou contratos MCP. As remoções são atualizações de versão/contagens e uma linha vazia; a cópia dos requisitos foi adicionada, sem deleções. A PR registra 16 testes Python do plugin, 115/115 no conjunto MCP combinado, lint direcionado e `git diff --check`; não executei esses comandos nesta revisão e o GitHub não apresenta CI. Os dez cenários de identidade continuam `not_run`; validação semântica/humana, carregamento no cliente, YAML integral e teste Supabase não foram comprovados. O validador do gate confere presença de texto de evidência, não a autenticidade ou suficiência semântica dessa evidência; o modelo documenta a necessidade de avaliação humana.

**Conclusão:** não identifiquei perda funcional concreta no código ou contrato MCP nesta revisão estática. Ainda não é possível declarar a PR sem regressões: protocolo novo altera comportamento esperado do plugin sem avaliação em cliente, e há inconsistências documentais e uma lacuna no comando de regressão. A recomendação permanece manter em rascunho até reconciliar esses pontos e completar as validações previstas. Esta revisão não alterou a PR #75, não executou testes e não publicou nada.

## Re-revisão da PR #75 — inventário Beta–Íris e estado atual (2026-12-02)

**Head e estado remoto:** revi a PR [#75](https://github.com/gmtth/beta-all/pull/75) no head 544d80dc72714de563c07997ef6e05b9b6cc0f0d, contra a main aaff401cbf7de133b7a3ebc671527b76c0407206. Segue aberta, em rascunho e marcada mergeable: true; GitHub informa 98 commits, 24 arquivos, 4.095 adições e 1.016 remoções. Não há reviews, comentários de issue, threads ou checks/status no head atual.

**Escopo e comportamento:** a atualização mais recente acrescenta o inventário estático versionado de 15 famílias Beta–Íris e três verificações estruturais. As três skills de ClickUp (beta, beta-anl-clickupchecklist, beta-anl-qatestes) exigem agora prévia integral, aceite explícito vinculado ao destino/payload e revalidação antes da escrita. Essas alterações são instrucionais e mudam o comportamento esperado do plugin; não há alteração em runtime MCP, autorização OAuth, ferramentas, banco, produção ou chamadas ClickUp. A inspeção do diff normalizado entre a base e as skills não revelou remoções semânticas fora da substituição necessária do fluxo antigo de autorização pelos novos gates; contratos de escopo, seleção do checklist, limite de escrita, leitura, paginação, estados e handoffs permanecem.

**Achados e lacunas acionáveis:**

1. **P2 — versão errada no modelo de evidência humana.** O template plugins/beta/tests/iris-identity-human-evaluation-template-v1.md ainda sugere 1.0.25, mas o manifesto e o dossier atualizado indicam 1.0.29. Se usado como está, o registro pode atribuir avaliação à versão errada. Trocar por campo neutro a preencher em cada rodada ou por valor explicitamente versionado no momento da avaliação.
2. **P2 — regressão MCP fora do comando canônico.** O novo mcp/movidesk/tests/feedback-tools.test.ts não consta do comando padrão em mcp/movidesk/AGENTS.md; npm test executa build e somente tests/rendered-html.test.mjs. A PR relata a suíte combinada, mas não há check no GitHub que garanta que este teste seja repetido. Incluir o arquivo no comando/script padrão de regressão.
3. **P2 — estado/dependência da Fase 9 pouco reconciliados.** O cabeçalho do plano mantém Etapa 0 em andamento e Fase 1 em auditoria, enquanto registra a Fase 9.1 como resultado concluído. A Fase 9 declara como dependência identidade e contratos estabilizados; os dez casos de identidade continuam not_run e a validação comportamental no cliente segue pendente. O inventário é explicitamente estático e não migra nada, mas o plano deve esclarecer se é uma exploração antecipada da Etapa 0 ou se os gates/dependências da Fase 9 foram considerados satisfeitos.

**Preservação e evidência:** o inventário não remove nem renomeia IDs, endpoints, scopes, schemas, enums, flags, conectores ou dados; classifica esses contratos para preservação. Os dossiers raiz, plugin e MCP foram comparados como atualizações aditivas/estado: não encontrei perda material de histórico, embora a versão corrente do manifesto no dossier do plugin tenha sido corrigida para 1.0.29. O template de relatório mantém gate not_assessed e os casos de identidade seguem not_run. A PR declara 24/24 testes Python do plugin, 3/3 casos estruturais do inventário, validadores aprovados e suíte MCP 152/152; não executei testes nesta revisão. Esses registros são evidência da descrição da PR, não checks de CI. Os testes de aprovação ClickUp verificam presença/ordem textual das instruções e os metadados dos nove cenários; não simulam o conector nem comprovam execução do fluxo em cliente. Nenhum objeto ClickUp, ambiente remoto ou Produção foi consultado/alterado.

**Conclusão:** não identifiquei perda funcional concreta nas skills ou alteração de runtime nesta revisão estática. Isso não prova ausência absoluta de regressão: os novos gates ClickUp são mudanças comportamentais não homologadas em cliente, os casos semânticos de identidade continuam sem execução e não há CI no head. Recomendo manter a PR em rascunho até corrigir os registros de versão e comando MCP, reconciliar a sequência da Fase 9 e executar validação conversacional nos clientes suportados. Não marquei ready, não fiz merge, não executei testes nem publiquei.

## Revisão atual das PRs abertas — 2026-12-02

### PR #75 — plano e migração de identidade Beta → Íris

**Estado remoto:** revisei o head `a8e552e01dd693d8fa50539144599d1fc45bc5be` contra `main` `aaff401cbf7de133b7a3ebc671527b76c0407206`. A PR [#75](https://github.com/gmtth/beta-all/pull/75) permanece aberta, em rascunho e `mergeable: true`; contém 107 commits, 31 arquivos, 4.396 adições e 1.026 remoções. Não há reviews, comentários, threads ou checks/status de CI configurados. O número de commits é histórico da branch; o diff efetivo contém 31 arquivos.

**Comportamento e preservação:** a alteração muda rótulos públicos para Íris e mantém os identificadores técnicos `suite-beta`, `beta`, `$beta`, pastas/IDs de skills, host/scopes OAuth, ferramentas, schemas e dados. As três skills ClickUp passam a exigir prévia e aprovação explícita vinculada ao destino/payload antes de escritas orientadas por skills; os testes adicionados são estruturais/sintéticos e não demonstram comportamento no cliente nem bloqueiam chamadas diretas ao conector. Não encontrei remoção comprovada de contrato de runtime MCP; o único arquivo MCP de código é um teste novo (`mcp/movidesk/tests/feedback-tools.test.ts`).

**Achados que impedem considerar a PR pronta:**

- **P2 — versão fixa obsoleta no modelo de avaliação humana:** `plugins/beta/tests/iris-identity-human-evaluation-template-v1.md` preenche “Versão do plugin” com `1.0.25`, enquanto o manifesto candidato no mesmo head é `1.0.34`. Ao copiar o modelo para avaliar o candidato atual, a evidência pode ser registrada com uma versão incorreta. Usar campo vazio/“registrar versão observada” ou atualizar o valor documentado antes de usar o modelo.
- **P2 — teste de feedback ausente das invocações canônicas:** os comandos de suíte em `mcp/movidesk/AGENTS.md` (linhas 143 e 190) não incluem `tests/feedback-tools.test.ts`, embora a PR adicione esse arquivo e registre cobertura do feedback no dossier MCP. Assim, seguir os comandos documentados não exercita as novas proteções. Incluir o teste nos comandos pertinentes e confirmar a evidência correspondente.

**Verificações e decisão:** a PR declara resultados de testes locais nas descrições/dossiers, mas não os reproduzi nesta revisão; o GitHub não apresenta CI. O relatório de prontidão e os 10 casos de identidade mantêm corretamente o estado `partial`/`not_run`, sem afirmar homologação ou elegibilidade para release. **Não mesclar neste estado:** corrigir os dois pontos, revalidar os testes documentados e retirar o estado draft; então revisar o novo head. Não publiquei nem criei release.

### PR #79 — atualização do dossier do Revisor

**Estado remoto:** PR [#79](https://github.com/gmtth/beta-all/pull/79), head `f054aba864e9850e0b0eb2170a5af8274c0cb627`, base `main` `aaff401cbf7de133b7a3ebc671527b76c0407206`; 5 commits à frente, 0 atrás, um arquivo (`revisor/DOSSIER.md`), 52 adições e 4 remoções. Aberta, não draft e `mergeable: true`; sem reviews/comentários/threads/checks.

O diff preserva os registros antigos e acrescenta histórico de revisão do head anterior da #75. Esta atualização registra a revisão do head corrente acima e deixa explícito que os snapshots de `544d80d` ou anteriores foram supersedidos. Trata-se de documentação do Revisor, sem alteração de produto ou runtime; o diff final deve ser rechecado após este commit antes do merge.

**Fonte:** diff completo, lista de arquivos, manifestos/documentos do head da #75, comandos de teste documentados em `mcp/movidesk/AGENTS.md`, metadados das PRs e estado de `main` consultados em 2026-12-02. Esta revisão foi somente leitura para o produto; nenhum teste foi executado nesta sessão.

## Resultado do merge da PR #79 — 2026-12-02

A PR documental #79 foi integrada por squash após a revisão do seu head final `55a37588bdbb4334d6816409272ba942c9e7504f`. Merge confirmado no GitHub em `c096087d59c6a10fd40d13f50a56b6b09841be47`, agora head de `main`. A mudança contém somente `revisor/DOSSIER.md`; `git diff --check` passou antes da atualização, sem testes de produto ou publicação.

A PR #75 não foi integrada: seus dois achados documentais continuam pendentes e, após o merge da #79, a base registrada na PR #75 ficou desatualizada. Revalidar mergeabilidade e o diff atualizado depois que a branch for corrigida.

## Estado após o merge da PR #80 — 2026-12-02

A PR documental [#80](https://github.com/gmtth/beta-all/pull/80), que registra o merge da #79, foi integrada por squash no commit `fe52bd168b8768cec753f8c3ad33a665e2c0fd94`; esse SHA foi confirmado como head da `main`. O escopo foi apenas `revisor/DOSSIER.md`, sem alteração de produto ou publicação.

Na consulta seguinte, a #75 era a única PR aberta: head `a8e552e01dd693d8fa50539144599d1fc45bc5be`, ainda draft, com dois commits da `main` ausentes após os merges #79/#80. O GitHub reportava `mergeable_state: clean`; isso não resolve os achados documentais da revisão e não torna a PR pronta para merge.

**Decisão do usuário (2026-12-02):** os registros de revisão serão mantidos em `revisor/DOSSIER.md`; commits diretos ficam autorizados somente para a pasta `revisor/`, para evitar PRs criadas apenas para publicar pareceres ou registrar o merge de uma atualização do próprio dossier. A alteração das regras globais será formalizada em PR; demais caminhos continuam sujeitos ao fluxo normal.

## Formalização da atualização direta do dossier — 2026-12-02

A PR [#81](https://github.com/gmtth/beta-all/pull/81) foi mesclada por squash no commit `9c95fd213e70b5f1d9ccc54a503b3d1f898bd339`. Ela atualiza `AGENTS.md` e `revisor/AGENTS.md` para autorizar commits diretos exclusivamente em `revisor/DOSSIER.md`, com base limpa/atualizada, diff limitado, histórico preservado e verificação `git diff --check`. Alterações nas instruções ou fora do dossier continuam pelo fluxo de PR.

Este registro do merge é feito nesta pasta autorizada; não abrir outra PR somente para registrar a integração da PR #81. A PR #75 permanece em rascunho e requer correção dos dois achados já descritos e atualização de sua base antes da próxima revisão.

## Re-revisão da PR #75 — 2026-12-02

**Estado e escopo:** revisei novamente a PR [#75](https://github.com/gmtth/beta-all/pull/75), head `d6286ac03409a375f95d94bb910243a1c9bd1cb3`, contra a base atual `8584b203f05a4c0bdea7263557c365ce82e8184a`. GitHub informa `open`, fora de draft, `mergeable_state: clean`, 108 commits na branch, 33 arquivos alterados (4.411 adições/1.029 remoções). A comparação contra a base está 108 à frente e 0 atrás. Não há reviews, comentários, check-runs nem statuses de CI.

**Correções confirmadas desde a revisão anterior:** o template humano já não fixa a versão `1.0.25`; instrui a consultar o manifesto e o teste estrutural impede valor de versão hardcoded. O novo `feedback-tools.test.ts` agora consta dos comandos canônicos em `mcp/movidesk/AGENTS.md` e no README raiz. A numeração e as dependências das Fases 9–12 estão reconciliadas no plano. Os dois achados anteriores estão resolvidos nesta revisão.

**Achado documental remanescente:**

- **P2 — conclusão da Fase 12 conserva status de draft contraditório:** `docs/plans/iris-final-review-v1.md` termina afirmando que “a PR #75 permanece rascunho”, e `test_iris_migration_compatibility.py` fixa essa frase. A PR está agora fora de draft e a própria descrição registra que saiu desse estado. A conclusão pode representar corretamente o snapshot da Fase 12, mas o relatório não identifica o head/data daquele snapshot; hoje parece contradizer o estado atual. Marcar explicitamente o status como histórico (com data/SHA) e ajustar o teste para validar essa delimitação, ou remover o status operacional do relatório e manter o estado atual apenas no dossier do Revisor.

**Comportamento e validações:** os identificadores técnicos `suite-beta`, `beta` e `$beta`, contratos OAuth/MCP e dados continuam preservados no diff consultado. As exigências de aprovação ClickUp são mudanças em instruções das skills, não enforcement transacional; não encontrei nova perda de capacidade no diff. A PR declara 30/30 testes do plugin, 117/117 da suíte MCP, build/validadores e `git diff --check` do delta recente; não reproduzi esses testes. O GitHub não apresenta CI. Os gates humanos/clientes, OAuth, YAML oficial, pacote e marketplace continuam `not_run`/parciais; não há base para release ou publicação.

**Recomendação:** os dois achados anteriores foram corrigidos; recomendo reconciliar também a frase histórica da Fase 12 antes do merge. Não fiz merge nesta solicitação de revisão. Fonte: diff completo/lista de arquivos, comparação base-head, metadados/statuses GitHub, template, manifestos, plano e instruções de teste consultados em 2026-12-02.


## Correção e merge da PR #75 — 2026-12-02

A PR [#75](https://github.com/gmtth/beta-all/pull/75) foi atualizada após a revisão e integrada por squash. O GitHub confirmou o merge no commit `a37c6ae98e709911afcf2d8d34b2312c1a865bff`; head da branch da PR: `2e60381e618bf3295bb709816beac3f7e4d052cc`. A correção alterou somente `docs/plans/iris-final-review-v1.md` e `plugins/beta/tests/test_iris_migration_compatibility.py`: a conclusão da Fase 12 agora identifica o snapshot de `29d8c8784f8eaf7cb383809853adfef16e24cd83` e distingue o status histórico de rascunho do estado operacional atual; o teste protege essa distinção.

**Verificação independente nesta revisão:** teste estrutural focado 5/5; suíte Python completa do plugin 30/30; `git diff --check` passou no delta da correção. O diff adicional foi de 2 arquivos, 4 inserções e 2 remoções. GitHub reportou PR aberta, fora de draft e mergeable antes do merge; não havia checks ou CI. A PR está agora fechada como merged. Nenhuma validação em cliente, chamada remota, release, marketplace ou Produção foi executada; o merge documental não declara gates do produto aprovados.

**Preservação:** não houve alteração de runtime nesta correção. O conteúdo prévio da PR foi integrado integralmente por squash; nenhum arquivo ou seção dos dossiers foi substituído por esta revisão. Este histórico é aditivo e mantém os snapshots anteriores como evidência histórica.


## Revisão da PR #82 — identidade visual da Íris — 2026-12-02

**Estado remoto:** consultei a PR [#82](https://github.com/gmtth/beta-all/pull/82) no head `ff5ecb191300e0c8347da7df95e212eafb4c6e58`, contra `main` em `c49900215eb3278d41f57f19881de23ec3826c85`. Está aberta, fora de draft, `mergeable: true`, um commit à frente e nenhum atrás; 97 arquivos alterados (221 adições, 96 remoções). Não há reviews, comentários, threads, check-runs ou statuses no head.

**Escopo e preservação:** a PR atualiza os assets do plugin e das 21 skills, cores e metadados; manifesto `1.0.35`→`1.0.36`. Verifiquei o patch de todos os 21 `SKILL.md`: cada um altera somente `metadata.version` em +1; prompts, roteamento, instruções e IDs técnicos não mudam. O teste novo compara mapeamentos, cópias locais e PNGs; o diff não mostra perda de comportamento funcional.

**Achado P2 — contraste da variante pequena não validado:** o arquivo `iris-wireframe-small.png` é traço branco com fundo transparente e passa a ser `icon_small` de todas as 21 skills e `composerIcon` do plugin. Inspecionei os sete assets centrais; não houve renderização real no cliente. Em tema claro, o traço pode ficar invisível se o host não aplicar um fundo de marca. O plano de evolução exige avaliar contraste, acessibilidade e compatibilidade em tema claro/escuro antes de aceitar a aplicação visual; esse critério segue sem evidência. A própria descrição da PR marca essa renderização como pendente.

**Verificações e decisão:** a descrição da PR informa 33 testes Python, validadores de skills/roteamento e inventário visual aprovados; não executei esses comandos nesta revisão. GitHub não apresenta CI/checks. Os testes estruturais verificam caminhos, dimensão, cópias, cores e mapeamento, mas não contraste nem legibilidade em cliente. **Não mesclar ainda:** confirmar a aparência do `icon_small`/`composerIcon` em tema claro e escuro no cliente suportado ou fornecer variante com contraste garantido; depois revisar o head atualizado. Não publiquei/sincronizei o marketplace nem alterei Produção.


## Desfecho da PR #82 — merge solicitado pelo usuário — 2026-12-02

Após o parecer acima, o usuário solicitou explicitamente o merge. A PR [#82](https://github.com/gmtth/beta-all/pull/82) foi integrada por squash no commit `5a64bf81ce92f8187f55c870a413e80c31d893b9`, com head `ff5ecb191300e0c8347da7df95e212eafb4c6e58`. O pedido de merge não altera a limitação registrada: a renderização/contraste do `icon_small` e do `composerIcon` continua sem homologação no cliente, especialmente em tema claro. A PR não alterou runtime MCP nem foi sincronizada no marketplace; nenhuma publicação ou deploy foi executado.

## Revisão da PR #83 — identidade visual da Íris — 2026-12-02

**Estado remoto:** a PR [#83](https://github.com/gmtth/beta-all/pull/83) está aberta, fora de draft, com head `480aa7d22e69e14cab4ef24ee91229c4184dee41`, base declarada `ba3f4ef6a67e54a4e4a04c355fdc1c2420145145`, três commits e 123 arquivos (+434/−218). O GitHub informa `mergeable: false`; o head não tem status checks. A `main` inclui a #82 e seus registros posteriores, ausentes da base comum da #83. A simulação de merge identificou **74 conflitos**, incluindo este dossier raiz, `plugins/beta/DOSSIER.md`, `docs/plans/iris-evolution.md`, o manifesto, instruções/metadados de skills, assets binários e teste visual. A reconciliação deve preservar o registro e as decisões da #82 junto com as atualizações mais recentes da #83; nenhum desses conflitos foi resolvido nesta revisão.

**Escopo e comportamento esperado:** a PR alinha nomes exibidos e instruções à Íris, atualiza os metadados visuais do plugin e das 21 skills e altera textos de interface do MCP, incluindo página inicial, políticas, painel administrativo, consentimento OAuth e feedback. Na leitura do diff, os trechos de runtime alterados são cópia/apresentação e referências ao favicon; não identifiquei mudança nas decisões de autorização, cliente OAuth, scopes, nomes de ferramentas, schemas, endpoints ou gravações. Os IDs técnicos `suite-beta`, `beta`, `$beta`, `beta_record_feedback`, `movidesk-mcp-app`, caminhos e domínios permanecem. **Não identifiquei perda funcional nos trechos de código consultados**, com a limitação da validação incompleta e da reconciliação pendente.

**Risco/validação visual (P2):** `iris-wireframe.png`, usado pelo logo/composer do plugin e favicon do MCP, é traço branco sobre fundo transparente. Em um host ou tema claro sem fundo de marca, o símbolo pode ficar ilegível. A aplicação visual no cliente e o contraste claro/escuro continuam sem confirmação, embora sejam critérios expressos na Fase 4 do plano. Os ícones coloridos das skills não eliminam esse risco do ícone principal.

**Conciliação documental necessária:** o dossier raiz da branch descreve o candidato como plugin `1.0.37`; o manifesto está em `1.0.38`, e o dossier do plugin registra a transição `1.0.37→1.0.38`. Além disso, os dossiers da branch divergem dos registros da #82 em `main`. Ao atualizar a branch, reconciliar as linhas e históricos em conjunto, sem substituir seções ou apagar evidências anteriores.

**Evidência de validação:** a descrição da PR relata 35/35 testes Python do plugin e validadores de skills (21) e roteamento (26) sem erros; os dez cenários de identidade seguem `not_run`/`not_assessed`. O teste Node do MCP não iniciou por ausência de `js-yaml`; o build não iniciou por ausência de `vinext`. Não executei testes. O GitHub não apresenta checks/statuses para o head. A varredura formal Codex Security não iniciou: o conector recusou o caminho do checkout com “requires a non-bare Git worktree with a resolvable HEAD”; fiz leitura estática dos trechos de OAuth/feedback e não encontrei mudança de controle de segurança.

**Publicação/deploy:** Sites informa Produção versão 120 em `https://beta-mcp.thngrns.chatgpt.site` e Homologação versão 9 em `https://beta-mcp-homolog.thngrns.chatgpt.site`. A versão de Produção aponta para o SHA `7dd0f1d164b957de570572ba65df24fd2f4718ea`, que não pôde ser correlacionado ao histórico acessível pelo GitHub (comparação retornou 404); portanto, não confirmei que o deploy reflita a `main` atual. A #83 não está integrada e não publiquei nenhuma versão. A sincronização do plugin marketplace e a inspeção em cliente também não foram executadas.

**Decisão:** não integrar nem atualizar/pushar a branch nesta revisão. A mensagem pediu revisão, publicação, deploy e push, mas não solicitou merge explicitamente; as instruções do Revisor exigem esse pedido separado. Mesmo com pedido de merge, os 74 conflitos, a reconciliação dos dossiers, a legibilidade visual e as validações não concluídas precisam ser resolvidos antes. Não houve alteração de código ou publicação externa; o clone local segue desatualizado em relação à `main` e somente referências Git foram consultadas/atualizadas para comparação.

**Fontes:** metadados/diff/status da PR #83, árvores Git remotas `main` e `codex/iris-visual-identity`, resposta do Sites sobre versões/fontes e dossiers do plano, plugin e Revisor. Revisão somente leitura do produto, em 2026-12-02.

## Re-revisão da PR #83 — reconciliação com a #82 — 2026-12-02

**Estado remoto atualizado:** a PR [#83](https://github.com/gmtth/beta-all/pull/83) segue aberta e fora de draft. Head `9a40fb7138c3ada09ed8fc53c2675493141c0667` (“Reconcile Iris visual identity with main”), base `efb6148541f0aefa3d245bc982128c4e822df054`, 101 arquivos (+291/−200). O head agora é filho direto da base atual, que inclui a PR #82 e o registro anterior do Revisor. GitHub informa `mergeable: true`; a simulação local de merge contra essa base encontrou zero conflitos. A resolução anterior foi, portanto, incorporada; os arquivos da #82 permanecem no ancestral do head e o diff atual contém somente a atualização visual/textual da #83. Não encontrei review, comentário, status ou check-run no head.

**Revisão do novo diff:** comparei novamente dossiers, plano, manifesto, testes e código MCP afetado. As alterações de OAuth e feedback continuam limitadas a textos apresentados; cliente OAuth, scopes, nomes de ferramentas, schemas, endpoints e lógica de autorização/gravação permanecem inalterados. Não identifiquei perda de comportamento nesses trechos. Os ativos e metadados agora configuram os ícones coloridos por skill e o Wireframe como `composerIcon`, `logo` do plugin e favicon do MCP. Nenhum teste foi executado nesta re-revisão; a descrição da PR mantém os resultados previamente declarados e as limitações: Node/build do MCP não iniciaram por dependências ausentes e os dez casos de identidade permanecem `not_run`/`not_assessed`. Não há CI no head.

**Riscos e inconsistências remanescentes:**

- **P2 — contraste do logo principal sem homologação:** em `main`, `logo` apontava para `iris-filled.png`, com contorno escuro. A #83 passa a apontar `logo` e `composerIcon` para `iris-wireframe.svg`, que incorpora traço branco sobre transparência. O símbolo pode desaparecer em superfície clara sem fundo de marca. A leitura dos PNGs confirma a diferença; a aparência real no plugin/MCP depende do cliente e continua sem teste. A Fase 4 do plano exige comparação visual/acessibilidade antes do aceite. O problema potencial da variante branca havia sido registrado na #82; a #83 amplia o uso do asset branco para o logo principal.
- **P2 — instrução de homologação aponta para pacote antigo:** `plugins/beta/DOSSIER.md` apresenta o manifesto atual como `1.0.38`, mas a linha pendente “Homologar os rótulos públicos Íris no cliente” ainda manda atualizar/testar a versão `1.0.37`. Isso não produziria evidência para o candidato atual. Corrigir a referência operacional para `1.0.38` preservando os registros históricos da transição `1.0.36→1.0.37→1.0.38`.
- **Dossier raiz ambíguo:** a linha executiva registra alterações nos textos do portal MCP e, em seguida, diz que “Nenhum runtime ou ambiente publicado foi alterado”. O código-fonte do runtime MCP mudou nesta PR, embora não haja publicação externa. Recomendo explicitar “nenhum runtime foi publicado/implantado” para não confundir código local com ambiente publicado; o dossier do MCP já descreve a alteração como local.

**Decisão:** tecnicamente a PR está reconciliada e mergeável, mas **não recomendo merge ainda** enquanto o gate visual explícito permanecer sem validação e a instrução de homologação apontar para `1.0.37`. A mensagem atual pede nova revisão, não merge. Não integrei, não atualizei a branch e não publiquei. A sincronização do marketplace e o smoke autenticado continuam pendentes.

**Fontes:** metadados, lista de arquivos, status/reviews/comentários e diff atual da #83; comparação Git `main...codex/iris-visual-identity`; leitura visual dos assets principal atual e candidato; dossiers e plano de evolução. Re-revisão somente leitura do produto, em 2026-12-02.

## Correção, merge e publicação da PR #83 — 2026-12-03

A PR [#83 — identidade visual da Íris](https://github.com/gmtth/beta-all/pull/83) foi corrigida após revisão e integrada por squash em `main`, no commit `03bd77202494c75fb32000c11ad94f4d68b4edfb`; head final revisado `62a7931d3284415567f58b246090fc6d9a258fee`. A reconciliação incluiu o `main` corrente e preservou os registros dos dossiers. As correções adicionaram fundo roxo `#69548E` atrás do Wireframe branco no wrapper SVG (mantendo os 6 px transparentes no alto/baixo e o PNG original intacto), teste estrutural para esse fundo, referência de homologação atualizada para `1.0.38` e redação do dossier raiz que distingue código local de runtime publicado.

**Verificações executadas no checkout isolado da PR:** 35/35 testes Python do plugin; validador de skills (21, zero erros); validador de roteamento (26, zero erros); suíte MCP selecionada (77/77); catálogo semântico válido em 13 categorias; build Vinext concluído. O validador dos 10 casos de identidade continua reportando `not_run` e gate `not_assessed`; isso não foi tratado como aprovação visual. GitHub não apresentou CI/check-runs no SHA final.

**Produção:** Sites confirmou o projeto Beta MCP ativo e público. A versão **121** foi salva a partir da fonte Sites `682cd7a783296b3dbed9968ad915d8cb6b1d9f63` e implantada com sucesso no deployment `appgdep_6b113e6acbec81918df541443a04b284`, URL [beta-mcp.thngrns.chatgpt.site](https://beta-mcp.thngrns.chatgpt.site), revisão de ambiente 15; a audiência pública foi preservada. O pacote continha `dist/server/index.js` e `dist/.openai/hosting.json`. Smokes sem sessão: discovery OAuth, OpenID e protected-resource 200; `/iris-wireframe.svg` 200 (`image/svg+xml`, com fundo esperado); `/` e `/admin/users` redirecionaram (307); `POST /mcp/` retornou 401 com challenge para o protected-resource canônico. `/favicon.ico` retorna 404, mas o asset registrado pela aplicação em `/iris-wireframe.svg` está acessível. Não fiz chamada autenticada a ferramenta nem validação visual em cliente. O conector Sites marcou `has_mcp: false`, como já documentado no estado anterior; as rotas customizadas do Worker passaram seus smokes HTTP.

**Limites e pendências:** o primeiro empacotamento falhou porque o wrapper `scripts/run-sites-workflow.mjs` validou uma cópia normalizada da entrada, mas encaminhou a entrada JSON original; o build não chegou a ser executado e faltava `dist/server/index.js`. Reproduzi `npm run build` no checkout, depois passei `cmd.exe /d /s /c "npm.cmd run build"` explicitamente ao helper oficial; build, empacotamento e publicação concluíram. A sincronização do marketplace/plugin e a validação autenticada permanecem pendentes. A revisão é ampla, mas a conclusão de ausência de regressão fica limitada aos arquivos/contratos e testes indicados.

**Fontes:** diff final e metadados da #83; testes/validadores/build executados nesta sessão; manifesto do Site e respostas de versão/deployment; smokes HTTP ao endpoint de Produção. Este registro atualiza somente `revisor/DOSSIER.md` conforme a exceção de commit direto.

## Correção do workflow Sites e atualização dos dossiers — PR #84 — 2026-12-03

A PR [#84 — corrigir o encaminhamento do workflow Sites](https://github.com/gmtth/beta-all/pull/84) foi revisada e integrada por squash em `main`, no commit `ff3ca44e8c3eb87031e1443d956f8daf2c797f46`; head final `d62d79968aa57ad241b1591daaa0baa69aeea19f`. O wrapper agora repassa `validatedInput.inputText` ao helper oficial, em vez da entrada original, preservando a inclusão do build validado. A PR também atualiza os dossiers raiz, MCP e Sites para registrar Produção v121 da PR #83; histórico anterior mantido.

**Validação e limite:** `node --test scripts/tests/*.test.mjs` passou 6/6, cobrindo sincronização dos ambientes e configuração de PATH no Windows. `git diff --check` passou no diff revisado. Não há checks de CI configurados e não foi adicionado teste específico para o repasse de `inputText`; a correção é uma alteração de uma linha e o defeito original foi reproduzido durante o workflow da publicação #83. A PR #84 não altera runtime MCP e não gerou nova publicação.

A lista completa de PRs abertas foi consultada após o merge; nenhuma estava aberta. O item de correção do wrapper foi removido de `## Próximos passos`; seguem pendentes a homologação visual/instalação do plugin e os smokes autenticados MCP. Nenhum teste autenticado ou cliente foi simulado nesta rodada.



## PR #86 — Wireframe transparente e publicação — 2026-12-03

- A PR #86 foi revisada e integrada por squash no commit `04115ca3f3c8bb30048d42f22afd150d8fa3e4f5`. Os arquivos do plugin/MCP usam o PNG anexado (170×159) em wrappers transparentes de 170×170; `interface.brandColor` é branco e os ícones coloridos das skills foram preservados. A suíte do plugin (35 testes), validadores (21 skills, 26 casos de roteamento e 10 casos de identidade estrutural) passaram na branch de implementação; os 10 casos de identidade continuam marcados como não executados/`not_assessed`.
- O runtime MCP foi sincronizado e publicado no Sites de Produção como versão 122, deployment `appgdep_6b11caf0760c8191bcdf0147fea305c8` (`succeeded`), fonte Sites `973ecb1b9518e2f4fdffd36f658db6cabd1f2922`; audiência pública e revisão de ambiente 15 foram preservadas. Build Vinext e empacotamento oficial concluídos.
- Smoke em produção: `/iris-wireframe.svg` e três metadados OAuth/OpenID/protected-resource 200; `POST /mcp/` sem bearer 401 com challenge para o protected-resource canônico. Não houve chamada autenticada a ferramenta nem inspeção visual autenticada do portal. A sincronização/publicação do marketplace do plugin não foi feita; instalação e renderização do ícone dentro do cliente permanecem sem verificação.
- A PR documental #87 atualizou os dossiers raiz, Sites, plugin e MCP para refletir a integração/publicação, sem substituir registros históricos; foi integrada por squash em `2bf31b45161d042dbc59aa1da6702108cc74f5c6`.


## Atualização do pacote webver — 2026-12-04

`Beta-Web.zip` foi reconstruído a partir de `plugins/beta/` v1.0.39 no commit fonte `8821cbc5049bd126c5f457e6eb133f67c7d7116a`; os 194 arquivos foram comparados e os arquivos não-manifesto correspondem byte a byte à fonte. O pacote tem SHA-256 `60622FBDF11040C9AE0F9776FFD32932D8483E9C5FB9BA8EA21ECB1415013B18`. A PR [#88](https://github.com/gmtth/beta-all/pull/88) foi integrada por squash em `main` no commit `25e403bd834799fd66ebe6a52907b1676f72e0bb`; o blob do ZIP em `main` corresponde ao artefato validado. `Beta-MCP.zip` permaneceu inalterado. A instalação e o funcionamento de Beta Web no cliente ChatGPT Web não foram verificados.


## Revisão das PRs abertas #89 e #85 — 2026-12-05

**Escopo e evidência:** revisão somente leitura dos diffs completos, metadados, arquivos alterados, AGENTS/dossiers raiz e componentes, arquitetura/plano de identidade, histórico de validação declarado nas PRs, status/checks do GitHub e threads/reviews existentes. `main` consultada no SHA `fae0cc0032853e8c1d281fb22c2fa0d2aa1f972e`. Não executei testes nesta revisão. Ambas seguem abertas em rascunho; o GitHub indica mergeable, mas não há status/checks, workflows de PR, reviews ou threads de revisão registrados nos heads consultados.

### PR #89 — Consolidar identidade técnica e rótulos da Íris

- **Head/base:** `667004de7ffbc071e8a882a99853650e44e86f27` sobre base `fae0cc0032853e8c1d281fb22c2fa0d2aa1f972e`.
- **Escopo:** move o plugin ativo de `plugins/beta/` para `plugins/iris/`, renomeia plugin/skill/catálogo para `iris`, atualiza branding e pacote web para 1.0.43, e altera o ID MCP de feedback para `record_feedback`. O código preserva `feedback:write`, identidade OAuth, payload, persistência, feature flag, schema/dados Supabase, host e histórico de migrations. A versão textual dos termos mantém o valor `2026-10-22-v2`, preservando os aceites existentes.
- **Achado documental P2 — alteração de snapshots/proveniência:** a PR reescreve arquivos em `docs/migration/source-documents/` e fontes históricas, embora o AGENT raiz mande preservar snapshots/exportações e registrar novas decisões nos documentos ativos. A reconciliação também muda o caminho histórico `legacy/suite-beta/` para `legacy/iris/` no commit de importação citado, sem que essa renomeação histórica esteja demonstrada. Isso enfraquece a rastreabilidade e pode apontar para caminho que não existia naquela data. **Correção mínima:** manter snapshots e paths de origem intactos; registrar a nova marca em documentos ativos e referenciar a origem histórica corretamente. Confiança alta quanto à divergência com a regra; não validei a árvore do commit histórico citado.
- **Risco de integração entre PRs:** a #89 parte da main sem a nova skill `iris-anl-processostrabalho` da #85. Sua árvore renomeia o pacote antigo completo, mas não incorpora essa skill. Integrar #89 e #85 separadamente sem reconciliar caminhos/dossiers pode perder a skill ou ressuscitar `plugins/beta/`. Não aprovar sequência de merges até compor uma árvore que preserve o conteúdo de ambas.
- **Compatibilidade externa:** a mudança de `beta_record_feedback`/identificador intermediário para `record_feedback` não oferece alias; clientes com o nome anterior em cache precisam atualizar/reconectar. A limitação está declarada na PR e o contrato do tool e dos testes foi atualizado, mas invocação em cliente, OAuth/reconexão e publicação não foram validados.
- **Validações declaradas:** plugin Python 37/37, validadores (21 skills, 26 cenários/20 skills/2 transições), validador estrutural de identidade e `git diff --check` passaram; 10 casos semânticos permanecem `not_run`. Build/testes MCP falharam ao iniciar por dependências ausentes (`tsx`, `js-yaml`, SDK MCP); sem instalação. Sem smoke de cliente.
- **Recomendação:** **não integrar ainda**. Reconciliar os registros históricos com o AGENT raiz e coordenar a inclusão da skill e dossier da #85; depois validar cliente/compatibilidade e reavaliar o gate.

### PR #85 — Processos de trabalho (conhecimento ensinado por analistas)

- **Head/base declarados:** `ece836ef91af73285fde34d21930cfc1b53576bd`, base inicial `8821cbc5049bd126c5f457e6eb133f67c7d7116a`; descrição registra sincronização posterior por merge commit `f7588da93f9652404fd924a6b6e3e9f1f6b62711`. GitHub indica mergeable, mas continua rascunho.
- **Escopo:** schema/versionamento permanente de itens, busca lexical, propostas idempotentes e auditadas, ferramentas MCP com `knowledge:read/write`, fila de revisão master, textos legais/consentimento e skill/roteamento. Propostas pendentes não devem entrar na busca publicada; decisões permanecem humanas; processo separa esta fonte dos documentos administrativos e não adiciona arquivos/transcrições/embeddings.
- **Prontidão bloqueada por migration:** as migrations iniciais `20261203130000` e `20261203140000` constam como aplicadas em Produção no dossier da PR. A migration aditiva `20261204100000_harden_work_process_proposals.sql` não está aplicada. Ela corrige a validação da RPC de submissão e muda a busca para não pesquisar/retornar títulos de processo potencialmente específicos; o próprio dossier afirma que o runtime atualizado depende dela. **Não publicar runtime antes de aplicar e conferir essa migration**. Seu rollback restaura as funções anteriores e os achados, portanto precisa ser coordenado com rollback do Worker.
- **Validação pendente:** o patch inclui as migrations e rollback, mas nenhum teste SQL entre os arquivos alterados. O critério arquitetural exige cobertura de RLS/scopes, revisão/versionamento, estados e isolamento. Build/validadores declarados passaram; 10 casos de identidade seguem `not_run`; a API/painel, fluxo OAuth autenticado, propostas e decisão não foram exercitados em sessão real. Scan formal de segurança não inicializou. Isso não demonstra defeito no caminho revisado, mas deixa critérios relevantes sem evidência.
- **Integração com #89:** a skill nova está no caminho antigo `plugins/beta/`; deverá ser preservada e movida/reconciliada para `plugins/iris/` junto com as atualizações de roteamento, testes e dossiers da #89 antes de qualquer merge.
- **Recomendação:** **não integrar/publicar ainda**. Manter a migration de hardening como gate de release, acrescentar/obter evidência SQL e funcional autenticada pertinente e reconciliar a árvore com #89 sem descartar conteúdo.

### Resumo do parecer

Não encontrei perda funcional demonstrável no código de apresentação/feedback da #89 nem no Worker/rotas revisados da #85. Isso não equivale a garantia de ausência de regressão: a #89 tem conflito verificável com preservação de snapshots e risco concreto de perda cruzada com a #85; a #85 ainda depende de migration não aplicada e tem lacunas de validação de banco/fluxo autenticado. Nenhuma mudança, merge, migration ou publicação foi feita nesta revisão.


## Reavaliação da PR #85 antes do merge — 2026-12-07

**Estado revisado:** PR [#85](https://github.com/gmtth/beta-all/pull/85), head `fd43967e6ba3af255259b39e025a1082d6703956`, base `a933656ab7b7da23b80a2f5dcc573d7f105277df`; aberta, pronta para review (não draft), GitHub `mergeable: true`. Nenhum status/check, workflow de PR ou review foi registrado nesse head. A branch local `codex/process-workflows-schema` estava limpa e sincronizada com o head; `origin/main` era ancestral. A PR #89 segue aberta e a reconciliação do caminho do plugin continua pendente.

**Verificações executadas neste head:** `npm test` passou (build Vinext + 19/19 testes de renderização); suíte completa MCP executada via `node --import tsx --test` passou **169/169**; suíte Python do plugin passou **35/35**; validadores de skills (22), roteamento (30 cenários/21 skills/2 transições) e estrutura de identidade passaram; `git diff --check origin/main...HEAD` passou. O validador mantém 10 casos semânticos como `unrun`, com gate `not_assessed`.

**Achados que impedem merge seguro nesta revisão:**

1. **P2 — escopo de cliente não é identidade única.** `normalizeClientScopeKey` remove pontuação e transforma separadores em hífen (`mcp/movidesk/worker/supabase-work-processes.ts:64`); a busca recupera itens quando a chave normalizada coincide exatamente com a chave salva (`infra/supabase/migrations/20261204100000_harden_work_process_proposals.sql:66`). Reproduzi colisão determinística entre os nomes sintéticos distintos `Cliente A/B` e `Cliente A B`, ambos virando `cliente-a-b`. Se dois clientes reais distintos tiverem nomes que colidam, uma consulta pelo nome exato de um pode retornar procedimentos específicos cadastrados para o outro, contrariando o contrato de escopo exato/sem generalização da arquitetura `docs/architecture/processos-de-trabalho-iris.md:99,154`. Não confirmei colisão entre clientes reais; o defeito demonstrável é a ausência de unicidade/integridade no mecanismo de identidade. **Correção mínima:** escopo com identificador estável e único ou um cadastro de chaves canônicas que rejeite colisões/aliases ambíguos; não usar normalização lossy como identidade.
2. **Verificação estática falha.** ESLint direcionado aos arquivos MCP/UI novos terminou com código 1: `app/work-process-admin-panel.tsx:50` (`react-hooks/set-state-in-effect`), `worker/work-process-tools.ts:4` (`McpAuthorizationFailure` não usado) e `:80` (`any` explícito). A descrição da PR reportava ESLint de arquivos MCP, mas essa execução ampliada incluiu o painel e ferramentas novos e encontrou erros. Corrigir e repetir o lint nos arquivos afetados antes de reconsiderar o merge.
3. **SQL comportamental ainda sem execução independente.** Não há teste SQL de processos nos arquivos da PR (o diretório de testes SQL contém apenas o teste de ranking da busca legada); este ambiente não tem Docker, Supabase CLI ou `psql`, então não executei as migrations/funções em banco isolado. A descrição atual da PR relata aplicação da migration de hardening em Produção em 2026-12-06 e sucesso do `db push`/ledger; isso não foi consultado independentemente. Os testes TypeScript usam stores/RPCs simulados e não provam a semântica PostgreSQL de versionamento, atomicidade, grants ou isolamento. Não fiz escrita nem consulta remota ao banco.

**Decisão:** não mesclei. As suítes de runtime passaram, mas o lint falha e o isolamento de escopo por cliente permite colisão reproduzida; falta também evidência de execução SQL dos contratos novos. Reabrir a revisão após a correção do escopo, lint verde e uma validação SQL segura (CI/local isolado ou evidência direta de teste apropriado). A alegação de migration já aplicada fica registrada como informação da PR, não como verificação independente. Merge e publicação MCP não foram realizados.
