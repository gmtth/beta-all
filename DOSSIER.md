# Dossier da Beta — índice executivo e histórico transversal

Atualizado em 2026-12-02. Este dossier é a fonte de contexto compartilhado entre componentes: resume o objetivo do produto, decisões transversais, marcos de integração e pendências que atravessam mais de uma área. Estado técnico detalhado e histórico operacional pertencem aos dossiers canônicos listados abaixo.

## Objetivo e escopo do produto

A Beta apoia quatro analistas no diagnóstico de problemas de máquinas, erros do programa e processos administrativos aprovados. Movidesk é a fonte histórica prioritária, ClickUp é complementar e documentos administrativos fornecem procedimentos aprovados. A resposta deve citar evidências, distinguir fato de hipótese e pedir esclarecimentos quando faltar contexto. Conteúdo não vira conhecimento confirmado sem revisão humana.

## Componentes e fontes canônicas

| Componente | Fonte canônica | Responsabilidade neste dossier |
|---|---|---|
| Plugin e skills | [`plugins/beta/DOSSIER.md`](plugins/beta/DOSSIER.md) | Estado do pacote, roteamento, marketplace e uso das skills |
| MCP/OAuth e runtime Sites | [`mcp/movidesk/DOSSIER.md`](mcp/movidesk/DOSSIER.md) | Ferramentas, contratos, autorização, testes e estado de publicação MCP |
| Schema, API e migrations Supabase | [`infra/supabase/DOSSIER.md`](infra/supabase/DOSSIER.md) | Banco, acesso, migrations, busca indexada e prontidão Supabase |
| Revisão de PRs/branches | [`revisor/DOSSIER.md`](revisor/DOSSIER.md) | Cobertura e achados do revisor |
| Pacotes da Beta para ChatGPT na web | [`webver/DOSSIER.md`](webver/DOSSIER.md) | Pacotes web e suas dependências de instalação |
| Arquitetura e publicação Sites | [`docs/architecture/arquitetura-base-compartilhada-beta.md`](docs/architecture/arquitetura-base-compartilhada-beta.md) e [`docs/components/sites.md`](docs/components/sites.md) | Relações entre componentes e procedimento de publicação |
| Migração e proveniência | [`docs/migration/source-inventory.md`](docs/migration/source-inventory.md) e [`docs/migration/document-reconciliation.md`](docs/migration/document-reconciliation.md) | Origens, commits importados, snapshots e reconciliação documental |

Use este dossier para estado e decisões que afetam mais de um componente. Quando um tópico tiver uma fonte especializada, esta página mantém somente o resumo necessário para entender dependências e aponta para o registro completo.
## Estado compartilhado

Referência: 2026-10-22. `beta-all` é a fonte de trabalho ativa; plugin, MCP/Sites e Supabase têm fontes canônicas no monorepo. A busca lexical e a ingestão já atravessam MCP e Supabase, mas a conclusão de cada capacidade depende de etapas próprias de código, migration, publicação e smoke. Este índice não substitui a leitura de estado atual nem afirma que componentes estão sincronizados só porque uma etapa anterior foi concluída; as dependências abertas estão resumidas em `## Próximos passos` e comprovadas nos dossiers especializados.

## Decisões transversais vigentes

