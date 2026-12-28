# Auditoria de padronizaÃ§Ã£o das ferramentas MCP â€” 2026-12-28

## Escopo e evidÃªncia

Base `222ea2530cc3ac44394ffa078e33b91cbcce0da4` da main. O inventÃ¡rio local encontrou 35 ferramentas no transporte moderno e 34 no legado. O script verificou a correspondÃªncia dos metadados das 34 compartilhadas e a presenÃ§a exclusiva da ediÃ§Ã£o no moderno. A ferramenta `movidesk_update_ticket` fica fora desta frente. SÃ£o 34 ferramentas no escopo. ImportaÃ§Ã£o de conhecimento, propostas e feedback podem gravar dados internos, mas nÃ£o alteram chamados no Movidesk. O health check permanece inventariado sem mudanÃ§a de comportamento.

O comando `npm run check:mcp-contracts` verifica os tipos gerais, descriÃ§Ãµes, indicadores e autorizaÃ§Ã£o anunciada. O teste `tests/mcp-wire-results.test.ts` verifica entradas e saÃ­das sintÃ©ticas no conjunto. A matriz indica arquivos locais para aprofundar a revisÃ£o de cada ferramenta. A presenÃ§a de um teste ou a correspondÃªncia dos metadados nÃ£o comprova toda a cobertura, a autorizaÃ§Ã£o real ou o comportamento de um cliente externo.

## Matriz de revisÃ£o

Cada linha registra a referÃªncia de teste e a fronteira a conferir. Revisar os casos vÃ¡lidos, invÃ¡lidos, falhas, autorizaÃ§Ã£o e limites conforme aplicÃ¡veis antes de declarar a ferramenta integralmente validada.

| Ferramenta | ReferÃªncia local em tests/ | Foco de revisÃ£o |
|---|---|---|
| `movidesk_get_ticket` | `movidesk-get-ticket-sla.test.ts` | PreservaÃ§Ã£o de campos e valores nulos |
| `movidesk_get_ticket_timeline` | `movidesk-timeline.test.ts` | Ordem, autoria e cobertura das aÃ§Ãµes |
| `movidesk_list_ticket_attachments` | `mcp-pagination-boundaries.test.ts` | Limites e cursor vinculado ao chamado |
| `movidesk_get_attachment` | `mcp-tools.characterization.test.ts` | Hash pertencente ao chamado e limite de bytes |
| `movidesk_summarize_ticket` | `movidesk-insights.test.ts` | SÃ­ntese factual e referÃªncias |
| `movidesk_classify_ticket_issue` | `movidesk-insights.test.ts` | SeparaÃ§Ã£o de categoria oficial e inferida |
| `movidesk_search_tickets` | `movidesk-scope-read-contract.test.ts` | Filtros, perÃ­odo e paginaÃ§Ã£o |
| `movidesk_get_backlog` | `mcp-p0-contracts.test.ts` | Fontes independentes e limites |
| `movidesk_get_ticket_metrics` | `movidesk-metrics.test.ts` | Datas, grupos e continuaÃ§Ã£o |
| `movidesk_list_open_tickets` | `mcp-tools.characterization.test.ts` | Dia de criaÃ§Ã£o e estados terminais |
| `movidesk_search_ticket_content` | `mcp-tools.characterization.test.ts` | Escopo obrigatÃ³rio e cobertura de candidatos |
| `movidesk_find_similar_tickets` | `mcp-tools.characterization.test.ts` | ReferÃªncia, pontuaÃ§Ã£o e limites da amostra |
| `movidesk_detect_recurrent_issues` | `mcp-tools.characterization.test.ts` | TendÃªncias e fontes histÃ³ricas |
| `movidesk_search_people` | `movidesk-scope-read-contract.test.ts` | CritÃ©rio seletivo e dados pessoais |
| `movidesk_list_services` | `movidesk-service-filter.test.ts` | Filtros seletivos e paginaÃ§Ã£o |
| `movidesk_list_statuses` | `movidesk-catalogs.test.ts` | CatÃ¡logo, cobertura e continuaÃ§Ã£o |
| `movidesk_list_urgencies` | `movidesk-catalogs.test.ts` | CatÃ¡logo, cobertura e continuaÃ§Ã£o |
| `movidesk_list_categories` | `movidesk-catalogs.test.ts` | CatÃ¡logo, cobertura e continuaÃ§Ã£o |
| `movidesk_get_agent_teams` | `movidesk-edit-context.test.ts` | VÃ­nculos de equipe por pessoa |
| `movidesk_get_person_assets` | `movidesk-edit-context.test.ts` | AusÃªncia de dados e vÃ­nculos de ativos |
| `movidesk_get_ticket_custom_fields` | `movidesk-edit-context.test.ts` | DefiniÃ§Ãµes, valores e regras observadas |
| `movidesk_list_metadata` | `mcp-tools.characterization.test.ts` | ServiÃ§os e padrÃµes por pÃ¡gina |
| `knowledge_list_sources` | `knowledge-tools.test.ts` | AutorizaÃ§Ã£o e paginaÃ§Ã£o de fontes |
| `knowledge_get_record` | `knowledge-tools.test.ts` | Cursor e classificaÃ§Ã£o de registros |
| `knowledge_search` | `knowledge-tools.test.ts` | Escopo autorizado e busca |
| `knowledge_import_movidesk_ticket` | `knowledge-tools.test.ts` | Duas permissÃµes e efeitos no Ã­ndice interno |
| `work_process_get` | `work-process-tools.test.ts` | VersÃ£o e visibilidade do processo |
| `work_process_list` | `work-process-tools.test.ts` | Filtros e paginaÃ§Ã£o |
| `work_process_get_proposal` | `work-process-tools.test.ts` | Acesso e estado da proposta |
| `work_process_list_proposals` | `work-process-tools.test.ts` | Visibilidade e paginaÃ§Ã£o de propostas |
| `work_process_search` | `work-process-tools.test.ts` | Busca, escopo e esclarecimento |
| `work_process_submit_proposal` | `work-process-tools.test.ts` | AutorizaÃ§Ã£o e criaÃ§Ã£o de proposta interna |
| `record_feedback` | `feedback-tools.test.ts` | Consentimento, sanitizaÃ§Ã£o e persistÃªncia interna |
| `iris_health_check` | `health-tools.test.ts` | Estado pÃºblico e ausÃªncia de segredos |

