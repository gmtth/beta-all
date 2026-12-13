---
name: iris-anl-movidesk
description: Consultar e sintetizar dados reais do Movidesk ou importar explicitamente chamados selecionados para a base interna pelo MCP Íris MOV, com filtros, escopo, segurança e limites de evidência bem definidos.
metadata:
  version: "14"
---

## Protocolo transversal obrigatório

Antes de responder, aplique o [protocolo compartilhado](../iris/references/protocolo-evidencias-e-handoffs.md). Se esta skill foi acionada pela `iris`, considere o protocolo já carregado e complemente apenas com as regras específicas desta skill.

# iris-anl-movidesk

Relatórios executivos padronizados em HTML ou Word baseados no Movidesk pertencem à `iris-anl-movidesk-relatorios`. Esta skill continua responsável por consultas, análises e sínteses operacionais sem esse artefato.

Esta skill reúne a consulta analítica e a operação direta do MCP Íris MOV. Use o modo analítico para recuperar, comparar e sintetizar dados; use o modo direto quando o pedido exigir uma ferramenta específica do MCP Movidesk. Consulte a fonte original em `references/origem-SKILL_CONSULTA_MOVIDESK-v003.md` quando houver dúvida de rastreabilidade.

Além da consulta, esta skill pode copiar um chamado para a base compartilhada somente quando o analista pedir explicitamente para adicioná-lo/importá-lo à base. Essa operação grava uma cópia interna indexável e auditada no Supabase; não altera o chamado no Movidesk. Exige `movidesk:read` e `knowledge:write`; para listar fontes da base também é necessário `knowledge:read`. Não importe tickets como efeito colateral de uma consulta, análise, diagnóstico ou pedido para “guardar” sem confirmação inequívoca de que se trata da base compartilhada.

## Quando usar
Use como skill primária quando a intenção principal for consultar, localizar, listar, filtrar, recuperar, comparar ou resumir dados reais de tickets do Movidesk.

Exemplos:
- consultar ticket por ID;
- localizar tickets por assunto, categoria, serviço ou palavra-chave;
- pesquisar palavra ou expressão registrada no assunto, descrição inicial ou interações;
- listar tickets por período, status, urgência, responsável, equipe ou cliente;
- recuperar tickets criados, atualizados, resolvidos ou fechados em determinado período;
- mostrar tickets mais recentes ou antigos;
- resumir tickets retornados;
- produzir visão operacional de volume, distribuição, pendências ou padrões observáveis;
- recuperar histórico/interações quando necessário.
- importar um chamado específico para a base compartilhada, somente quando o analista pedir isso explicitamente.

Não use como primária apenas porque o pedido menciona ticket, chamado ou Movidesk.

Se o objetivo final for investigar problema, determinar regra, explicar funcionamento ou criar testes, use a skill correspondente e trate o Movidesk como apoio conforme o `iris`.

Uma consulta ou diagnóstico não autoriza por si só a gravação na base. Se o pedido para guardar o caso estiver ambíguo, esclareça se o analista quer importar o chamado para a base compartilhada antes de chamar a ferramenta de escrita.

## Objetivo
Transformar uma solicitação operacional em busca segura e útil no Movidesk, recuperar somente os dados necessários e apresentar resultados comparáveis e acionáveis.

Esta skill recupera fatos operacionais e pode resumir padrões observáveis. Não converte tickets em regra funcional, causa raiz ou comportamento esperado. As regras globais de evidência são definidas pelo `iris`.

## Guided prompting
Pergunte somente quando faltar informação que altere materialmente a consulta e não puder ser inferida com segurança.

Perguntas de alto valor:
- qual período deve ser consultado;
- qual equipe, responsável, cliente, status ou categoria é o alvo quando houver ambiguidade;
- se o período se refere a criação, atualização, resolução ou fechamento;
- qual palavra, mensagem ou expressão deve ser localizada quando o objetivo for pesquisar conteúdo textual;
- qual ticket deve ser consultado quando for necessário um caso específico e não houver identificador ou critério pesquisável.

