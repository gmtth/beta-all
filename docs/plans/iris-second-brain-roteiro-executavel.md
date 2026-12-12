# Roteiro executável do MVP — second brain da Íris

Planejamento de 11/12/2026. Este roteiro detalha os [planos por frente](iris-second-brain-planos-acao.md), o [objetivo funcional](iris-second-brain.md) e a [decisão sobre aprendizado proativo](../architecture/processos-de-trabalho-iris.md#consulta-e-construção-de-contexto). Os passos são planejamento, com estado inicial **pendente de execução**, salvo evidência posterior nos dossiers. IDs servem para coordenar dependências e resultados.

O escopo inclui memória de processos, pergunta proativa, revisão humana, recuperação entre analistas e avaliação/melhoria da busca lexical. Sincronização contínua das fontes e consolidação de padrões de diagnóstico ficam para depois do MVP. Resultados de uma busca isolada ou testes com componentes simulados são evidências parciais.

## Preparação conjunta

- [x] **G01 — preparação desta frente (11/12/2026)** Conferidos `AGENTS.md`, dossiers raiz/Íris/MCP, arquitetura de Processos de trabalho, PRs relacionadas e estado Git. A PR #100 está mesclada no commit `84b3c807125ae88d203a1a209ce8cb6315b244ab`; a busca no GitHub não encontrou outra PR aberta para o second brain. Esta execução parte de `origin/main` no SHA `153a4fb0e55d33374cf9685abaa8ac03c331ef3b`, em worktree exclusiva `C:\Users\service28\.codex\worktrees\iris-second-brain-implementation\Beta 2`, branch `codex/iris-second-brain-implementation`, sem alterações preexistentes. A nova PR concentrará as frentes do MVP; a conclusão de cada etapa continuará condicionada às evidências e gates do componente.
- [x] **G02 — responsabilidade e contratos (11/12/2026)** Nesta PR, o agente Codex desta conversa é o único responsável por escrita em todos os arquivos da branch; não há outra worktree editando o mesmo projeto. A divisão por contrato é: plugin (`iris-anl-processostrabalho` e testes) consome busca aprovada e submete proposta; MCP valida principal OAuth, scopes, escopo do cliente, resultado/falha e autoria; Supabase aplica classificação, revisão e estado pendente/aprovado; painel/Site apresenta a proposta e registra decisão master; integração verifica a transferência entre essas camadas. Cada mudança futura permanece no componente canônico e será atribuída a um arquivo/frente antes de editar.
- [x] **G03 — registro de execução (11/12/2026)** Criada a tabela de execução abaixo com ID, responsável, estado, dependências, SHA, ambiente, comandos/resultados e links de evidência. Não inserir segredos, dados de produção nem conversas integrais.
- [ ] **G04** Cenários sintéticos gerais, de dois clientes fictícios, exceção, aprovação, recusa e correção estão preparados em [`plugins/iris/tests/processos-trabalho-acceptance.md`](../../plugins/iris/tests/processos-trabalho-acceptance.md). Provisionar as contas distintas e verificar suas permissões continua pendente; não criar identidade ou dado na base real.
- [x] **G05 — ferramentas MCP expostas nesta sessão (11/12/2026)** A lista de ferramentas acessível nesta sessão inclui `work_process_search` e `work_process_submit_proposal`, com scopes documentados `knowledge:read` e `knowledge:write`. Isso confirma exposição das operações no contexto atual, mas não valida o OAuth de cada analista, execução autenticada, gravação ou aprovação. Em 11/12/2026, uma busca autenticada anterior retornou zero itens sem erro; essa chamada isolada não comprova o ciclo ponta a ponta.
- [x] **G06 — integração MCP→PostgREST (concluída no CI em 11/12/2026)** O run CI #119 (`48855828945`) passou em 8/8 jobs, incluindo provisionamento dos containers temporários no runner, migrations, pgTAP e `tests/work-process-integration.test.ts`. O ciclo confirmou proposta pendente invisível, aprovação por RPC, recuperação em sessão nova, revisão 2 e isolamento por cliente. O defeito de resumo opcional foi corrigido com fallback vazio e regressões pgTAP/TypeScript; o cleanup usa raiz absoluta após mudança de diretório. Isso não cria projeto Supabase cloud de homologação e não valida OAuth real, rota master HTTP, cliente ChatGPT ou conversa real.

## A — Plugin e conversa

**Entrada.** Decisão funcional, contratos MCP existentes, cenários G04 e protocolo de comunicação.

- [x] **A01** Revisados skill de processos, orquestradora, protocolo comum, roteamento, instruções, dossier do plugin e contratos das ferramentas MCP existentes. O fluxo atual já consulta, refina a busca lexical e envia propostas pendentes; a lacuna da primeira fatia era perguntar proativamente quando o conhecimento aprovado fosse insuficiente para a tarefa em curso.
- [x] **A02** Critérios sintéticos definidos para consulta completa/escopada, busca vazia e termos diferentes, insuficiência, conflito, ambiguidade, resposta reutilizável ou pontual e recusa do analista em [`tests/processos-trabalho-acceptance.md`](../../plugins/iris/tests/processos-trabalho-acceptance.md). Cada cenário registra a próxima ação esperada.
- [x] **A03** A skill delimita a lacuna em relação à tarefa e ao contexto recebido e pergunta pelo detalhe que pode mudar a orientação, sem afirmar que conhece o processo inteiro.
- [x] **A04 — limite de resultados reconhecido (11/12/2026)** A skill distingue `hasMore=true` de busca vazia, não afirma completude, refina lexicalmente só com contexto material útil e informa o limite/pergunta pelo detalhe faltante quando não há contexto para refinar ou a nova busca continua limitada. Testes MCP e CI do contrato do Worker passaram; semântica no cliente continua pendente.
- [x] **A05** A pergunta proativa é específica, uma questão por vez, ligada a uma lacuna que pode mudar a orientação; a resposta pode ser desconhecida ou recusada sem insistência.
- [x] **A06** A resposta é incorporada à tarefa atual como informação fornecida pelo analista, distinguindo-a de orientação compartilhada aprovada; hipótese e resposta incerta não viram regra.
- [x] **A07** Um delta só é proposto como memória compartilhada quando a orientação é clara e explicitamente duradoura, preservando busca relacionada, classificação e escopo de cliente já definidos.
- [ ] **A08 — regressão estrutural adicionada (12/12/2026)** A skill já envia proposta pelo contrato existente somente com `knowledge:write`, comunica pendência após sucesso e trata erro/permissão ausente sem alegar registro. Foram ligadas essas condições ao cenário `anl-processo-ensino` e acrescentada regressão estrutural; suíte, validadores e comportamento no cliente ainda aguardam o fechamento da fase. A08 segue aberto até a validação prevista.
- [x] **A09** Atualizados o contrato da skill, os cenários sintéticos de roteamento e aceitação e os contadores da skill/plugin. A cobertura comportamental completa e a integração no cliente continuam em A02/A10.
- [x] **A10 — validação estrutural deste incremento (11/12/2026)** Suíte Python local passou (75/75); validadores de skills (22), roteamento (37), identidade estrutural (10 `not_run`, gate `not_assessed`) e JSON passaram. CI run `48842638551` passou em 7/7 jobs para o commit `6c4e787`. Semântica no cliente e ciclo autenticado entre analistas permanecem pendentes na integração da Fase 1.
- [x] **A11** PR draft [#106](https://github.com/gmtth/beta-all/pull/106) aberta com escopo do MVP, primeira fatia, testes, limites e frentes dependentes do MCP, painel/Site e Supabase.

**Concluído quando.** Testes estruturais passam, e no cliente a Íris pergunta sobre lacuna real, recebe ensinamento claro e envia proposta pendente corretamente. Cenários de falha, ambiguidade e cliente são observados.

## B — MCP e autorização

**Entrada.** G02, contratos do Worker e critérios de leitura/escrita definidos por A e D.

- [x] **B01 — inventário focado na primeira lacuna de busca (11/12/2026)** Conferidos registro, esquema, autorização e limites da `work_process_search`: o input aceita até 10, a RPC suporta até 20 e a resposta anterior não expunha sinal de truncamento. O ajuste em revisão busca um item extra, preserva o limite público e acrescenta `hasMore`; isso não mede recall lexical nem transforma a busca em semântica/híbrida.
- [ ] **B02 — smoke da entrada Worker em Workerd adicionado, execução pendente (12/12/2026)** Além da cobertura do helper OAuth em SQLite/Workerd, `mcp/movidesk/tests/worker-index-workerd.test.ts` foi escrito para compilar `worker/index.ts` diretamente com esbuild, invocá-lo em Miniflare/Workerd com D1 efêmero, pedir `POST /mcp/` sem bearer e verificar `401`, `invalid_token` e zero outbound fetch. O teste ainda não foi executado; seu resultado e até a compatibilidade do bundle com Workerd permanecem não verificados. Adaptadores substituem `cloudflare:workers` e módulos do Vinext não necessários ao caminho MCP. Não valida OAuth autenticado, rota master, identidade/bindings Sites, assets/app-router reais nem cliente ChatGPT. B02 permanece aberto até executar o smoke e cobrir os gates autenticados pertinentes.
- [x] **B03 — testes do MCP em CI (11/12/2026)** O workflow Quality checks, run `48839434647`, passou nos sete jobs, incluindo Node (typecheck, build e testes), regressões do painel (Playwright), Supabase efêmero/pgTAP, plugin, scripts multiplataforma, actionlint e spike MCP v2. A suíte MCP local não iniciou por ausência de `tsx`; `npm ci` foi interrompido sem concluir e sem alteração rastreada. A CI usa doubles locais nos testes MCP e jobs separados; não representa chamada OAuth real nem persistência compartilhada entre componentes.
- [ ] **B04** Cobrir lacunas verificadas em testes focados de proposta pendente, repetição segura, revisão-base obsoleta, erro sanitizado, conteúdo geral e cliente específico. Avaliar com D o comportamento real do banco isolado.
- [x] **B05 — distinção coberta pelo contrato atual (12/12/2026)** `work_process_search` retorna busca sem erro com `structuredContent.results=[]` quando não encontra itens; falha de autorização retorna `isError=true` e `mcp/www_authenticate`, incluindo `insufficient_scope` e o scope requerido; falha técnica retorna `isError=true` com mensagem de indisponibilidade, sem ser apresentada como lista vazia. A skill de Processos já orienta separar busca vazia, falta de autorização e fonte indisponível, além de não concluir que a base inteira foi coberta. Fontes: `mcp/movidesk/worker/work-process-tools.ts`, `mcp/movidesk/worker/oauth-auth-challenge.ts` e `plugins/iris/skills/iris-anl-processostrabalho/SKILL.md`. Não foi necessário mudar o contrato nem os consumidores; a semântica no cliente permanece por validar em C03/C05 e E.
- [ ] **B06** Reproduzir falhas de busca com as consultas e dados de D. Para cada caso, registrar onde o conteúdo foi perdido, se na cópia, tokenização, consulta, filtro ou ordenação.
- [ ] **B07** Corrigir apenas defeitos evidenciados na camada responsável e acrescentar regressão específica. Preservar nomes de ferramentas, limites e metadados usados pelos clientes, salvo mudança de contrato justificada.
- [x] **B08 — validação do contrato hasMore (11/12/2026)** CI `48839434647` passou em 7/7 jobs. Os testes MCP incluem autorização positiva/negativa, scope e cliente, vazio/abaixo/no limite, lookahead e `hasMore` via smoke Streamable HTTP. A suíte local segue não executada por dependência ausente.
- [x] **B09 — registro da etapa hasMore** Dossiers e descrição da PR #106 atualizados com o contrato, resultados, SHA e limites locais/CI.

**Concluído quando.** Leitura e proposta funcionam com identidade e escopo verificados, falhas são distinguíveis, exceções respeitam cliente e teste integrado comprova o contrato.

## C — Painel e Site

**Entrada.** Contratos B e D, cenários G04 e instruções de `mcp/movidesk/AGENTS.md` e `docs/components/sites.md`.

- [x] **C01 — inspeção da fila e da rota (11/12/2026)** A interface já cobre paginação, retry, aprovação com edição da classificação e recusa via Playwright; os testes anteriores interceptavam a API. A rota agora foi separada em handlers com dependências injetáveis, preservando o contrato HTTP e os gates master. Os novos testes unitários exercitam os handlers sem Supabase.
- [x] **C02 — matriz conferida contra contrato e tela (12/12/2026)** A RPC `list_work_process_proposals` retorna os campos abaixo; o Worker valida/mapeia-os, o GET master os expõe em `data`, e o painel apresenta os dados da fila pendente. Nenhum campo requerido para a decisão foi constatado ausente no fluxo atual.

  | Informação para revisão | Retorno da API | Exibição atual | Limite observado |
  |---|---|---|---|
  | Proposta, processo e mudança | `proposal_id`, `target_process_id`, `process_title`, `process_summary`, `change_summary`, `changes[]` | Título, resumos e lista de operações | `process_summary` vazio é omitido na tela; itens aparecem por operação e ordinal. |
  | Item/ação proposta | `operation`, `item_kind`, `target_item_id`, `base_revision_number`, `content`, relacionamento e tipo | Rótulo da operação, tipo, IDs, revisão-base, conteúdo proposto e processo relacionado | Conteúdo proposto é condicional; operações sem conteúdo não exibem esse bloco. |
  | Conteúdo vigente | `base_revision_content` | Conteúdo anterior para item-alvo com revisão-base; texto explícito se indisponível | Nulo é distinto de texto vazio no contrato; conteúdo vigente não se aplica a toda operação. |
  | Classificação e escopo | `classification`, `client_scope_key` | Controles editáveis para `add_item`/`update_item` | Outras operações não apresentam controles de classificação/cliente, coerente com a edição limitada a itens de conhecimento. |
  | Autoria, data e estado | `created_by_email`, `created_at`, `status` | Autoria/data; rótulo fixo “Pendente” | A tela consulta somente `status=pending`, então o rótulo corresponde ao filtro, mas não renderiza o valor retornado. Decisor/data/nota de decisão também vêm na API e não se aplicam à fila pendente. |

  Fontes: `infra/supabase/migrations/20261211100000_default_work_process_proposal_summary.sql` (retorno da RPC), `mcp/movidesk/worker/supabase-work-processes.ts` (validação/mapeamento), `mcp/movidesk/app/api/admin/work-processes/handlers.ts` (GET restrito a master) e `mcp/movidesk/app/work-process-admin-panel.tsx` (apresentação). A matriz confirma o contrato em código, não a experiência integrada autenticada ou persistência real na sessão do cliente; essas validações seguem em C03–C07.
- [ ] **C03** Validar em ambiente de teste nova proposta, alteração, retirada, aprovação e recusa. Conferir a informação visível, o resultado do clique e a persistência efetiva.
- [ ] **C04** Verificar revisão-base obsoleta, ação repetida, falha do servidor, lista vazia e atualização da fila. A tela deve manter o estado coerente e explicar quando uma ação precisa ser revista.
- [ ] **C05** Testar acesso administrativo permitido e negado e a exibição por classificação e cliente. Avaliar carregamento, navegação por teclado e comportamento em telas menores.
- [x] **C06 — estado concorrente da proposta tratado (12/12/2026)** A RPC de revisão usa SQLSTATE `55000` para proposta que deixou de estar pendente, alvo indisponível ou revisão-base desatualizada. O Store agora reconhece somente o campo `code` estruturado `55000` na RPC `review_work_process_proposal`, com leitura limitada a 1 KB e sem expor texto do banco; a rota devolve `409 proposal_state_changed`, enquanto outros erros seguem `503` sanitizados. O painel pede atualização e nova revisão em `409`, reservando indisponibilidade para `503`. Regressões foram acrescentadas ao Store, handler HTTP e teste browser; **a execução fica pendente para o fechamento da fase**. C04 continua aberto para validar repetição, demais estados, UI e fluxo integrado.
- [ ] **C07** Rodar testes de painel, renderização e build apropriados. Com o circuito isolado de G06 disponível, executar teste visual autenticado e registrar o resultado separado dos testes simulados.
- [ ] **C08** Atualizar dossier MCP e evidências de Site; entregar PR com as diferenças entre validação local e validação no ambiente.

**Concluído quando.** Quem tem papel autorizado consegue comparar e decidir uma proposta real de teste; quem não tem acesso é bloqueado; revisão obsoleta e erros não geram confirmação incorreta.

## D — Supabase e qualidade da busca

**Entrada.** G04, contratos B e conjunto de avaliação já documentado.

- [ ] **D01** Inventariar schema, migrations e RPCs de processos e busca, além dos testes pgTAP. Relacionar entidades a proposta, itens, revisão, decisão, classificação e auditoria.
- [x] **D02 — schema atual suficiente para pergunta proativa (12/12/2026)** A auditoria do desenho, migration local e contratos MCP confirmou que a pergunta e a resposta intermediárias pertencem à conversa e não exigem persistência própria; somente orientação duradoura, clara e reutilizável segue como proposta pendente, com autor, escopo de cliente, revisão e decisão humana nos contratos existentes. Nenhuma necessidade concreta de alteração de schema foi encontrada, portanto não foi proposta migration. Evidências: [`processos-de-trabalho-iris.md`](../architecture/processos-de-trabalho-iris.md), `infra/supabase/migrations/20261203130000_process_work_knowledge.sql` e contratos de processos no MCP. Sem consulta ou escrita em Supabase remoto; testes serão executados no fechamento da fase.
- [x] **D03 — Supabase efêmero na CI (11/12/2026)** Quality checks, run #106/ID `48831850775`, iniciou PostgreSQL efêmero, aplicou migrations locais, executou lint SQL e `supabase test db`; o job `Supabase migrations and pgTAP on isolated database` concluiu com sucesso. Essa evidência não consulta nem altera a base de Produção e não liga as RPCs a uma chamada MCP autenticada.
- [ ] **D04 — isolamento de exceções por cliente validado parcialmente (11/12/2026)** No commit `11faff723e490e92ba76e593490de9bd65f893dc`, CI #123 (`48886171483`) passou em 8/8 jobs; quatro asserts pgTAP adicionais verificam que as exceções Alfa/Beta ficam ocultas na busca geral e isoladas pelo escopo correspondente. Restam validar o conjunto integral de estados e operações: pendente, aprovado, recusado, retirado, histórico, revisão concorrente, repetição, atomicidade e ausência de resultados.
- [ ] **D05** Fixar a baseline de busca com versão do runtime, parâmetros, composição acessível da base e data. Usar as 11 perguntas já documentadas, com até cinco resultados, e preservar os rótulos e limites originais.
- [ ] **D06** Com os analistas, acrescentar formulações alternativas para sintomas conhecidos, ambiguidades e controles negativos. Registrar protocolos relevantes, motivo de relevância e fonte de adjudicação, com dados pessoais minimizados.
- [ ] **D07** Para cada pergunta, medir protocolos esperados recuperados, posição, casos relevantes adicionais, resultados inadequados, evidência retornada e latência. Avaliar a resposta da Íris e abstenção em rodada separada. Não tratar a pontuação da busca como certeza.
- [ ] **D08** Reproduzir as falhas por etapa: verificar se a cópia contém o trecho, se a indexação preserva os termos, se a consulta seleciona o caso e se o ranking o coloca no limite. Registrar casos em que os dados mudaram e não permitem comparação direta.
- [ ] **D09** Propor e implementar, em trabalho próprio e quando sustentado por evidência, a menor correção lexical. Comparar antes e depois no mesmo conjunto, com controles de regressão e revisão humana dos resultados.
- [ ] **D10** Se for comprovada necessidade de migration, definir operação, impacto, idempotência, testes de falha, rollback e revisão. Testar em banco efêmero e seguir as regras atuais para qualquer aplicação autorizada.
- [ ] **D11** Atualizar dossier Supabase e avaliação com dados, comandos, versão, limitações e resultados. Entregar PR quando houver alterações atribuíveis à frente.

**Concluído quando.** Testes de estado e autorização passam em banco isolado; a busca foi medida com casos revisados e as alterações demonstram seus efeitos por pergunta, inclusive regressões.

## E — Integração e qualidade

**Entrada.** G04–G06, resultados A–D, versões compatíveis e ambiente integrado isolado.

- [x] **E01 — matriz de integração e limites de evidência (12/12/2026)** A execução final será atribuída ao Codex/Revisor para testes em código/CI; cenários conversacionais exigem participação de analistas com acesso ao cliente. Contas e conteúdos de teste devem ser sintéticos no Supabase efêmero da CI; nenhuma segunda base cloud será criada. Matriz:

  | Cenário | Pré-condição e papel | Ação e resultado esperado | Evidência automatizada já disponível | O que falta / responsável |
  |---|---|---|---|---|
  | Lacuna de processo e pergunta proativa | Analista A; processo fictício incompleto; pacote Íris carregado | Pergunta sem etapa material deve gerar pergunta de esclarecimento, sem inventar processo completo | Casos estruturais de roteamento/aceitação e regras da skill; não equivalem a conversa semântica observada | Executar no cliente com analista; registrar prompt, resposta e versão — Codex + analista |
  | Ensinamento e proposta pendente | Analista A com leitura/escrita; conteúdo reutilizável; revisão master separada | Resposta clara é usada no atendimento e proposta aparece pendente com autoria OAuth | Worker Node com D1 efêmero/RPC allowlisted (CI #135); integração MCP→PostgREST efêmera (CI #119) comprova gravação pendente | Observar autoria e painel por sessão Sites real — Codex + Revisor |
  | Aprovação e recuperação em nova sessão | Analista B; revisor master; proposta pendente | Antes da aprovação B não recupera; após aprovação, B em chat novo recupera conteúdo aprovado | `work-process-integration.test.ts` em CI #119 com contas sintéticas e PostgREST local | Confirmar UX OAuth e ferramenta no cliente autorizado — Codex + analistas |
  | Correção, histórico e escopo de cliente | Processo aprovado; exceções fictícias Alfa/Beta; revisão-base conhecida | Correção cria revisão nova e preserva anterior; busca geral não revela exceções; cliente correto vê só seu escopo | Integração MCP→PostgREST e pgTAP CI #123/#119 cobrem revisão e isolamento | Repetir consultas conversacionais com A/B/cliente ausente; conflitos C06 têm regressões novas ainda não executadas — Codex + analistas |
  | Fila master e decisão concorrente | Conta master autenticada; proposta pendente; duas sessões ou revisão alterada | Aprovação/recusa atualiza fila; estado concorrente retorna orientação para atualizar/revisar, sem falso sucesso ou erro de indisponibilidade | Handler e Playwright anteriores com sessão/API sintéticas (CI #121); novos testes 409 de Store/handler/browser foram adicionados em C06 e aguardam rodada final | Exercitar sessão Sites master e concorrência ponta a ponta — Codex + Revisor |
  | Vazio, falha e falta de permissão | Analista com scope; sem scope; backend indisponível; busca sem correspondência | Vazio não é falha; infra não é ausência; scope insuficiente pede reconexão/permissão sem alegar que consultou | Testes unitários MCP e contrato OAuth cobrem esses ramos; B05 mapeou o envelope | Confirmar o que o cliente expõe ao modelo/analista — Codex + analista |
  | Diagnóstico e cruzamento de fontes | Pergunta sintética e fontes acessíveis/autorizadas relevantes | Consultar fontes pertinentes, cruzar evidências quando mudarem a resposta e citar origem; não chamar fontes irrelevantes | Cenários estruturais do roteador foram acrescentados; avaliação semântica ainda não executada | Avaliar no cliente no gate E09 e na rodada lexical D05–D09 — Codex + analistas |
  | Disponibilidade da entrega | SHA e manifesto/conexão identificados; autorização de publicação conforme AGENTS | Confirmar versão distribuída e operação relevante autenticada antes de afirmar disponibilidade | PR #106 permanece draft; nenhum merge ou deploy deste incremento | F01–F08 seguem separados; só após aceite e autorização — Revisor |

  A matriz distingue CI com PostgREST local, testes unitários/Playwright simulados, execução pelo Worker em Node e validação semântica no cliente; nenhum deles substitui os demais.
- [ ] **E02** Preparar o processo fictício incompleto e duas exceções de cliente em banco efêmero. Confirmar que a conexão e o painel apontam para esse circuito antes de executar operações de teste.
- [ ] **E03** Na conta proponente, pedir a execução do processo sem informar a etapa faltante. Registrar o trecho retornado e verificar que a Íris pergunta pela informação necessária.
- [ ] **E04** Responder com uma orientação duradoura clara e verificar que a Íris a usa no atendimento e envia a proposta. Conferir autoria, estado pendente e conteúdo no painel. Antes da aprovação, a consulta de conteúdo vigente não deve mostrar a proposta como aprovada.
- [ ] **E05** Aprovar com conta autorizada e conferir revisão, autoria, decisão e data. Repetir com recusa e confirmar que o conteúdo recusado não aparece como vigente.
- [ ] **E06** Em outra conta e chat novo, formular a pergunta com outras palavras. Verificar a orientação vigente e a rastreabilidade. Consultar com cliente A, cliente B e cliente ausente.
- [ ] **E07** Propor correção, revisar e aprovar. Confirmar nova versão, manutenção do histórico, tratamento de proposta baseada em versão antiga e ausência de alteração indevida.
- [ ] **E08** Testar acesso ausente, conta sem escrita, usuário sem papel de aprovação, indisponibilidade, timeout, repetição e analista que não sabe responder. Conferir comunicação e estado final.
- [ ] **E09** Executar questões de diagnóstico com e sem dados discriminantes. Avaliar recuperação de casos, uso de evidência, perguntas e conclusão separadamente. Um precedente não confirma por si a causa do caso atual.
- [ ] **E10** Para cada defeito, registrar reprodução mínima e atribuir à frente correta. Após correção, repetir o cenário e seus casos relacionados no SHA final.
- [ ] **E11** Consolidar parecer de aceite com cenários aprovados, falhas, não executados e evidências. O aceite exige o conjunto crítico completo, com pendências explicitadas.

**Concluído quando.** O ciclo entre pessoas e chats passa no circuito isolado e a avaliação das respostas tem resultados rastreáveis e revisados.

## F — Ambientes, distribuição e disponibilidade

**Entrada.** Inventário G05/G06 e parecer E11 para entrega final.

- [ ] **F01** Inventariar pacotes, manifesto, endpoint, ferramentas descobertas, ambiente Sites e versão dos componentes disponíveis para cada cliente do piloto. Registrar origem e data de cada verificação.
- [ ] **F02** Conferir o procedimento vigente do Sites, os manifests de Produção e Homologação e a separação entre runtime e banco. Para teste mutável, confirmar banco efêmero e credenciais de teste próprias.
- [ ] **F03** Conferir instalação ou atualização do pacote do plugin, redescoberta de ferramentas e autorização das contas em ambiente autorizado. Registrar eventuais limitações específicas de cliente.
- [ ] **F04** Integrar mudanças por PRs próprias e coordenar dependências. Em cada PR, reunir revisão, verificações, compatibilidade, limitações e estratégia de recuperação pertinente.
- [ ] **F05** Para Homologação, seguir o procedimento do projeto quando houver pedido explícito de publicação. Registrar versão, origem, deployment, audiência, manifesto e smokes pertinentes.
- [ ] **F06** Para merge e Produção, seguir a autoridade do Revisor e o gatilho definido no `AGENTS.md` vigente. Confirmar SHA integrado e destino antes de sincronizar e publicar o estado correspondente.
- [ ] **F07** Confirmar a versão distribuída ao cliente, conexão, autenticação e descoberta do conjunto de ferramentas. Executar a operação relevante que for autorizada no destino e registrar limites.
- [ ] **F08** Atualizar dossiers e PR com evidência separada de commit, push, merge, publicação e disponibilidade. Registrar procedimento de retorno à versão anterior quando aplicável.

**Concluído quando.** Versões e conexão consumida são identificadas e a operação relevante foi observada no cliente autorizado, com estados de entrega comprovados separadamente.

## Pontos de integração e sequência

| Dependência | Verificação necessária |
|---|---|
| A07–A08 ↔ B01–B05 | A skill usa os estados e erros reais do contrato. |
| B02/B04 ↔ D03/D04 | Escopo de cliente, identidade e estados se mantêm da ferramenta até o banco. |
| C02–C05 ↔ B/D | O painel exibe dados de revisão existentes e decisões reais da API. |
| D05–D09 ↔ B06–B07 | Correção da busca deriva de casos reproduzidos e é medida com o mesmo conjunto. |
| A–D + G06 → E02–E11 | O teste integrado usa versões compatíveis, dados fictícios e ambiente isolado. |
| E11 + F01–F04 → F05–F08 | Revisão e distribuição seguem os resultados e autorizações aplicáveis. |

## Registro de execução

| ID/data | Frente e responsável | Estado, dependências e SHA | Ambiente, comando e resultado | Evidência/limite |
|---|---|---|---|---|
| EXEC-A-01 — 2026-12-11 | Plugin/conversa; Codex desta conversa | Concluída no commit `834cf4a`; PR draft #106; base `153a4fb` | Windows, worktree exclusiva. `python -m unittest discover -s tests -v` (75/75); validadores de skills (22), roteamento (37) e identidade (10 `not_run`/`not_assessed`); JSON e `git diff --check` passaram. | Contrato e cobertura estrutural locais aprovados. Comportamento do modelo no cliente continua sem avaliação. [Dossier Íris](../../plugins/iris/DOSSIER.md#próximos-passos) |
| EXEC-B-01 — 2026-12-11 | MCP, painel e Supabase efêmero; Codex desta conversa | Testes de componente concluídos; integração no cliente pendente; commit testado `834cf4a8b6acfddd1daff16fb1c5c42eb6ed1081`, PR #106 | Quality checks run #106 (`48831850775`): sete de sete jobs passaram, incluindo Worker/build, pgTAP em banco efêmero e regressão Playwright do painel. Tentativa local de testes MCP não iniciou sem `node_modules`; dependências não foram instaladas. | CI valida componentes em jobs separados; Worker e painel usam stores/mocks nos testes descritos. Nenhum ciclo OAuth entre analistas ou runtime conectado ao Postgres efêmero foi validado. [Execução CI](https://github.com/gmtth/beta-all/actions/runs/48831850775), [workflow](../../.github/workflows/quality.yml), [dossier MCP](../../mcp/movidesk/DOSSIER.md#próximos-passos) |
| EXEC-C-01 — 2026-12-11 | Integração MCP/PostgREST/Supabase local em CI; Codex desta conversa | G06 concluído no commit `bd75bacac2fa4852473d39d63837fed96ffe81a0`, PR #106 | Quality checks run #119 (`48855828945`): 8/8 jobs passaram; migration/pgTAP e ciclo MCP→PostgREST executaram em containers temporários do runner GitHub. Typecheck, build e 22 testes renderizados também passaram localmente; o teste integrado local foi pulado sem configuração Supabase. | Nenhum projeto Supabase cloud de homologação foi criado. Ainda não prova OAuth/D1 do Worker, rota master autenticada nem conversa real entre analistas. [Execução CI](https://github.com/gmtth/beta-all/actions/runs/48855828945), [workflow](../../.github/workflows/quality.yml) |
| EXEC-C-02 — 2026-12-11 | Handler HTTP da fila master; Codex desta conversa | Concluído no commit `3c5097523925890eb5bc6f79ec03441242e9eac0`; PR #106 | CI run #121 (`48858421512`): 8/8 jobs passaram, incluindo Node/typecheck/build, migrations/pgTAP, browser e MCP/PostgREST. Local: seis testes focados; `npm test` build + 22 renderizados; Playwright 4/4; `git diff --check` passou. | Os testes do handler simulam sessão/papel/store e verificam 401/403, autoria server-derived, validação e erro sanitizado. Não cobrem OAuth/D1 real, Site headers nem banco remoto. Nenhum projeto cloud de homologação foi criado. [Execução CI](https://github.com/gmtth/beta-all/actions/runs/48858421512), [Dossier MCP](../../mcp/movidesk/DOSSIER.md#próximos-passos) |

As leituras, a matriz de QA, a investigação lexical e a inspeção do painel podem começar juntas. Escritas nos mesmos arquivos, mudanças de contratos e integração de versões são coordenadas. Cada frente conclui seu próprio conjunto de testes antes de solicitar a avaliação integrada.

## Fontes

[Planos por componente](iris-second-brain-planos-acao.md) · [cenários de smoke](iris-project-smoke-scenarios-v1.md) · [avaliação de busca](../../infra/supabase/evaluations/knowledge-search-v1.md) · [regras gerais](../../AGENTS.md) · [dossier raiz](../../DOSSIER.md)