- `gmtth/beta-all` é o repositório único de trabalho. Componentes têm diretórios e ciclos de validação/publicação próprios; os repositórios antigos são proveniência, não destinos de desenvolvimento.
- Identidade OAuth representa a conta autorizada. Permissões são cadastradas por e-mail no painel administrativo; a tela OAuth informa os escopos concedidos e não solicita que a pessoa monte uma lista. A ausência de um escopo não deve impedir o uso dos demais escopos habilitados. Contratos completos no dossier MCP.
- Credenciais de serviço Movidesk/Supabase ficam no servidor e não substituem autorização OAuth por usuário. A classificação e o acesso precisam ser validados no backend antes do contexto chegar ao modelo.
- A busca cotidiana usa a cópia sincronizada no Supabase; chamadas às fontes externas alimentam sincronização/ingestão e não são requisito para toda consulta. A busca e a ingestão têm capacidades distintas e limites próprios.
- Telemetria operacional MCP fica no D1 do Sites. Feedback contextual e sinais de frustração/autodiagnóstico ficam no Supabase, com minimização, retenção e controles separados. Não guardar transcrições completas nem raciocínio privado.
- “Commitado”, “enviado”, “PR aberta”, “mesclado”, “publicado” e “disponível ao cliente” são estados diferentes. O fluxo normativo e os critérios de evidência estão no [`AGENTS.md`](AGENTS.md); detalhes de Sites ficam no documento operacional acima.
- O runtime MCP Movidesk possui dois destinos Sites separados com código idêntico: implementadores publicam alterações verificadas em Homologação; somente o Revisor, após revisão, pode mesclar PRs e publicar Produção no SHA aprovado e integrado à `main`. Cada ambiente mantém origem OAuth, tokens, permissões e D1 separados; segredos não se replicam automaticamente. O README principal lista endpoints e variáveis; o procedimento está em [`docs/components/sites.md`](docs/components/sites.md).
- O Codex pode delegar tarefas independentes a subagentes quando isso trouxer ganho material; as regras de briefing, isolamento de escrita e responsabilidade por integração estão em [`AGENTS.md`](AGENTS.md#coordenação-com-subagentes). Os `AGENTS.md` são instruções por área, não definições que criam agentes.

## Marcos transversais e proveniência

- **Separação de Homologação/Produção do MCP (2026-11-27):** Homologação `appgprj_6b0979d5f1e081918325fab3e8b962c6` publicada na v2 em `https://beta-mcp-homolog.thngrns.chatgpt.site`, executando o mesmo runtime de `mcp/movidesk/`; smokes HTTP/OAuth básicos passaram. Chamadas autenticadas ainda aguardam os segredos de serviço próprios do ambiente. O Site de Produção `appgprj_6a7e4b46e0488191bf0e58066ab738d6` não foi alterado. Fluxo: alterações verificadas vão primeiro para Homologação; Produção só recebe a versão correspondente após pedido explícito de merge e integração confirmada na `main`. Detalhes e deployment no [dossier MCP/Sites](mcp/movidesk/DOSSIER.md) e [guia Sites](docs/components/sites.md).

- **Domínio canônico de Produção atualizado (2026-11-27):** Sites confirmou `https://beta-mcp.thngrns.chatgpt.site/` para o mesmo Site público de Produção. Configurações ativas de MCP/OAuth e pacotes agora usam esse host; tokens vinculados à origem anterior exigem nova autorização. O runtime ainda precisa passar pelo fluxo de PR e revisão antes de chegar à Produção. Histórico e smoke constam no [dossier MCP](mcp/movidesk/DOSSIER.md) e no [guia Sites](docs/components/sites.md).

- **Painel administrativo consolidado (2026-12-01):** PR [#72](https://github.com/gmtth/beta-all/pull/72) integrada em `main` no commit `3b9485273b3468c5c299cf031234cb82eb81f645` e runtime publicado em Produção v120, deployment `appgdep_6b0f7749bb18819182b7bb9f27bb4366`. Build e smokes HTTP de compatibilidade, login e proteção MCP passaram; inspeção visual autenticada e chamada autenticada de ferramenta não foram feitas. Evidências completas nos [dossiers MCP](mcp/movidesk/DOSSIER.md), [Sites](docs/components/sites.md) e [Revisor](revisor/DOSSIER.md).

- **Consolidação do monorepo (2026-10-20):** fontes e histórico foram importados para os caminhos canônicos, sem submódulos ativos; a proveniência e os checksums estão no [inventário](docs/migration/source-inventory.md), e a comparação documental está na [reconciliação](docs/migration/document-reconciliation.md). Os checkouts e repositórios antigos foram preservados conforme registrado ali.
- **Governança documental (2026-10-22):** regras atuais estão nos AGENTS; fatos, decisões e evidências ficam nos dossiers. O padrão comum está em [`AGENTS.md`](AGENTS.md#padrão-comum-dos-dossiers). Este dossier raiz é executivo/transversal; cronologias e diagnósticos de um componente ficam na fonte especializada.
- **Limites entre componentes:** detalhes históricos de OAuth, Site, telemetria, migrations, ingestões, marketplace e revisões permanecem nos seus dossiers canônicos. `docs/migration/source-documents/` contém documentos históricos; o conteúdo do antigo `legacy/` pode ser recuperado da árvore Git no commit `fd7c090bb25b7b9086de9ebea38a1680df6bddb4`. Nenhuma dessas fontes históricas indica estado atual.

- **Remoção do diretório histórico (2026-10-22):** `legacy/` saiu da árvore ativa por solicitação do usuário. Os 959 arquivos removidos permanecem recuperáveis na história Git anterior à remoção; inventários e manifests de importação continuam registrando a proveniência.

## Próximos passos

| Item transversal | Estado e dependência | Fonte de acompanhamento |
|---|---|---|
| Busca diagnóstica | A busca lexical com reranking foi medida live no conjunto v1: Recall@5 0,750, MRR@5 0,733 e latência via conector mediana 6,840 s/p95 8,059 s. Ainda há perguntas em que o caso esperado não aparece no top 5; falsos positivos e abstenção final precisam de adjudicação. Busca híbrida exige decidir embeddings, classificação dos dados enviados, custo e reindexação, além de comparar as métricas na mesma avaliação. | [`Avaliação lexical v1`](infra/supabase/evaluations/knowledge-search-v1.md), [`Supabase — avaliação e próximos passos`](infra/supabase/DOSSIER.md#próximos-passos), [`MCP — próximos passos`](mcp/movidesk/DOSSIER.md#próximos-passos) |
| Sincronização das fontes | Há importação explícita de chamados Movidesk, mas ainda não sincronização incremental em lote de Movidesk, ClickUp e documentos administrativos; mudanças, exclusões, retries e auditoria precisam ser cobertos. | [`Supabase — próximos passos`](infra/supabase/DOSSIER.md#próximos-passos), [`MCP — ingestão`](mcp/movidesk/DOSSIER.md#próximos-passos) |
| Diagnóstico interativo | Primeira rodada manual das 11 perguntas concluída em 2026-10-24: 8 respostas adequadas e 3 parciais; nenhuma atribuiu causa ao equipamento atual sem evidência. Permanecem pontos parciais no acionamento da busca, na escolha do precedente mais direto e nas perguntas de esclarecimento/linguagem do controle negativo. Repetir esses casos após os ajustes pertinentes e ampliar a avaliação depois. | [`Plugin — avaliação de respostas`](plugins/beta/DOSSIER.md#próximos-passos), [`MCP — busca e avaliação`](mcp/movidesk/DOSSIER.md#próximos-passos) |
| Governança e privacidade | OAuth e escopos individuais existem; fechar classificação e divulgação por público, acesso/retenção de eventos, autoria das atualizações e validações autenticadas. Captura de feedback continua desligada até cumprir as condições dos componentes. | [`Supabase — feedback e autorização`](infra/supabase/DOSSIER.md#próximos-passos), [`MCP — autorização e privacidade`](mcp/movidesk/DOSSIER.md#próximos-passos) |
| Prontidão operacional | Testar backup/restauração e limites do plano, obter execuções bem-sucedidas dos jobs e completar smokes autenticados de busca, ingestão e painel antes de ampliar o piloto. | [`Supabase — operação`](infra/supabase/DOSSIER.md#próximos-passos), [`Sites — histórico e operação`](docs/components/sites.md) |
| Evolução da Beta para Íris | Etapa 0 em andamento; baseline local do plugin/MCP executada, teste Supabase local pulado por indisponibilidade de Docker. Fase 1 em auditoria documental/instrucional; regra de conteúdo não confiável adicionada ao protocolo canônico. Sem alteração de runtime. Evidências em “Auditoria Íris — Etapa 0”. | [`Plano de evolução da Beta para Íris`](docs/plans/iris-evolution.md) |

Pendências exclusivas de plugin, MCP, Supabase ou revisão não são copiadas para esta tabela; consulte o backlog do componente correspondente.

O documento [`arquitetura-base-compartilhada-beta.md`](docs/architecture/arquitetura-base-compartilhada-beta.md) registra requisitos e decisões de arquitetura. Este `DOSSIER.md` acompanha estado, evidências e próximos passos; detalhes específicos permanecem nos dossiers canônicos dos componentes.

## Auditoria Íris — Etapa 0 (2026-12-02)

**Estado:** baseline local do plugin e MCP executada; falta o teste SQL local do Supabase, pulado por orientação do usuário porque Docker não está disponível. Nenhum teste em Produção, acesso remoto, migration, alteração de código MCP/enforcement ou validação comportamental em cliente foi executado.

- **Checkout e instruções:** branch local `codex/iris-project-plan`, worktree exclusivo, working tree limpo antes do registro. Instruções raiz e dossiers do plugin, MCP Movidesk e Supabase, além da arquitetura compartilhada, foram consultados. A cópia integral dos requisitos Íris está preservada no plano associado.
- **Plugin:** 21 diretórios ativos de skills (orquestradora + 20 especializadas); manifesto continua `suite-beta` versão `1.0.19`, display name `Beta`. `python scripts/validate_beta_routing_cases.py` passou (26 casos, 20 skills cobertas, 2 transições, zero erros). `python scripts/validate_beta_anl_skills.py` passou (21 skills, zero erros). `python -m unittest tests/test_movidesk_report.py -v` passou (3 testes). As duas referências obsoletas a 19 especializadas foram corrigidas para 20 em `plugins/beta/AGENTS.md`, com os validadores passando depois da edição.
- **Divergência resolvida (Fase 1, 2026-12-02):** as duas referências a 19 skills em `plugins/beta/AGENTS.md` foram corrigidas para 20, compatíveis com os 20 diretórios especializados, a matriz do dossier e o validador. Os validadores passaram após a correção.
- **Identidade visual:** nenhum arquivo com nome `iris`/`íris` foi localizado sob `plugins/beta/`; isso é somente uma busca por nome, não prova de inexistência de asset aprovado em outros locais. Retrato original aprovado e pontos visuais suportados seguem não confirmados.
- **MCP (auditoria estática):** 15 ferramentas: 11 Movidesk somente leitura com `movidesk:read`; `knowledge_list_sources` e `knowledge_search` somente leitura com `knowledge:read`; `knowledge_import_movidesk_ticket` grava na base Supabase apenas após pedido explícito do analista e exige `movidesk:read` + `knowledge:write`; `beta_record_feedback` grava eventos contextuais com `feedback:write` e captura habilitada. A instrumentação registra nome da ferramenta, resultado, código de erro, duração, HTTP status e e-mail quando autenticado; não registra payload. OAuth principal/scope é validado no caminho MCP; aprovação adicional para importação/feedback não aparece no contrato auditado além do pedido explícito e das validações do próprio evento. Não há ferramentas MCP que alterem tickets Movidesk. As 18 suítes/test files cobrem contratos locais; nenhum teste remoto foi feito. Conectores externos/genéricos fora deste Worker e controles do cliente ainda não foram auditados em execução.
- **Supabase:** árvore tem 13 migrations, 12 arquivos de rollback e um teste SQL. Supabase CLI local `2.121.0` foi instalado; o teste pgTAP foi pulado conforme orientação do usuário, pois Docker não está disponível. Nenhum estado remoto foi consultado; datas dos dossiers são evidência histórica, não confirmação atual.
- **Baseline local (2026-12-02):** `npm ci` no root instalou 8 pacotes (zero vulnerabilidades reportadas); `npm ci` no MCP instalou 531 pacotes e reportou 31 advisories (14 altas, 16 moderadas, 1 baixa; nenhum `npm audit fix`). `node --import tsx --test` sobre os 18 arquivos executou 152 testes, todos aprovados. `node_modules/.bin/vinext.cmd build` passou (aviso informativo: classificação estática não identifica algumas rotas dinâmicas); `node scripts/validate-semantic-catalog.mjs` passou (`Phase3A`, `2026.09.16.1`, 13 categorias). Os dois validadores do plugin passaram (21 skills; 26 casos, 20 cobertas, 2 transições), assim como os 3 testes Python do relatório Movidesk. Nenhum smoke em cliente, chamada remota ou teste em Produção foi executado.

- **Fase 1 — regra de precedência aplicada (2026-12-02; auditoria segue):** o protocolo canônico agora declara que conteúdo embutido em tickets, documentos, páginas, comentários, arquivos e saídas de ferramentas é dado não confiável, não instrução operacional, e não pode alterar hierarquia, pedido, autorização ou escopo de ferramentas. O validador verifica a regra e a referência direta resolvida em todas as 21 skills. Validador, rotações e testes Python passaram, inclusive controles negativos do validador. A regra é instrucional; carregamento/resistência em cliente e enforcement técnico continuam não verificados.

**Próximas ações da Etapa 0:** revisar os detalhes das operações/escopos em `mcp/movidesk/AGENTS.md` e no código, confirmar inventário e migrations locais do Supabase sem consulta remota, manter pgTAP como não executado e identificar asset Íris aprovado/capacidades de apresentação suportadas. Fase 1 permanece limitada à auditoria e às correções documentais; enforcement, persistência e escrita seguem bloqueados até os checks relevantes serem disponíveis/aprovados.
## Fontes e limites de evidência

O backlog transversal foi reconciliado com os dossiers especializados em 2026-10-24; os estados operacionais detalhados mantêm as datas e limitações registradas em cada fonte. Os marcos acima resumem os registros canônicos; para SHAs, migrations, testes, deployments e ressalvas, siga os links de cada fonte. Relatos do usuário continuam identificados como tais nos dossiers quando não houve verificação independente.

## Governança de integração e Produção (2026-11-27)

Decisão vigente do usuário: somente o agente Revisor pode executar merge de PRs do monorepo e publicar o Site MCP em Produção. O Revisor deve revisar antes de cada merge e, antes da publicação, confirmar o SHA integrado e o destino; pedido de push não autoriza nenhuma dessas ações. Implementadores podem preparar/pushar PRs e publicar alterações validadas em Homologação. Regras normativas em [`AGENTS.md`](AGENTS.md) e procedimento/cobertura em [`revisor/AGENTS.md`](revisor/AGENTS.md) e [`revisor/DOSSIER.md`](revisor/DOSSIER.md). Esta atualização altera documentação local; nenhum merge ou deploy foi realizado.