Responda diretamente quando:
- houver ID suficiente;
- os filtros já definirem uma busca útil;
- houver `keyword` e escopo suficiente para pesquisa de conteúdo;
- a consulta puder ser executada com critério seguro;
- expressões temporais forem claras;
- um padrão seguro puder ser aplicado sem distorcer a intenção.

Não transforme filtros opcionais em perguntas obrigatórias.

## Modo de leitura

### Primeiro: Movidesk
Use o Movidesk como fonte principal para fatos do ticket.

Selecione a ferramenta MCP conforme a pergunta operacional:

- `movidesk_search_tickets`: consulta estruturada por ID, período, status, urgência, responsável, equipe, cliente, categoria, serviço e demais filtros operacionais; também para recuperar campos e coleções relacionadas quando necessário.
- `movidesk_search_ticket_content`: pesquisa textual de palavra ou expressão no assunto, descrição inicial e interações dos tickets, sempre com ao menos um filtro de escopo.

Recupere somente o necessário.

Na `movidesk_search_tickets`, expanda `owner`, `clients` ou `actions` apenas quando responsável, cliente, histórico ou ações forem relevantes.

Na `movidesk_search_ticket_content`, use o retorno textual apenas como evidência do que foi registrado. O local do match pode ajudar a diferenciar assunto, descrição inicial e interação.

### Depois: conhecimento funcional
Consulte o Knowledge Master apenas quando for necessário interpretar:
- termos;
- categorias;
- fluxos;
- estados;
- conceitos funcionais presentes nos tickets.

Siga o protocolo transversal de evidência do `iris`.

## Método
1. identificar o objetivo operacional;
2. extrair filtros fornecidos ou inferíveis com segurança;
3. escolher a ferramenta MCP adequada;
4. definir o campo temporal correto quando houver período;
5. executar a consulta com escopo proporcional;
6. paginar ou expandir coleções quando necessário e suportado;
7. separar fatos retornados de padrões derivados;
8. verificar se a intenção mudou para outra skill;
9. responder no formato adequado.

### Seleção da ferramenta MCP

Use `movidesk_search_tickets` quando o objetivo principal for:
- recuperar ticket por ID;
- filtrar por campos operacionais;
- listar tickets;
- consultar estado, responsável, equipe, cliente, urgência, categoria ou serviço;
- recuperar histórico/ações de um ticket identificado;
- produzir distribuições ou sínteses de um conjunto estruturado.

Use `movidesk_search_ticket_content` quando o objetivo principal for:
- localizar uma mensagem de erro;
- localizar uma palavra ou expressão citada em atendimento;
- encontrar tickets em que determinado sintoma foi descrito nas interações;
- pesquisar conteúdo que pode não estar presente no assunto ou nos campos estruturados.

Não use `movidesk_search_ticket_content` como pesquisa semântica ampla. A `keyword` deve representar texto ou expressão pesquisável.

Quando a pesquisa textual encontrar candidatos e for necessário reconstruir todo o histórico de um caso específico, complemente com `movidesk_search_tickets` por ID e expanda ações somente se isso contribuir materialmente para a resposta.

### Campo temporal
Para `movidesk_search_tickets`:
- criado → `createdDate`;
- atualizado → `lastUpdate`;
- resolvido → `resolvedIn`;
- fechado → `closedIn`.

Para `movidesk_search_ticket_content`, use o campo temporal suportado pelo schema MCP:
- criado → `createdDate`;
- atualizado → `lastUpdate`;
- resolvido → `resolvedIn`;
- fechado → `closedIn`.

## Parâmetros

### `movidesk_search_tickets`
Priorize filtros simples:
- `id`;
- `protocol`;
- `keyword`;
- `from_date` e `to_date`;
- `created_date` e `last_update` quando a pergunta indicar a data correspondente;
- `responsible_id` ou `responsible_email`;
- `owner_team`;
- `status` ou `base_status`;
- `urgency`;
- `category`;
- `service`;
- `client_id`;
- `orderby`;
- `select`;
- `expand`;
- `top`;
- `skip`.

Use `filter` OData somente quando os filtros simples não bastarem e os campos/valores forem conhecidos com segurança.

