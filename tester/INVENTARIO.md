# Inventário da centralização de testes

Referência da migração da PR #242 em 2026-12-30. A origem é o caminho na main consultada. Arquivos auxiliares acompanham os testes e não representam casos executáveis individuais. A comparação de renomes usa o histórico Git.

Base `fc8938d0aa3722346d09c0489096bbc7b66117aa` e revisão `79d62aeec498b9a952a185f138e0d8be97e3b5f7`. Evidência de execução dos grupos na [CI 813](https://github.com/gmtth/beta-all/actions/runs/52769630104) e nos [comandos da CI](../.github/workflows/quality.yml). O resultado de um grupo não comprova execução individual de seus auxiliares.

## Comandos e dependências

| Grupo | Execução e dependências |
|---|---|
| MCP TS | `node ../../node_modules/tsx/dist/cli.mjs --test ../../tester/tests/mcp/*.test.ts` em `mcp/movidesk`; Node, dependências npm da raiz e MCP. `work-process-integration.test.ts` exige `BETA_WORK_PROCESS_INTEGRATION=1` e o Supabase isolado preparado no job de integração; sem a flag, o caso é pulado. |
| MCP JS | `node --test ../../tester/tests/mcp/*.test.mjs` em `mcp/movidesk`; Node e dependências npm. |
| Navegador | `npm run test:admin-browser` em `mcp/movidesk`; Playwright, Chromium e dependências npm. Arquivos de apoio servem ao navegador. |
| Plugin | `python -m unittest discover -s ../../tester/tests/plugin -v` em `plugins/iris`; Python e fontes do plugin. Validadores de habilidades e roteamento também são executados na CI. Arquivos auxiliares e casos humanos não são executados isoladamente. |
| SQL | `supabase test db --local --workdir infra tester/tests/supabase` na raiz; CLI Supabase e banco efêmero da CI. Nunca executar na base de Produção. |
| Scripts | `node --test tester/tests/scripts/*.test.mjs` na raiz; Node. O executor OAuth é chamado pelo job OAuth com acesso autorizado ao GitHub. |
| OAuth | `node tester/tests/scripts/test-iris-oauth-github.mjs --ci` na raiz, com GitHub CLI e token da CI; o job passa o número da PR quando disponível. |
| Spike | `npm test` em `mcp/movidesk/spikes/mcp-v2`; Node e `npm ci` na raiz e no spike, pois o teste importa o cliente MCP da raiz. |
| Estrutura | `node --test tester/tests/structure.test.mjs` na raiz; Node e arquivos rastreados pelo Git. |

## Arquivos

| Caminho anterior | Caminho central | Tipo | Grupo |
|---|---|---|---|
| `mcp/movidesk/spikes/mcp-v2/handler.test.mjs` | `tester/tests/mcp-spike/handler.test.mjs` | Teste | Spike |
| `mcp/movidesk/tests/admin-browser/feedback-admin.spec.ts` | `tester/tests/mcp/admin-browser/feedback-admin.spec.ts` | Teste | Navegador |
| `mcp/movidesk/tests/admin-browser/harness.tsx` | `tester/tests/mcp/admin-browser/harness.tsx` | Auxiliar | Navegador |
| `mcp/movidesk/tests/admin-browser/index.html` | `tester/tests/mcp/admin-browser/index.html` | Auxiliar | Navegador |
| `mcp/movidesk/tests/admin-browser/vite.config.ts` | `tester/tests/mcp/admin-browser/vite.config.ts` | Auxiliar | Navegador |
| `mcp/movidesk/tests/admin-browser/work-process-admin.spec.ts` | `tester/tests/mcp/admin-browser/work-process-admin.spec.ts` | Teste | Navegador |
| `mcp/movidesk/tests/cenci-oauth-flow.test.ts` | `tester/tests/mcp/cenci-oauth-flow.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/cenci-tools.test.ts` | `tester/tests/mcp/cenci-tools.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/database-browser.test.ts` | `tester/tests/mcp/database-browser.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/feedback-tools.test.ts` | `tester/tests/mcp/feedback-tools.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/health-assessment.test.ts` | `tester/tests/mcp/health-assessment.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/health-sites-version.test.ts` | `tester/tests/mcp/health-sites-version.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/health-tools.test.ts` | `tester/tests/mcp/health-tools.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/health-write-scope.test.ts` | `tester/tests/mcp/health-write-scope.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/integration-status.test.ts` | `tester/tests/mcp/integration-status.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/knowledge-tools.test.ts` | `tester/tests/mcp/knowledge-tools.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-annotation-audit.test.mjs` | `tester/tests/mcp/mcp-annotation-audit.test.mjs` | Teste | MCP JS |
| `mcp/movidesk/tests/mcp-catalog-coverage-regression.test.ts` | `tester/tests/mcp/mcp-catalog-coverage-regression.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-catalog-pagination.test.ts` | `tester/tests/mcp/mcp-catalog-pagination.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-collection-limit-regression.test.ts` | `tester/tests/mcp/mcp-collection-limit-regression.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-elicitation-capability.test.ts` | `tester/tests/mcp/mcp-elicitation-capability.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-elicitation-defaults.test.ts` | `tester/tests/mcp/mcp-elicitation-defaults.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-elicitation-malformed.test.ts` | `tester/tests/mcp/mcp-elicitation-malformed.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-elicitation-transport.test.ts` | `tester/tests/mcp/mcp-elicitation-transport.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-p0-contracts.test.ts` | `tester/tests/mcp/mcp-p0-contracts.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-pagination-boundaries.test.ts` | `tester/tests/mcp/mcp-pagination-boundaries.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-resource-change-tracker.test.ts` | `tester/tests/mcp/mcp-resource-change-tracker.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-runtime-events.test.ts` | `tester/tests/mcp/mcp-runtime-events.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-task-lease.test.ts` | `tester/tests/mcp/mcp-task-lease.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-tasks.test.ts` | `tester/tests/mcp/mcp-tasks.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-ticket-identifier-guard.test.ts` | `tester/tests/mcp/mcp-ticket-identifier-guard.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-ticket-identifier-schema.test.ts` | `tester/tests/mcp/mcp-ticket-identifier-schema.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-tool-trace-errors.test.ts` | `tester/tests/mcp/mcp-tool-trace-errors.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-tool-trace.test.ts` | `tester/tests/mcp/mcp-tool-trace.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-tools.characterization.test.ts` | `tester/tests/mcp/mcp-tools.characterization.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/mcp-wire-results.test.ts` | `tester/tests/mcp/mcp-wire-results.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/miniflare-v4-compat.ts` | `tester/tests/mcp/miniflare-v4-compat.ts` | Auxiliar | MCP TS |
| `mcp/movidesk/tests/movidesk-analysis.test.ts` | `tester/tests/mcp/movidesk-analysis.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-catalog-probe.test.ts` | `tester/tests/mcp/movidesk-catalog-probe.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-catalogs.test.ts` | `tester/tests/mcp/movidesk-catalogs.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-custom-field-assessment.test.ts` | `tester/tests/mcp/movidesk-custom-field-assessment.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-custom-field-comparison.test.ts` | `tester/tests/mcp/movidesk-custom-field-comparison.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-custom-field-write.test.ts` | `tester/tests/mcp/movidesk-custom-field-write.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-custom-file-comparison.test.ts` | `tester/tests/mcp/movidesk-custom-file-comparison.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-custom-file-preservation.test.ts` | `tester/tests/mcp/movidesk-custom-file-preservation.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-custom-read-diagnostic.test.ts` | `tester/tests/mcp/movidesk-custom-read-diagnostic.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-custom-write-diagnostic.test.ts` | `tester/tests/mcp/movidesk-custom-write-diagnostic.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-edit-context.test.ts` | `tester/tests/mcp/movidesk-edit-context.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-get-ticket-sla.test.ts` | `tester/tests/mcp/movidesk-get-ticket-sla.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-host-approval-wire.test.ts` | `tester/tests/mcp/movidesk-host-approval-wire.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-host-approval.test.ts` | `tester/tests/mcp/movidesk-host-approval.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-insights.test.ts` | `tester/tests/mcp/movidesk-insights.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-metric-observation.test.ts` | `tester/tests/mcp/movidesk-metric-observation.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-metrics.test.ts` | `tester/tests/mcp/movidesk-metrics.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-null-justification.test.ts` | `tester/tests/mcp/movidesk-null-justification.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-partial-reconciliation.test.ts` | `tester/tests/mcp/movidesk-partial-reconciliation.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-proxy-authorization.test.ts` | `tester/tests/mcp/movidesk-proxy-authorization.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-response.test.ts` | `tester/tests/mcp/movidesk-response.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-scope-read-contract.test.ts` | `tester/tests/mcp/movidesk-scope-read-contract.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-service-filter.test.ts` | `tester/tests/mcp/movidesk-service-filter.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-sla-relations.test.ts` | `tester/tests/mcp/movidesk-sla-relations.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-sla-timestamp.test.ts` | `tester/tests/mcp/movidesk-sla-timestamp.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-sla-zone-evidence.test.ts` | `tester/tests/mcp/movidesk-sla-zone-evidence.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-ticket-create-identity-diagnostic.test.ts` | `tester/tests/mcp/movidesk-ticket-create-identity-diagnostic.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-ticket-create-tool.test.ts` | `tester/tests/mcp/movidesk-ticket-create-tool.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-ticket-edit-fields-regression.test.ts` | `tester/tests/mcp/movidesk-ticket-edit-fields-regression.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-ticket-edit-plan.test.ts` | `tester/tests/mcp/movidesk-ticket-edit-plan.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-ticket-relation-remove-regression.test.ts` | `tester/tests/mcp/movidesk-ticket-relation-remove-regression.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-ticket-relation-tool.test.ts` | `tester/tests/mcp/movidesk-ticket-relation-tool.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-timeline.test.ts` | `tester/tests/mcp/movidesk-timeline.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/movidesk-write-authorization-regression.test.ts` | `tester/tests/mcp/movidesk-write-authorization-regression.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/oauth-auth-challenge.test.ts` | `tester/tests/mcp/oauth-auth-challenge.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/oauth-clients.test.ts` | `tester/tests/mcp/oauth-clients.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/oauth-connection-scopes.test.ts` | `tester/tests/mcp/oauth-connection-scopes.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/oauth-mcp-local-runtime.test.ts` | `tester/tests/mcp/oauth-mcp-local-runtime.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/oauth-principal-authorization.test.ts` | `tester/tests/mcp/oauth-principal-authorization.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/oauth-principal-workerd.test.ts` | `tester/tests/mcp/oauth-principal-workerd.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/oauth-reconnect-boundary.test.ts` | `tester/tests/mcp/oauth-reconnect-boundary.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/oauth-refresh.test.ts` | `tester/tests/mcp/oauth-refresh.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/oauth-schema.test.ts` | `tester/tests/mcp/oauth-schema.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/oauth-token-lifetime.test.ts` | `tester/tests/mcp/oauth-token-lifetime.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/oauth-user-scopes.test.ts` | `tester/tests/mcp/oauth-user-scopes.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/project-smoke.test.ts` | `tester/tests/mcp/project-smoke.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/query-timeout.test.ts` | `tester/tests/mcp/query-timeout.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/rendered-html.test.mjs` | `tester/tests/mcp/rendered-html.test.mjs` | Teste | MCP JS |
| `mcp/movidesk/tests/semantic-catalog.test.ts` | `tester/tests/mcp/semantic-catalog.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/supabase-feedback.test.ts` | `tester/tests/mcp/supabase-feedback.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/supabase-knowledge.test.ts` | `tester/tests/mcp/supabase-knowledge.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/supabase-rest-headers.test.ts` | `tester/tests/mcp/supabase-rest-headers.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/supabase-work-processes.test.ts` | `tester/tests/mcp/supabase-work-processes.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/tool-metrics-layout.test.mjs` | `tester/tests/mcp/tool-metrics-layout.test.mjs` | Teste | MCP JS |
| `mcp/movidesk/tests/tool-security-schemes.test.ts` | `tester/tests/mcp/tool-security-schemes.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/work-process-admin-handlers.test.ts` | `tester/tests/mcp/work-process-admin-handlers.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/work-process-integration.test.ts` | `tester/tests/mcp/work-process-integration.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/work-process-tools.test.ts` | `tester/tests/mcp/work-process-tools.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/worker-index-workerd.test.ts` | `tester/tests/mcp/worker-index-workerd.test.ts` | Teste | MCP TS |
| `mcp/movidesk/tests/worker-runtime-logs.test.mjs` | `tester/tests/mcp/worker-runtime-logs.test.mjs` | Teste | MCP JS |
| `mcp/movidesk/tests/workerd/oauth-principal-worker.ts` | `tester/tests/mcp/workerd/oauth-principal-worker.ts` | Auxiliar | MCP TS |
| `plugins/iris/tests/avaliacao-skills-impactadas-2026-10-25.md` | `tester/tests/plugin/avaliacao-skills-impactadas-2026-10-25.md` | Auxiliar | Plugin |
| `plugins/iris/tests/clickup-write-approval-cases-v1.json` | `tester/tests/plugin/clickup-write-approval-cases-v1.json` | Auxiliar | Plugin |
| `plugins/iris/tests/iris-confidence-index-cases-v1.md` | `tester/tests/plugin/iris-confidence-index-cases-v1.md` | Auxiliar | Plugin |
| `plugins/iris/tests/iris-identity-cases-v1.json` | `tester/tests/plugin/iris-identity-cases-v1.json` | Auxiliar | Plugin |
| `plugins/iris/tests/iris-identity-evaluation-report-template-v1.md` | `tester/tests/plugin/iris-identity-evaluation-report-template-v1.md` | Auxiliar | Plugin |
| `plugins/iris/tests/iris-identity-human-evaluation-template-v1.md` | `tester/tests/plugin/iris-identity-human-evaluation-template-v1.md` | Auxiliar | Plugin |
| `plugins/iris/tests/iris-mod-artefatos-regression-cases.json` | `tester/tests/plugin/iris-mod-artefatos-regression-cases.json` | Auxiliar | Plugin |
| `plugins/iris/tests/iris-routing-cases.json` | `tester/tests/plugin/iris-routing-cases.json` | Auxiliar | Plugin |
| `plugins/iris/tests/iris-skill-behavior-baseline-v1.md` | `tester/tests/plugin/iris-skill-behavior-baseline-v1.md` | Auxiliar | Plugin |
| `plugins/iris/tests/iris-skill-contracts-v1.json` | `tester/tests/plugin/iris-skill-contracts-v1.json` | Auxiliar | Plugin |
| `plugins/iris/tests/iris-summary-cards-visual-acceptance.md` | `tester/tests/plugin/iris-summary-cards-visual-acceptance.md` | Auxiliar | Plugin |
| `plugins/iris/tests/processos-trabalho-acceptance.md` | `tester/tests/plugin/processos-trabalho-acceptance.md` | Auxiliar | Plugin |
| `plugins/iris/tests/referencias-visuais/cartoes-com-feedback-e-acoes.png` | `tester/tests/plugin/referencias-visuais/cartoes-com-feedback-e-acoes.png` | Auxiliar | Plugin |
| `plugins/iris/tests/referencias-visuais/cartoes-principais-e-skills.png` | `tester/tests/plugin/referencias-visuais/cartoes-principais-e-skills.png` | Auxiliar | Plugin |
| `plugins/iris/tests/test_clickup_write_approval.py` | `tester/tests/plugin/test_clickup_write_approval.py` | Teste | Plugin |
| `plugins/iris/tests/test_iris_migration_compatibility.py` | `tester/tests/plugin/test_iris_migration_compatibility.py` | Teste | Plugin |
| `plugins/iris/tests/test_iris_reference_inventory.py` | `tester/tests/plugin/test_iris_reference_inventory.py` | Teste | Plugin |
| `plugins/iris/tests/test_iris_skill_contract_coverage.py` | `tester/tests/plugin/test_iris_skill_contract_coverage.py` | Teste | Plugin |
| `plugins/iris/tests/test_iris_visual_identity.py` | `tester/tests/plugin/test_iris_visual_identity.py` | Teste | Plugin |
| `plugins/iris/tests/test_movidesk_report.py` | `tester/tests/plugin/test_movidesk_report.py` | Teste | Plugin |
| `plugins/iris/tests/test_qa_registration_contract.py` | `tester/tests/plugin/test_qa_registration_contract.py` | Teste | Plugin |
| `plugins/iris/tests/test_validate_iris_anl_skills.py` | `tester/tests/plugin/test_validate_iris_anl_skills.py` | Teste | Plugin |
| `plugins/iris/tests/test_validate_iris_identity_cases.py` | `tester/tests/plugin/test_validate_iris_identity_cases.py` | Teste | Plugin |
| `scripts/tests/iris-oauth-contract.test.mjs` | `tester/tests/scripts/iris-oauth-contract.test.mjs` | Teste | Scripts |
| `scripts/tests/iris-oauth-github.test.mjs` | `tester/tests/scripts/iris-oauth-github.test.mjs` | Teste | Scripts |
| `scripts/tests/iris-oauth-live-smoke.test.mjs` | `tester/tests/scripts/iris-oauth-live-smoke.test.mjs` | Teste | Scripts |
| `scripts/tests/sites-sync.test.mjs` | `tester/tests/scripts/sites-sync.test.mjs` | Teste | Scripts |
| `scripts/test-iris-oauth-github.mjs` | `tester/tests/scripts/test-iris-oauth-github.mjs` | Executor | OAuth |
| `scripts/tests/windows-env.test.mjs` | `tester/tests/scripts/windows-env.test.mjs` | Teste | Scripts |
| Novo | `tester/tests/structure.test.mjs` | Teste | Estrutura |
| `infra/supabase/tests/feedback_cluster_confidence_listing_test.sql` | `tester/tests/supabase/feedback_cluster_confidence_listing_test.sql` | Teste | SQL |
| `infra/supabase/tests/feedback_cluster_merge_test.sql` | `tester/tests/supabase/feedback_cluster_merge_test.sql` | Teste | SQL |
| `infra/supabase/tests/feedback_cluster_separation_test.sql` | `tester/tests/supabase/feedback_cluster_separation_test.sql` | Teste | SQL |
| `infra/supabase/tests/feedback_cluster_suggestions_test.sql` | `tester/tests/supabase/feedback_cluster_suggestions_test.sql` | Teste | SQL |
| `infra/supabase/tests/feedback_profanity_context_test.sql` | `tester/tests/supabase/feedback_profanity_context_test.sql` | Teste | SQL |
| `infra/supabase/tests/knowledge_import_outcome_test.sql` | `tester/tests/supabase/knowledge_import_outcome_test.sql` | Teste | SQL |
| `infra/supabase/tests/knowledge_record_read_test.sql` | `tester/tests/supabase/knowledge_record_read_test.sql` | Teste | SQL |
| `infra/supabase/tests/knowledge_search_ranking.test.sql` | `tester/tests/supabase/knowledge_search_ranking.test.sql` | Teste | SQL |
| `infra/supabase/tests/knowledge_search_v2_test.sql` | `tester/tests/supabase/knowledge_search_v2_test.sql` | Teste | SQL |
| `infra/supabase/tests/knowledge_sources_read_test.sql` | `tester/tests/supabase/knowledge_sources_read_test.sql` | Teste | SQL |
| `infra/supabase/tests/work_process_read_rpc_test.sql` | `tester/tests/supabase/work_process_read_rpc_test.sql` | Teste | SQL |
| `infra/supabase/tests/work_process_rpc_test.sql` | `tester/tests/supabase/work_process_rpc_test.sql` | Teste | SQL |
