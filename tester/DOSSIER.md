# Dossier do Tester — Íris

## Second Brain — benchmark isolado, 2027-01-02

O gerador compara a função atual e a proposta em PostgreSQL descartável, com corpus sintético, paridade ordenada e EXPLAIN ANALYZE interno. O teste ACL restaura a definição e permissões em transação. Os tempos e limitações constam do [relatório](../docs/plans/iris-second-brain-performance-2027-01-02.md). A CI executa o experimento somente no Supabase local descartável.


O [checklist de promoção](../docs/plans/iris-release-readiness-20270102.md) distingue fixtures de identidade e aceite nativo. Os testes de autorização não demonstram autenticidade de headers na borda.

**Aceite HML.** O [registro independente](../docs/plans/supabase-hml-acceptance-20270102.md) separa observação master e fixtures.

## Second Brain — fixture lexical v1 2027-01-02

O novo teste [SQL sintético](tests/supabase/second_brain_lexical_v1.test.sql) mede recuperação na RPC com fonte isolada e verifica limites, classificação e negativos. A execução é restrita ao banco descartável da CI. O [protocolo](../infra/supabase/evaluations/second-brain-lexical-v1.md) separa ranking e comportamento conversacional.

## Second Brain — regressão de diagnóstico, 2027-01-02

Testes novos cobrem SQLSTATE permitido e desconhecido, corpo inválido ou grande, fluxo travado, vazio repetido, cancelamento e propagação ao erro MCP sem mensagens do provedor. Os testes focados passaram localmente e a CI da PR deve validar o conjunto. O circuito de leitura HML e os limites de aceite humano estão no [roteiro](../docs/plans/iris-second-brain-runtime-qa-2027-01-02.md).
## Second Brain — identidades sintéticas, 2027-01-02

O novo teste `second-brain-multi-identity.integration.test.ts` exercita sessões MCP separadas, proposta pendente, recusa de escrita sem escopo, revisão 401/403 sem acesso ao store, aprovação por suporte/master, rejeição e exceção por cliente exato. A rede é restrita ao PostgREST de loopback da CI. O teste carregou localmente e rejeitou URL não local com o gate ativo. Sem Supabase descartável local, a execução funcional depende da CI. Identidades e autorizações são injetadas e não comprovam OAuth real ou conversa no ChatGPT. A regressão do avaliador offline cobre fonte específica sem cliente e fonte geral válida.

