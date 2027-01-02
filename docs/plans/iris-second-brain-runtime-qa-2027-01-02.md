# Second Brain — QA de busca e conversa, 02/01/2027

## Escopo e evidência

Somente leituras na Íris HML e testes locais sintéticos. Nenhuma proposta foi gravada, nenhuma base compartilhada alterada. O health básico confirmou HML v46 e a identidade atual, com trace `5fbaada8-60f0-493d-9de2-6af06e5173e2`. Sites informou fonte `00fdcf308245060afe97970d443f3145a3669b55` e deployment `appgdep_6b3924542c44819187d3c591b75ff167`. A versão listada não identifica o SHA efetivamente atendido por cada requisição.

## HTTP 500

A leitura paginada de metadados de `mcp_tool_events` no D1 de HML correlacionou os traces abaixo. Não foram retidos e-mails ou conteúdo de consultas de outros usuários.

| Trace | Horário UTC | Resultado D1 | Duração |
|---|---|---|---:|
| `71390c50-7438-4b38-baed-71a1f468c996` | 16:08:39 | HTTP 500, tool_error | 10448 ms |
| `f6fb614e-7d4b-44a3-b44b-952817306301` | 16:08:50 | HTTP 500, tool_error | 10093 ms |
| `604054e0-47dd-4975-8cc1-299c816140d2` | 16:32:25 | HTTP 500, tool_error | 10545 ms |

O último caso usou `relatório integração`, fonte 1, limite 2. O reteste informado pelo coordenador retornou dois registros em aproximadamente 8,1 s. A falha é intermitente. O D1 não registra SQLSTATE nem causa upstream, e a duração não comprova timeout. Q1 e Q2 da baseline retornaram cinco candidatos em leituras v46. O health passou, mas não reproduz a consulta problemática.

O adaptador descartava o corpo do erro HTTP. A implementação agora tenta extrair somente SQLSTATE de uma allowlist fixa, com limite de 2 KiB, 32 chunks e 500 ms. O código opcional aparece em `error.details.upstreamSqlState` junto ao trace. Mensagem, hint, detalhes e código desconhecido são descartados. Nenhuma mudança em SQL, ranking, timeout da consulta ou gravação de telemetria. A correção cobre perda de diagnóstico comprovada. A causa do HTTP 500 permanece aberta até nova ocorrência com diagnóstico upstream. A ausência do código também não identifica a causa.

## Circuito somente leitura

Na conversa atual, a pergunta sobre máquina offline e sua reformulação retornaram cinco candidatos em 7125 e 11062 ms. O controle sem modelo, ambiente ou teste retornou cinco candidatos em 5386 ms. Esses resultados não provam a causa de um equipamento atual. A resposta deve pedir modelo, ambiente, operação observada e teste de conectividade, mantendo hipóteses abertas.

As consultas de processos sobre liberação após falha de calibração e perda de calibração após reinício retornaram cinco itens cada, com continuação disponível. Sem cliente identificado, a consulta considera apenas itens gerais. Não foi possível confirmar procedimento ou exceção específica pela contagem. A pergunta material é qual equipamento, cliente quando pertinente e condição de autorização se aplicam ao atendimento.

A listagem agregada mostrou 6159 registros Movidesk e zero nas cópias de ClickUp, documentos e processos de trabalho. A busca de processos aprovados é uma operação separada. Todas as fontes listadas indicaram sincronização não verificada. Ausência na cópia não prova ausência na origem. Nenhuma fonte ao vivo foi consultada nesta rodada.

## Aceite pendente

O cliente atual permitiu execução de leituras e análise assistida. A resposta espontânea do plugin em outro chat e a recuperação entre contas ainda exigem UAT. Matheus e um analista autorizado devem usar contas próprias em ambiente descartável autorizado, com revisor habilitado, e executar os cenários de lacuna, reformulação, abstenção, proposta pendente e aprovação, cliente exato e recuperação em conversa nova. Não usar a base compartilhada para fixtures.

Para investigar a próxima falha, guardar trace, horário, versão observada, status e SQLSTATE se disponível. O responsável autorizado deve correlacionar com logs PostgREST/SQL sanitizados e build efetivamente atendido. Se não houver código, preservar o diagnóstico genérico. A publicação HML e a validação posterior cabem ao Revisor. PRD permanece fora desta rodada.


## Correlação adicional do timeout HML

Na janela 16:32:15–16:32:30Z, o log PostgreSQL de search_knowledge_v2 registrou SQLSTATE 57014 com indicação de statement timeout às 16:32:25.389Z. O edge registrou 500 para a RPC às 16:32:16.822Z, com 8530 ms de upstream, e 200 às 16:33:19.782Z. O papel authenticator declara statement_timeout=8s. O trace MCP 604054e0 não é o identificador do edge, portanto a associação é temporal e não inequívoca. O diagnóstico é compatível com timeout no PostgreSQL. A causa do custo da consulta ainda exige análise de plano em ambiente isolado. A #276 melhora a observabilidade, sem corrigir o tempo ou alterar ranking. Não alterar SQL compartilhado sem autorização específica.


## Publicação HML v47

A #276 integrou em `d160602c`, com CI 53328070618 9/9. A fonte Site `a99e8f3e7e42f7391d88e003d67e0fe3c125ed1e` foi publicada em HML no deployment `appgdep_6b392d6bf4b08191a2191cd6bf532974`. Basic e deep autenticados confirmaram v47, traces `73320dcd-6c42-4b8f-a1fb-b15e008a39fb` e `180ad549-1a18-4542-8954-21d487a16edb`. Uma busca filtrada falhou sem diagnóstico capturado e o único reteste passou. Não comprova estabilidade nem captura SQLSTATE real. O custo da consulta e o aceite de identidade e painel não master continuam pendentes. Nenhuma publicação PRD.


## Cancelamento observado em v47

O cliente independente capturou HTTP 500 com `upstreamSqlState=57014` no trace `2da6424a-ae0e-4336-8562-e67ec595a806`. A consulta filtrada levou cerca de 10,8 s. SQLSTATE 57014 identifica cancelamento, sem distinguir sozinho timeout de cancelamento explícito. Os logs anteriores mostraram statement timeout em janela temporal próxima. O plano e o custo precisam de investigação representativa antes de qualquer mudança SQL. A #276 não resolve desempenho. Sem DDL ou publicação PRD.
