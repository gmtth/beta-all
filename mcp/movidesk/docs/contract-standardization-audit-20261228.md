# Auditoria de padronização das ferramentas MCP — 2026-12-28

## Atualização de 2026-12-28

A escolha exclusiva de ID ou protocolo foi publicada nos cinco esquemas locais após autorização para atualizar o teste existente. A comparação dos contratos serializados confirmou que somente `oneOf` mudou nesses cinco esquemas. O teste novo valida as combinações e o servidor continua recusando entradas inválidas. Os registros anteriores abaixo descrevem a etapa anterior à correção. A publicação e a validação no cliente ainda dependem do fluxo do projeto.

## Escopo e evidência

Base `222ea2530cc3ac44394ffa078e33b91cbcce0da4` da main. O inventário local encontrou 35 ferramentas no transporte moderno e 34 no legado. O script verificou a correspondência dos metadados das 34 compartilhadas e a presença exclusiva da edição no moderno. A ferramenta `movidesk_update_ticket` fica fora desta frente. São 34 ferramentas no escopo. Importação de conhecimento, propostas e feedback podem gravar dados internos, mas não alteram chamados no Movidesk. O health check permanece inventariado sem mudança de comportamento.

O comando `npm run check:mcp-contracts` verifica os tipos gerais, descrições, indicadores e autorização anunciada. O teste `tests/mcp-wire-results.test.ts` verifica entradas e saídas sintéticas no conjunto. A matriz indica arquivos locais para aprofundar a revisão de cada ferramenta. A presença de um teste ou a correspondência dos metadados não comprova toda a cobertura, a autorização real ou o comportamento de um cliente externo.

## Matriz de revisão

Cada linha registra a referência de teste e a fronteira a conferir. Revisar os casos válidos, inválidos, falhas, autorização e limites conforme aplicáveis antes de declarar a ferramenta integralmente validada.

| Ferramenta | Referência local em tests/ | Foco de revisão |
|---|---|---|
| `movidesk_get_ticket` | `movidesk-get-ticket-sla.test.ts` | Preservação de campos e valores nulos |
| `movidesk_get_ticket_timeline` | `movidesk-timeline.test.ts` | Ordem, autoria e cobertura das ações |
| `movidesk_list_ticket_attachments` | `mcp-pagination-boundaries.test.ts` | Limites e cursor vinculado ao chamado |
| `movidesk_get_attachment` | `mcp-tools.characterization.test.ts` | Hash pertencente ao chamado e limite de bytes |
| `movidesk_summarize_ticket` | `movidesk-insights.test.ts` | Síntese factual e referências |
| `movidesk_classify_ticket_issue` | `movidesk-insights.test.ts` | Separação de categoria oficial e inferida |
| `movidesk_search_tickets` | `movidesk-scope-read-contract.test.ts` | Filtros, período e paginação |
| `movidesk_get_backlog` | `mcp-p0-contracts.test.ts` | Fontes independentes e limites |
| `movidesk_get_ticket_metrics` | `movidesk-metrics.test.ts` | Datas, grupos e continuação |
| `movidesk_list_open_tickets` | `mcp-tools.characterization.test.ts` | Dia de criação e estados terminais |
| `movidesk_search_ticket_content` | `mcp-tools.characterization.test.ts` | Escopo obrigatório e cobertura de candidatos |
| `movidesk_find_similar_tickets` | `mcp-tools.characterization.test.ts` | Referência, pontuação e limites da amostra |
| `movidesk_detect_recurrent_issues` | `mcp-tools.characterization.test.ts` | Tendências e fontes históricas |
| `movidesk_search_people` | `movidesk-scope-read-contract.test.ts` | Critério seletivo e dados pessoais |
| `movidesk_list_services` | `movidesk-service-filter.test.ts` | Filtros seletivos e paginação |
| `movidesk_list_statuses` | `movidesk-catalogs.test.ts` | Catálogo, cobertura e continuação |
| `movidesk_list_urgencies` | `movidesk-catalogs.test.ts` | Catálogo, cobertura e continuação |
| `movidesk_list_categories` | `movidesk-catalogs.test.ts` | Catálogo, cobertura e continuação |
| `movidesk_get_agent_teams` | `movidesk-edit-context.test.ts` | Vínculos de equipe por pessoa |
| `movidesk_get_person_assets` | `movidesk-edit-context.test.ts` | Ausência de dados e vínculos de ativos |
| `movidesk_get_ticket_custom_fields` | `movidesk-edit-context.test.ts` | Definições, valores e regras observadas |
| `movidesk_list_metadata` | `mcp-tools.characterization.test.ts` | Serviços e padrões por página |
| `knowledge_list_sources` | `knowledge-tools.test.ts` | Autorização e paginação de fontes |
| `knowledge_get_record` | `knowledge-tools.test.ts` | Cursor e classificação de registros |
| `knowledge_search` | `knowledge-tools.test.ts` | Escopo autorizado e busca |
| `knowledge_import_movidesk_ticket` | `knowledge-tools.test.ts` | Duas permissões e efeitos no índice interno |
| `work_process_get` | `work-process-tools.test.ts` | Versão e visibilidade do processo |
| `work_process_list` | `work-process-tools.test.ts` | Filtros e paginação |
| `work_process_get_proposal` | `work-process-tools.test.ts` | Acesso e estado da proposta |
| `work_process_list_proposals` | `work-process-tools.test.ts` | Visibilidade e paginação de propostas |
| `work_process_search` | `work-process-tools.test.ts` | Busca, escopo e esclarecimento |
| `work_process_submit_proposal` | `work-process-tools.test.ts` | Autorização e criação de proposta interna |
| `record_feedback` | `feedback-tools.test.ts` | Consentimento, sanitização e persistência interna |
| `iris_health_check` | `health-tools.test.ts` | Estado público e ausência de segredos |

