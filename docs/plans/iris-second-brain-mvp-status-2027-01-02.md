# Second Brain — estado do MVP em 02/01/2027

## Rodada de identidades e evidências — 02/01/2027

A CI [53323289128](https://github.com/gmtth/beta-all/actions/runs/53323289128) passou 9/9 no SHA `ecb407f4952be9ceeb929577f1de610d64ea010b`. O log confirma execução do novo circuito MCP/PostgREST. A rodada documental subsequente exige nova CI. O resultado é sintético e não encerra o aceite humano.

Base de trabalho inicial `1f28c380`; reconciliar com a main e confirmar CI no head da PR. O circuito novo é sintético e não substitui aceite em cliente real. Nenhum teste escreve na base compartilhada.

| Passos | Evidência e pendência | Responsável |
|---|---|---|
| A08 | Instruções estruturais revisadas. Pergunta proativa, reformulação e distinção entre hipótese e ensino duradouro ainda exigem observação no cliente. | Plugin e analistas |
| B04 | Novo circuito MCP → PostgREST local cobre autoria, pendência, aprovação e recusa; aprovado na CI 53323289128. Repetição e revisão-base têm cobertura SQL existente. | Tester e MCP |
| B06–B07 | Dois HTTP 500 reproduzidos em HML v45, controle curto retornou resultados. Traces no dossier MCP. Logs disponíveis sem causa conclusiva e sem snapshot imutável. Não alterar ranking sem diagnóstico. | MCP e Supabase |
| C03–C04 | Handler real com identidade injetada e banco descartável verifica decisões e nega acesso sem papel. CI pendente. UI autenticada e concorrência visual continuam separadas. | Tester e MCP |
| C05–C08 | Acesso negado e permitido coberto no handler sintético; testes de painel existentes continuam necessários. Teclado, telas menores e painel autenticado no Sites precisam de aceite próprio. C06 mantém tratamento de conflito existente. | Tester e Sites |
| D04 | Busca geral, cliente exato e outro cliente aprovados no novo circuito na CI 53323289128. | Supabase e Tester |
| D05–D08 | Baseline sem snapshot imutável; HTTP 500 impede comparação completa. Avaliador offline corrigido para rejeitar evidência específica sem cliente esperado. Regressões locais passaram. Ranking e conversa são medidas separadas. | Supabase e analistas |
| D09–D11 | Nenhuma alteração de ranking ou migration sustentada por evidência. Manter protocolo e revisão humana antes de qualquer correção lexical. | Supabase e Revisor |
| E | Circuito sintético cobre proposta e revisão com papéis injetados e recuperação em nova sessão. Cruzamento e abstenção conversacionais continuam pendentes de UAT. | Tester e analistas |
| F | CI do head, revisão independente, versão distribuída e aceite no cliente são gates separados. Nenhum deploy ou merge nesta rodada. | Revisor e Matheus |

Para o aceite humano, Matheus e um segundo analista autorizado devem decidir qual ambiente descartável e acesso legítimo usar. Cada um entra com sua própria conta, A propõe uma regra sintética, um revisor autorizado aprova e B abre conversa nova para confirmar regra geral e exceção apenas do cliente exato. Verificar ausência antes da aprovação e após recusa, além de fontes indisponíveis e esclarecimento. Não escrever na base compartilhada. Sem ambiente isolado autorizado, manter o gate aberto. Não é necessário contratar infraestrutura para executar os testes locais da CI.


Base integrada examinada: `c8b38f06b549a974334a966570e41499497bab38`.
Roteiro e decisões: [roteiro](iris-second-brain-roteiro-executavel.md),
[planos](iris-second-brain-planos-acao.md), [escopo](iris-second-brain.md).
A tabela registra o estado da evidência, preservando o histórico do roteiro.
Nenhum teste com escrita foi executado na base compartilhada.

| Passo | Estado e evidência |
|---|---|
| G01 | Histórico de preparação preservado no roteiro. |
| G02 | Contratos e responsabilidades conferidos no código integrado. |
| G03 | Registro de execução preservado e complementado neste documento. |
| G04 | Cenários sintéticos existentes; circuito de cliente real pendente. |
| G05 | Descoberta no cliente atual ainda não verificada nesta rodada. |
| G06 | Integração efêmera documentada no CI histórico; repetir no SHA da entrega. |
| A01 | Contratos de roteamento e skill conferidos na main. |
| A02 | Cenários estruturais existentes e validadores locais. |
| A03 | Regra de pergunta por lacuna material presente na skill de processos. |
| A04 | Limites de busca e continuação preservados. |
| A05 | Pergunta específica condicionada à relevância na skill. |
| A06 | Resposta pontual separada de orientação aprovada nas instruções. |
| A07 | Delta duradouro, classificação e escopo previstos no contrato. |
| A08 | Comportamento conversacional no cliente ainda pendente. |
| A09 | Validadores estruturais locais passaram. |
| A10 | Suíte Python local e validadores executados; identidade comportamental não avaliada. |
| A11 | Entregas históricas registradas no roteiro. |
| B01 | Inventário de busca preservado no roteiro. |
| B02 | Smoke histórico; não repetido nesta execução. |
| B03 | Testes MCP focados locais passaram com stores simulados. |
| B04 | Testes adicionais de autoria, chave de repetição e escopo passaram com store simulado. A atomicidade depende de SQL em CI. |
| B05 | Busca vazia, erro e autorização cobertos pelos testes MCP locais. |
| B06 | HTTP 500 da pergunta 1 permanece sem causa confirmada. Exige correlação de logs sanitizados e versão. |
| B07 | Nenhuma mudança de ranking justificada sem diagnóstico controlado. |
| B08 | Continuação e limite cobertos por testes focados. |
| B09 | Evidência histórica preservada. |
| C01 | Painel existente; inventário histórico no roteiro. |
| C02 | Contrato da fila preservado. |
| C03 | Revisão e persistência real exigem circuito efêmero autorizado. |
| C04 | Conflitos e repetição cobertos por SQL existente; CI da entrega pendente. |
| C05 | Acesso e interface precisam de verificação integrada autenticada. |
| C06 | Tratamento de conflito preservado no código. |
| C07 | Validação visual autenticada pendente. |
| C08 | Evidência de publicação e painel depende do Revisor. |
| D01 | Modelo e RPCs existentes no inventário do roteiro. |
| D02 | Sem mudança de schema nesta entrega. |
| D03 | CI efêmero histórico registrado; nenhum SQL mutável executado localmente. |
| D04 | Testes SQL existentes cobrem escopo geral, exato e outro cliente; repetir no CI. |
| D05 | [Rodada parcial](../../infra/supabase/evaluations/knowledge-search-live-2027-01-02.md) tem HTTP 500 e snapshot desconhecido. Sem baseline global comparável. |
| D06 | Quatro paráfrases históricas preservadas em manifesto separado; novos negativos exigem adjudicação humana. |
| D07 | Avaliador offline mede recall, MRR, latência e posições em capturas completas. Resposta e abstenção exigem avaliação separada. |
| D08 | [Protocolo](../../infra/supabase/evaluations/capture-protocol.md) exige investigar cópia, consulta e ranking. A causa do 500 continua desconhecida. |
| D09 | Comparador bloqueia capturas incompletas ou de escopo/snapshot distintos. Nenhuma alteração lexical no banco sem evidência. |
| D10 | Migration não indicada pelos dados disponíveis. |
| D11 | Avaliador, protocolo e limitações reconciliados nesta entrega. |
| E01 | Matriz histórica preservada. |
| E02 | Circuito efêmero de CI previsto. Sem banco local isolado disponível nesta execução. |
| E03 | Pergunta proativa no cliente real pendente. |
| E04 | Proposta pendente simulada em teste MCP; painel real pendente. |
| E05 | Aprovação/recusa reais dependem do circuito isolado e de conta autorizada. |
| E06 | Recuperação entre duas contas reais em chat novo depende de Matheus e outro analista autorizado. |
| E07 | Revisão e escopo cobertos em testes SQL históricos; aceite integrado pendente. |
| E08 | Erros e permissões cobertos em testes focados; execução conversacional pendente. |
| E09 | Avaliador de evidências cruzadas recebe marcações humanas de Processos, Movidesk, ClickUp e documentos oficiais. Aceite no cliente pendente. |
| E10 | Falha 500 e ausência de versão/snapshot registradas, sem causa presumida. |
| E11 | Aceite final pendente dos gates de cliente e CI. |
| F01 | Inventário de versão de cliente e ferramentas precisa de confirmação após entrega. |
| F02 | Histórico de HML preservado; HML compartilha Supabase de produção. |
| F03 | Atualização e autorização de contas requerem verificação no cliente. |
| F04 | PRs históricas permanecem independentes; #133 é draft e #253 permanece aberta. |
| F05 | Publicação HML desta entrega cabe ao Revisor após coordenação. |
| F06 | PRD fora da autorização desta entrega. |
| F07 | Operação no cliente real pendente de verificação autorizada. |
| F08 | Registrar SHA, CI, publicação HML e aceite separadamente após cada etapa. |

## Limites e próximos passos

A [#133](https://github.com/gmtth/beta-all/pull/133) forneceu protocolo, manifestos e avaliador offline. A [#253](https://github.com/gmtth/beta-all/pull/253) forneceu a rodada parcial. Ambas são preservadas sem alterar seus estados. O comparador exige capturas completas e equivalentes em escopo, modo, limite e snapshot. A avaliação de evidências depende de marcações humanas verificadas.

Executar CI no SHA final, incluindo Supabase efêmero, antes da revisão. Na etapa de cliente, Matheus e outro analista autorizado precisam observar o ciclo de pergunta, proposta pendente, revisão humana e recuperação da versão vigente em chat novo. Só usar dados sintéticos em circuito comprovadamente isolado. Sem acesso a outras contas ou escrita na base compartilhada. Registrar limites quando o cliente não oferecer esse circuito.

Sincronização contínua de fontes e consolidação de padrões permanecem fora do MVP. Busca semântica/híbrida permanece adiada. Não há serviço pago nem mudança de arquitetura nesta entrega.

## Bloqueador de comparação — correção da #267

O Revisor reproduziu uma captura com status failed e resultados vazios que
era aceita como comparável, reduzindo artificialmente o recall para 87,5%.
O avaliador e o comparador agora exigem status success por caso e rejeitam
erros e capturas explicitamente incompletas. Busca concluída sem resultados
continua válida. A janela top-5 é independente da paginação MCP.
O head anterior 162761efaebd869b71c33db5f69eb212457ba4b9 passou
na CI 53316339197 (9/9). A nova revisão exige CI e revisão independente.
O aceite em duas contas reais segue pendente de circuito isolado autorizado.

## Escopo de evidências — revisão adicional

O avaliador exige correspondência explícita do cliente em fontes sujeitas a escopo. Fontes gerais podem ser declaradas como não vinculadas ao cliente na expectativa. Ausência ou divergência impede aceite; a verificação usa marcações sintéticas e não autoriza acesso ao dado real. O teste novo cobre escopo correto, ausente, divergente e fonte geral.

## Fechamento técnico após #267

Base `1f28c380017ef9787ea415de1a3e9492f6fa542f`, com #267 integrada em
`49285e8030e7cbf1e356e13fd453a07330a0c69f`. A
[CI pós-merge](https://github.com/gmtth/beta-all/actions/runs/53319298836)
passou 9/9. A #270 acrescenta evidência de HML e procedimento de aceite.
A #273 segue independente e aguarda reconciliação própria.

| Grupo | Estado desta rodada | Próximo critério |
|---|---|---|
| G01–G06 | Contratos e CI isolada verificados. Inventário do cliente parcial. | Confirmar versão e conexão em circuito autorizado. |
| A01–A11 | Skills, roteamento e testes estruturais aprovados. | A08 requer conversa real com lacuna e ensinamento. |
| B01–B09 | Contratos MCP e regressões offline aprovados. B06 permanece inconclusivo após novo 500. | Correlacionar trace upstream sanitizado. B07 sem alteração de ranking. |
| C01–C08 | Handlers e testes de painel na CI. | C03/C05/C07 requerem painel autenticado no circuito isolado. |
| D01–D11 | SQL e avaliador cobertos em CI; D05/D08 têm amostra parcial sem snapshot imutável. | Repetir com corpus congelado e adjudicação humana antes de comparar ranking. |
| E01–E11 | E01 matriz e testes sintéticos disponíveis. E02–E10 têm cobertura automatizada parcial. | E02–E09 precisam do circuito e contas legítimas; E10 exige reproduções e E11 depende do aceite completo. |
| F01–F08 | Histórico preservado. PRD fora do escopo. | F01/F03/F07 exigem cliente autorizado; F05 depende de coordenação de publicação HML; F08 registra cada evidência separadamente. |

O Tester executou 10 testes offline e 36 testes MCP/painel locais, com
integração PostgREST pulada localmente. O job efêmero da CI cobre essa
integração com identidades sintéticas. Plugin executou 79 testes e validadores
de 22 skills e 39 cenários de roteamento. A validação de identidade foi
estrutural, sem avaliação comportamental real.
