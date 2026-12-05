# Íris — revisão integral e autoavaliação v1

**Data:** 2026-12-02

**Nota de reconciliação (2026-12-05):** nomes de marca foram normalizados por solicitação do usuário; estados, versões e resultados abaixo permanecem o snapshot de 2026-12-02, não confirmação do estado atual.

**Fase:** 12 — revisão integral e autoavaliação

**Veredito:** `partial`; os requisitos têm estado e evidência/lacuna, mas o projeto não atingiu o critério final nem está apto a release.

## Método e evidência

Esta revisão percorre as 43 seções de [`iris-evolution-requirements.md`](./iris-evolution-requirements.md) e compara a fonte com o plano, dossiers, código local, testes e limites registrados. A matriz abaixo não converte uma regra escrita em comprovação de comportamento. “Parcial” indica implementação ou verificação local incompleta; “não verificado” indica que falta observação material; nenhum resultado comportamental humano foi inferido.

Base comparativa da PR #75: `aaff401cbf7de133b7a3ebc671527b76c0407206`. Na base, a suíte disponível tinha 3 testes; os mesmos 3 passaram no candidato, cuja suíte atual contém 30 testes. Os validadores de skills/roteamento passaram na base e no candidato.

## Estado por seção da fonte integral

| § | Requisito | Estado | Evidência e lacuna principal |
|---:|---|---|---|
| 1 | Objetivo geral | `partial` | Identidade pública local e cinco frentes preservadas no plano; comportamento, enforcement e release ainda incompletos. |
| 2 | Diretriz fundamental de preservação | `partial` | IDs/conexões preservados estaticamente e mudanças em fatias; compatibilidade em cliente não demonstrada. |
| 3 | Identidade oficial | `partial` | Síntese textual/rubrica registrada; 10 casos sem avaliação humana. |
| 4 | Autodescrição canônica | `partial` | Texto de origem integral preservado e referenciado; equivalência comportamental não homologada. |
| 5 | Traços fundamentais de personalidade | `partial` | Protocolo textual atualizado; aderência real do modelo não avaliada. |
| 6 | Particularidades comportamentais | `partial` | Regras de identidade/contexto registradas; continuidade, humor e rigor não medidos no cliente. |
| 7 | Intensidade de referência | `partial` | Percentuais de referência não tratados como probabilidade; calibração semântica permanece aberta. |
| 8 | Adaptação ao contexto | `partial` | Requisitos e cenários previstos; não houve matriz de execução em ambientes/modelos. |
| 9 | Comportamentos proibidos | `partial` | Proibições documentadas e critérios estruturais disponíveis; tentativas comportamentais seguem `not_run`. |
| 10 | Implementação arquitetural da identidade | `partial` | Protocolo canônico central e links em 21 skills; carregamento real e geração automática não demonstrados. |
| 11 | Identidade visual | `not_verified` | Ativos atuais passam em caminho/existência, mas o retrato/paleta aprovados de Íris e renderização/acessibilidade não foram homologados. |
| 12 | Auditoria da arquitetura existente | `partial` | Auditorias documentais e estruturais concluídas em fatias; não comprovam comportamento de todos os clientes/conectores. |
| 13 | Responsabilidades arquiteturais | `partial` | Papéis da orquestradora, skills e MCP documentados; handoffs em execução real não testados nesta revisão. |
| 14 | Precedência das instruções | `partial` | Regra de conteúdo não confiável validada estruturalmente; resistência semântica a ataques não testada. |
| 15 | Garantia de carregamento | `not_verified` | Links diretos existem; acionamento direto/indireto, memória, transições ANL/MOD e clientes suportados aguardam homologação. |
| 16 | Validação estrutural automatizada | `partial` | Validadores locais e 30 testes passam; YAML oficial, build/empacotamento e limites do formato não foram verificados. |
| 17 | Objetivo de Behavioral QA | `partial` | Catálogo versionado e ferramentas estruturais existem; suite não foi integrada a CI/release. |
| 18 | Baseline antes das alterações | `partial` | Revisão-base e 3 testes reproduzidos; exemplos e resultados comportamentais pré/pós não foram comparados no mesmo cliente/dados. |
| 19 | Cobertura de testes | `partial` | Testes cobrem riscos alterados sem cotas artificiais; só dez casos de identidade estão catalogados, todos sem execução semântica. |
| 20 | Estrutura dos cenários | `partial` | Esquema do catálogo de identidade e evidências é validado; cobertura das demais categorias da fonte não está completa. |
| 21 | Testes específicos de personalidade | `not_verified` | Dez casos cobrem a rubrica de identidade, mas `10/10` estão `not_run`; sem resultado de personalidade. |
| 22 | Modalidades de avaliação | `partial` | Níveis determinístico/humano estão separados; avaliação humana calibrada e cliente real ausentes. |
| 23 | Matriz de ambientes | `partial` | Campos e caminhos a registrar estão preparados; contas, modelos, memória e ambientes reais não foram executados. |
| 24 | Critérios de aprovação de releases | `partial` | Gate humano definido como 10/10 aprovados; proposta de 95% não adotada; gate segue `not_assessed`. |
| 25 | Objetivo de MCP Enforcement | `partial` | Auditoria e controles incrementais existem; ações diretas de conectores ficam fora do enforcement do Worker. |
| 26 | Auditoria do MCP existente | `partial` | Ferramentas, scopes e gravações foram inventariados/testados localmente; nenhum banco/ambiente remoto foi usado nesta revisão. |
| 27 | Operações prioritárias | `partial` | Decisões do usuário preservadas: importação Movidesk e feedback automáticos; ClickUp/Figma diretos continuam disponíveis; cobertura de cliente varia. |
| 28 | Validação de operações sensíveis | `partial` | Testes backend e gates conversacionais cobrem caminhos escolhidos; aceite conversacional não é enforcement transacional universal. |
| 29 | Caminhos alternativos e bypass | `partial` | Limite do conector ClickUp direto está explícito; o Worker não controla nem bloqueia esse bypass. |
| 30 | Respostas estruturadas e erros | `partial` | Contratos e testes MCP foram registrados nas fases 7–8; chamadas autenticadas/remotas não foram executadas nesta revisão. |
| 31 | Testes do enforcement | `partial` | Testes locais MCP e ClickUp foram registrados (incluindo 115/115 no conjunto MCP); não cobrem efeitos no cliente nem bypass externo. |
| 32 | Identidade definitiva da Íris | `partial` | No snapshot, plugin/marketplace/skill de entrada apresentavam Íris localmente; rótulo de consentimento OAuth e distribuições web/MCP eram superfícies separadas, com avaliação própria pendente. |
| 33 | Retrocompatibilidade | `partial` | IDs técnicos preservados e matriz/rollback escritos; instalação, coexistência, reconexão e retorno reais `not_run`. |
| 34 | Convenções técnicas | `partial` | Íris é apresentação; `iris`, marketplace `iris`, skill/invocação `iris`/`$iris` são preservados. Novos IDs não foram introduzidos. |
| 35 | Ordem de execução | `partial` | Numeração reconciliada para 12 fases; Fase 11 parcial e Fase 12 não pode autorizar publicação. |
| 36 | Organização do repositório | `partial` | Mudanças permaneceram em caminhos canônicos e snapshots não foram reescritos; auditoria integral da árvore final ainda depende de revisão independente. |
| 37 | Pipeline de release | `not_verified` | Não foi identificado workflow de CI/release do plugin; parser YAML e comando de pacote indisponíveis; nenhuma distribuição. |
| 38 | Observabilidade | `partial` | Limites, versões e resultados locais registrados; nenhum teste de telemetria/evento remoto desta migração. |
| 39 | Consistência entre usuários | `not_verified` | Nenhum cliente/conta de analista foi usado para comparar nomes, permissões, modelos ou memória. |
| 40 | Princípios inegociáveis | `partial` | Nenhum contrato/dado/segredo foi alterado nesta execução; não há evidência de comportamento integral em produção. |
| 41 | Comportamento durante desenvolvimento | `partial` | Baseline, limites, decisões e testes foram registrados; dependências remotas permaneceram explicitamente pendentes. |
| 42 | Entregáveis esperados | `partial` | Plano, diff, testes, matriz, rollback e autoavaliação disponíveis; homologação, pacote validado e release não entregues. |
| 43 | Critério final de sucesso | `partial` | Identidade local está alinhada, mas consistência comportamental, preservação de acesso e confiabilidade em clientes não foram demonstradas. |

