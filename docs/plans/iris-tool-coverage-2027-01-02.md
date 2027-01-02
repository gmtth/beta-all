# Cobertura prática do catálogo Íris

Inventário do checkout abc81ed2 contém 38 ferramentas comuns. O catálogo conectado HML acrescenta movidesk_probe_catalog, exclusivo de HML. Os 38 subtestes de wire passaram com fixtures, além de 27 testes de recursos, tasks, elicitação e escrita. Esses testes não comprovam sucesso no provedor real. A latência abaixo é local e inclui mocks. A evidência HML comunicada é datada por versão e não equivale a execução na v46.

| Ferramenta | Campos de entrada | Evidência positiva ou limite | Negativo | Paginação declarada | ms sintéticos | Efeito |
|---|---|---|---|---|---:|---|
| movidesk_get_ticket | ticket_id | v45: chamado de teste relido; estado preservado | negativo HML específico não comprovado | não declarada | 44.83 | leitura |
| movidesk_get_ticket_timeline | ticket_id, protocol, include_past | v45: protocolo, 1/1, completo | negativo HML específico não comprovado | não declarada | 13.77 | leitura |
| movidesk_list_ticket_attachments | ticket_id, protocol, include_past, limit, cursor | v45: lista vazia completa no chamado de teste | negativo HML específico não comprovado | limit, cursor | 18.85 | leitura |
| movidesk_get_attachment | ticket_id, protocol, include_past, attachment_id | v45: anexo inexistente no chamado existente → NOT_FOUND do anexo; chamado inexistente → NOT_FOUND do ticket | v45: hash ausente e ticket ausente diferenciados | não declarada | 7.06 | leitura |
| movidesk_summarize_ticket | ticket_id, protocol, include_past | v45: resumo factual do chamado de teste, sem hipóteses afirmadas | negativo HML específico não comprovado | não declarada | 9.16 | leitura |
| movidesk_classify_ticket_issue | ticket_id, protocol, include_past | v45: não classificado, confiança baixa, sem categoria oficial | negativo HML específico não comprovado | não declarada | 9.73 | leitura |
| movidesk_search_tickets | id, protocol, filter, keyword, from_date, to_date, created_date, last_update, date_field, responsible_id, responsible_email, owner_team, status, base_status, urgency, category, service, client_id, include_past, select, expand, orderby, top, skip | v45: protocolo do chamado de teste encontrado | negativo HML específico não comprovado | top, skip | 24.24 | leitura |
| movidesk_get_backlog | top, current_skip, historical_skip, current_done, historical_done | fontes concluídas: zero chamadas comprovado em rodada anterior; percurso completo pendente | negativo HML específico não comprovado | top, current_skip, historical_skip | 23.78 | leitura |
| movidesk_get_ticket_metrics | metric, from_date, to_date, group_by, top, current_skip, historical_skip, current_done, historical_done | v45: fontes concluídas, zero chamadas; paginação normal em rodada anterior | fontes concluídas não consultam upstream | top, current_skip, historical_skip | 24.73 | leitura |
| movidesk_list_open_tickets | created_date, filter, orderby, top, skip | wire sintético; positivo HML individual pendente | negativo HML específico não comprovado | top, skip | 17.18 | leitura |
| movidesk_search_ticket_content | id, protocol, filter, keyword, from_date, to_date, created_date, last_update, date_field, responsible_id, responsible_email, owner_team, status, base_status, urgency, category, service, client_id, include_past, select, expand, orderby, top, skip, case_sensitive | v45: termo da descrição inicial encontrado, página truncada explicitada | negativo HML específico não comprovado | top, skip | 16.51 | leitura |
| movidesk_find_similar_tickets | ticket_id, keyword, from_date, to_date, date_field, owner_team, category, service, client_id, top, skip | v45: referência válida, zero semelhantes e quatro candidatos | negativo HML específico não comprovado | top, skip | 10.12 | leitura |
| movidesk_detect_recurrent_issues | from_date, to_date, date_field, owner_team, category, service, status, candidate_source, candidate_top, candidate_skip, min_occurrences, top, skip | v45: um candidato, zero grupos, próxima página indicada | negativo HML específico não comprovado | candidate_top, candidate_skip, top, skip | 17.74 | leitura |
| movidesk_search_people | id, name, email, profileType, active, filter, select, expand, orderby, top, skip | v45: ID do cadastro de teste encontrado; superior sintético ausente | negativo HML específico não comprovado | top, skip | 8.44 | leitura |
| movidesk_list_services | id, name, active, filter, select, expand, orderby, top, skip, page, page_size | v44: filtro seletivo retornou vazio válido | negativo HML específico não comprovado | top, skip, page, page_size | 8.32 | leitura |
| movidesk_list_statuses | top, skip, order_by_id | v45: páginas skip 0 e 2 distintas | negativo HML específico não comprovado | top, skip | 8.2 | leitura |
| movidesk_list_urgencies | top, skip, order_by_id | v44: top 2 aprovado | negativo HML específico não comprovado | top, skip | 6.39 | leitura |
| movidesk_list_categories | top, skip, order_by_id | v44: top 2 aprovado | negativo HML específico não comprovado | top, skip | 5.83 | leitura |
| movidesk_get_agent_teams | person_id | wire sintético; positivo HML individual pendente | negativo HML específico não comprovado | não declarada | 6.21 | leitura |
| movidesk_get_person_assets | person_id | relato anterior: consulta do próprio cadastro encontrou disponibilidade; v46 pendente | negativo HML específico não comprovado | não declarada | 7.32 | leitura |
| movidesk_get_ticket_custom_fields | ticket_id | wire sintético; positivo HML individual pendente | negativo HML específico não comprovado | não declarada | 10.47 | leitura |
| movidesk_list_metadata | top, skip | relato anterior: catálogo respondeu; v46 pendente | negativo HML específico não comprovado | top, skip | 8.2 | leitura |
| movidesk_create_ticket | subject, description, type, category, urgency, status, justification, serviceFirstLevelId, clients, owner, ownerTeam, tags | v43: criado um único chamado interno com cliente explícito, confirmado por releitura; não repetir | fixture: cliente ausente recusado antes do PATCH/POST | não declarada | 6.94 | escrita; confirmação necessária |
| movidesk_update_ticket | ticket_id, changes | v44: título alterado e restaurado com confirmação; v45: status preservado | fixture: recusa, concorrência e resultado incerto sem retry | não declarada | 15.16 | escrita; confirmação necessária |
| movidesk_update_ticket_relation | ticket_id, related_ticket_id, relation, operation | somente fixture; teste real exige segundo chamado autorizado | fixture: confirmação/negação; falta segundo chamado real | não declarada | 3.98 | escrita; confirmação necessária |
| movidesk_manage_person | operation, person_id, fields | v43: edições controladas no cadastro próprio; v45: teams e superior inválidos bloqueados, 31 campos iguais | v45: teams de cliente e bossId inexistente bloqueados | não declarada | 13.63 | escrita; confirmação necessária |
| knowledge_list_sources | limit, cursor | v45: duas fontes paginadas, cursor informado | negativo HML específico não comprovado | limit, cursor | 8.41 | leitura |
| knowledge_get_record | recordId, limit, cursor | wire sintético; positivo HML individual pendente | negativo HML específico não comprovado | limit, cursor | 8.95 | leitura |
| knowledge_search | query, limit, sourceId, recordType, createdFrom, createdTo, cursor | v39: 500 transitório seguido de sucesso; causa não confirmada | v39: erro externo não é entrada inválida; causa upstream não provada | limit, cursor | 21.59 | leitura |
| knowledge_import_movidesk_ticket | ticket_id | somente fixture isolada nesta rodada; não gravar no banco compartilhado | negativo HML específico não comprovado | não declarada | 12.99 | escrita; confirmação necessária |
| work_process_get | processId, client, limit, cursor | wire sintético; positivo HML individual pendente | negativo HML específico não comprovado | limit, cursor | 9.8 | leitura |
| work_process_list | status, limit, cursor | v45: dois ativos e cursor | negativo HML específico não comprovado | limit, cursor | 6.69 | leitura |
| work_process_get_proposal | proposalId | wire sintético; positivo HML individual pendente | negativo HML específico não comprovado | não declarada | 7.8 | leitura |
| work_process_list_proposals | status, limit, cursor | wire sintético; positivo HML individual pendente | negativo HML específico não comprovado | limit, cursor | 8.33 | leitura |
| work_process_search | query, client, limit, cursor | relato anterior: consulta geral e isolamento de cliente em fixtures | negativo HML específico não comprovado | limit, cursor | 9.18 | leitura |
| work_process_submit_proposal | target_process_id, proposed_process_title, proposed_process_summary, change_summary, idempotency_key, changes | somente fixture isolada nesta rodada; não gravar no banco compartilhado | negativo HML específico não comprovado | não declarada | 17.5 | escrita; confirmação necessária |
| record_feedback | idempotency_key, event_type, category, signal_source, feedback_polarity, friction_level, frustration_evidence, user_confirmed, context, declared_reason, reason_category, reason_inference, reason_confidence, tool_event_ref, profanity, cluster_suggestion | somente fixture isolada nesta rodada; não gravar no banco compartilhado | negativo HML específico não comprovado | não declarada | 10.98 | escrita; confirmação necessária |
| iris_health_check | depth | wire sintético; positivo HML individual pendente | negativo HML específico não comprovado | não declarada | 9.73 | leitura |
| movidesk_probe_catalog | route, skip, top, order_by_id | HML exclusiva; amostras históricas de catálogos | rota justifications candidata sem cobertura completa | skip, top | — | leitura sanitizada |

