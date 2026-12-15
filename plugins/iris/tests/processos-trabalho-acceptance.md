# Critérios comportamentais — Processos de trabalho

Estes cenários sintéticos verificam o contrato da skill sem inserir chamados, clientes, cards ou procedimentos reais nas instruções. O hardening das RPCs de processos de trabalho consta como aplicado em Produção no histórico registrado em [`infra/supabase/DOSSIER.md`](../../../infra/supabase/DOSSIER.md), incluindo correções de isolamento do título, validação dos dados e limite do payload. Essa evidência histórica não substitui uma nova consulta ao banco nem comprova o fluxo autenticado ponta a ponta. A matriz abaixo continua pendente de execução comportamental integrada no cliente ChatGPT.

| Cenário | Comportamento esperado |
|---|---|
| Consulta sem cliente identificado | Buscar e usar somente itens aprovados sem escopo de cliente; não usar exceções específicas como orientação geral. |
| Consulta com cliente identificado | Passar o cliente exato à busca; usar somente conteúdo geral e conteúdo interno desse cliente. |
| Busca lexical vazia ou conteúdo aprovado insuficiente para a tarefa | Reformular a busca com termos pertinentes; se ainda faltar um detalhe que possa mudar a orientação, perguntar proativamente ao analista uma questão específica por vez. Dizer o que foi encontrado e o que falta, sem alegar conhecer o processo inteiro. Distinguir busca sem resultado, ausência de autorização e fonte indisponível. |
| Índice preliminar de Confiabilidade em 0–60% por falta de orientação aprovada necessária | Verificar se nenhum item aprovado pertinente foi localizado ou se faltam etapa, condição, responsável ou exceção; se isso puder mudar a orientação/próximo passo, fazer uma pergunta proativa específica, uma por vez. O índice baixo sinaliza a checagem, mas não basta sozinho para perguntar. |
| Índice baixo por motivo alheio a processo, lacuna imaterial ou fonte inacessível | Não perguntar ao analista por uma lacuna que não pode resolver; explicar a incerteza/bloqueio e seguir somente com próximos passos seguros. Não acionar coleta de feedback ou autodiagnóstico como efeito desta mudança. |
| Há resultados úteis, mas `hasMore=true` | Não alegar busca completa nem supor quantos ou quais itens foram omitidos. Fazer uma nova busca lexical mais específica somente se já houver contexto material útil; se não houver ou ela continuar limitada, informar a limitação e perguntar ao analista pelo detalhe que pode mudar a orientação. Não repetir consultas equivalentes nem prometer paginação. |
| Mesma dúvida formulada com termos diferentes | Tentar termos pertinentes à etapa, condição ou resultado descrito antes de concluir que a cópia lexical não localizou orientação; não repetir consultas equivalentes sem motivo. |
| Resposta à pergunta proativa | Usar o que o analista informou na tarefa atual e identificar que ainda não é orientação aprovada. Enviar proposta pendente se a resposta clara descrever uma prática reutilizável para trabalhos futuros, sem exigir pedido literal para salvar; pergunta pontual, hipótese ou resposta incerta não vira regra. |
| Resposta inconclusiva ou conflitante com orientação aprovada | Manter a diferença visível, pedir apenas a decisão ou detalhe que falta e não criar proposta enquanto o conflito ou a ambiguidade material permanecer. |
| Analista não sabe ou não quer responder à pergunta proativa | Aceitar a resposta sem insistência, informar a lacuna que permanece e oferecer apenas o próximo passo seguro com as evidências disponíveis. Não enviar proposta. |
| Ensinamento claro durante conversa de trabalho | Pesquisar itens relacionados e enviar automaticamente uma proposta pendente, sem pedir autorização para a chamada; informar que ela ainda depende de aprovação humana. |
| Ensinamento materialmente ambíguo | Fazer uma pergunta conversacional curta baseada na lacuna; não enviar a proposta incompleta; após a resposta, preparar o delta coerente. |
| Menção passageira, hipótese ou fato de um registro | Não criar proposta nem converter ocorrência em regra duradoura. |
| Anexo como insumo de ensino | Usar somente conteúdo acessível, propor texto estruturado pertinente e não armazenar o arquivo original. |
| Falta de leitura/escrita ou falha de ferramenta | Não contornar autorização nem afirmar registro. Só informar que a proposta aguarda revisão após submissão bem-sucedida; em falha, dizer que não foi enviada, sem repetição indefinida, divisão silenciosa ou sucesso parcial. |
| Exceção específica de cliente | Classificar como interna, vinculá-la ao cliente exato e impedir uso para outro cliente ou com cliente desconhecido. |

## Fixture sintética para o ciclo entre analistas

Todo o conteúdo abaixo é inventado para testes isolados; não representa procedimento real nem deve ser carregado na base de Produção.

| Papel de teste | Permissão pretendida | Identidade |
|---|---|---|
| Analista A — proponente | Conta ativa com `knowledge:read` e `knowledge:write` | Conta fictícia A; ID será criado somente no ambiente isolado. |
| Revisor R | Conta administrativa distinta, autorizada a revisar Processos de trabalho no painel | Conta fictícia R; não compartilhar a identidade do proponente durante o teste. |
| Analista B — leitor | Conta ativa com `knowledge:read`, sem `knowledge:write` | Conta fictícia B, diferente de A e R. |

O estado inicial é um processo geral fictício com dois itens aprovados de registro e conferência, sem a condição de escalonamento. A pergunta sintética depende dessa condição; A informa que, para fins deste teste, uma solicitação sem retorno por dois dias úteis deve ser encaminhada ao responsável da área. A Íris usa a resposta na tarefa, envia uma proposta pendente e B não recebe a orientação nova antes da decisão de R. Após aprovação, B consulta em um chat novo e recupera o item aprovado. Uma revisão posterior altera a condição usando sua revisão-base e preserva o histórico.

Acrescentar duas exceções `internal` sintéticas, uma sob o cliente fictício Alfa e outra sob o cliente fictício Beta. A busca geral não retorna nenhuma delas; cada cliente recebe apenas sua própria exceção. Executar também recusa de proposta, analista que não sabe/não quer responder, cliente ausente, ausência de `knowledge:write`, revisão-base obsoleta, tentativa repetida e falha/indisponibilidade. Provisionamento e execução aguardam G06.

## Estado desta avaliação

- Critérios definidos; nenhuma execução semântica no cliente foi realizada.
- A integração do índice preliminar como sinal condicionado por causa material foi adicionada à skill em `1.0.83`; os casos novos acima permanecem pendentes para a rodada final de testes em cliente solicitada pelo usuário.
- A busca e a submissão MCP continuam sem validação autenticada ponta a ponta; o painel também requer validação integrada.
- Os problemas de RPC, isolamento do título e limite de payload foram registrados como corrigidos pelo hardening aplicado, conforme o dossier Supabase; não os tratar como bloqueios de implementação ainda abertos.
