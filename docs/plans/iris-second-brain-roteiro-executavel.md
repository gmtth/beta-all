# Roteiro executável do MVP — second brain da Íris

Planejamento de 11/12/2026. Este roteiro detalha os [planos por frente](iris-second-brain-planos-acao.md), o [objetivo funcional](iris-second-brain.md) e a [decisão sobre aprendizado proativo](../architecture/processos-de-trabalho-iris.md#consulta-e-construção-de-contexto). Os passos são planejamento, com estado inicial **pendente de execução**, salvo evidência posterior nos dossiers. IDs servem para coordenar dependências e resultados.

O escopo inclui memória de processos, pergunta proativa, revisão humana, recuperação entre analistas e avaliação/melhoria da busca lexical. Sincronização contínua das fontes e consolidação de padrões de diagnóstico ficam para depois do MVP. Resultados de uma busca isolada ou testes com componentes simulados são evidências parciais.

## Preparação conjunta

- [x] **G01 — preparação desta frente (11/12/2026)** Conferidos `AGENTS.md`, dossiers raiz/Íris/MCP, arquitetura de Processos de trabalho, PRs relacionadas e estado Git. A PR #100 está mesclada no commit `84b3c807125ae88d203a1a209ce8cb6315b244ab`; a busca no GitHub não encontrou outra PR aberta para o second brain. Esta execução parte de `origin/main` no SHA `153a4fb0e55d33374cf9685abaa8ac03c331ef3b`, em worktree exclusiva `C:\Users\service28\.codex\worktrees\iris-second-brain-implementation\Beta 2`, branch `codex/iris-second-brain-implementation`, sem alterações preexistentes. A nova PR concentrará as frentes do MVP; a conclusão de cada etapa continuará condicionada às evidências e gates do componente.
- [ ] **G02** Identificar um responsável de escrita por arquivo. Listar contratos compartilhados entre plugin, MCP, banco e painel antes das alterações. Uma mudança de contrato é combinada entre as frentes que a consomem.
- [ ] **G03** Montar registro comum de execução com ID da tarefa, responsável, estado, dependências, SHA, ambiente, comandos, resultado e link para evidência. Dados reais, segredos e conversas completas não entram nos registros.
- [ ] **G04** Preparar os cenários sintéticos de processo geral, clientes fictícios A e B, exceção, revisão e rejeição. Estabelecer uma conta proponente, uma aprovadora e uma leitora com suas permissões; uma mesma conta autorizada pode exercer papéis compatíveis com a regra de autoaprovação vigente.
- [x] **G05 — ferramentas MCP expostas nesta sessão (11/12/2026)** A lista de ferramentas acessível nesta sessão inclui `work_process_search` e `work_process_submit_proposal`, com scopes documentados `knowledge:read` e `knowledge:write`. Isso confirma exposição das operações no contexto atual, mas não valida o OAuth de cada analista, execução autenticada, gravação ou aprovação. Em 11/12/2026, uma busca autenticada anterior retornou zero itens sem erro; essa chamada isolada não comprova o ciclo ponta a ponta.
- [ ] **G06** Identificar como ligar cliente, MCP, painel e instância efêmera de banco isolada para os testes mutáveis. A base Supabase do projeto é única e de Produção. Se o circuito isolado completo não estiver disponível, executar as partes independentes e registrar exatamente a integração pendente, sem usar fixtures na base real.

## A — Plugin e conversa

**Entrada.** Decisão funcional, contratos MCP existentes, cenários G04 e protocolo de comunicação.

- [x] **A01** Revisados skill de processos, orquestradora, protocolo comum, roteamento, instruções, dossier do plugin e contratos das ferramentas MCP existentes. O fluxo atual já consulta, refina a busca lexical e envia propostas pendentes; a lacuna da primeira fatia era perguntar proativamente quando o conhecimento aprovado fosse insuficiente para a tarefa em curso.
- [x] **A02** Critérios sintéticos definidos para consulta completa/escopada, busca vazia e termos diferentes, insuficiência, conflito, ambiguidade, resposta reutilizável ou pontual e recusa do analista em [`tests/processos-trabalho-acceptance.md`](../../plugins/iris/tests/processos-trabalho-acceptance.md). Cada cenário registra a próxima ação esperada.
- [x] **A03** A skill delimita a lacuna em relação à tarefa e ao contexto recebido e pergunta pelo detalhe que pode mudar a orientação, sem afirmar que conhece o processo inteiro.
- [ ] **A04** Tratar busca vazia com reformulação pertinente. Diferenciar resultado vazio de acesso negado, fonte indisponível e resposta truncada. Dizer o que foi localizado e o que ainda precisa de esclarecimento.
- [x] **A05** A pergunta proativa é específica, uma questão por vez, ligada a uma lacuna que pode mudar a orientação; a resposta pode ser desconhecida ou recusada sem insistência.
- [x] **A06** A resposta é incorporada à tarefa atual como informação fornecida pelo analista, distinguindo-a de orientação compartilhada aprovada; hipótese e resposta incerta não viram regra.
- [x] **A07** Um delta só é proposto como memória compartilhada quando a orientação é clara e explicitamente duradoura, preservando busca relacionada, classificação e escopo de cliente já definidos.
- [ ] **A08** Com escrita autorizada, enviar a proposta pelo contrato existente e comunicar pendência somente após sucesso. Em erro ou permissão ausente, comunicar o estado real. Manter aprovação humana e escopo por cliente.
- [x] **A09** Atualizados o contrato da skill, os cenários sintéticos de roteamento e aceitação e os contadores da skill/plugin. A cobertura comportamental completa e a integração no cliente continuam em A02/A10.
- [ ] **A10** Validação local executada: suíte Python (75/75), validadores de skills (22), roteamento (37) e identidade (10 `not_run`, gate `not_assessed`) sem erros. Permanecem pendentes os cenários comportamentais no cliente e o ciclo autenticado integrado; registrar evidências e limites no dossier do plugin ao executar.
- [x] **A11** PR draft [#106](https://github.com/gmtth/beta-all/pull/106) aberta com escopo do MVP, primeira fatia, testes, limites e frentes dependentes do MCP, painel/Site e Supabase.

**Concluído quando.** Testes estruturais passam, e no cliente a Íris pergunta sobre lacuna real, recebe ensinamento claro e envia proposta pendente corretamente. Cenários de falha, ambiguidade e cliente são observados.

## B — MCP e autorização

**Entrada.** G02, contratos do Worker e critérios de leitura/escrita definidos por A e D.

- [ ] **B01** Inventariar registro e esquema de `work_process_search`, `work_process_submit_proposal` e `knowledge_search`, incluindo limites, paginação aplicável, envelopes, revisão-base e erros.
- [ ] **B02** Traçar da chamada até o banco como token, conta ativa, escopo e cliente são validados. Conferir que autoria é derivada do principal autenticado e que classificação e cliente são aplicados antes da resposta ao modelo.
- [ ] **B03** Executar os testes existentes de ferramentas e clientes Supabase, incluindo leitura negada, escrita negada, falha do serviço, resultado vazio e resposta limitada. Registrar o que usa dependência simulada.
- [ ] **B04** Cobrir lacunas verificadas em testes focados de proposta pendente, repetição segura, revisão-base obsoleta, erro sanitizado, conteúdo geral e cliente específico. Avaliar com D o comportamento real do banco isolado.
- [ ] **B05** Definir, junto de A, como o cliente distingue vazio, falha e acesso insuficiente pelo contrato atual. Caso haja insuficiência demonstrada, desenhar alteração compatível e atualizar os consumidores necessários.
- [ ] **B06** Reproduzir falhas de busca com as consultas e dados de D. Para cada caso, registrar onde o conteúdo foi perdido, se na cópia, tokenização, consulta, filtro ou ordenação.
- [ ] **B07** Corrigir apenas defeitos evidenciados na camada responsável e acrescentar regressão específica. Preservar nomes de ferramentas, limites e metadados usados pelos clientes, salvo mudança de contrato justificada.
- [ ] **B08** Executar suíte MCP pertinente, build e validação do catálogo. Conferir os cenários de autenticação positiva e negativa, limites, fonte vazia e indisponível.
- [ ] **B09** Atualizar dossier MCP e PR da frente com comandos, SHA, contrato e limitações.

**Concluído quando.** Leitura e proposta funcionam com identidade e escopo verificados, falhas são distinguíveis, exceções respeitam cliente e teste integrado comprova o contrato.

## C — Painel e Site

**Entrada.** Contratos B e D, cenários G04 e instruções de `mcp/movidesk/AGENTS.md` e `docs/components/sites.md`.

- [ ] **C01** Inspecionar o componente da fila, rota administrativa, API e testes existentes. Identificar o que já está implementado para paginação, atualização, comparação e decisão.
- [ ] **C02** Desenhar uma matriz de dados que o revisor precisa ver: item e mudança propostos, conteúdo vigente quando houver, escopo, classificação, autoria e estado. Associar cada campo ao retorno real da API.
- [ ] **C03** Validar em ambiente de teste nova proposta, alteração, retirada, aprovação e recusa. Conferir a informação visível, o resultado do clique e a persistência efetiva.
- [ ] **C04** Verificar revisão-base obsoleta, ação repetida, falha do servidor, lista vazia e atualização da fila. A tela deve manter o estado coerente e explicar quando uma ação precisa ser revista.
- [ ] **C05** Testar acesso administrativo permitido e negado e a exibição por classificação e cliente. Avaliar carregamento, navegação por teclado e comportamento em telas menores.
- [ ] **C06** Reproduzir e corrigir somente lacunas verificadas necessárias ao MVP, respeitando o padrão visual existente. Adicionar teste focado quando necessário para impedir a regressão.
- [ ] **C07** Rodar testes de painel, renderização e build apropriados. Com o circuito isolado de G06 disponível, executar teste visual autenticado e registrar o resultado separado dos testes simulados.
- [ ] **C08** Atualizar dossier MCP e evidências de Site; entregar PR com as diferenças entre validação local e validação no ambiente.

**Concluído quando.** Quem tem papel autorizado consegue comparar e decidir uma proposta real de teste; quem não tem acesso é bloqueado; revisão obsoleta e erros não geram confirmação incorreta.

## D — Supabase e qualidade da busca

**Entrada.** G04, contratos B e conjunto de avaliação já documentado.

- [ ] **D01** Inventariar schema, migrations e RPCs de processos e busca, além dos testes pgTAP. Relacionar entidades a proposta, itens, revisão, decisão, classificação e auditoria.
- [ ] **D02** Verificar se o modelo atual representa a nova pergunta proativa usando os mesmos contratos. Identificar uma necessidade concreta antes de propor alteração de schema.
- [ ] **D03** Executar testes existentes na CI com Supabase efêmero e capturar resultado. Conferir privilégios e restrições das RPCs; falha de infraestrutura fica identificada separadamente.
- [ ] **D04** Validar com dados sintéticos geral, dois clientes, pendente, aprovado, recusado, retirado, histórico e revisão concorrente. Cobrir repetição, transação e resposta sem resultados.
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

- [ ] **E01** Consolidar uma matriz com cenário, pré-condição, conta/papel, ação, resultado esperado, evidência, versão e responsável. Identificar quais cenários já têm teste isolado e quais exigem cliente real.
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

As leituras, a matriz de QA, a investigação lexical e a inspeção do painel podem começar juntas. Escritas nos mesmos arquivos, mudanças de contratos e integração de versões são coordenadas. Cada frente conclui seu próprio conjunto de testes antes de solicitar a avaliação integrada.

## Fontes

[Planos por componente](iris-second-brain-planos-acao.md) · [cenários de smoke](iris-project-smoke-scenarios-v1.md) · [avaliação de busca](../../infra/supabase/evaluations/knowledge-search-v1.md) · [regras gerais](../../AGENTS.md) · [dossier raiz](../../DOSSIER.md)