A CI [53323289128](https://github.com/gmtth/beta-all/actions/runs/53323289128) passou 9/9 no SHA `ecb407f4952be9ceeb929577f1de610d64ea010b`. O log do job de integração mostra a execução e aprovação dos dois testes MCP/PostgREST, incluindo o novo circuito. A execução local anterior sem gate foi um skip.


**PostgreSQL isolado, 2027-01-02.** O ensaio adicional com migrations reais e dados sintéticos verificou ACL, plano interno e rollback. Resultados e limites estão na [evidência](../docs/plans/supabase-usage-postgres-evidence-20270102.md). O aceite autenticado HML permanece pendente.

O [plano de aceite HML do painel Supabase](../docs/plans/supabase-admin-hml-acceptance.md) separa validação autenticada de testes simulados. A leitura interna de external_id para ordenação e content para octet_length foi confirmada pelo coordenador. A RPC não retorna seus valores. Após integração, registrar versão, SHA, papel e respostas agregadas sanitizadas. Nenhum aceite real foi executado nesta etapa.

### Revisão de testes do painel Supabase — 2027-01-02

O [CI da #268](https://github.com/gmtth/beta-all/actions/runs/53314260266) no SHA `c73613b9` e o [CI da #271](https://github.com/gmtth/beta-all/actions/runs/53316329285) no SHA `1c3e346f` passaram 9/9. A #271 depende da #268. Os logs confirmam 182 e 195 verificações pgTAP, respectivamente, em banco efêmero. Na #271, os testes das RPCs v1/v2 passaram com ACL, search_path, tamanho físico, texto UTF-8, amostra parcial e origem vazia. A primeira execução da #271 tinha contagem de plano pgTAP incorreta, corrigida antes do CI aprovado.

As duas execuções de navegador registraram 24 casos aprovados, incluindo o painel em 390 e 1200 px e recuperação de erro. São testes com API simulada. Os testes TypeScript cobrem autorização do handler, erros sanitizados e validação de quota e amostras. Não constituem aceite autenticado no Sites.

Uma sondagem local com fetch simulado confirmou 8 chamadas upstream para 8 requisições concorrentes no cache frio, zero chamadas adicionais no cache quente, expiração em 60 s e falhas não armazenadas. A deduplicação de chamadas simultâneas permanece uma melhoria possível. O teste de sondagem não é uma regressão permanente na suíte.

Após integração serial e CI no novo SHA, verificar a UI autenticada como master em HML, erros e visibilidade para não master. Registrar versão Sites e evidência real quando autorizadas. As migrations no projeto compartilhado e a configuração de quota dependem da sequência do Revisor. Nenhum teste mutável foi executado no banco compartilhado. Ver [checklist de integração](../docs/plans/supabase-capacity-integration-checklist.md).

### Regressões de pessoa e criação de chamado — 2027-01-02

Novos testes sintéticos cobrem formatos do ID retornado, divergências de vínculos sem valores sensíveis, leitura mínima na edição, bloqueio de criação/promoção de agentes, preservação do cliente e classificação limitada de erros de criação de chamado. A [matriz HML](../docs/plans/iris-person-ticket-hml-validation.md) registra condições de teste e rollback. A aceitação real do provedor continua dependente de confirmação nativa.



### Vínculo global explícito de pessoa — 2027-01-02

O teste sintético `movidesk-person-global-services.test.ts` cobre o schema e o POST com acesso global explícito e lista vazia, proíbe propagação e mantém a validação de serviços no modo restrito. Os testes existentes de vínculos permanecem intactos. A execução local dos testes focados aprovou 8 casos; a aceitação pelo provedor depende de reteste autorizado em Homologação.



## Resumo e escopo

O Tester organiza a fonte única dos testes em `tester/tests/`, mantém evidências de execução e trabalha com o Revisor. As regras normativas estão no [AGENTS do Tester](AGENTS.md) e no [AGENTS raiz](../AGENTS.md).

## Estado e decisões

Em 2026-12-30, a centralização foi implementada na [PR #242](https://github.com/gmtth/beta-all/pull/242). Os arquivos de teste e apoio foram movidos para `tester/tests/`, com ajustes de caminhos e comandos. O código funcional continua nos componentes. A validação de banco permanece restrita ao ambiente temporário isolado da CI.

## Fontes e execução

Os testes ficam em `tester/tests/` por componente. Os comandos de execução e os ambientes de CI estão em [quality.yml](../.github/workflows/quality.yml) e nas configurações dos componentes. O [plano de centralização](../docs/plans/iris-tester-centralization.md) registra os critérios da migração. O [inventário](INVENTARIO.md) relaciona caminhos anteriores e atuais, tipos, comandos e dependências.

## Histórico de mudanças

### 2026-12-30 — coordenação pelo raiz

O usuário aprovou a proposta de coordenação do [plano](../docs/plans/iris-tester-centralization.md). O AGENTS raiz foi atualizado com os encaminhamentos ao Tester e ao Revisor e os limites de delegação. O Revisor conferiu o diff e emitiu parecer favorável, sem achados bloqueadores. Foram verificados os links e `git diff --check`; a alteração é documental.

### 2026-12-30 — centralização na PR #242

- A comparação Git identificou 137 arquivos movidos dos diretórios MCP, plugin, Supabase, scripts e spike. A migração incluiu dados e arquivos auxiliares. A verificação `tester/tests/structure.test.mjs` confere localização e cópias idênticas de testes rastreados.
- MCP local antes e depois da mudança: 585 casos, 584 aprovados e 1 ignorado em ambas as execuções. Testes JavaScript do MCP 32/32, plugin Python 79/79, scripts 20/20, spike 5/5, navegador 21/21 e verificação de estrutura 2/2 passaram.
- Typecheck, build, catálogo semântico, auditoria de anotações e inventário MCP passaram. O catálogo contém 37 ferramentas com transportes equivalentes.
- Testes SQL e integração com Supabase não foram executados localmente. O fluxo da CI aponta para a pasta central e usa banco isolado. A confirmação da CI para o SHA final continua pendente. Nenhum teste mutável foi executado em Produção.

### 2026-12-30 — reconciliação com a PR #243

A CI da #242 detectou um teste novo integrado à main pela #243 em `mcp/movidesk/tests/`. Ele foi movido para `tester/tests/mcp/` com ajuste exclusivo do import. Os dois casos passaram localmente, assim como as duas verificações de estrutura. A [CI 813](https://github.com/gmtth/beta-all/actions/runs/52769630104) passou integralmente no SHA `79d62aeec498b9a952a185f138e0d8be97e3b5f7`. O Revisor conferiu a preservação das asserções.
### 2026-12-31 — filtro de e-mail de pessoas

O novo teste `movidesk-person-email-query.test.ts` cobre a expressão da coleção de e-mails, escape de apóstrofos e preservação do filtro de atividade. O teste anterior do formatador genérico também passou. Foram executados localmente os dois arquivos com `tsx --test` (3 casos), `npm run typecheck` e `npm run check:mcp-contracts` (37 ferramentas com transportes equivalentes). A consulta real após publicação permanece pendente.

### 2026-12-31 — limites de retenção e diagnóstico

O novo teste isolado worker-retention-priority.test.mjs cobre limites de gravação, limpeza, expiração e limites de tarefas por conta e globais. Os três casos passaram localmente. A configuração gerada no build contém o cron de cinco minutos; a ativação no Sites ainda depende de verificação após publicação. O teste existente tool-security-schemes.test.ts usa a interface anterior do adaptador e permanece intacto até autorização para sua adaptação.

### 2026-12-31 — Criação e edição de pessoas

Foram adicionados quatro casos sintéticos para criação, edição parcial, mudança concorrente, campos ausentes, resultado incerto e métodos HTTP. Os testes de catálogo, contrato no transporte MCP e autorização foram ajustados para incluir a nova ferramenta, mantendo as verificações anteriores. O typecheck e o inventário de 38 ferramentas passaram. A validação dos resultados MCP e os testes específicos passaram em 43/43. Nenhuma pessoa real foi alterada.

A rodada completa de testes TypeScript do MCP terminou com 592 aprovados, um ignorado e nenhuma falha, em execução local com dados sintéticos.

### 2027-01-02 — reconciliação da CI da PR #250

A CI anterior falhou na redação legal e na resolução dos módulos do teste novo de retenção, que dependia do diretório de execução. A redação foi alinhada ao comportamento de poda e retenção. O teste novo passou a resolver a raiz pelo próprio arquivo, fixa o relógio durante a verificação de limite por minuto e cobre também a retenção dos 100 eventos mais recentes. As asserções de testes já presentes na `main` foram preservadas.

A avaliação estática independente apontou o risco de virada de minuto e a ausência de cobertura do limite de quantidade. Após os ajustes, a execução local de `node --test ../../tester/tests/mcp/*.test.mjs` em `mcp/movidesk` passou em 36/36 e `npm run typecheck` passou. A ativação do agendamento no Sites continua sem comprovação nesta validação. A CI do novo SHA deve confirmar os resultados.

### 2027-01-02 — checkpoint de segurança

Na base `04320f59`, a execução local com mocks e SQLite em memória aprovou 251 testes focados de OAuth, revogação, CSRF, escritas e processos. Conhecimento e fronteira de escrita passaram em execução adicional de 41 casos, com sobreposição. A [CI pós-merge](https://github.com/gmtth/beta-all/actions/runs/53280651327) aprovou os nove jobs, incluindo pgTAP e integração em Supabase descartável. O login normal abriu o painel HML; requisições anônimas e com cabeçalhos sintéticos para a página administrativa receberam redirecionamento para login. Não houve escrita externa. A garantia abrangente da borda e o papel não master em sessão HML seguem sem comprovação. Detalhes no [plano de segurança](../docs/plans/iris-security-hardening.md).

### 2027-01-02 — Vínculos na criação de pessoa

Testes sintéticos novos cobrem envio único e releitura de vínculo explícito, bloqueio de propagação ou acesso global, duplicidades e edição de vínculos, e diagnóstico sanitizado de rejeição sem retentativa. A validação não envia dados ao Movidesk. O motivo específico do HTTP 400 original permanece sem comprovação.

### 2027-01-02 — Observabilidade da criação de pessoa

Novos testes sintéticos cobrem corpo vazio, HTML, JSON sem diagnóstico, limite de tamanho, falha de leitura e formatos de erro com campos. Validam rótulos fixos, ausência de dados sensíveis e envio único. O formato real da resposta HTTP 400 original continua desconhecido.

## Próximos passos

- Antes da integração, confirmar que os checks e o parecer do Revisor correspondem ao SHA atual da PR #242. A CI 813 foi aprovada no SHA registrado acima.
- Referência da skill `iris-mod-artefatos`: o usuário decidiu manter a skill intacta por enquanto. A seção Regressão por arquétipo ainda aponta para `plugins/iris/tests/iris-mod-artefatos-regression-cases.json`; a fixture está em `tester/tests/plugin/`. Atualizar a referência e as versões exigidas pelo AGENTS do plugin somente após aprovação específica.

## Fontes consultadas

- [Inventário de testes](INVENTARIO.md)
- [Plano de centralização](../docs/plans/iris-tester-centralization.md)
- [Fluxo de qualidade](../.github/workflows/quality.yml)


## Verificação de gates administrativos — 2027-01-02

A fixture [admin-security-role-matrix](tests/mcp/admin-security-role-matrix.test.ts) exercita as rotas reais com identidade e armazenamento simulados. Confere leitura permitida a support na fila, bloqueio do navegador de banco para não master, rejeição de origem ausente/externa e envio único ao store simulado. Não autentica um usuário real na plataforma. A suíte TypeScript local passou 605 casos e ignorou um teste dependente de PostgREST local. O [plano de segurança](../docs/plans/iris-security-hardening.md) registra as evidências de HML e os gates ainda pendentes.

### 2027-01-02 — Painel de armazenamento Supabase

A suíte TypeScript local concluiu com 622 testes aprovados e um ignorado. A suíte de navegador concluiu com 24 aprovados, incluindo os testes de medição em viewport desktop e móvel. Os testes de navegador usam API simulada. O pgTAP da nova RPC está preparado para banco efêmero na CI. O aceite autenticado real em HML continua pendente e nenhuma publicação foi feita nesta etapa.

### Complemento de capacidade — 2027-01-02

Testes locais de contrato, quota configurada e navegador com dados simulados passaram. O pgTAP de amostras está preparado para a CI em banco efêmero. A validação real autenticada permanece pendente. Ver docs/plans/supabase-capacity-followup-implementation.md.


## Second Brain — verificação contratual 2027-01-02

Novos testes sintéticos verificam autoria derivada, escopo de cliente, chave de repetição e rejeição de autoria injetada em propostas. Os testes offline cobrem comparação de capturas e marcação de fontes, conflitos e abstenção. Execução local com `node --test tester/tests/scripts/knowledge-search-evaluation.test.mjs tester/tests/scripts/second-brain-*.test.mjs` e testes MCP focados. A validação entre contas reais continua pendente. Ver [status por passo](../docs/plans/iris-second-brain-mvp-status-2027-01-02.md).

## Second Brain — regressão de status de captura 2027-01-02

O novo teste `second-brain-capture-status.test.mjs` verifica rejeição de
status ausente, desconhecido ou falho, captura incompleta e erro explícito,
além de buscas vazias bem-sucedidas positivas e negativas. Na versão anterior,
o teste falhou com ausência da exceção esperada. Após a correção, os três
arquivos focados passaram com 8 testes via `node --test`. A execução usa
capturas sintéticas locais e não acessa serviços externos.

## Second Brain — verificação pós-#267, 2027-01-02

O Tester executou 10/10 testes offline e 36 testes MCP/painel locais.
A integração PostgREST foi pulada localmente sem Supabase efêmero.
O [CI pós-merge](https://github.com/gmtth/beta-all/actions/runs/53319298836)
passou 9/9, incluindo integração isolada. O aceite humano permanece pendente.
Ver [status](../docs/plans/iris-second-brain-mvp-status-2027-01-02.md).

### Autorização específica de regressão do painel — 2027-01-02

Matheus autorizou adaptar exclusivamente os dois asserts de rótulos do Playwright de uso do banco na #271, de espaço livre/atribuição física para saldo estimado/amostra. Os cenários existentes de gráfico, atualização e responsividade permanecem. Foram acrescentados cenários desktop e móvel para quota e atribuição física indisponíveis, sem gráfico ou amostras inventadas. A execução no SHA final e o aceite autenticado em HML devem ser registrados após integração.


## Aceite da fila integrada — 02/01/2027

Revisões independentes da fila #267/#272/#268/#271/#270 e CIs pós-merge aprovadas estão registradas no [dossier raiz](../DOSSIER.md). Em ambiente isolado, 99 testes de protocolo e 26 testes de navegador passaram. A autorização específica de #271 alterou apenas dois asserts existentes e acrescentou cobertura de quota ausente e atribuição indisponível em desktop/mobile. A matriz [por ferramenta](../docs/plans/iris-tool-coverage-2027-01-02.md) separa wire, HML e testes reais. Sessão não master e comprovação da fronteira confiável de identidade permanecem pendentes; não houve ataque ou escrita em PRD.


## Complemento HML v46 — 02/01/2027

O cliente independente confirmou leituras do chamado autorizado, paginação e diagnósticos negativos, além de fontes e processos paginados. O painel master exibiu a quota estimada após configuração HML. A busca filtrada apresentou 500 e passou no único reteste. A intermitência impede aceite de estabilidade até investigação. A matriz registra o limite da correlação dos logs e separa testes locais de validação real.


## Diagnóstico de busca — 02/01/2027

A correlação temporal registrou 57014 por statement timeout no PostgreSQL durante o 500 HML. Não há ID compartilhado entre MCP e edge. Os sete testes sintéticos focados da #276 verificam allowlist e limites de leitura do erro. Não comprovam estabilidade da consulta real nem corrigem seu custo.


## HML v47 — verificação autenticada

Basic e deep autenticados observaram v47, traces `73320dcd-6c42-4b8f-a1fb-b15e008a39fb` e `180ad549-1a18-4542-8954-21d487a16edb`. Deep verificou três RPCs de conhecimento e cinco de processos. Uma consulta filtrada falhou sem diagnóstico capturado e o único reteste retornou dois resultados. Não prova estabilidade nem o ramo SQLSTATE. Testes sintéticos da #276 cobrem a allowlist. PRD não foi testada.


## Evidência independente v47 — cancelamento de consulta

O cliente HML observou `57014` em `knowledge_search`, trace `2da6424a-ae0e-4336-8562-e67ec595a806`. O código demonstra cancelamento da consulta, não a causa do custo. Os logs PostgreSQL anteriores registraram statement timeout na janela, sem ID compartilhado. A estabilidade permanece pendente. Leituras do chamado 7869 retornaram 404 e não houve escrita. Download ou vínculo positivo não foram comprovados.


## Escritas controladas HML v47

O cliente independente comprovou criação do único chamado 7887 e vínculo 7886 → 7887, com releituras bilaterais e ambos Aguardando/Teste. Não houve repetição. A validação de download positivo aguarda anexo inofensivo autorizado no 7887. O 7869 retornou 404 e ficou intocado.


## Download HML v47

O cliente independente renderizou o JPEG de 5.797.092 bytes listado no 7886. O 7887 retornou lista vazia. O teste positivo complementa o negativo de anexo inexistente. Não se registra conteúdo, hash ou dados pessoais.


## Benchmark integrado #280

A CI 53332826303 e a pós-merge 53334254230 passaram 9/9. O corpus sintético cobriu 26 cenários de paridade ordenada em 64 MB e 64 kB. A consulta alvo melhorou, mas protocolo exato regrediu com memória baixa e consultas comuns de 20 termos excederam 5 s. Não houve aplicação SQL compartilhada ou comprovação de desempenho HML.
