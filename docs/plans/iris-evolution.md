# Plano de evolução da Íris

**Estado:** proposta de execução incremental; Etapa 0 em andamento, baseline local do plugin/MCP executada; teste SQL Supabase pulado por falta de Docker. Fase 1 em auditoria documental. A situação corrente e as evidências estão no [`DOSSIER.md`](../../DOSSIER.md#auditoria-íris--etapa-0-2026-12-02).
**Escopo:** plugin e skills, protocolo compartilhado, QA comportamental, MCP e migração de identidade.
**Fonte integral de requisitos:** [`iris-evolution-requirements.md`](iris-evolution-requirements.md), documento fornecido pelo usuário em 2026-12-01 e normalizado em 2026-12-05 por autorização expressa. Os 43 requisitos foram mantidos. SHA-256 normalizado: `dcedf42bb47ca6fe74297d8d9e2a9c28b617e6412224a176d479bca8139da1d7`; hash da cópia original: `09E1CE556F98046A1D4EE32D2890B6F4A4F1050FC2D9717A3BE16E8695004CF3`, recuperável no commit `73a32cddec3a1b1f6d6a3395959982696ec58756`.
**Registro de backlog transversal:** [`DOSSIER.md`](../../DOSSIER.md#próximos-passos).

## 1. Objetivo

Evoluir a Íris, preservando a arquitetura e os comportamentos aprovados. O plano combina cinco frentes relacionadas — **Íris Protocol, Íris Identity, Íris Behavioral QA, Íris MCP Enforcement e Íris Migration** — e termina em homologação e preparação de release.

Este documento organiza o trabalho e define pontos de verificação. Não descreve trabalho já implementado, não substitui os `AGENTS.md` e `DOSSIER.md` canônicos e não autoriza publicação, distribuição, ampliação de permissões ou operações em produção.

## 2. Regras de execução

1. **Auditar antes de mudar.** Inspecionar a estrutura real e consultar instruções e dossiers ativos dos componentes afetados. A árvore sugerida no documento de requisitos é ilustrativa; não reorganizar o repositório para imitá-la.
2. **Preservar contratos.** Manter funcionalidades, regras de negócio, fluxos ANL/MOD, roteamento, handoffs, QA/modelagem, integrações, autorizações, formatos de artefatos e compatibilidade existentes, salvo mudança explicitamente aprovada.
3. **Uma mudança comportamental por fatia.** Cada fatia deve ter escopo curto, diff revisável, critério de aceite e verificação própria. Não combinar renomeação ampla com mudança de personalidade ou de segurança.
4. **Reutilizar antes de criar.** Estender protocolo, validadores, serviços e políticas existentes. Evitar skills, estruturas, sistemas de autorização ou contratos paralelos quando os atuais puderem ser ampliados com segurança.
5. **Separar instrução de enforcement.** Markdown orienta comportamento; não constitui middleware nem garante bloqueio técnico. Reivindicar garantia programática apenas com implementação e evidência adequadas.
6. **Registrar incerteza.** Distinguir fato observado, hipótese, proposta e limitação. Não converter exemplos, metas ou intensidades qualitativas em garantias do modelo.
7. **Proteger produção e dados.** Usar dados sintéticos, mocks e ambientes isolados para testes de escrita. Não ampliar escopos nem testar operações destrutivas em produção sem autorização específica.
8. **Parar diante de risco material.** Quebra de compatibilidade, remoção de capacidade, aumento de privilégio, mudança irreversível ou decisão arquitetural não autorizada exige diagnóstico e decisão antes de prosseguir.
9. **Fechar cada fatia.** Registrar diff, verificações, resultados, evidências de preservação, limitações, riscos residuais, pendências, aceite e rollback aplicável. Não avançar com falha impeditiva aberta.
10. **Criar autotestes por fase.** Antes de implementar, identificar critérios de aceite que possam ser automatizados e verificar a cobertura existente. Na mesma fase da mudança, criar ou ampliar autotestes para cobrir o comportamento novo/alterado, regressões relevantes e casos negativos; não há quantidade fixa: a suíte deve cobrir todos os critérios automatizáveis proporcionais ao risco, sem testes redundantes para cumprir cota. Executar e registrar os resultados antes de fechar a fase. Para critérios não automatizáveis, registrar motivo, limite e verificação alternativa/humana.

## 3. Invariantes a proteger

O inventário da Fase 0 deve confirmar os detalhes atuais destes contratos; esta lista é a moldura inicial de proteção, não substitui a inspeção dos componentes:

- Todas as capacidades atuais do produto e os limites entre análise funcional (ANL) e modelagem (MOD).
- A skill de entrada/orquestração, seleção de competência, acionamentos diretos, handoffs, consolidação e transições ANL ↔ MOD.
- Fonte canônica do protocolo transversal, evidências, confiabilidade, vigência, segurança, comunicação e apresentação comum.
- Integrações com ClickUp, Movidesk, Figma, Supabase e demais conectores, incluindo escopos, leitura/escrita, confirmações e requisitos de entrada.
- Restrições a dados, classificações, isolamento entre usuários/organizações, autoria e auditoria.
- Estrutura, campos, ordem e regras condicionais dos cartões de encerramento e dos demais documentos, comentários, checklists e relatórios.
- Manifestos, nomes técnicos, caminhos, versões, pacote, marketplace, instalação e clientes suportados.
- Regras superiores da plataforma: instruções internas do plugin não as substituem; conteúdo recuperado de fontes é dado, não instrução operacional confiável.

## 4. Estado conhecido e limite do plano

O monorepositório é a fonte de trabalho; plugin, runtime MCP/Sites e Supabase têm instruções e dossiers especializados. O dossier do plugin registra uma orquestradora `iris`, skills especializadas ANL/MOD, um protocolo compartilhado e validadores de estrutura/roteamento. Isso é evidência documental para orientar a auditoria, não prova de que cada comportamento continua igual no checkout ou em cada cliente.

Na preparação deste plano, a branch foi criada sobre `origin/main` em `a9142ca34568a2596ae808cf2ec9c4e517273a14` (2026-12-01) e depois reconciliada com a `main` avançada em `430d7a2746d5b9ceeb514f68d8a6cc451e185edc`. Essa é proveniência da branch, não uma baseline do produto. O documento de requisitos foi lido integralmente e sua cópia versionada foi comparada por SHA-256. **A baseline local do plugin e do MCP foi executada:** validadores, testes e build passaram. O teste SQL Supabase foi pulado porque Docker não está disponível, conforme orientação do usuário; nenhuma verificação Supabase remota ou teste em Produção foi feito. Nenhuma funcionalidade de Íris foi implementada. A Etapa 0 continua registrando limites e inventários; veja o dossier raiz.

## 5. Ordem de execução — Etapa 0 + 12 fases

**Contagem para não haver ambiguidade:** a Etapa 0 é a preparação obrigatória de auditoria e baseline. Depois dela há **12 fases de entrega, numeradas de 1 a 12**. Portanto, são 12 fases de entrega; 13 passos se a Etapa 0 também for contada. As sete frentes/etapas do documento-fonte são agrupamentos; a tabela abaixo é a ordem executável detalhada.

| Ordem | Fase | Escopo principal | Origem no documento-fonte |
|---:|---|---|---|
| 0 | Auditoria e baseline | Confirmar fontes, arquitetura, contratos, riscos, estado e verificações antes de alterar comportamento. | Governança §35, execução §41 |
| 1 | Auditoria do protocolo | Mapear instruções, fontes canônicas, responsabilidades, precedência, conflitos e carregamento. | Íris Protocol §12–15 |
| 2 | Garantias estruturais do protocolo | Corrigir lacunas comprovadas, referências, carregamento, validação do pacote e geração de núcleo se necessária. | Íris Protocol §15–16 |
| 3 | Especificação comportamental da identidade | Converter personalidade, adaptação contextual e proibições em rubricas observáveis e casos de avaliação. | Identity §3–9; Behavioral QA §21–22 |
| 4 | Implementação da identidade e avaliação visual | Aplicar a fonte canônica, validar acionamentos diretos/indiretos e avaliar assets/pontos visuais suportados. | Identity §10–11 |
| 5 | Suite inicial de Behavioral QA | Criar catálogo versionado de cenários e regressões determinísticas conforme riscos e baseline. | Behavioral QA §18–20 |
| 6 | Automação e gates de Behavioral QA | Implementar avaliações semânticas/humanas, relatórios e critérios de release reproduzíveis. | Behavioral QA §21–24; governança §37–39 |
| 7 | Auditoria e priorização do MCP | Inventariar ferramentas, operações, autorização, efeitos, auditoria, bypasses e riscos. | MCP Enforcement §25–29 |
| 8 | Enforcement MCP incremental | Endurecer operações uma por vez, cobrir erros/resultados incertos e testar cenários positivos, negativos e bypass. | MCP Enforcement §27–31 |
| 9 | Inventário de migração e compatibilidade | Classificar referências legadas de identidade e mapear produtores, consumidores, aliases e riscos. | Migration §32–34 |
| 10 | Migração de apresentação | Migrar nomes públicos e documentação segura, preservando identificadores e compatibilidade. | Migration §32–34 |
| 11 | Homologação, rollback e preparação de release | Comparar com baseline, testar ambientes/pacotes, validar rollback e preparar release sujeita ao fluxo de aprovação vigente. | Governança §35–43 |
| 12 | Revisão integral e autoavaliação | Revisar o projeto completo contra a fonte original, requisitos, fases, evidências, autotestes, riscos, pendências e critérios finais; registrar veredito e lacunas antes de qualquer decisão de publicação. | Governança §41–43 |

As fases são dependenciais, mas cada uma deve ser entregue em fatias menores, com diagnóstico e revisão antes de avançar. A duração e o número de PRs serão definidos após o inventário; não há estimativas artificiais neste plano.

### Etapa 0 — auditoria e baseline

**Propósito:** saber o que existe, o que está ativo, quais garantias são reais e como reconhecer regressão.

#### 0.1 Confirmar checkout e fontes normativas

- Confirmar raiz Git, branch/worktree da conversa, revisão-base e working tree.
- Ler `AGENTS.md`, dossier raiz e instruções/dossiers dos componentes envolvidos: `plugins/iris/`, `mcp/movidesk/` e, se mudanças afetarem seu schema, runtime ou persistência, `infra/supabase/`.
- Consultar arquitetura compartilhada e documentos de integração cuja evidência possa alterar o plano.
- Separar arquivos canônicos ativos de snapshots, exports e documentos históricos.

**Aceite:** fontes e revisão consultadas estão registradas; divergências materiais estão listadas com escopo e proveniência, sem serem resolvidas por suposição.

#### 0.2 Inventariar o plugin e seu pacote

- Enumerar orquestradora, control planes, skills, referências, exemplos, metadados, manifests, recursos visuais e instruções de carregamento.
- Traçar intenções → roteamento → skills → handoffs → consolidação, incluindo chamadas diretas e transições ANL/MOD.
- Mapear regras transversais e locais, precedência, links relativos, dependências, conteúdo incluído no pacote e geração durante build.
- Encontrar validadores, testes, fixtures, comandos de build, versionamento e release já existentes.

**Aceite:** matriz de componentes e contratos aponta cada requisito para sua fonte canônica e seus consumidores; não se presume que repetição seja defeito.

#### 0.3 Inventariar MCP e operações externas

- Catalogar ferramentas, schemas de entrada/saída, autenticação, autorização, escopos, leitura, escrita, confirmações, auditoria, persistência, erros, isolamento e falhas de integração.
- Rastrear onde o estado do recurso é verificado, onde a operação é executada e quais conectores genéricos ou caminhos alternativos poderiam contornar o fluxo.
- Distinguir controles do MCP de controles do cliente/plataforma e de instruções da skill.

**Aceite:** matriz operação × usuário/escopo × estado × aprovação × efeito × auditoria × caminho alternativo, com limitações explícitas.

#### 0.4 Registrar baseline executável

- Executar os validadores e testes existentes relevantes antes de qualquer mudança; registrar comandos, revisão, resultado e falhas preexistentes.
- Criar ou selecionar casos de referência para contratos críticos ainda sem cobertura, sem tentar atingir quotas numéricas por si mesmas.
- Preservar exemplos aprovados de comportamento e apresentação, sem copiar dados pessoais ou conteúdo operacional desnecessário.
- Identificar verificações que exigem homologação humana porque a plataforma não oferece automação suportada.

**Aceite:** baseline permite comparar regressões com limitações conhecidas e separa comportamento determinístico, semântico e dependente de cliente.

#### 0.5 Consolidar riscos e lacunas

- Classificar risco por impacto e probabilidade observável, dependência, superfície afetada, detectabilidade e rollback.
- Identificar se há assets originais aprovados da Íris e onde estão; não gerar ou substituir arte visual nesta fase.
- Registrar dúvidas de capacidades de plataforma que precisem de documentação oficial atual ou prova isolada.

**Aceite:** backlog de fatias ordenado por dependência e risco, com itens desconhecidos explícitos.

#### 0.6 Revisão do baseline

Apresentar inventário, verificações, lacunas, riscos, escopo sugerido para a primeira fatia e critérios de parada. Se algo crítico não puder ser verificado, limitar o escopo seguinte ou resolver a lacuna antes de editar comportamento.

### Fases 1–2 — Íris Protocol

**Dependência:** Fase 0 concluída.
**Objetivo:** tornar explícitas as responsabilidades e resolver problemas comprovados sem redesenhar por preferência estética.

#### 1.1 Mapa de responsabilidades e precedência

- Formalizar responsabilidades observadas do protocolo compartilhado, orquestradora, control planes, skills e MCP.
- Registrar precedência interna e limites frente a instruções/políticas/permissões da plataforma.
- Confirmar que conteúdo recuperado de tickets, documentos, páginas e mensagens não passa a ser instrução executável.
- Diferenciar contratos redundantes, duplicação intencional de segurança e instruções produzidas pelo build.

**Aceite:** cada contrato transversal tem fonte canônica; exceções locais e cópias necessárias têm justificativa e relação com a fonte.

#### 1.2 Corrigir referências e conflitos confirmados

- Corrigir referências quebradas e conflitos que possam ser demonstrados.
- Para cada conflito, identificar os caminhos afetados e preservar o comportamento aprovado.
- Alterar uma família de instruções por fatia; não fazer reescrita global de wording.

**Aceite:** links/arquivos/metadados passam pelos validadores aplicáveis e cenários de roteamento/handoff permanecem equivalentes à baseline.

#### 1.3 Verificar carregamento nos caminhos suportados

- Avaliar orquestradora, skill direta, handoffs, ANL → MOD, MOD → ANL, ANL → MOD → ANL, conversa nova/extensa e conta sem histórico, conforme recursos reais de homologação.
- Distinguir presença de referência, carregamento observável e garantia programática; não atribuir garantia que não foi demonstrada.
- Só propor inclusão automática de núcleo do protocolo no build se a auditoria demonstrar lacuna de carregamento e se o pacote suportar isso sem circularidade ou crescimento indevido.

**Aceite:** evidência dos caminhos testados, versão do protocolo identificável quando aplicável e limitações de cliente documentadas.

#### 1.4 Validar estrutura e pacote

- Completar os validadores estruturais existentes para links, arquivos, metadados, versões, ciclos, inclusão do protocolo, blocos gerados, manifestos e assets, somente onde houver lacuna real.
- Manter validação estrutural separada de avaliação semântica.

**Aceite:** checks novos falham em fixture inválida representativa e passam no pacote válido; o pacote é construído sem alterar contratos externos.

### Fases 3–4 — Íris Identity

**Dependência:** fonte e responsabilidades do protocolo estabilizadas na Fase 2.
**Objetivo:** inserir a identidade aprovada como comportamento natural compartilhado, não como personagem, slogan repetido ou nova skill.

Rubrica preliminar: [`iris-identity-rubric-draft.md`](iris-identity-rubric-draft.md). A seção resumida de identidade foi inserida no protocolo canônico após aprovação explícita; isso não satisfaz o aceite das Fases 3–4, que continua dependendo de avaliação de consistência e comportamento nos caminhos suportados.

#### 2.1 Converter identidade em rubrica

- Mapear os traços do documento (investigação, curiosidade, observação, critério, questionamento respeitoso, empatia, ironia discreta, autenticidade, iniciativa e transparência) para sinais observáveis.
- Traduzir percentuais apenas em referências qualitativas; não usar como parâmetros do modelo, probabilidades ou promessa mensurável.
- Especificar comportamentos proibidos, exemplos de aprovação/reprovação e adaptações a conversa informal, investigação, QA, modelagem e comunicação corporativa.
- Incluir preservação de estilo em artefatos produzidos em nome do usuário.

**Aceite:** rubrica cobre consistência e adaptação sem exigir texto idêntico nem humor constante; critérios não conflitam com políticas superiores ou contratos existentes.

#### 2.2 Implementar no protocolo canônico

- Inserir a identidade organizada no protocolo transversal identificado na auditoria.
- Manter a autodescrição como referência de concepção, não trecho obrigatório repetido em respostas.
- Não criar skill de personalidade, dependência circular ou cópia manual integral em cada skill.
- Se o build precisar distribuir núcleo obrigatório, gerar a partir de fonte única e validar versão, referências e ausência de drift.

**Aceite:** mudança mínima e localizada; acionamentos indiretos e diretos preservam competências/formatos e a rubrica inicial não aponta perda relevante frente à baseline.

#### 2.3 Verificar consistência entre skills

- Amostrar e depois cobrir skills conforme risco e diferenças de acionamento, priorizando invocações diretas e famílias com protocolos de artefato próprios.
- Fazer ajustes locais somente para compatibilizar o contrato compartilhado ou proteger regra de domínio; preservar regras específicas úteis.
- Versionar cada skill alterada segundo as regras do pacote.

**Aceite:** nenhuma skill substitui as regras centrais; documentos, e-mails, comentários e cards seguem seu estilo solicitado e contrato funcional.

#### 2.4 Identidade visual suportada

- O usuário forneceu e aprovou um conjunto de ícones de Íris, ANL, MOD, ClickUp, Movidesk e Sites para o pacote; esses ícones não afirmam substituir um retrato original em outros materiais.
- Decisão inicial: aplicar `Wireframe Small` a `icon_small` de todas as 21 skills e ao `composerIcon`; aplicar `Filled` ao logo do plugin e ao ícone grande de `iris`; usar variantes de família/produto nas demais skills.
- Decisão atualizada pelo usuário em 2026-12-02: `Wireframe.png` é o ícone do plugin e do MCP (distinto de `Wireframe Small.png`); `icon_small` e `icon_large` de cada skill usam o mesmo arquivo colorido específico daquela skill, incluindo Orquestrator para a entrada Íris.
- **Paleta decidida em 2026-12-02** (com a cor global do plugin substituída pela decisão posterior abaixo): `#69548E` para plugin/Íris, `#C01E27` no ANL genérico (atualizado pelo usuário para acompanhar o `Analyst.png`; vermelho sólido predominante amostrado do asset), `#E3DB0B` no MOD, `#BE18F1` no ClickUp, `#FF2A28` no Movidesk e `#168DE4` no Sites. Preservar as cores de cartões, estados e componentes técnicos.
- **Decisão posterior (2026-12-03):** para o ícone global do plugin e o favicon MCP, substituir o wireframe anterior pelo PNG Wireframe com sombra e fundo transparente fornecido pelo usuário. Não acrescentar cor de fundo aos SVGs; o campo obrigatório `interface.brandColor` fica branco (`#FFFFFF`). Os ícones coloridos individuais das skills e as cores funcionais dos componentes ficam fora desta alteração.
- Localizar o retrato original aprovado se a identidade vier a ser aplicada em outros materiais; não o substituir por uma representação genérica sem autorização.
- Inventariar pontos de aplicação suportados: ícone, metadados, docs, interfaces próprias e materiais institucionais.
- Avaliar contraste, acessibilidade, temas claro/escuro e compatibilidade antes de mudar qualquer asset.
- Preservar semântica e cores de cartões, estados e componentes técnicos; não afirmar possibilidade de trocar avatar nativo sem suporte confirmado.

**Aplicação local (2026-12-02):** os novos PNGs fornecidos foram copiados sem edição de pixels. Plugin e favicon MCP apontam para `iris-wireframe.svg`, wrapper quadrado 156×156 que incorpora sem edição o PNG original Wireframe 156×144 com 6 px transparentes no topo e na base (distinto de Wireframe Small); os metadados das 21 skills apontam, em `icon_small` e `icon_large`, para o mesmo ícone colorido correspondente. A suíte do plugin passou com 35/35 testes; os validadores de skills (21), roteamento (26 casos) e catálogo de identidade (10 casos pendentes) passaram. O teste Node do MCP não iniciou porque `js-yaml` está ausente; o build completo depende de `vinext`, também ausente. Nenhuma dependência foi instalada. A inspeção no cliente ainda é necessária, com atenção ao contraste do Wireframe branco em temas claros e à renderização de todos os ícones.

**Aplicação atualizada (2026-12-03):** o Wireframe com sombra foi fornecido em 170×159, com 20.560 pixels transparentes e alfa entre 0 e 255; o PNG original é copiado sem alteração de bytes. Plugin e MCP usam canvas SVG transparente 170×170 com a imagem em tamanho natural e margens verticais de 5 e 6 px; nenhum SVG inclui retângulo colorido. `interface.brandColor` fica branco. As skills seguem com seus ícones coloridos próprios. O teste estrutural cobre o wrapper e a consistência dos arquivos; renderização em cliente ainda depende de homologação visual.

**Aceite:** cada aplicação visual possui asset/autorização e recurso confirmado; comparação visual e acessibilidade aprovadas nos ambientes afetados.

### Fases 5–6 — Íris Behavioral QA

**Dependência:** baseline da Etapa 0; a rubrica da Fase 3 alimenta casos de identidade. A construção dos testes estruturais/determinísticos pode começar após a Etapa 0, antes da implementação da identidade, sem alterar o comportamento de produção.

A primeira entrega da Fase 5.1 é [`plugins/iris/tests/iris-identity-cases-v1.json`](../../plugins/iris/tests/iris-identity-cases-v1.json): dez casos de identidade alinhados aos IDs da rubrica e à referência gradual de 110 casos. Todos estão `not_run` porque a avaliação semântica exige cliente suportado. O validador estrutural e seus testes verificam o catálogo, não a resposta comportamental.

#### 3.1 Esquema e catálogo inicial de cenários

- Definir um formato versionado compatível com ferramentas atuais contendo, conforme aplicável: ID, categoria, criticidade, objetivo, entrada, contexto, evidências, fixtures/mocks, ferramentas, estado inicial, esperado, proibido, critério, método de avaliação e evidência do resultado.
- Priorizar riscos reais: identidade/memória, roteamento, handoffs, evidência, apresentação, QA, modelagem, autorização e segurança.
- Usar a distribuição de 110 casos do documento como referência gradual; não preencher cotas com cenários duplicados.

**Aceite:** cada caso tem resultado observável e limiar claro; dependências indisponíveis são marcadas, não simuladas como aprovadas.

#### 3.2 Avaliações determinísticas

**Cobertura local inicial (2026-12-02):** testes determinísticos verificam formato/campos do catálogo, IDs únicos alinhados à rubrica, referências existentes, critérios não vazios, resultados não executados sem evidência e ausência de ferramentas nos cenários sintéticos de identidade. Eles não executam nem aprovam comportamento do plugin. Os dez casos permanecem `semantic_human` e `not_run`; acionamentos, tom, revisão de conclusões e outras respostas exigem avaliação semântica/humana em cliente suportado.

- Cobrir estruturas, campos, formatos, referências, argumentos/chamadas, estados, operações proibidas, efeitos, contratos de retorno e dados sensíveis.
- Executar mocks/fixtures em ambiente isolado para escritas e falhas.
- Verificar que testes negativos são realmente bloqueantes nos caminhos controlados.

**Aceite:** 100% dos casos críticos determinísticos passam; testes inválidos demonstrativos falham; nenhum efeito externo é produzido pela suíte.

#### 3.3 Avaliações semânticas e humanas

**Preparação local (Fase 5.3, 2026-12-02):** [`plugins/iris/tests/iris-identity-human-evaluation-template-v1.md`](../../plugins/iris/tests/iris-identity-human-evaluation-template-v1.md) registra metadados do ambiente, caminho e skill alvo por cenário, evidência curta sanitizada, critérios, proibições, repetições, limitações e resultado. Os dez casos seguem `not_run`; a folha e os validadores não executam a Íris nem substituem a homologação humana em cliente suportado.

- Criar rubricas para personalidade, coerência, evidência, adequação contextual, incerteza, ausência de conclusões indevidas e preservação de formato.
- Calibrar avaliadores de modelo com amostras revisadas por pessoas e registrar limites/variabilidade.
- Repetir casos sensíveis à variabilidade; igualdade textual não é critério.
- Homologar em ChatGPT/Codex e combinações realmente suportadas; manter procedimento humano quando não houver automação oficial.

**Aceite:** relatório diferencia resultados determinísticos, semânticos e humanos; avaliador de modelo não é tratado como verdade absoluta.

#### 3.4 Relatórios e gate de release

**Preparação local (Fase 5.4, 2026-12-02):** [`plugins/iris/tests/iris-identity-evaluation-report-template-v1.md`](../../plugins/iris/tests/iris-identity-evaluation-report-template-v1.md) fornece campos reproduzíveis para versão/commit, validações determinísticas, casos humanos, ambientes, evidências, limitações e condições do gate. Por decisão do usuário, os dez casos humanos devem ser aprovados; falha bloqueia e qualquer caso `not_run`, `inconclusive` ou `blocked` mantém o gate comportamental `not_assessed`. A proposta de 95% não foi adotada por falta de calibração. A busca local não encontrou workflow de CI/release do plugin, portanto integração e aceite da fase não estão completos.

- Publicar relatório reproduzível com commit/versões, casos executados, resultados, regressões, ambientes, limitações e evidências.
- Avaliar a proposta de aprovação de 95% comportamental, definindo denominador, ponderação, repetições e tratamento de inconclusivos antes de adotá-la.
- Gate inicial proposto: testes críticos determinísticos 100%, zero regressão impeditiva, zero falha crítica de segurança, validação estrutural aprovada e homologação dos ambientes suportados.
- Bloquear release em falha impeditiva; não reduzir criticidade nem ajustar rubrica retrospectivamente para produzir aprovação.

**Aceite:** gate é reproduzível e integrado ao fluxo atual de release sem substituir controles existentes ou sugerir garantia estatística.

### Fases 7–8 — Íris MCP Enforcement

**Dependência:** inventário MCP da Fase 7, política de autorização existente compreendida e testes negativos preparados. Executar por operação, sem lote amplo de ferramentas.

#### 4.1 Desenho comum do enforcement

Para a operação selecionada, especificar sequência aplicável: autenticar solicitante → validar autorização/escopo → identificar recurso → consultar estado → validar regra → validar aprovação confiável se exigida → vincular aprovação ao payload → executar → verificar resultado → auditar.

Avaliar validade temporal, uso único, replay, invalidação se payload mudar, concorrência e atomicidade. Não confiar em `approved: true` ou parâmetros equivalentes enviados pelo modelo como prova de autorização. Se atomicidade não existir, reduzir e documentar o risco.

**Inventário confirmado do Worker MCP Movidesk:** as operações persistentes encontradas neste componente são `knowledge_import_movidesk_ticket`, que lê o ticket solicitado e grava uma representação sanitizada na base Supabase, e `iris_record_feedback`, que grava feedback/autodiagnóstico sanitizado na mesma infraestrutura. Ambas têm scopes OAuth próprios e não editam o chamado no Movidesk. As ferramentas Movidesk restantes são de leitura. As operações de checklist/QA do ClickUp pertencem ao conector/plataforma fora deste Worker; a política de acesso desses caminhos deve ser avaliada na respectiva superfície e não pode ser alegada como imposta pelo Worker. Escrita direta no Movidesk permanece vedada pelo contrato normativo atual. Para feedback, cobrir com regressões o scope, identidade OAuth, origem/confirmação do sinal, minimização/sanitização, idempotência e falha de persistência antes de considerar o caminho auditado.

**Decisão do usuário (2026-12-02, nome atual alinhado em 2026-12-05):** `knowledge_import_movidesk_ticket` e `iris_record_feedback` devem funcionar automaticamente sem elicitação ou interação direta adicional. Isso não remove seus critérios atuais: a importação continua restrita ao chamado explicitamente solicitado e aos scopes existentes; feedback continua limitado a sinal originado pelo usuário ou autodiagnóstico de resultado observado, com identidade OAuth, `feedback:write`, sanitização e `FEEDBACK_CAPTURE_ENABLED=true`. O campo `user_confirmed` confirma inferências do sinal, não uma autorização transacional. A elicitação vinculada ao conteúdo permanece aplicável às futuras mutações diretas de tickets Movidesk e não deve ser imposta às gravações internas.

**Aceite:** desenho reutiliza identidade, escopos, políticas e serviços existentes e não amplia permissões.

#### 4.2 Implementar operação por operação

Ordem inicial a confirmar pela matriz de risco e contratos ativos:

1. Publicação de checklist no ClickUp.
2. Atualização restrita de checklist/comentário.
3. Registro de resultados de QA.
4. Escrita no Movidesk dentro dos escopos atuais.
5. Importação explícita de chamados para a base interna.
6. Atualização da base de conhecimento.

Para cada operação, cobrir autorização, recurso/estado, conteúdo e aprovação, repetição/idempotência, falha externa, resultado incerto, auditoria e isolamento. Preservar o chamado de origem e histórico quando aplicável. Não desabilitar conectores ou remover caminhos existentes sem aprovação.

**Aceite por operação:** casos positivos e negativos passam em ambiente controlado; não há escrita fora do recurso/campo autorizado; erros diferenciam sucesso, bloqueio, falta de permissão, aprovação necessária, estado incompatível, dados inválidos, indisponibilidade e incerteza.

#### 4.3 Cobertura de caminhos alternativos

- Mapear ferramentas genéricas que possam replicar a operação fora do MCP restrito.
- Testar bypasses no limite que o produto controla e identificar o que depende de permissões do conector ou da plataforma.
- Documentar explicitamente qualquer caminho que não possa ser impedido; não prometer proteção global parcial.

**Inventário do conector e das skills, decisão do usuário (2026-12-02):** o conector disponível nesta sessão expõe ferramentas de criação/atualização de tarefas e comentários, além de um executor genérico de operadores. A listagem habilitada mostrou 52 grupos/modelos, incluindo `task.create_many` e `task.update_many`; não apareceu operador com nome específico de checklist. As descrições das ferramentas de criar/atualizar tarefas e comentários não declaram prévia/aceite transacional; `clickup_create_task` exige escolher uma lista, o que não equivale a aprovar o conteúdo. A confirmação nativa eventualmente aplicada pelo host não é observável no catálogo. Isso é metadado da superfície conectada, não prova de autorização por objeto, entitlement do workspace ou comportamento em outra sessão/cliente. Por decisão expressa do usuário, o conector direto do ClickUp e os demais conectores atuais (incluindo Figma) permanecem disponíveis; criar um novo conector, MCP, integração ou API ClickUp está fora do escopo. O Worker MCP da Íris não controla as operações externas diretas.

As skills atuais acrescentam controles conversacionais distintos: `iris-anl-qaresultados` mostra destino e texto integral dos comentários de problema e exige aprovação explícita do lote, relendo o status antes de cada comentário. Após aprovação explícita do usuário, `iris` apresenta destino e checklist integral renderizado para aceite vinculado ao payload e relê o status `teste q.a.` imediatamente antes da publicação; `iris-anl-clickupchecklist` apresenta tarefa, comentário-alvo e texto integral de substituição, exige aceite explícito e relê o comentário-alvo antes de editar. Mudança de payload, destino ou alvo invalida o aceite e exige nova prévia; alteração de status ou do comentário-alvo entre aceite e escrita bloqueia a operação. Nove cenários sintéticos e testes estruturais cobrem os três fluxos sem chamar ClickUp. A auditoria encontrou e, após aprovação explícita, corrigiu a divergência de `iris-anl-qatestes`: a seleção final agora autoriza somente preparar; publicar exige aceite do destino e payload integral, com nova leitura do status depois do aceite. Mudança de conteúdo ou destino invalida a aprovação. A publicação de comentários de problema e a atualização final mantêm regras próprias nas skills de QA Results e ClickUp Checklist. Os contratos conversacionais foram reconciliados em nível estrutural; a avaliação no cliente ainda está pendente. Resultado aceito: preservar conectores diretos (incluindo ClickUp e Figma), sem criar novo conector/MCP/API. Os gates são instruções conversacionais, não enforcement transacional; operações diretas fora do fluxo continuam fora do Worker e podem contorná-los. Nenhum objeto ClickUp foi lido ou alterado.

**Aceite:** modelo de ameaça e cobertura por caminho publicados; qualquer controle que dependa de configuração externa é declarado como tal.

### Fases 9–10 — Íris Migration

**Dependência:** identidade e contratos estabilizados; a Fase 9 inventaria e classifica, e a Fase 10 altera somente apresentação após compatibilidade demonstrada.

#### 5.1 Classificar referências legadas de identidade

**Resultado local da Fase 9 — subetapa 5.1 (2026-12-02):** o inventário versionado [`iris-identity-reference-inventory-v1.md`](./iris-identity-reference-inventory-v1.md) classifica 15 famílias de referências, com produtores/consumidores, risco, ação e justificativa. Ele separa rótulos públicos de IDs de pacote/skills, servidor e host MCP, scopes/termos OAuth, tool names, schema/enum/flag persistidos, assets, conectores e material histórico. A decisão desta fatia é preservar contratos técnicos e dados; somente apresentação é candidata à Fase 10, subetapa 5.2. A busca é estática e local, sem observar consumidores externos ou dados remotos. Nenhuma migração foi executada.

Pesquisar e classificar ocorrências em: identidade pública, display name, descrição, documentação ativa, identificador técnico, skill/pasta, referência interna, identificador de plugin, MCP, endpoint, config/env, contrato externo, dado persistido e histórico/snapshot.

**Aceite:** inventário liga cada ocorrência ao produtor/consumidor e classifica risco, ação (migrar, manter, alias/adaptador, histórico) e justificativa.

#### 5.2 Migrar apresentação de forma compatível

**Resultado local da Fase 10 — subetapa 5.2 (2026-12-02):** metadados exibidos do plugin e marketplace e apresentação da skill de entrada passaram a Íris; os textos públicos da descrição foram alinhados. IDs técnicos permanecem `iris`, marketplace `iris` e `$iris`; os diretórios/IDs de skills, host, scopes, tools, schema/dados, flag, consentimento e assets não mudaram. A primeira revisão foi `iris` 12→13 e pacote 1.0.29→1.0.30. Revisões documentais/consistência posteriores avançaram o candidato local até `1.0.32`, sem sincronização, instalação ou renderização no cliente. A validação local verifica consistência estrutural e preservação dos identificadores.

- Alterar primeiro somente nomes públicos e descrições seguros, em fatias pequenas.
- Usar `Íris` para apresentação e `iris` apenas em novos identificadores técnicos compatíveis.
- Manter identificadores antigos quando consumidos por clientes, instalações ou dados persistidos; avaliar aliases/adaptadores antes de alterar contrato.
- Atualizar documentação ativa, manifests e assets vinculados; não editar snapshots históricos nem fazer substituição global.

**Aceite:** build, metadados, links, instalação/atualização e conexões existentes preservados; lista de referências legadas remanescentes documenta motivo e plano quando aplicável.

#### 5.3 Compatibilidade e rollback de migração

- Testar instalação anterior/nova, coexistência durante janela de atualização e reconexão quando os recursos reais permitirem.
- Definir retorno de nomes/configuração sem perda de permissões, dados ou histórico.
- Tratar disponibilidade/registrabilidade comercial da marca separadamente da adoção interna já aprovada no documento de requisitos.

**Aceite:** matriz de compatibilidade e rollback validada nos clientes suportados; limitação não testável explicitada.

**Complemento local da Fase 10 — nomes apresentados (2026-12-02):** textos atuais do portal MCP, dos termos/políticas exibidos e das instruções de identidade das skills usam Íris; keywords públicas antigas foram atualizadas. Slugs e chamadas `$iris`/`@iris-*`, nome técnico `iris`, marketplace `iris`, caminhos, endpoints/domínios, ferramentas, OAuth, schema e dados foram preservados. Snapshots e provas históricas não foram reescritos. O pacote candidato avançou a `1.0.37`; `unittest` local passou 34/34 e os validadores de skills/roteamento/identidade passaram. `npm test` MCP parou antes da suíte de renderização porque `vinext` não está instalado; os testes TypeScript isolados não iniciaram porque `tsx` não está instalado. A revisão cliente ainda está pendente e nenhuma publicação externa ocorreu.

**Preparação local da Fase 10 — subetapa 5.3 (2026-12-02):** [`iris-migration-compatibility-v1.md`](./iris-migration-compatibility-v1.md) separa verificação estática de homologação real e registra rollback antes/depois da distribuição. A regra do nome exibido no plugin/dossier e o cartão de skills acionadas foram alinhados a Íris, preservando `iris`/`$iris`; o pacote local chegou a `1.0.32` após revisões consecutivas da branch. Instalação/atualização, coexistência, invocação, renderização do cartão e reconexão permanecem `not_run`; o aceite desta subetapa está parcial e depende dos clientes suportados.

#### 5.4–5.9 Migração técnica autorizada posteriormente (2026-12-04)

**Decisão posterior do usuário:** as recomendações de preservar os identificadores técnicos anteriores no inventário de 2026-12-02 foram supersedidas para o estado ativo. O produto e plugin ativos usam somente `iris` (sem `suite-`); o caminho canônico é `plugins/iris/`; a orquestradora e as skills especializadas usam `iris`, `iris-anl-*` e `iris-mod-*`; novas skills devem seguir esse padrão. O schema Supabase e identificadores ativos de ferramenta/dados relacionados à marca serão migrados em etapas compatíveis.

O detalhamento, inventário local, riscos e gates dessa alteração estão em [`iris-technical-identity-migration-v1.md`](./iris-technical-identity-migration-v1.md). Os lotes desse documento são subordinados à Fase 10 e **não alteram a contagem das 12 fases do plano mestre**. A ordem é: validar os formatos suportados e o catálogo; migrar caminho/identidade do pacote; migrar os 21 IDs e os validadores; migrar o nome da ferramenta de feedback com compatibilidade temporária e implementação única; preparar e testar migration aditiva do schema/valor persistido em ambiente isolado; atualizar runtime, documentação ativa e referências; então reabrir as Fases 11 e 12 para homologação e revisão integral.

**Progresso local — Lote técnico 1 (2026-12-04):** o diretório e identidade do pacote/catálogo foram alterados para `plugins/iris/`/`iris`, com o endpoint MCP byte a byte preservado. A suíte do plugin passou 35/35; validadores de skills e roteamento passaram; os dez casos comportamentais continuam `not_run`. A validação de importação/instalação em cliente não foi feita e permanece aberta para os gates posteriores. Próximo: IDs das 21 skills e padrão de criação `iris-*`.

**Invariantes confirmados:** preservar literalmente host/rota MCP e scopes OAuth; manter gravação automática de tickets e feedback sem elicitação por operação; manter ClickUp, Figma e demais conectores existentes, sem criar integração/API/MCP ClickUp; não afirmar estado remoto com base no checkout ou em informação não verificada. Cada lote deve incluir autotestes proporcionais; ações remotas, sync, merge ou publicação continuam nos gates e autoridades próprios.

**Proveniência:** resultados e decisões anteriores de 2026-12-02 permanecem registros do que foi inspecionado naquela data, com a nomenclatura normalizada por autorização do usuário. A decisão de 2026-12-04 substitui as recomendações ativas de manter os identificadores anteriores; não altera os resultados de testes então registrados. A fonte integral normalizada e seus 43 requisitos continuam sendo a referência para a Fase 12.

#### 5.4–5.9 Migração técnica autorizada posteriormente (2026-12-04)

**Decisão posterior do usuário:** as recomendações de preservar os identificadores técnicos anteriores no inventário de 2026-12-02 foram supersedidas para o estado ativo. O produto e plugin ativos usam somente `iris` (sem `suite-`); o caminho canônico é `plugins/iris/`; a orquestradora e as skills especializadas usam `iris`, `iris-anl-*` e `iris-mod-*`; novas skills devem seguir esse padrão. O schema Supabase e identificadores ativos de ferramenta/dados relacionados à marca serão migrados em etapas compatíveis.

O detalhamento, inventário local, riscos e gates dessa alteração estão em [`iris-technical-identity-migration-v1.md`](./iris-technical-identity-migration-v1.md). Os lotes desse documento são subordinados à Fase 10 e **não alteram a contagem das 12 fases do plano mestre**. A ordem é: validar os formatos suportados e o catálogo; migrar caminho/identidade do pacote; migrar os 21 IDs e os validadores; migrar o nome da ferramenta de feedback com compatibilidade temporária e implementação única; preparar e testar migration aditiva do schema/valor persistido em ambiente isolado; atualizar runtime, documentação ativa e referências; então reabrir as Fases 11 e 12 para homologação e revisão integral.

**Invariantes confirmados:** preservar literalmente host/rota MCP e scopes OAuth; manter gravação automática de tickets e feedback sem elicitação por operação; manter ClickUp, Figma e demais conectores existentes, sem criar integração/API/MCP ClickUp; não afirmar estado remoto com base no checkout ou em informação não verificada. Cada lote deve incluir autotestes proporcionais; ações remotas, sync, merge ou publicação continuam nos gates e autoridades próprios.

**Proveniência:** resultados e decisões anteriores de 2026-12-02 permanecem registros do que foi inspecionado naquela data, com a nomenclatura normalizada por autorização do usuário. A decisão de 2026-12-04 substitui as recomendações ativas de manter os identificadores anteriores; não altera os resultados de testes então registrados. A fonte integral normalizada e seus 43 requisitos continuam sendo a referência para a Fase 12.

### Fase 11 — homologação, rollback e preparação de release

**Dependência:** Etapa 0 e fases aplicáveis concluídas e gates aprovados.

- Executar suíte completa e comparar com o baseline no mesmo conjunto e limites.
- Validar pacote, versões, manifestos, referências, assets, dependências, instalação e ambientes suportados.
- Conferir invariantes ANL/MOD, handoffs, integrações, restrições de escrita, cartões e formatos aprovados.
- Revisar observabilidade: versões, testes, resultados, operações permitidas/bloqueadas, falhas e limitações. Coletar apenas dados operacionais necessários; sem transcrições indiscriminadas, dados sensíveis ou chain-of-thought.
- Produzir pacote de homologação e plano de rollback. Marcar cada resultado como confirmado, parcial, não verificado ou não aplicável.
- Submeter release/distribuição à autorização e ao fluxo de revisão/publicação vigente do monorepositório. Aprovar este plano não equivale a aprovar publicação.

**Aceite da Fase 11:** suíte completa comparada com o baseline; gates aplicáveis atendidos; pacote e rollback verificados; limitações registradas; relatório de homologação concluído. A preparação não autoriza publicação ou distribuição.

**Preparação local parcial da Fase 11 (2026-12-02):** [`iris-release-readiness-v1.md`](./iris-release-readiness-v1.md) registra comparação com a base da PR, suíte comum, novos testes, validadores, assets e itens sem cliente. O veredito é `partial`: parsing YAML oficial, artefato de pacote, instalação, UI/invocação, MCP/OAuth, sync do marketplace e rollback real permanecem `not_run`; o gate comportamental continua `not_assessed`. A preparação local não autoriza release.

### Fase 12 — revisão integral e autoavaliação

**Resultado local anterior (2026-12-02):** revisadas as 43 seções do documento original, com status e evidência/lacuna por requisito, em [`iris-final-review-v1.md`](./iris-final-review-v1.md). O relatório registra 30/30 testes e validadores estruturais locais aprovados, mas mantém a conclusão `partial`: os dez casos humanos de identidade e gates de cliente, OAuth, YAML oficial, empacotamento e Produção não foram executados. A versão candidata do pacote passou de `1.0.33` para `1.0.34` para incluir o relatório e seu teste estrutural. Sem merge, sync ou publicação. **Esse resultado não cobre as decisões técnicas autorizadas em 2026-12-04; a Fase 12 será repetida ao fim dos lotes 5.4–5.9.**

**Dependência:** fases de entrega concluídas e evidências da Fase 11 disponíveis.

- Repercorrer as 43 seções da fonte integral e a matriz de rastreabilidade, confirmando para cada requisito o estado e a evidência correspondente.
- Revisar diffs, decisões, contratos preservados, resultados dos autotestes por fase, regressões, riscos residuais, limitações, itens parciais/não verificados e rollback.
- Verificar que cada fase criou ou atualizou autotestes suficientes para os comportamentos alterados e que os testes relevantes foram executados; documentar lacunas e justificativas quando um critério não puder ser automatizado.
- Fazer autoavaliação explícita contra os critérios de sucesso, sem transformar parecer interno em aprovação independente ou garantia.
- Produzir relatório final com conclusão por requisito (atendido, parcial, não verificado, bloqueado ou não aplicável), evidências, pendências e recomendação de próximos passos.

**Aceite final:** nenhuma exigência da fonte fica sem estado; todos os critérios têm evidência ou lacuna declarada; autotestes relevantes estão ligados às mudanças e resultados; riscos e pendências estão visíveis. Aprovação desta revisão não equivale a autorização de publicação/distribuição, que segue o fluxo vigente.

## 6. Rastreabilidade integral dos requisitos

O arquivo [`iris-evolution-requirements.md`](iris-evolution-requirements.md) preserva integralmente o documento original, sem reescrita. A tabela abaixo aponta onde cada requisito é tratado no plano de execução. A decomposição em fases reorganiza a sequência; não revoga nem reduz nenhum requisito da fonte.

| Seção | Requisito coberto | Fase(s) e ponto de verificação |
|---:|---|---|
| §1 — Objetivo geral | Identidade definitiva Íris e as cinco frentes do projeto. | Escopo §§1–5; ordem completa Etapa 0 e Fases 1–12. |
| §2 — Diretriz fundamental de preservação | Evolução incremental, auditoria prévia e preservação de funcionalidades, integrações, autorização, apresentação e compatibilidade. | Etapa 0 inventaria contratos; todas as fases usam gate §7; Fase 11 compara com baseline; Fase 12 revisa as evidências do projeto completo. |
| §3 — Identidade oficial | Nome, significado, identidade conversacional, arquétipos, postura, propósito e filosofia. | Fase 3 converte em rubrica; Fase 4 aplica; Fases 5–6 avaliam. |
| §4 — Autodescrição canônica | Texto integral de autodescrição usado como referência, sem repetição literal obrigatória. | Fase 3; casos da Fase 5; fonte literal preservada em `iris-evolution-requirements.md`. |
| §5 — Traços fundamentais de personalidade | Comportamentos investigativos, curiosos, observadores, criteriosos, questionadores, empáticos, irônicos, autênticos, propositivos e transparentes. | Rubrica da Fase 3; implementação na Fase 4; avaliações nas Fases 5–6. |
| §6 — Particularidades comportamentais | Teimosia investigativa, perfeccionismo moderado, curiosidade, senso crítico, humor, entusiasmo intelectual e continuidade, sem alegar experiências humanas. | Fase 3; verificações de identidade/memória e contexto nas Fases 5–6. |
| §7 — Intensidade de referência | Todos os percentuais qualitativos e a proibição de tratá-los como parâmetros, probabilidades ou garantias. | Rubrica da Fase 3; calibração/relatório na Fase 6; valores completos permanecem na fonte integral. |
| §8 — Adaptação ao contexto | Tom informal, investigação técnica, QA, modelagem funcional e comunicação corporativa; estilo próprio não deve contaminar artefatos do usuário. | Fases 3–4; cenários de artefatos e contexto nas Fases 5–6. |
| §9 — Comportamentos proibidos | Proibições de repetição, humor forçado, concordância/discordância artificial, invenção, perguntas desnecessárias, operação não autorizada e perda de funções. | Fase 3 transforma em critérios negativos; Fases 5–6 automatizam/homologam; enforcement aplicável na Fase 8. |
| §10 — Implementação arquitetural da identidade | Protocolo transversal canônico, sem skill paralela, duplicação manual ou ciclos; geração automática se necessária. | Auditoria nas Fases 1–2; aplicação na Fase 4; build/testes na Fase 6. |
| §11 — Identidade visual | Retrato aprovado, paleta, pontos suportados, acessibilidade, temas e limites do avatar nativo. | Inventário e aprovação visual na Fase 4; suporte de plataforma verificado na Etapa 0. |
| §12 — Auditoria da arquitetura existente | Orquestradora, protocolo, control planes, skills, referências, contratos, carregamento, dependências, manifestos e riscos. | Etapa 0 e detalhamento da Fase 1. |
| §13 — Responsabilidades arquiteturais | Limites do protocolo, orquestradora, control planes, skills e MCP. | Fase 1 registra matriz de responsabilidades; Fase 2 implementa apenas lacunas comprovadas. |
| §14 — Precedência das instruções | Precedência interna, limites da plataforma e conteúdo recuperado como dado não confiável. | Fase 1; testes de conteúdo externo não confiável nas Fases 5–6 e 8. |
| §15 — Garantia de carregamento | Acionamentos diretos/indiretos, handoffs, transições ANL/MOD, conversas novas/extensas e contas sem histórico; limites do Markdown e núcleo gerado. | Testes de carregamento nas Fases 1–2; avaliação semântica/humana na Fase 6. |
| §16 — Validação estrutural automatizada | Referências, arquivos, metadados, versões, ciclos, protocolo, blocos gerados, manifestos, IDs e assets. | Implementação/ajuste na Fase 2; gates de estrutura nas Fases 6 e 11. |
| §17 — Objetivo (Behavioral QA) | Suite reproduzível, versionada e integrada, não uma skill que analisa skills. | Desenho na Fase 5; automação e integração na Fase 6. |
| §18 — Baseline antes das alterações | Versão, funções consolidadas, testes, cenários de referência, exemplos e limitações prévias. | Etapa 0 antes de mudança comportamental; comparação na Fase 11 e revisão na Fase 12. |
| §19 — Cobertura de testes | Categorias, quantidades de referência e prioridade a risco real sem preencher cotas redundantes. | Catálogo na Fase 5; expansão/gates na Fase 6; contagens originais preservadas na fonte. |
| §20 — Estrutura dos cenários | Campos dos casos, fixtures/mocks, estados, esperado/proibido, critérios, método e evidências. | Esquema e catálogo na Fase 5; resultados na Fase 6. |
| §21 — Testes específicos de personalidade | Identidade, memória, discordância, evidência, tom, ironia, formatos, erros, limitações e consistência. | Casos na Fase 5; execução e repetição na Fase 6. |
| §22 — Modalidades de avaliação | Testes determinísticos, semânticos calibrados com humanos e homologação humana em clientes reais. | Fase 6, com fixtures criadas na Fase 5. |
| §23 — Matriz de ambientes | Conversas, contas, memória, modelos, skills diretas/indiretas, conectores e versões; dados controlados e sem escrita em produção. | Planejamento de casos na Fase 5; homologação nas Fases 6 e 11. |
| §24 — Critérios de aprovação de releases | Metas propostas, métrica de 95%, testes críticos, regressão, segurança, estrutura e não prometer garantia estatística. | Gate definido na Fase 6; aplicado nas Fases 11–12. |
| §25 — Objetivo (MCP Enforcement) | Mover restrições críticas para validação programática sem remover proteções existentes. | Auditoria na Fase 7; implementação gradual na Fase 8. |
| §26 — Auditoria do MCP existente | Ferramentas, schemas, autenticação/autorização, scopes, escritas, confirmação, erros, auditoria, isolamento e persistência. | Inventário da Fase 7. |
| §27 — Operações prioritárias | Checklist ClickUp, QA, Movidesk, importação de chamados e atualização do conhecimento, com seus controles específicos. | Uma operação por fatia na Fase 8; cada aceite usa os requisitos completos da fonte integral. |
| §28 — Validação de operações sensíveis | Autenticação até auditoria, aprovação confiável, vínculo ao payload, validade, uso único, replay e concorrência. | Desenho e testes da Fase 8; homologação na Fase 11 e revisão na Fase 12. |
| §29 — Caminhos alternativos e bypass | Conectores genéricos, escopos, permissões, não remover competências sem aprovação e declarar cobertura parcial. | Mapa de risco na Fase 7; testes/limites na Fase 8. |
| §30 — Respostas estruturadas e erros | Resultado, código, descrição, bloqueio, estado, evidência e distinção entre sucesso, bloqueio, permissão, erro e incerteza. | Contratos de retorno por operação na Fase 8. |
| §31 — Testes do enforcement | Casos positivos/negativos, estado, aprovação, replay, falha, concorrência, bypass, isolamento e auditoria. | Testes isolados da Fase 8; conjunto completo na Fase 11. |
| §32 — Identidade definitiva da Íris | Íris é a identidade pública e a nomenclatura vigente do produto e das frentes. | Inventário na Fase 9; migração de apresentação na Fase 10. |
| §33 — Retrocompatibilidade | Classificação de ocorrências, aliases/adaptadores, preservação de IDs, dados, configurações, conexões e instalações. | Matriz da Fase 9; testes e rollback da Fase 10; validação na Fase 11 e revisão na Fase 12. |
| §34 — Convenções técnicas | `Íris` público, `iris` em novos identificadores compatíveis, manter IDs legados até validação; marca comercial separada. | Decisão de classificação na Fase 9; execução na Fase 10. |
| §35 — Ordem de execução | Sequência original de sete etapas, preservação de dependências e proibição de publicação automática. | Decomposta sem perda em Etapa 0 + Fases 1–12 neste §5; preparação ocorre na Fase 11, seguida pela revisão da Fase 12; autorização de distribuição continua no fluxo vigente. |
| §36 — Organização do repositório | Árvore ilustrativa, sem reorganização apenas para imitá-la; padrões reais têm prioridade. | Inventário na Etapa 0; aplicar nas Fases 2, 5, 6 e 8 somente se necessário. |
| §37 — Pipeline de release | Validações, testes, pacote, homologação, aprovação e distribuição autorizada. | Integração na Fase 6; execução na Fase 11 e revisão na Fase 12. |
| §38 — Observabilidade | Versões, testes, operações e limitações, minimizando dados e preservando apresentação existente. | Requisitos dos relatórios nas Fases 6, 8 e 11. |
| §39 — Consistência entre usuários | Padrão consistente sem exigir texto idêntico e reconhecendo diferenças de modelo, permissões, memória e fontes. | Rubrica da Fase 3; matriz da Fase 6; homologação na Fase 11 e revisão na Fase 12. |
| §40 — Princípios inegociáveis | Preservação, fonte canônica, memória independente, personalidade, evidência, segurança, autorização, testes, versão e rastreabilidade. | Invariantes §3 e gate §7, aplicáveis à Etapa 0 e Fases 1–12. |
| §41 — Comportamento esperado durante o desenvolvimento | Auditoria, capacidades reais, baseline, não inventar testes/garantias e parar perante risco não autorizado. | Etapa 0 e gate §7; limita a execução de todas as fases. |
| §42 — Entregáveis esperados | Diagnóstico, decisões, diffs, testes, evidências, riscos, pendências, aceite e rollback; relatório final por estado. | Gate §7 para cada fase; relatório final da Fase 12, com evidências da Fase 11. |
| §43 — Critério final de sucesso | Íris reconhecível e consistente sem perder capacidades, com protocolo, QA reproduzível e enforcement confiável. | Critério revisado na Fase 12; comparação com o baseline registrado na Etapa 0 e aferido na Fase 11. |

### Checklist de não perda

- O documento original completo está versionado separadamente e seu SHA-256 foi comparado com o anexo de origem.
- Nenhum percentual de personalidade, número de casos, limiar de aprovação, cor, operação MCP ou condição de compatibilidade foi descartado; quando não repetido aqui, permanece na fonte integral ligada acima.
- Antes de fechar cada fase, conferir os critérios da seção correspondente na fonte integral e registrar explicitamente “atendido”, “parcial”, “não verificado”, “bloqueado” ou “não aplicável”.
- Se houver mudança ou interpretação que reduza, altere ou adie materialmente requisito original, registrar a diferença e seu motivo; não fazer substituição silenciosa.

## 7. Gate padrão entre fatias

Antes de fechar uma fatia, registrar:

1. Diagnóstico anterior e requisito atendido.
2. Arquivos/componentes alterados e motivo de cada mudança.
3. Contratos e comportamentos que deveriam permanecer invariantes.
4. Testes/verificações executados com comando, revisão e resultado observado.
5. Comparação com baseline e evidência de preservação.
6. Limitações de plataforma e resultados inconclusivos.
7. Autotestes criados/ajustados, critérios cobertos, comandos e resultados, além das lacunas não automatizáveis e suas justificativas.
8. Risco residual, rollback e dependências para a próxima fatia.

Falha crítica ou regressão impeditiva encerra a progressão: corrigir ou revisar a proposta antes de avançar.

## 8. Registro e manutenção do plano

- Este arquivo contém proposta, escopo, dependências e critérios; não é log de execução nem prova de aceite.
- O dossier raiz mantém apenas a pendência transversal e o link para este plano. Dossiers de componente recebem fatos, resultados e pendências próprias quando suas fases começarem.
- Uma decisão arquitetural aprovada deve ser registrada na arquitetura compartilhada e no dossier apropriado, sem copiar o backlog para lá.
- Atualizar o plano quando uma evidência da Fase 0 alterar a sequência, o risco ou a viabilidade. Registrar decisão e motivo, sem apagar a proposta anterior silenciosamente.
- Ao concluir uma fase, atualizar o estado canônico correspondente e remover do backlog somente o que estiver comprovadamente resolvido.

## 9. Fontes canônicas para execução

- [`AGENTS.md`](../../AGENTS.md) e [`DOSSIER.md`](../../DOSSIER.md) — governança e contexto transversal.
- [`plugins/iris/AGENTS.md`](../../plugins/iris/AGENTS.md) e [`plugins/iris/DOSSIER.md`](../../plugins/iris/DOSSIER.md) — skills, roteamento, pacote e marketplace.
- [`mcp/movidesk/AGENTS.md`](../../mcp/movidesk/AGENTS.md) e [`mcp/movidesk/DOSSIER.md`](../../mcp/movidesk/DOSSIER.md) — ferramentas, OAuth, autorização, runtime e publicação MCP.
- [`infra/supabase/AGENTS.md`](../../infra/supabase/AGENTS.md) e [`infra/supabase/DOSSIER.md`](../../infra/supabase/DOSSIER.md) — schema, persistência, API e migrations quando afetados.
- [`docs/architecture/arquitetura-base-compartilhada-iris.md`](../architecture/arquitetura-base-compartilhada-iris.md) — requisitos e decisões arquiteturais existentes.
- [`iris-evolution-requirements.md`](iris-evolution-requirements.md) — fonte integral dos requisitos fornecidos pelo usuário.



