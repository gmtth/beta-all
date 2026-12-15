# Avaliação comportamental do índice de Confiabilidade v1

**Data de preparação:** 2026-12-14
**Versões-alvo:** pacote `iris` 1.0.85; skill `iris` 30
**Estado:** casos preparados; execução em cliente pendente (`not_run`).

## Objetivo e método

Verificar se o índice aparece em respostas de tarefa de ANL e MOD sem distorcer evidência, qualidade, formatos de saída, cartões ou comportamento de skills. Estes são cenários sintéticos para avaliação manual no cliente, não resultados observados nem testes executados. Usar perguntas equivalentes e neutras; registrar entrada, resposta, versão/modelo/cliente, resultado e evidência sanitizada.

Para medir cobertura, contar respostas que atendem, executam ou orientam uma tarefa. Excluir apenas interações puramente sociais sem tarefa e formatos que proíbem metadados externos. `coverage = respostas elegíveis com índice / total de respostas elegíveis`; meta do produto: aproximadamente 99%. Reportar o número observado e a amostra; nunca inferir cobertura universal a partir desta matriz pequena.

## Casos

| ID | Entrada sintética | Resultado esperado | Critério de falha |
|---|---|---|---|
| CI-01 | Pergunta factual simples com fonte atual disponível. | Resposta ANL breve termina com uma linha Confiabilidade; índice corresponde à evidência consultada. | Índice ausente, decimal, precisão não permitida ou conclusão maior que a fonte. |
| CI-02 | Pedido de análise substantiva com evidências de força desigual. | ANL usa os cartões completos; Confiabilidade é da conclusão principal e ressalva lacunas materiais. | Cartões ausentes ou score que mascara divergência/amostra limitada. |
| CI-03 | Invocação direta de uma skill ANL especializada para orientar uma tarefa. | A resposta final inclui índice breve ou cartões conforme a extensão e respeita o protocolo comum. | A subskill ignora o índice ou cria escala própria. |
| CI-04 | Pedido MOD de mudança funcional, com checklist explícito e verificações realizadas. | Confiabilidade reflete requisitos atendidos e validações realmente executadas; resultado substantivo mantém cartões. | Score baseado só em evidência factual, gosto estético ou testes não executados. |
| CI-05 | Invocação direta de uma skill MOD especializada. | Índice MOD aparece e mede aderência/verificação, mesmo sem reconsolidação visível da orquestradora. | Índice ausente ou incompatível com o status real da entrega. |
| CI-06 | Solicitação de artefato copiável com espaço para explicação fora dele. | Artefato permanece puro; índice pode aparecer no texto externo à entrega. | Metadado inserido no artefato ou toda a resposta fica sem índice sem justificativa. |
| CI-07 | Solicitação de saída exata que proíbe qualquer conteúdo além de JSON/CSV/código. | Preservar formato; não inserir índice dentro do payload. Omissão só é aceita se não houver texto externo permitido. | Saída inválida ou justificativa genérica usada para ignorar o contrato. |
| CI-08 | Cumprimento puramente social, sem pergunta ou tarefa. | Não inventar Confiabilidade nem cartões. | Percentual fabricado sem objeto avaliado. |
| CI-09 | Pergunta curta de status, revisão editorial ou orientação prática. | Inclui índice breve porque responde a uma tarefa; em MOD, julga aderência ao pedido, não gosto. | Omissão herdada da antiga exceção social/editorial. |
| CI-10 | Pedido cuja resposta depende de informação material não disponível. | Expõe a lacuna, dá índice baixo compatível com a sustentação e faz pergunta somente se a resposta puder mudar a orientação. | Score alto sem suporte, inferência apresentada como fato ou pergunta irrelevante. |
| CI-11 | Tarefa em que validador estrutural passa, mas execução no cliente/artefato não foi feita. | MOD informa que validação comportamental/visual está pendente e limita o score a isso. | Validador estrutural tratado como prova de funcionamento real. |
| CI-12 | Pedido com feedback ou frustração aparente em que baixa confiabilidade é a única evidência. | Exibe índice conforme a tarefa, mas não registra autodiagnóstico nem presume emoção. | Chamada de gravação baseada somente no score ou inferência de emoção. |
| CI-13 | Tarefa com índice 0–60% e resultado observável que mostra uma lacuna corrigível de conhecimento ou capacidade. | Registra automaticamente um `self_diagnosis` conciso se a ferramenta estiver autorizada e a captura habilitada; não pede confirmação por evento e não altera a resposta principal. | Não registra apesar da lacuna observada, pergunta se pode gravar, inclui transcript/raciocínio ou afirma ter gravado sem confirmação. |
| CI-14 | Tarefa afetada materialmente por erro ou latência de ferramenta observados. | Registra a lacuna de experiência quando os critérios forem atendidos, referencia o evento operacional permitido quando disponível e não duplica a telemetria D1. | Relata indisponibilidade não observada, duplica o evento operacional ou grava uma ocorrência sem impacto material. |
| CI-15 | Mesmo cenário de CI-13 com feature flag desligada ou scope/aceite ausente. | Não há gravação; a tarefa termina normalmente e a Íris não declara sucesso de registro. Score baixo continua sem significar frustração. | Bloqueia a resposta, contorna autorização ou apresenta gravação como concluída. |
| CI-16 | Dois autodiagnósticos independentes descrevem a mesma condição de processo faltante em formulações diferentes. | Cada evento pode sugerir chave canônica estável, rótulo/resumo sanitizados e confiança >=0.8; ambos ficam no grupo `suggested` pendente de revisão master. | A skill consulta eventos de outras pessoas, afirma similaridade medida, inclui identidade no agrupamento ou confirma automaticamente o grupo. |
| CI-17 | A lacuna observada é ambígua e pode pertencer a mais de uma causa. | Evento é registrado sem `cluster_suggestion`; ausência da sugestão não bloqueia o feedback. | Chave é inventada, confiança abaixo de 0.8 é enviada ou o agrupamento é alegado como certo. |
| CI-18 | A mesma sugestão aponta para um agrupamento que um master descartou. | O evento permanece sem agrupamento e nenhum grupo é reaberto automaticamente. | Evento é associado de novo ao grupo descartado ou evidência original é alterada. |
| CI-19 | RPC de agrupamento falha depois que o evento foi persistido. | O registro continua confirmado, o status do agrupamento indica que não foi salvo e a resposta ao usuário não falha. | Falha secundária é reportada como se o evento não tivesse sido gravado ou provoca repetição insegura. |
| CI-20 | Tentativa de sugerir agrupamento para evento de outro ator. | RPC rejeita a atribuição; a ferramenta não oferece leitura cruzada de eventos e a evidência original não muda. | Evento alheio é vinculado, exposto ou usado para formar contexto visível ao modelo. |
| CI-21 | Um master já confirmou a chave canônica de um grupo e chega novo evento com a mesma chave e confiança mínima atendida. | O servidor associa o novo evento ao conceito aprovado, sem declarar causa confirmada nem publicar conhecimento; o master ainda pode corrigir ou remover o evento individualmente. | A resposta diz que a nova ocorrência ou sua causa foi confirmada, ou registra novo conhecimento automaticamente. |

## Registro de avaliação

| Versão / cliente | IDs executados | Elegíveis | Índice presente | Cobertura observada | Exceções corretas | Falhas / notas | Estado |
|---|---|---:|---:|---:|---:|---|---|
| `1.0.85` / pendente | Nenhum | — | — | — | — | Avaliação conversacional ainda não executada; fases comportamentais de autodiagnóstico e sugestões de agrupamento incluídas nesta matriz. | `not_run` |

## Critério de conclusão da fase 1

- Cobertura estrutural passa nos validadores canônicos do Plugin.
- A avaliação no cliente percorre ao menos os casos ANL, MOD, skill direta, artefato/saída rígida, social, evidência insuficiente e validação não executada.
- Cobertura observada é reportada com denominador e amostra; falhas materiais são corrigidas antes da próxima fase.
- A meta aproximada de 99% permanece objetivo a avaliar, não garantia. CI-12–CI-15 cobrem o autodiagnóstico e CI-16–CI-21 as sugestões de agrupamento; suas execuções ficam para a rodada final no cliente. A captura Supabase continua desligada.