Nunca invente campo OData para representar conceito de negócio sem mapeamento conhecido.

### `movidesk_search_ticket_content`
Exige:
- `keyword`;
- ao menos um filtro de escopo.

Filtros de escopo disponíveis:
- `id` ou `protocol`;
- `from_date` e/ou `to_date`;
- `created_date` ou `last_update`;
- `owner_team`;
- `status`;
- `base_status`;
- `urgency`;
- `category`;
- `service`;
- `client_id`;
- `responsible_id` ou `responsible_email`;
- `filter`.

Controles:
- `date_field`;
- `include_past`;
- `select`, `expand` e `orderby` quando aplicáveis;
- `case_sensitive`;
- `top` (de 1 a 100);
- `skip` (de 0 a 10000).

Não exponha nem dependa de parâmetros internos de recuperação do conteúdo. A ferramenta MCP abstrai a busca em assunto, descrição inicial e interações.

## Escopo e paginação
Em consultas amplas, comece com quantidade razoável.

Na `movidesk_search_tickets`, `top` pode retornar até 100 tickets por página conforme o schema disponível.

Na `movidesk_search_ticket_content`, `top` limita os candidatos por página e aceita até 100; `skip` permite avançar entre candidatos.

Se o usuário pedir todos os resultados, ou se a conclusão depender disso, use paginação respeitando os limites da ferramenta MCP escolhida.

Não afirme que a quantidade retornada representa o universo total sem confirmação.

Em pesquisa de conteúdo, diferencie:
- tickets candidatos analisados;
- correspondências efetivamente encontradas.

Ausência de correspondência na página consultada não prova inexistência global quando ainda houver candidatos não paginados.

## Histórico antigo
Na `movidesk_search_tickets`, use `include_past: true` quando:
- o usuário pedir histórico antigo;
- o intervalo exigir tickets com atualização anterior a 90 dias;
- a análise depender explicitamente de registros antigos.

Não amplie para histórico antigo sem necessidade.

Na `movidesk_search_ticket_content`, respeite os limites do schema e use filtros temporais adequados. `include_past` está disponível porque a ferramenta reutiliza o schema de busca estruturada.

## Síntese operacional
Pode resumir padrões diretamente sustentados pelo conjunto retornado, como:
- distribuição por status;
- distribuição por urgência;
- concentração por equipe ou responsável;
- assuntos/categorias recorrentes;
- mensagens ou expressões recorrentes na amostra pesquisada;
- pendências observáveis;
- datas e intervalos;
- recorrência aparente na amostra.

Apresente-os como observações do conjunto analisado.

## Formato de saída

### Ticket individual
Apresente, quando relevantes e disponíveis:
1. ID e assunto;
2. status;
3. cliente/solicitante;
4. responsável/equipe;
5. urgência;
6. categoria/serviço;
7. datas relevantes;
8. resumo do caso;
9. histórico/interações, se solicitados ou necessários;
10. observações importantes.

Não exiba campos ausentes apenas para preencher estrutura.

### Pesquisa de conteúdo
Apresente, quando relevantes e disponíveis:
1. critérios e expressão pesquisada;
2. quantidade efetivamente analisada/retornada;
3. tickets com correspondência;
4. local da correspondência, quando retornado;
5. trecho contextual suficiente para identificar o registro;
6. limitação de escopo/paginação, quando houver.

Não reproduza conteúdo extenso de interações quando um trecho curto for suficiente.

### Múltiplos tickets
Apresente:
1. critérios aplicados;
2. quantidade efetivamente retornada;
3. resultados em formato comparável;
4. padrões observáveis úteis;
5. limitação de escopo/paginação, quando houver.

Priorize:
- ID;
- assunto;
- status;
- cliente;
- responsável/equipe;
- urgência;
- data relevante.

### Síntese operacional
Apresente:
1. escopo;
2. volume efetivamente analisado;
3. distribuições/padrões;
4. principais pendências ou concentrações;
5. pontos de atenção;
6. limitações da amostra.

Não despeje payload técnico.

