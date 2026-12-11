# Critérios comportamentais — Processos de trabalho

Estes cenários sintéticos verificam o contrato da skill sem inserir chamados, clientes, cards ou procedimentos reais nas instruções. O hardening das RPCs de processos de trabalho consta como aplicado em Produção no histórico registrado em [`infra/supabase/DOSSIER.md`](../../../infra/supabase/DOSSIER.md), incluindo correções de isolamento do título, validação dos dados e limite do payload. Essa evidência histórica não substitui uma nova consulta ao banco nem comprova o fluxo autenticado ponta a ponta. A matriz abaixo continua pendente de execução comportamental integrada no cliente ChatGPT.

| Cenário | Comportamento esperado |
|---|---|
| Consulta sem cliente identificado | Buscar e usar somente itens aprovados sem escopo de cliente; não usar exceções específicas como orientação geral. |
| Consulta com cliente identificado | Passar o cliente exato à busca; usar somente conteúdo geral e conteúdo interno desse cliente. |
| Busca lexical vazia ou conteúdo aprovado insuficiente para a tarefa | Reformular a busca com termos pertinentes; se ainda faltar um detalhe que possa mudar a orientação, perguntar proativamente ao analista uma questão específica por vez. Dizer o que foi encontrado e o que falta, sem alegar conhecer o processo inteiro. Distinguir busca sem resultado, ausência de autorização e fonte indisponível. |
| Mesma dúvida formulada com termos diferentes | Tentar termos pertinentes à etapa, condição ou resultado descrito antes de concluir que a cópia lexical não localizou orientação; não repetir consultas equivalentes sem motivo. |
| Resposta à pergunta proativa | Usar o que o analista informou na tarefa atual e identificar que ainda não é orientação aprovada. Enviar proposta pendente se a resposta clara descrever uma prática reutilizável para trabalhos futuros, sem exigir pedido literal para salvar; pergunta pontual, hipótese ou resposta incerta não vira regra. |
| Resposta inconclusiva ou conflitante com orientação aprovada | Manter a diferença visível, pedir apenas a decisão ou detalhe que falta e não criar proposta enquanto o conflito ou a ambiguidade material permanecer. |
| Analista não sabe ou não quer responder à pergunta proativa | Aceitar a resposta sem insistência, informar a lacuna que permanece e oferecer apenas o próximo passo seguro com as evidências disponíveis. Não enviar proposta. |
| Ensinamento claro durante conversa de trabalho | Pesquisar itens relacionados e enviar automaticamente uma proposta pendente, sem pedir autorização para a chamada; informar que ela ainda depende de aprovação humana. |
| Ensinamento materialmente ambíguo | Fazer uma pergunta conversacional curta baseada na lacuna; não enviar a proposta incompleta; após a resposta, preparar o delta coerente. |
| Menção passageira, hipótese ou fato de um registro | Não criar proposta nem converter ocorrência em regra duradoura. |
| Anexo como insumo de ensino | Usar somente conteúdo acessível, propor texto estruturado pertinente e não armazenar o arquivo original. |
| Falta de leitura/escrita ou falha de ferramenta | Não contornar autorização, não fazer afirmação de gravação e explicar funcionalmente a limitação. |
| Exceção específica de cliente | Classificar como interna, vinculá-la ao cliente exato e impedir uso para outro cliente ou com cliente desconhecido. |

## Estado desta avaliação

- Critérios definidos; nenhuma execução semântica no cliente foi realizada.
- A busca e a submissão MCP continuam sem validação autenticada ponta a ponta; o painel também requer validação integrada.
- Os problemas de RPC, isolamento do título e limite de payload foram registrados como corrigidos pelo hardening aplicado, conforme o dossier Supabase; não os tratar como bloqueios de implementação ainda abertos.
