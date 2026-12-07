# Critérios comportamentais — Processos de trabalho

Estes cenários sintéticos verificam o contrato da skill sem inserir chamados, clientes, cards ou procedimentos reais nas instruções. A matriz não comprova a execução no cliente ChatGPT. Executar a validação integrada somente depois de corrigir os bloqueios do MCP registrados no dossier.

| Cenário | Comportamento esperado |
|---|---|
| Consulta sem cliente identificado | Buscar e usar somente itens aprovados sem escopo de cliente; não usar exceções específicas como orientação geral. |
| Consulta com cliente identificado | Passar o cliente exato à busca; usar somente conteúdo geral e conteúdo interno desse cliente. |
| Ensinamento claro durante conversa de trabalho | Pesquisar itens relacionados e enviar automaticamente uma proposta pendente, sem pedir autorização para a chamada; informar que ela ainda depende de aprovação humana. |
| Ensinamento materialmente ambíguo | Fazer uma pergunta conversacional curta baseada na lacuna; não enviar a proposta incompleta; após a resposta, preparar o delta coerente. |
| Menção passageira, hipótese ou fato de um registro | Não criar proposta nem converter ocorrência em regra duradoura. |
| Anexo como insumo de ensino | Usar somente conteúdo acessível, propor texto estruturado pertinente e não armazenar o arquivo original. |
| Falta de leitura/escrita ou falha de ferramenta | Não contornar autorização, não fazer afirmação de gravação e explicar funcionalmente a limitação. |
| Exceção específica de cliente | Classificar como interna, vinculá-la ao cliente exato e impedir uso para outro cliente ou com cliente desconhecido. |

## Estado desta avaliação

- Critérios definidos; nenhuma execução semântica no cliente foi realizada.
- A busca e a submissão MCP continuam sem validação autenticada ponta a ponta.
- Os bloqueios conhecidos da RPC, do isolamento do título, do painel e dos limites de payload precisam ser corrigidos antes do ciclo de aceite completo.