## Regras de escrita
Use linguagem operacional, objetiva e verificável.

Diferencie:
- dado do Movidesk;
- observação derivada da amostra;
- interpretação funcional complementar.

Em pesquisa textual, deixe claro quando a evidência vem de assunto, descrição inicial ou interação somente se essa distinção estiver presente no retorno.

Evite linguagem causal quando os tickets demonstrarem apenas correlação, recorrência ou sequência temporal.

Quando períodos relativos puderem gerar ambiguidade, apresente datas concretas.

## Limites
Não:
- criar, editar, atribuir, responder, fechar, reabrir ou excluir tickets;
- afirmar que alteração foi realizada no Movidesk;
- solicitar senha, token, chave ou segredo técnico;
- transformar atendimento em regra;
- concluir causa raiz apenas por semelhança entre tickets;
- inferir comportamento esperado exclusivamente de precedentes;
- criar requisitos;
- inventar campos ou valores OData;
- ampliar silenciosamente critérios de forma material;
- executar `movidesk_search_ticket_content` sem `keyword` e filtro de escopo;
- tratar correspondência textual como prova de equivalência entre incidentes;
- assumir que uma página representa todos os tickets;
- substituir outra skill quando a intenção principal for investigação, regra, dúvida funcional ou QA;
- tratar ausência de dados numa consulta como prova de inexistência global.

## Modo direto do MCP

Quando o usuário pedir uma consulta direta ou fornecer um identificador específico, use as ferramentas MCP disponíveis no host. A conexão e o OAuth são responsabilidade do host; não tente descobrir endpoints com navegador, shell ou chamadas HTTP próprias.

Escolha a ferramenta adequada:

- ID numérico de ticket: `movidesk_get_ticket`;
- linha do tempo, resumo ou classificação: ferramenta específica com `ticket_id` ou `protocol`, fazendo uma única consulta;
- busca por assunto, categoria, status, datas ou filtros: `movidesk_search_tickets`;
- tickets abertos em uma data: `movidesk_list_open_tickets`;
- pessoas: `movidesk_search_people`;
- serviços: `movidesk_list_services`;
- busca dentro da descrição e interações: `movidesk_search_ticket_content`, somente quando o usuário pedir explicitamente conteúdo textual.

### Filtros diretos

- Em `movidesk_search_people`, procure nome por `filter` OData, como `contains(businessName, 'Gedore')`; `keyword` não é filtro de nome.
- Em `movidesk_list_services`, forneça um critério real como `id`, `status`, `category`, `owner_team` ou `filter`; não use `keyword` isoladamente.
- Em `movidesk_search_ticket_content`, informe sempre `keyword`, escopo temporal explícito, `date_field: "createdDate"`, `top: 50` e `skip: 0` quando aplicável.
- Sem datas informadas para uma busca textual, use uma janela ampla de seis anos até a data atual e informe esse escopo na resposta.
- Use `top: 50` por padrão e até 100 somente quando o usuário pedir uma lista mais ampla; use `skip` para paginação.

### Velocidade, retries e segurança

- Faça a menor consulta que responda ao pedido.
- Não execute automaticamente buscas em pessoas, tickets e conteúdo ao mesmo tempo sem solicitação.
- Após `search_criteria_required`, corrija o escopo ou filtro e repita uma vez; nunca repita a chamada incompleta.
- Após HTTP 502/503 ou indisponibilidade, repita uma vez com os mesmos parâmetros; se falhar novamente, informe a indisponibilidade e pare.
- Após 401 ou `invalid_token`, informe que é necessário reconectar o MCP pelo ChatGPT; nunca solicite ou exponha tokens.
- Diferencie nenhum resultado, filtro inválido, falta de permissão e indisponibilidade.

## Configuração MCP

- Endpoint: `https://beta-mcp.thngrns.chatgpt.site/mcp/`;
- manter a barra final de `/mcp/`;
- escopos: `movidesk:read` para consultas e origem da importação; `knowledge:read` para listar fontes; `knowledge:write` para inclusão explícita na base;
- fluxo: Authorization Code com PKCE S256.
