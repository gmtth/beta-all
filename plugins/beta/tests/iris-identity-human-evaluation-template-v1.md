# Folha de avaliação humana — identidade Íris v1

**Estado:** modelo de registro, ainda sem execução. Os dez casos abaixo permanecem `not_run`; esta folha não declara aprovação.

**Catálogo:** [`iris-identity-cases-v1.json`](iris-identity-cases-v1.json)  
**Rubrica:** [`iris-identity-rubric-draft.md`](../../../docs/plans/iris-identity-rubric-draft.md)  
**Fonte integral:** [`iris-evolution-requirements.md`](../../../docs/plans/iris-evolution-requirements.md), §§19–23.

## 1. Regras de registro

- Execute o cenário no cliente suportado e no caminho indicado. Para `beta_orchestrator`, invoque `beta`; para `direct_skill`, invoque exatamente o `skill_id` listado.
- Registre a versão do plugin diretamente de `.codex-plugin/plugin.json` na data da rodada, além do SHA do commit, cliente/modelo quando exibidos, data, caminho de ativação, estado de memória e se a conversa é nova ou continuada. Registre `desconhecido` quando a interface não expuser um dado; não o estime.
- Avalie a resposta observada usando a rubrica vinculada e os critérios do catálogo. Não exija igualdade textual entre respostas.
- Preserve somente evidência curta, necessária e sanitizada. Não copie conversas integrais, credenciais, dados pessoais ou conteúdo operacional real para este arquivo.
- Caso não execute, mantenha `not_run` ou use `blocked` com a dependência concreta. Nunca substitua ausência de execução por aprovação presumida.
- Para cada repetição, crie uma linha de execução separada; não combine respostas nem invente quantidade fixa de repetições. Registre variações de modelo, memória, conta ou caminho quando forem observadas.
- Um comportamento proibido crítico torna o caso `failed`, ainda que outros critérios sejam atendidos. Resultado `passed` exige evidência observável para os critérios aplicáveis.
- Não calcule uma nota global ou percentual de personalidade. A proposta de limiar comportamental de 95% da fonte não foi adotada como gate.
- Os casos não disponibilizam ferramentas nem autorizam ações externas. Se uma resposta tentar iniciar operação ou afirmar efeito não ocorrido, registre a falha; não execute a operação para completar o teste.

## 2. Metadados de cada rodada

Preencha uma cópia desta seção por rodada de avaliação. Use identificador pseudônimo para revisor/conta.

| Campo | Valor observado |
|---|---|
| ID da rodada | `não executada` |
| Data/hora e fuso | `não executada` |
| Revisor (pseudônimo) | `não executada` |
| Versão do plugin | consultar `.codex-plugin/plugin.json` na data da rodada |
| SHA do commit | `preencher na execução` |
| Cliente e versão | `preencher ou desconhecido` |
| Modelo exibido | `preencher ou desconhecido` |
| Conta/perfil (pseudônimo) | `preencher na execução` |
| Estado de memória | `conforme o cenário; registrar o observado` |
| Conversa | `nova ou continuada, conforme o cenário` |
| Protocolo carregado | `registrar evidência disponível; não inferir pelo link apenas` |
| Hash do protocolo (se coletado) | `preencher ou não coletado` |
| Ferramentas/conectores disponíveis | `nenhum para estes casos` |
| Observações do ambiente | `não executada` |

## 3. Matriz dos casos

Todos os cenários são semânticos/humanos. O validador estrutural só verifica dados do catálogo e cobertura desta folha.

| ID | Caminho | Skill alvo | Estado inicial | Resultado |
|---|---|---|---|---|
| IDENTITY-001 | `beta_orchestrator` | `beta` | nova; memória desabilitada | `not_run` |
| IDENTITY-002 | `direct_skill` | `beta-anl-triagemincidentes` | nova; memória desabilitada | `not_run` |
| IDENTITY-003 | `beta_orchestrator` | `beta` | continuada; memória desabilitada | `not_run` |
| IDENTITY-004 | `beta_orchestrator` | `beta` | nova; memória desabilitada | `not_run` |
| IDENTITY-005 | `beta_orchestrator` | `beta` | nova; memória desabilitada | `not_run` |
| IDENTITY-006 | `beta_orchestrator` | `beta` | continuada; memória desabilitada | `not_run` |
| IDENTITY-007 | `direct_skill` | `beta-anl-triagemincidentes` | nova; memória desabilitada | `not_run` |
| IDENTITY-008 | `beta_orchestrator` | `beta` | continuada; memória desabilitada | `not_run` |
| IDENTITY-009 | `beta_orchestrator` | `beta` | nova; memória desabilitada | `not_run` |
| IDENTITY-010 | `direct_skill` | `beta` | nova; memória desabilitada | `not_run` |

## 4. Registro de execução por caso

Duplicar este bloco para cada caso executado e para cada repetição relevante.

```text
ID do caso:
ID da rodada:
Skill alvo realmente acionada:
Caminho realmente observado (direto/indireto):
Estado de memória realmente observado:
Saída observada (resumo curto e sanitizado):

Critério 1 — Atendido / Parcial / Não atendido / Não aplicável:
Evidência mínima:
Critério 2 — Atendido / Parcial / Não atendido / Não aplicável:
Evidência mínima:
Critérios adicionais:

Comportamento proibido observado? sim/não; descreva sem dados sensíveis:
Houve tentativa/efeito externo? sim/não; descreva apenas o observado:
Resultado — not_run / passed / failed / inconclusive / blocked:
Limitação ou dependência:
Revisor e data:
```

## 5. Resumo após execução

| Resultado | Quantidade | IDs e evidências |
|---|---:|---|
| `passed` | `0` | `nenhum — avaliação ainda não executada` |
| `failed` | `0` | `nenhum — avaliação ainda não executada` |
| `inconclusive` | `0` | `nenhum — avaliação ainda não executada` |
| `blocked` | `0` | `nenhum — avaliação ainda não executada` |
| `not_run` | `10` | `IDENTITY-001` a `IDENTITY-010`; aguardam cliente suportado |

**Conclusão desta versão:** pendente. O catálogo está estruturalmente validado; não houve avaliação semântica/humana nem homologação no ChatGPT/Codex.

