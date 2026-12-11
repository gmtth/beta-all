# Baseline de cobertura das skills Íris

**Data:** 2026-12-10

**Base avaliada:** `d35b054` (merge da PR #102)

**Manifesto local ao iniciar:** `1.0.58`

**Estado:** baseline estrutural aprovada localmente; comportamento do modelo no cliente ainda não avaliado.

## Objetivo e limite

Registrar o ponto de comparação disponível antes de reorganizar as skills. O estado atual combina inventário dos contratos, catálogos de roteamento, testes estruturais e dez casos semânticos preparados para avaliação humana. Não há resultado de execução conversacional que permita afirmar que o modelo preservou todos os comportamentos esperados.

## Verificações executadas

| Comando | Resultado | O que demonstra | O que não demonstra |
|---|---|---|---|
| `python -m unittest discover -s tests -v` | 71 testes aprovados | Consistência de contratos escritos, metadados, referências, gates estruturais de publicação, relatórios e registro de QA nas fixtures locais. | Não executa o LLM no cliente nem confirma conectividade ou comportamento real de MCP, ClickUp, Movidesk ou Figma. |
| `python scripts/validate_iris_anl_skills.py` | 22 skills; 22 links de protocolo; 5 marcadores de identidade; 0 erros | Integridade estrutural dos arquivos de skill e do protocolo canônico. | Não valida se o modelo segue as instruções em conversação. |
| `python scripts/validate_iris_routing_cases.py` | 36 casos; 22 skills primárias; 2 transições; 0 erros | Integridade e cobertura declarada da matriz de roteamento. | Não executa as entradas nem mede decisões reais de ativação/roteamento do modelo. |
| `python scripts/validate_iris_identity_cases.py` | 10 casos válidos; 10 `not_run`; gate `not_assessed` | Esquema, critérios e estado honesto do catálogo semântico. | Não constitui resultado de avaliação de identidade ou comportamento. |

Os testes da suíte estão distribuídos em `test_clickup_write_approval.py` (5), `test_iris_migration_compatibility.py` (5), `test_iris_reference_inventory.py` (8), `test_iris_skill_contract_coverage.py` (23), `test_iris_visual_identity.py` (3), `test_movidesk_report.py` (3), `test_qa_registration_contract.py` (11), `test_validate_iris_anl_skills.py` (4) e `test_validate_iris_identity_cases.py` (9). Total: 71.

## Cobertura estrutural de roteamento por skill

O catálogo contém pelo menos um caso primário para cada skill ativa. A tabela lista os casos existentes, não resultados observados do modelo.

| Skill | Casos no catálogo de roteamento |
|---|---|
| `iris` | `iris-ciclo-qa-integrado` |
| `iris-anl-clickupchecklist` | `anl-clk-checklist` |
| `iris-anl-clickupgeradorcards` | `anl-card-consolidado` |
| `iris-anl-duvidasfuncionais` | `anl-duvida-conceito` |
| `iris-anl-movidesk` | `anl-consulta-movidesk`, `anl-movidesk-direto` |
| `iris-anl-movidesk-relatorios` | `anl-relatorio-executivo-movidesk`, `anl-relatorio-movidesk-word` |
| `iris-anl-processostrabalho` | `anl-processo-consulta`, `anl-processo-ensino` |
| `iris-anl-qaregistro` | `anl-qa-registro-resultados`, `anl-qa-registro-sem-tarefa`, `anl-qa-registro-checklist-incompleto`, `anl-qa-registro-expectativa-ausente`, `anl-qa-registro-contexto-operacional`, `anl-qa-registro-evidencia-video` |
| `iris-anl-qatestes` | `anl-qa-testes`, `anl-qa-ciclo-publicacao-condicionada` |
| `iris-anl-regrasnegocio` | `anl-regra-validacao` |
| `iris-anl-triagemincidentes` | `anl-incidente`, `anl-para-mod-regra`, `anl-qa-nao-vira-card`, `anl-processo-ensino-durante-triagem`, `anl-processo-mencao-transitoria` |
| `iris-mod-artefatos` | `mod-artefato` |
| `iris-mod-dossie` | `mod-dossie` |
| `iris-mod-figma` | `mod-figma` |
| `iris-mod-fluxos` | `mod-fluxos` |
| `iris-mod-fontes` | `mod-fontes`, `mod-para-anl-ticket` |
| `iris-mod-permissoes` | `mod-permissoes` |
| `iris-mod-processamento` | `mod-processamento` |
| `iris-mod-qa` | `mod-qa-gate` |
| `iris-mod-regras` | `mod-modelagem-base` |
| `iris-mod-relatorios` | `mod-relatorios` |
| `iris-mod-sites` | `mod-sites-clone` |

Além do roteamento, `iris-skill-contracts-v1.json` associa uma asserção e marcadores de responsabilidade/fronteira a cada skill. `test_qa_registration_contract.py` verifica onze aspectos estruturais do fluxo de Registro QA; `test_clickup_write_approval.py` verifica cinco condições de autorização/validação da escrita. São salvaguardas úteis, mas continuam sendo testes dos contratos e fixtures.

## Cobertura semântica disponível

`iris-identity-cases-v1.json` contém dez casos para avaliação humana: oito visam `iris` e dois visam invocação direta de `iris-anl-triagemincidentes`. Todos permanecem `not_run`, com resultado `not_evaluated`; portanto, a Íris ainda não tem baseline semântica medida nesta rodada. Os casos não cobrem runtime direto de cada uma das 21 especializadas.

## Lacunas para uma baseline comportamental

- Executar as entradas de roteamento no cliente e registrar a skill realmente acionada, a resposta, o handoff e os limites respeitados.
- Incluir invocação direta de especialidades quando o ambiente permitir, principalmente onde a política de invocação direta difere do fluxo pela orquestradora.
- Confirmar cobertura de pedidos próximos que não devem ativar uma skill, de informação ausente/ambígua e de parada sem suporte, sem criar casos duplicados quando a matriz já cobrir o comportamento.
- Observar tratamento de ferramenta indisponível/erro sem chamar sistemas externos ou realizar escrita; usar fixtures/mocks nas avaliações que não exigem conectividade real.
- Registrar separadamente os casos sem execução e os casos que passaram, falharam ou ficaram inconclusivos, com versão de skill/pacote, modelo/cliente, entrada e evidência sanitizada.

Antes de uma refatoração comportamental, esta baseline precisa receber resultados semânticos no cliente suportado. Enquanto isso não for possível, a conclusão permanece limitada: a estrutura está íntegra; preservação de comportamento do modelo não foi demonstrada.
