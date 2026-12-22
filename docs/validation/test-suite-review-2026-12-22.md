# Revisão da suíte de testes — 2026-12-22

## Resultado

Revisão dos testes versionados, seus consumidores e os jobs de `.github/workflows/quality.yml`. A decisão considera comportamento atual, contratos dos dossiês e a diferença entre testes de unidade, protocolo, interface e banco.

- Removido `mcp/movidesk/tests/sites-mcp-manifest.test.mjs`. O teste repetia a leitura dos mesmos dois manifestos feita por `scripts/tests/iris-oauth-contract.test.mjs`. A verificação compartilhada também rejeita uma lista de capabilities malformada. O contrato continua executado no job Node e no job OAuth.
- Adicionado `scripts/tests/iris-oauth-live-smoke.test.mjs`. Exercita o processo real do smoke com respostas HTTP sintéticas, incluindo emissor incorreto, vazamento de recurso, ambiente inválido e a exigência de redirecionamento manual.
- Os demais testes foram preservados. Os testes de protocolo e de ferramentas têm sobreposição de cenários, mas atravessam fronteiras diferentes. Os snapshots de documentos de migração verificam registros históricos versionados.

## Inventário por arquivo

Os caminhos abaixo são relativos ao diretório indicado em cada grupo. Todos permanecem, salvo a remoção descrita acima.

### MCP — `mcp/movidesk/tests/`

| Arquivo | Evidência que preserva |
| --- | --- |
| database-browser.test.ts | Limites e autorização do navegador de banco |
| feedback-tools.test.ts | Escopos, autoria e validação de feedback |
| health-tools.test.ts | Diagnóstico e ambiente explícito |
| integration-status.test.ts | Sonda externa limitada e falha sem credenciais |
| knowledge-tools.test.ts | Busca, fontes, paginação e contratos de conhecimento |
| mcp-catalog-pagination.test.ts | Páginas completas e cursores inválidos |
| mcp-elicitation-capability.test.ts | Negociação de capacidade |
| mcp-elicitation-transport.test.ts | Respostas e recusas no transporte |
| mcp-resource-change-tracker.test.ts | Alterações e expiração de recursos |
| mcp-runtime-events.test.ts | Persistência e notificações entre instâncias |
| mcp-tasks.test.ts | Limites e expiração de tasks |
| mcp-tools.characterization.test.ts | Recorrência, similaridade, backlog e falhas |
| movidesk-analysis.test.ts | Cache e janela de consultas |
| movidesk-insights.test.ts | Evidência, hipóteses e classificação |
| movidesk-metric-observation.test.ts | Cabeçalhos numéricos limitados |
| movidesk-metrics.test.ts | Datas, paginação e resultados parciais |
| movidesk-response.test.ts | Erros upstream sem JSON |
| movidesk-service-filter.test.ts | Tipos de filtros OData de pessoas e serviços |
| movidesk-timeline.test.ts | Sequência e autoria de eventos |
| oauth-auth-challenge.test.ts | Desafios de autenticação e escopos |
| oauth-clients.test.ts | Registro de clientes e PKCE |
| oauth-mcp-local-runtime.test.ts | Transporte local com D1 e rede isolados |
| oauth-principal-authorization.test.ts | Cadeia de autorização e negativas |
| oauth-principal-workerd.test.ts | Autorização no runtime Workerd |
| oauth-reconnect-boundary.test.ts | Separação entre login do Site e OAuth MCP |
| oauth-refresh.test.ts | Migração e revogação de famílias de tokens |
| oauth-schema.test.ts | Inicialização idempotente e erros reais de DDL |
| oauth-token-lifetime.test.ts | Configuração e persistência de validade |
| oauth-user-scopes.test.ts | Escopos efetivos por papel |
| project-smoke.test.ts | Contratos das ferramentas pelo protocolo MCP |
| rendered-html.test.mjs | Contratos da interface e rotas documentadas por código |
| semantic-catalog.test.ts | Regras semânticas e metadados |
| supabase-feedback.test.ts | Cabeçalhos e payloads de feedback |
| supabase-knowledge.test.ts | RPCs e classificação de falhas |
| supabase-rest-headers.test.ts | Compatibilidade de chaves Supabase |
| supabase-work-processes.test.ts | Chaves canônicas, isolamento e RPCs |
| tool-metrics-layout.test.mjs | Apresentação de métricas no painel |
| tool-security-schemes.test.ts | Escopos publicados por ferramenta |
| work-process-admin-handlers.test.ts | Autorização e decisões no painel |
| work-process-integration.test.ts | MCP e PostgREST reais em banco efêmero |
| work-process-tools.test.ts | Propostas e buscas limitadas por cliente |
| worker-index-workerd.test.ts | Descoberta no entrypoint do Worker |
| worker-runtime-logs.test.mjs | Retenção, redação e acesso aos logs |
| admin-browser/feedback-admin.spec.ts | Fluxos visuais de revisão de feedback |
| admin-browser/work-process-admin.spec.ts | Fila, erros, paginação e aprovação no navegador |