## Evidências e limites

- Os campos e a paginação declarada vêm do schema local. Os exemplos de negócio exigem validação pelo cliente. Os testes de wire incluem caminhos de negação; não provam gravação.
- O relatório de leitura v45 inclui também status, métricas e fluxos do chamado controlado. Não percorre automaticamente todas as páginas. A v46 deve ser validada por cliente e versão.
- A criação de pessoa e chamado e a edição controlada foram verificadas em HML em rodadas anteriores. Não repetir criação para evitar duplicatas. A confirmação nativa, releitura e restauração são exigidas para qualquer escrita permitida.
- Escritas de conhecimento, processos e feedback usam apenas fixtures ou banco efêmero. A base compartilhada não é ambiente de teste mutável.
- Recursos, subscriptions, tasks, elicitação e transporte foram exercitados em testes sintéticos. Prompts e compatibilidade legacy exigem evidência do cliente; o catálogo legacy exclui escritas dependentes da confirmação moderna.
- A evidência individual dos demais caminhos permanece pendente. A matriz não afirma aceite de todas as operações ou latência real.


## Evidência HML v45 e v46

A matriz distingue observação real, schema e simulação. O cliente HML v45 confirmou paginação de status, fontes e processos, métricas com ambas as fontes concluídas sem requisições, timeline do único chamado autorizado, anexos vazios, campos customizados sem valores, resumo/classificação e busca de conteúdo. Similaridade retornou zero entre quatro candidatos; recorrência examinou um candidato e informou truncamento e próximo skip. O v46 autenticado confirmou basic/deep healthy, oito RPCs no profundo e cinco scopes. A escrita v44 e v45 foi validada somente no cadastro e chamado próprios, com confirmação e releitura. Não houve nova criação no v46.

