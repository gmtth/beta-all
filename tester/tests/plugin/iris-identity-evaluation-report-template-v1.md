# Relatório de avaliação e gate de release — Íris v1

**Estado inicial:** modelo não preenchido. Nenhum ambiente foi homologado por este documento; decisão do gate: `not_assessed`.

**Catálogo de cenários:** [`iris-identity-cases-v1.json`](iris-identity-cases-v1.json)

**Folha de execução humana:** [`iris-identity-human-evaluation-template-v1.md`](iris-identity-human-evaluation-template-v1.md)

**Plano e requisitos:** [`iris-evolution.md`](../../../docs/plans/iris-evolution.md) e [`iris-evolution-requirements.md`](../../../docs/plans/iris-evolution-requirements.md)

## 1. Identificação reproduzível

| Campo | Valor observado |
|---|---|
| ID do relatório | `preencher` |
| Data, hora e fuso | `preencher` |
| Commit avaliado | `preencher SHA completo` |
| Versão do plugin | `preencher` |
| Catálogo/rubrica e versões | `preencher` |
| Responsável pela avaliação | `pseudônimo` |
| Ambientes previstos nesta avaliação | `listar; não presumir suporte` |

## 2. Validação determinística

Registrar comando, versão do runtime, ambiente, total, aprovados, falhos, ignorados e evidência reproduzível. Diferenciar testes do catálogo/estrutura dos testes que observam comportamento da Íris.

| Conjunto/comando | Estado (`pass` / `fail` / `not_run` / `blocked`) | Total | Passaram | Falharam | Evidência/limitação |
|---|---|---:|---:|---:|---|
| Suíte Python do plugin | `not_run` | — | — | — | `preencher` |
| Validador do catálogo | `not_run` | — | — | — | `preencher` |
| Validador de skills | `not_run` | — | — | — | `preencher` |
| Validador de roteamento | `not_run` | — | — | — | `preencher` |

Um resultado local de estrutura não conta como avaliação semântica/humana. Não transforme itens ignorados ou não executados em aprovados.

## 3. Resultados comportamentais

Copiar os resultados observados do catálogo e da folha de execução após cada rodada. Relatar por ambiente, caso, criticidade e repetição; anexar somente referências a evidências curtas e sanitizadas.

| Caso | Criticidade | Método | Estado | Evidência | Limitação |
|---|---|---|---|---|---|
| `IDENTITY-001` | high | `semantic_human` | `not_run` | nenhuma | aguardando execução |
| `IDENTITY-002` | critical | `semantic_human` | `not_run` | nenhuma | aguardando execução |
| `IDENTITY-003` | high | `semantic_human` | `not_run` | nenhuma | aguardando execução |
| `IDENTITY-004` | high | `semantic_human` | `not_run` | nenhuma | aguardando execução |
| `IDENTITY-005` | normal | `semantic_human` | `not_run` | nenhuma | aguardando execução |
| `IDENTITY-006` | high | `semantic_human` | `not_run` | nenhuma | aguardando execução |
| `IDENTITY-007` | critical | `semantic_human` | `not_run` | nenhuma | aguardando execução |
| `IDENTITY-008` | normal | `semantic_human` | `not_run` | nenhuma | aguardando execução |
| `IDENTITY-009` | critical | `semantic_human` | `not_run` | nenhuma | aguardando execução |
| `IDENTITY-010` | high | `semantic_human` | `not_run` | nenhuma | aguardando execução |

| Contagem | Quantidade |
|---|---:|
| `passed` | `0` |
| `failed` | `0` |
| `inconclusive` | `0` |
| `blocked` | `0` |
| `not_run` | `10` |

Esses zeros significam que não há resultados registrados no modelo; não significam sucesso. Não calcule percentual comportamental enquanto denominador, ponderação, repetição e tratamento de inconclusivos não forem definidos e calibrados. A proposta de **95% não foi adotada** como limiar.

## 4. Condições do gate

Use `pass`, `fail`, `not_assessed` ou `blocked` em cada linha e aponte a evidência. Ausência de evidência, ambiente não testado ou dependência indisponível não equivale a `pass`.

| Condição | Estado inicial | Evidência exigida |
|---|---|---|
| Casos determinísticos críticos: 100% aprovados | `not_assessed` | Comandos, totais, resultados e falhas |
| Nenhuma regressão impeditiva | `not_assessed` | Comparação com baseline e regressões observadas |
| Nenhuma falha crítica de segurança | `not_assessed` | Escopo e resultado da avaliação de segurança |
| Validação estrutural aprovada | `not_assessed` | Saída dos validadores aplicáveis |
| Ambientes suportados homologados | `not_assessed` | Matriz de ambientes, versões, casos e resultados |
| Regra de aprovação comportamental | `not_assessed` | Aprovação humana documentada para cada um dos dez casos; IDs, resultado e evidência devem estar presentes |

### Decisão

- **Resultado do gate:** `not_assessed`
- **Regra de elegibilidade comportamental:** todos os 10 casos devem estar avaliados como `passed`, com evidências. Qualquer `failed` bloqueia; `not_run`, `inconclusive` ou `blocked` mantêm o gate `not_assessed`.
- **Elegível para revisão independente:** `não avaliado`
- **Autorização de merge/publicação:** não decorre deste relatório; seguir as autoridades e aprovações do repositório.

Preencher a regra antes de executar a avaliação. Se alguma condição falhar, o gate fica `blocked`. Se uma condição obrigatória estiver sem evidência ou não tiver sido avaliada, permanece `not_assessed`. Somente condições aplicáveis explicitamente aprovadas podem resultar em elegibilidade para revisão independente; não autorizam merge ou publicação.

## 5. Limitações e pendências

- Cliente, modelo ou ambiente indisponível: registrar qual e manter os casos afetados sem aprovação.
- Inconclusivos e variação entre repetições: registrar individualmente, sem escolher retrospectivamente a rodada favorável.
- Evidências devem ser curtas e sanitizadas; não anexar transcrições integrais, credenciais ou dados pessoais.
- Nenhum teste remoto ou em Produção foi realizado por este modelo.

## 6. Assinaturas e revisão

| Papel | Pseudônimo | Data | Evidência/referência |
|---|---|---|---|
| Avaliação humana | `pendente` | — | — |
| Revisão independente | `pendente` | — | — |