O harness do navegador e o Worker de teste em `workerd/` são suporte às suítes acima.

### Plugin — `plugins/iris/tests/`

| Arquivo | Evidência que preserva |
| --- | --- |
| test_clickup_write_approval.py | Aprovação explícita e prévia de escrita |
| test_iris_migration_compatibility.py | Registros históricos de migração e rollback |
| test_iris_reference_inventory.py | Referências e identidade técnica |
| test_iris_skill_contract_coverage.py | Cobertura estrutural de skills e rotas |
| test_iris_visual_identity.py | Ícones e metadados distribuídos |
| test_movidesk_report.py | Cálculos e geração do relatório |
| test_qa_registration_contract.py | Identidade, evidência e aprovação de registro QA |
| test_validate_iris_anl_skills.py | Casos positivos e negativos do validador |
| test_validate_iris_identity_cases.py | Estrutura dos cenários de identidade |

Os validadores de skills e roteamento são estruturais. As dez avaliações humanas de identidade continuam sem execução registrada.

### Banco — `infra/supabase/tests/`

| Arquivo | Evidência que preserva |
| --- | --- |
| feedback_cluster_confidence_listing_test.sql | Listagem e confiança de grupos |
| feedback_cluster_merge_test.sql | Fusão e autorização de grupos |
| feedback_cluster_separation_test.sql | Separação e preservação de eventos |
| feedback_cluster_suggestions_test.sql | Sugestões e elegibilidade |
| feedback_profanity_context_test.sql | Contexto de termos ofensivos |
| knowledge_import_outcome_test.sql | Resultados de importação |
| knowledge_record_read_test.sql | Leitura de registros |
| knowledge_search_ranking.test.sql | Ordenação lexical |
| knowledge_search_v2_test.sql | Contrato de busca |
| knowledge_sources_read_test.sql | Leitura de fontes |
| work_process_read_rpc_test.sql | Leitura de processos por cliente |
| work_process_rpc_test.sql | Propostas e revisão transacional |

### Scripts e protocolo

| Arquivo | Evidência que preserva |
| --- | --- |
| scripts/tests/iris-oauth-contract.test.mjs | Contrato de discovery e login |
| scripts/tests/iris-oauth-github.test.mjs | Revisão Git e checks exigidos |
| scripts/tests/iris-oauth-live-smoke.test.mjs | Execução do smoke com HTTP simulado |
| scripts/tests/sites-sync.test.mjs | Seleção segura de Sites |
| scripts/tests/windows-env.test.mjs | PATH no Windows |
| mcp/movidesk/spikes/mcp-v2/handler.test.mjs | Experimento isolado de SDK v2 e elicitação |

O spike continua separado do runtime de produção e tem job próprio. Sua aprovação demonstra o experimento com a versão fixada do SDK.

## Execução e limites

O job Node executa os testes TypeScript, os testes `.mjs`, o build, o typecheck e o catálogo semântico. O job de navegador executa Playwright. O job do plugin executa unittest e os validadores. Os jobs Supabase executam migrations, lint, pgTAP e integração em banco efêmero. O spike tem instalação e execução próprias.

A integração PostgREST é ignorada na execução TypeScript comum e habilitada no job dedicado. O teste de reconexão interativa no ChatGPT/Codex continua dependente do cliente real. Nenhum teste mutável deve apontar para Produção.