A suíte sintética de protocolo passou 99/99 e a de navegador 26/26. Os testes isolados não provam escritas reais nas bases compartilhadas. O aceite funcional integral do catálogo no cliente final ainda depende dos resultados independentes da versão integrada.


## Complemento independente HML v46

O cliente confirmou get_ticket, busca, timeline 1/1, anexos vazios, campos sem valores, resumo e classificação do chamado autorizado 7886. Categorias, urgências e status retornaram páginas; metadados e serviços confirmaram serviço inativo. Busca de pessoa encontrou o cadastro próprio, sem equipes; ativos associados não foram informados. A lista aberta com filtro exato encontrou o chamado. Backlog e métricas com fontes concluídas fizeram zero requisições externas.

A busca de conhecimento filtrada falhou uma vez com UPSTREAM_UNAVAILABLE, service_error, trace 604054e0-47dd-4975-8cc1-299c816140d2, e o reteste único retornou dois registros em cerca de 8,1 s. Health profundo saudável não comprova essa operação. No intervalo, edge_logs registrou HTTP 500 em search_knowledge_v2 às 16:32:16Z com 8530 ms de upstream e 200 às 16:33:19Z com 5891 ms. Não há ID compartilhado que prove correspondência inequívoca. A causa interna permanece em investigação. Não extrapolar o reteste para aceite de estabilidade.

Fontes e processos foram paginados em duas páginas; processo por ID, busca de processo, propostas e proposta individual responderam. Similaridade, recorrência, conteúdo e anexos têm evidências de leitura descritas no histórico. Escritas reais só no cadastro e chamado de teste já autorizados. As demais escritas e capacidades avançadas exigem os testes isolados descritos acima.

### Cobertura independente v46

As 32 ferramentas de leitura foram invocadas no cliente HML. Em 31 houve resposta normal ou negativo esperado. A busca de conhecimento falhou intermitentemente e passou no reteste único. Isso não equivale a 32 aprovações integrais. Download positivo não foi comprovado por falta de anexo no chamado autorizado.

O anexo ausente retornou 404 da ferramenta, trace 88d342d9-874f-4c75-9011-bc7a8c187375. Similaridade avaliou quatro candidatos sem correspondência. Recorrência avaliou um candidato, sem grupos, com truncamento e próximo offset 1. Backlog atual com top 1 informou continuação; histórico concluído não foi consultado. Busca de conteúdo encontrou descrição inicial. As sete ferramentas de escrita têm cobertura sintética e evidências reais anteriores limitadas ao cadastro e chamado de teste. Importação, propostas e feedback reais permanecem sem teste mutável na base compartilhada.


## Complemento HML v47

Health basic e deep autenticados passaram em v47, traces `73320dcd-6c42-4b8f-a1fb-b15e008a39fb` e `180ad549-1a18-4542-8954-21d487a16edb`. Deep verificou oito RPCs. A busca filtrada falhou uma vez sem diagnóstico capturado e passou no único reteste. O ramo SQLSTATE ainda não foi observado em falha real v47. A matriz de 32 leituras anterior não foi repetida integralmente nesta versão. Nenhuma escrita real.


## Complemento de escrita HML v47

A criação única do chamado 7887 retornou `verified` com ID. O vínculo 7886 → 7887 foi confirmado por leituras de ambos os lados. Ambos ficaram Aguardando/Teste. O vínculo foi autorizado a permanecer. O download positivo aguarda anexo de teste autorizado no 7887. O 7869 retornou 404 e não foi alterado. Não repetir criação.


## Download positivo HML v47

O cliente independente listou um anexo do 7886 e leu um JPEG de 5.797.092 bytes, efetivamente renderizado. O retorno indicou conteúdo não confiável. O 7887 não tinha anexos. Os casos negativos de anexo inexistente e chamado inexistente também passaram. Nenhum conteúdo, hash ou dado pessoal foi registrado.