## Achado confirmado e proposta

Cinco consultas de análise e anexos exigem exatamente um identificador no servidor, enquanto o esquema publicado permite apresentar os dois ou nenhum. A divergência foi reproduzida localmente nos esquemas serializados de `movidesk_get_ticket_timeline`, `movidesk_list_ticket_attachments`, `movidesk_get_attachment`, `movidesk_summarize_ticket` e `movidesk_classify_ticket_issue`.

O novo teste `tests/mcp-ticket-identifier-guard.test.ts` confirma que as cinco ferramentas recusam combinações inválidas antes de consultar a origem. O inventário com `--schemas` confirma a ausência de `oneOf` nesses cinco contratos.

A proposta é publicar a escolha com `oneOf`, preservando a validação existente no servidor, e adicionar regressão de combinações válidas e inválidas. A implementação experimental passou no teste específico e no typecheck, mas a suíte completa detectou alteração no catálogo fixado por `tests/tool-security-schemes.test.ts`. A mudança de contrato foi retirada desta entrega. A atualização desse teste existente exige autorização explícita conforme o AGENTS. Após autorização, revisar a diferença exata antes de atualizar a referência e rodar a suíte novamente.

## Correções locais verificadas

- As consultas de tickets, pessoas e serviços agora limitam a resposta à quantidade solicitada mesmo quando a origem devolve mais registros. Linhas que não são objetos são tratadas como falha de origem. A regressão está em `tests/mcp-collection-limit-regression.test.ts`.
- A consulta de serviços recusa uma página cujo deslocamento ultrapasse 10.000 antes de acessar a origem. A falha é classificada como argumento inválido. O mesmo teste cobre o limite e a recusa.
- Os três catálogos recusam uma contagem incompatível com a página, evitando continuação sem avanço. A regressão está em `tests/mcp-catalog-coverage-regression.test.ts`.

## Pendências da revisão

- Revisar as condições restantes entre campos, incluindo critérios seletivos e datas. A escolha de identificador nas cinco consultas foi corrigida localmente com autorização para atualizar o teste existente.
- Manter a revisão de erros equivalentes e cobertura por ferramenta nas próximas mudanças. Os casos de resposta malformada, limite excedido e continuação sem avanço têm regressões locais.
- Validar consumo dos metadados em clientes reais quando houver acesso autorizado. Os testes locais não demonstram comportamento da interface de cada cliente.
- Tratar infraestrutura em PRs independentes conforme as issues [#149](https://github.com/gmtth/beta-all/issues/149), [#150](https://github.com/gmtth/beta-all/issues/150) e [#151](https://github.com/gmtth/beta-all/issues/151), abertas na consulta desta data. Preservar seus critérios próprios e não misturar mudanças de infraestrutura às correções de ferramentas.

## Verificação local

A suíte TypeScript anterior ao novo teste de proteção concluiu com 547 aprovações, 1 ignorado e nenhuma falha. O novo teste de proteção passou separadamente. Typecheck e inventário de 35 contratos passaram. A tentativa experimental de alterar o esquema falhou apenas na referência fixa do catálogo e foi retirada. Não houve chamadas ao Movidesk ou publicação de ambiente.

## Decisão de sequência

A exclusão da escrita Movidesk vale para a frente atual. Após concluir o MVP, o usuário quer retornar à padronização de `movidesk_update_ticket`. O backlog correspondente está no dossier do MCP.

**Nova rodada de verificação em 2026-12-28:** após as correções locais, a suíte TypeScript concluiu com 553 testes, 552 aprovados, 1 ignorado e nenhuma falha. O typecheck, o inventário de 35 ferramentas e o build passaram. Os testes usam dados sintéticos e não comprovam o comportamento dos clientes conectados.

A main avançou para `211b3065` durante a verificação. A diferença desde `222ea253` contém apenas o registro documental da PR #221 no dossier MCP.

**Verificação da correção dos identificadores:** a suíte TypeScript concluiu com 554 testes, 553 aprovados, 1 ignorado e nenhuma falha. Typecheck, build e inventário MCP passaram. A comparação antes/depois dos contratos confirmou alteração exclusiva de `oneOf` nos cinco campos de entrada previstos. Os dois hashes do teste de catálogo foram atualizados sem remover as verificações existentes.