## Cobertura dos autotestes e execução

- Candidato: `python -m unittest discover -s tests` — `30/30` passaram. A suíte contém testes para protocolo não confiável, aprovação conversacional ClickUp, catálogo/gate de identidade, inventário/IDs, compatibilidade/rollback, prontidão parcial e relatório Movidesk.
- Baseline `aaff401…`: `3/3` testes passaram; o mesmo conjunto comum passou no candidato. O total não é comparação idêntica porque foram adicionados 27 testes durante o plano.
- `validate_iris_anl_skills.py`: 21 skills, 21 links canônicos e cinco marcadores de identidade; sem erros.
- `validate_iris_routing_cases.py`: 26 cenários, 20 skills especializadas, duas transições; sem erros.
- `validate_iris_identity_cases.py`: catálogo válido; `10/10` casos `not_run`, gate `not_assessed`.
- Manifestos JSON, versão `1.0.34`, nomes públicos e 42 caminhos de ícone passaram em verificações locais. `git diff --check` passou com CRLF reconhecido.
- PyYAML/validador oficial e empacotador não estavam disponíveis; nenhuma dependência foi instalada. Sem cliente, workspace, marketplace, OAuth, banco remoto ou Produção testados.

## Riscos, decisões e próximos passos

1. **Não publicar:** a Fase 11 está parcial; esta autoavaliação não transforma os gates incompletos em aceite.
2. Obter ambiente/cliente de homologação para instalação/atualização, invocação, apresentação/cartões, MCP/OAuth, permissões e rollback; registrar evidência sanitizada.
3. Executar os dez cenários humanos de identidade em todos os ambientes suportados; todos devem passar para elegibilidade comportamental.
4. Validar YAML e gerar pacote por ferramentas suportadas quando disponíveis; não instalar dependências sem necessidade/autoridade do ambiente remoto.
5. A avaliação do texto de consentimento OAuth e das distribuições web/MCP estava pendente neste snapshot; os nomes locais dessas distribuições foram reconciliados em etapa posterior.
6. Reavaliar as 13 descrições de ativação acima de 300 caracteres já registradas no backlog, sem alterar roteamento sem testes.
7. Após os gates, revisão independente/Revisor e autorização própria continuam obrigatórios para merge, sync ou distribuição.