## Achado confirmado e proposta

Cinco consultas de anÃ¡lise e anexos exigem exatamente um identificador no servidor, enquanto o esquema publicado permite apresentar os dois ou nenhum. A divergÃªncia foi reproduzida localmente nos esquemas serializados de `movidesk_get_ticket_timeline`, `movidesk_list_ticket_attachments`, `movidesk_get_attachment`, `movidesk_summarize_ticket` e `movidesk_classify_ticket_issue`.

O novo teste `tests/mcp-ticket-identifier-guard.test.ts` confirma que as cinco ferramentas recusam combinaÃ§Ãµes invÃ¡lidas antes de consultar a origem. O inventÃ¡rio com `--schemas` confirma a ausÃªncia de `oneOf` nesses cinco contratos.

A proposta Ã© publicar a escolha com `oneOf`, preservando a validaÃ§Ã£o existente no servidor, e adicionar regressÃ£o de combinaÃ§Ãµes vÃ¡lidas e invÃ¡lidas. A implementaÃ§Ã£o experimental passou no teste especÃ­fico e no typecheck, mas a suÃ­te completa detectou alteraÃ§Ã£o no catÃ¡logo fixado por `tests/tool-security-schemes.test.ts`. A mudanÃ§a de contrato foi retirada desta entrega. A atualizaÃ§Ã£o desse teste existente exige autorizaÃ§Ã£o explÃ­cita conforme o AGENTS. ApÃ³s autorizaÃ§Ã£o, revisar a diferenÃ§a exata antes de atualizar a referÃªncia e rodar a suÃ­te novamente.

## CorreÃ§Ãµes locais verificadas

- As consultas de tickets, pessoas e serviÃ§os agora limitam a resposta Ã  quantidade solicitada mesmo quando a origem devolve mais registros. Linhas que nÃ£o sÃ£o objetos sÃ£o tratadas como falha de origem. A regressÃ£o estÃ¡ em `tests/mcp-collection-limit-regression.test.ts`.
- A consulta de serviÃ§os recusa uma pÃ¡gina cujo deslocamento ultrapasse 10.000 antes de acessar a origem. A falha Ã© classificada como argumento invÃ¡lido. O mesmo teste cobre o limite e a recusa.
- Os trÃªs catÃ¡logos recusam uma contagem incompatÃ­vel com a pÃ¡gina, evitando continuaÃ§Ã£o sem avanÃ§o. A regressÃ£o estÃ¡ em `tests/mcp-catalog-coverage-regression.test.ts`.

## PendÃªncias da revisÃ£o

- Revisar as condiÃ§Ãµes restantes entre campos, incluindo critÃ©rios seletivos e datas. A escolha de identificador nas cinco consultas permanece pendente de autorizaÃ§Ã£o para atualizar a referÃªncia do catÃ¡logo no teste existente.
- Manter a revisÃ£o de erros equivalentes e cobertura por ferramenta nas prÃ³ximas mudanÃ§as. Os casos de resposta malformada, limite excedido e continuaÃ§Ã£o sem avanÃ§o tÃªm regressÃµes locais.
- Validar consumo dos metadados em clientes reais quando houver acesso autorizado. Os testes locais nÃ£o demonstram comportamento da interface de cada cliente.
- Tratar infraestrutura em PRs independentes conforme as issues [#149](https://github.com/gmtth/beta-all/issues/149), [#150](https://github.com/gmtth/beta-all/issues/150) e [#151](https://github.com/gmtth/beta-all/issues/151), abertas na consulta desta data. Preservar seus critÃ©rios prÃ³prios e nÃ£o misturar mudanÃ§as de infraestrutura Ã s correÃ§Ãµes de ferramentas.

## VerificaÃ§Ã£o local

A suÃ­te TypeScript anterior ao novo teste de proteÃ§Ã£o concluiu com 547 aprovaÃ§Ãµes, 1 ignorado e nenhuma falha. O novo teste de proteÃ§Ã£o passou separadamente. Typecheck e inventÃ¡rio de 35 contratos passaram. A tentativa experimental de alterar o esquema falhou apenas na referÃªncia fixa do catÃ¡logo e foi retirada. NÃ£o houve chamadas ao Movidesk ou publicaÃ§Ã£o de ambiente.

## DecisÃ£o de sequÃªncia

A exclusÃ£o da escrita Movidesk vale para a frente atual. ApÃ³s concluir o MVP, o usuÃ¡rio quer retornar Ã  padronizaÃ§Ã£o de `movidesk_update_ticket`. O backlog correspondente estÃ¡ no dossier do MCP.

**Nova rodada de verificaÃ§Ã£o em 2026-12-28:** apÃ³s as correÃ§Ãµes locais, a suÃ­te TypeScript concluiu com 553 testes, 552 aprovados, 1 ignorado e nenhuma falha. O typecheck, o inventÃ¡rio de 35 ferramentas e o build passaram. Os testes usam dados sintÃ©ticos e nÃ£o comprovam o comportamento dos clientes conectados.

A main avançou para `211b3065` durante a verificação. A diferença desde `222ea253` contém apenas o registro documental da PR #221 no dossier MCP.