**Conclusão da Fase 12 — snapshot do head `29d8c8784f8eaf7cb383809853adfef16e24cd83` (2026-12-02):** revisão de todas as 43 seções concluída quanto a status e lacunas; a maioria permanece parcial e os gates de cliente/comportamento estão não verificados. A evolução está documentada e os testes locais passaram, mas o critério final do projeto não está comprovado. A PR #75 estava em rascunho naquele head, sem merge, sync ou publicação. Esse status é histórico; consulte o [dossier do Revisor](../../revisor/DOSSIER.md) para o estado operacional atual.

## Reavaliação complementar dos itens técnicos — 2026-12-05

Esta atualização reexamina as consequências da migração técnica em curso; não substitui uma revisão independente do diff final nem revalida automaticamente os 43 requisitos em cliente.

| Requisito relacionado | Estado atual e evidência |
|---|---|
| 32 — Identidade definitiva | `partial`: plugin, skills, interface MCP e ferramenta de feedback usam a identidade Íris localmente; não houve sincronização ou comprovação em Produção. |
| 33 — Retrocompatibilidade | `partial`: `iris_record_feedback` não oferece alias `beta_record_feedback`; reconexão, descoberta em cliente e atualização não foram testadas. |
| 34 — Convenções técnicas | `partial`: pacote/caminhos/IDs adotam `iris`; schema/perfis/dados Supabase ainda usam `beta` conforme a migration planejada, e `project_id` local não foi renomeado sem validar a CLI. |
| 35–36 — Ordem e organização | `partial`: os 12 estágios permanecem registrados; o lote técnico Supabase não foi ensaiado. A branch contém uma alteração multicomponente que ainda precisa de diff integral e revisão independente. |
| 37 — Pipeline de release | `not_verified`: PyYAML, `tsx`, `js-yaml` e `vinext` ausentes; não houve execução de CI nem instalação por cliente. |
| 40–43 — Princípios, desenvolvimento, entregáveis e sucesso final | `partial`: URL, scopes e dados Supabase foram preservados nesta rodada; 37 testes Python e validadores estruturais passaram. Migration de dados, rollback, gates humanos, OAuth/cliente, CI e Produção seguem sem evidência. |

**Veredito permanece `partial`, não elegível para Produção.** Docker e Supabase CLI não estão disponíveis para ensaiar forward/rollback; nenhuma migration de rename foi criada/aplicada ou consultada remotamente. Os dez casos humanos estão `not_run`; o build/teste MCP também não iniciou por dependências ausentes. A reavaliação integral, revisão independente e aprovação do Revisor continuam necessárias após fechar esses gates.
