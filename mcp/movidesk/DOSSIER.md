# Dossiê do projeto MCP Movidesk

### Diagnóstico de pessoa e chamado HML — 2027-01-02

Após a #265, uma criação autorizada de cliente retornou accepted_pending sem ID; a consulta exata posterior confirmou um cadastro. Não há corpo sanitizado da resposta original para determinar o formato recebido. O parser agora aceita IDs escalares, texto numérico/UUID e objeto com ID, com releitura e sem repetição. Diferenças de campos na releitura são informadas sem valores.

A releitura do vínculo apresentou forceChildrenToHaveSomeAgreement=true e outras flags nulas após envio false. A [API de Pessoas](https://atendimento.movidesk.com/kb/pt-br/article/189/movidesk-person-api) descreve efeito sobre SLA da hierarquia. O impacto neste cadastro não foi comprovado. Não foi feita alteração corretiva no vínculo.

O update de observações foi bloqueado na pré-consulta. A causa exata permanece desconhecida sem o evento upstream. A leitura agora solicita apenas as coleções necessárias e informa etapa/status sanitizados quando disponíveis. Criação de agentes e promoção para agente são bloqueadas. O teste de chamado interno retornou HTTP 400; a documentação não comprova que o perfil cliente seja a causa. O diagnóstico de erros explícitos de criador, tipo e ação foi ampliado sem expor corpo bruto.

A [matriz de validação](../../docs/plans/iris-person-ticket-hml-validation.md) delimita os testes HML e as condições de restauração. Não houve escrita real nesta implementação.



### Vínculo organizacional com acesso global explícito — 2027-01-02

O schema de criação de pessoa exigia pelo menos um serviço mesmo quando o vínculo precisava conceder acesso a todos e o catálogo não oferecia serviços ativos. A API documenta `allowAllServices=true` como acesso global. O contrato agora aceita essa opção explicitamente com `services=[]`, sem propagação de acordos ou organizações. O acesso global permanece uma concessão de permissão e deve ser destacado na confirmação. O caminho restrito continua exigindo serviços explícitos.

A reprodução anterior falhou na validação do cliente por `minItems`, sem chamada ao provedor. Os testes sintéticos verificam schema, envio único e releitura simulada. A aceitação real pelo tenant continua pendente de confirmação nativa em Homologação. Referência [API de Pessoas](https://atendimento.movidesk.com/kb/pt-br/article/189/movidesk-person-api). Nenhuma pessoa real foi alterada nesta implementação.



### Plano de segurança — checkpoint de identidade e CSRF, 2027-01-02

O [plano em fases](../../docs/plans/iris-security-hardening.md) foi registrado na PR #251, baseline `d498a9eaa28a35db1340fb95f5bac8e709a0b2e9`. A leitura de `app/chatgpt-auth.ts` confirma uso dos cabeçalhos encaminhados pelo Sites. A documentação pública consultada descreve o encaminhamento, mas não comprovou remoção de cabeçalhos externos ou impossibilidade de acesso direto ao Worker. As sondagens anônimas e com identidade sintética em HML retornaram HTTP 530. A fronteira permanece não verificada, sem alteração da autenticação.

A correção proposta nesta fase exige Origin idêntica à origem permitida para mutações administrativas, antes de acessar sessão ou banco. OAuth e login mantêm seus fluxos próprios. Testes sintéticos cobrem origem válida, ausente, externa e desenvolvimento local. Typecheck passou. Falta validar a origem efetiva atrás do Sites e os fluxos autenticados em HML antes de publicação. Nenhum deploy ou teste de segurança em produção foi realizado.

### Sondagem pública de rotas de configuração — 2026-12-23

Uma sondagem HTTP GET sem credencial, sem corpo e sem leitura de chamados comparou nomes candidatos com uma rota inexistente em https://api.movidesk.com/public/v1/. A resposta de autenticação não comprova contrato nem acesso aos dados.

| Caminho | Resposta observada |
|---|---|
| /services | 401, controle com rota documentada |
| /statuses, /urgencies, /categories | 401, exigência de autenticação observada. Existência e conteúdo ainda não confirmados |
| /justifications | 404 com tipo JSON |
| /teams, /tags, /assets, /customFields | 404 com tipo HTML |
| /__nonexistent_probe__ | 404 com tipo HTML, controle negativo |

Foram feitas dez requisições GET sem token. A pesquisa por URLs exatas não encontrou contrato público para os três caminhos que responderam 401. É possível que a autenticação ocorra antes da resolução final da operação. Não interpretar 401 como prova de catálogo acessível, nem 404 sem autenticação como prova definitiva de ausência. Não houve teste autenticado ou escrita.

**Próxima verificação:** confirmar a autorização de publicação em Homologação antes de preparar uma sondagem autenticada restrita no servidor, com lista fixa de operações GET, credencial mantida no servidor, limites de requisição e respostas sanitizadas. Conferir os retornos e seus relacionamentos antes de expor ferramentas. A credencial de serviço pode apontar para Movidesk de Produção mesmo quando o MCP está em Homologação. Não usar tentativas de escrita.

### Fluxo de edição aprovado pelo usuário — 2026-12-23

O usuário aprovou a sequência funcional da ferramenta única de edição de chamados.

1. O usuário pede a alteração.
2. A Íris consulta o chamado.
3. Consulta os cadastros necessários.
4. Confere se a alteração é válida.
5. Mostra o valor atual e o novo.
6. Solicita a confirmação do usuário.
7. Confere novamente a autorização e os dados.
8. Envia a alteração ao Movidesk.
9. Consulta o resultado e informa o que foi gravado.

A confirmação deve corresponder à proposta exata. Se houver mudança relevante nos dados entre a proposta e a gravação, apresentar a nova proposta para confirmação. Recusa, cancelamento, falha ou ausência de suporte à confirmação impedem a gravação. A aprovação do fluxo não autoriza alterações em chamados reais. Criação de chamados e criação ou edição de ações permanecem fora desta ferramenta.

### Evidência de leitura para a edição — resultado enviado pelo usuário em 2026-12-23

O usuário informou que a consulta de `movidesk_get_ticket`, usando o ID interno `7539` do único chamado de teste designado (`20261127000000454`), retornou `subject="teste"`, `category="6 - Dúvida/Sugestão"`, `urgency="5 - Baixa"`, `status="Aguardando"`, `justification="Teste"`, `type=2` e `serviceFirstLevelId=null`. Os seis primeiros valores foram reportados como presentes; o ID de serviço foi reportado como explicitamente nulo. Esse resultado confirma somente a resposta daquela consulta e não comprova a disponibilidade de catálogos completos nem autorização para alterar o chamado. A consulta foi executada pelo usuário no conector HML; não foi repetida pelo Codex e nenhuma escrita foi realizada.

### Fundação interna para confirmação de edição — 2026-12-23

Foi criada uma base interna para a etapa de confirmação MCP. O servidor moderno pode validar `requestState` assinado por HMAC com validade de dez minutos e vinculado ao bearer token e ao método MCP. A proposta é identificada pelo ID do ticket e pelo hash determinístico dos valores atuais e propostos; a elicitação apresenta esses valores e reconhece somente a decisão explícita `accept`. O estado contém apenas o ID do chamado e o hash, sem o token ou cópia integral do payload.

Esta fundação não registra ferramenta pública, não habilita o escopo `movidesk:write` em runtime e não envia requisições de escrita ao Movidesk. Ainda não há consumo de aprovação uma única vez. O handler futuro deve conferir capacidade de formulário antes da solicitação, interromper diante de recusa/cancelamento/estado inválido, revalidar autorização, reler o ticket e comparar a proposta antes de escrever. As dúvidas de elegibilidade e auditoria que estavam abertas na data deste registro foram decididas em 2026-12-24, conforme a seção seguinte; autoria permanece uma observação prática posterior e não bloqueia o desenvolvimento.

**Verificação:** `npm run typecheck` passou após a implementação. Testes automatizados não foram adicionados nem executados nesta etapa. Não houve chamada a cliente MCP, consulta a ticket, escrita, publicação ou alteração de permissões.

### Decisões sobre acesso, auditoria e valores manuais — 2026-12-24

Em decisões funcionais da edição, o usuário decidiu:

- `movidesk:write` poderá atuar em qualquer chamado que o analista consiga consultar; não haverá regra adicional de propriedade/ID do ticket neste MVP. O grant da conta e as regras de leitura continuam obrigatórios.
- Não criar registros próprios de auditoria de edição no D1 nem no Supabase. A listagem/histórico nativo do Movidesk será a referência para consultar as alterações.
- Permitir que o analista informe manualmente um valor se não houver catálogo completo disponível. A entrada manual continua sujeita a formato, elegibilidade do campo e dependências conhecidas; não autoriza escrita exploratória.

A questão técnica de autoria não será investigada antes da ferramenta ficar pronta. Por decisão do usuário em 2026-12-24, a Íris observará na prática o histórico nativo do Movidesk depois que o fluxo estiver implementado; isso não bloqueia o desenvolvimento. A documentação oficial consultada descreve `changedBy` no histórico de status e no histórico de responsável, mas não esclarece quem aparece como autor de alterações gerais de campos feitas por API nem documenta um parâmetro para escolher arbitrariamente uma pessoa. Não se deve simular a autoria da edição.

Fontes: [API de Tickets do Movidesk](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api), campos `createdBy`, `lastUpdate`, `ownerHistories.changedBy` e `statusHistories.changedBy`; decisões deste dossier em “Decisões sobre acesso, auditoria e valores manuais”. Nenhuma chamada autenticada nem escrita foi feita para responder à questão de autoria.

### Registro da PR #193 — fundação e planejamento em fases (2026-12-24)

A PR #189 foi integrada à `main` em `e84592bb605cfe2e24193a7d7661cdfabcfcf3cf`; a CI pós-merge #51492341600 passou em 9/9. O Revisor publicou Produção v142 a partir da fonte Sites `b71f3fa6c7d9d97f7f6a80400852e61e59c095f6`; deployment `appgdep_6b2c858c2ea48191a691f107557bd1e0` concluído, audiência pública e revisão de ambiente 19 preservadas. A revisão operacional está em [`revisor/DOSSIER.md`](../../revisor/DOSSIER.md). As ferramentas permanentes de status, urgências e categorias e o fundamento protegido de confirmação agora estão na `main`; o probe temporário continua restrito à HML. Nenhum ticket foi consultado ou alterado nessa publicação.

A PR #193 mantém o plano em ondas e a matriz documental. Ao reconciliar esta branch com a integração da #189, os handlers de catálogo, o planejamento escalar e a fundação de aprovação foram alinhados à versão integrada da `main`; não há ferramenta pública de atualização, consumo único da aprovação nem chamada PATCH ao Movidesk. A Onda 1 continua em andamento até validar paginação de urgências/categorias e dependências em HML e fechar os campos condicionais. A PR #193 permanece em rascunho, sem merge ou publicação próprios.

O usuário pediu que o fluxo fosse organizado em ondas e fases, sem PRD como etapa obrigatória. Por isso, os arquivos de PRD e índice criados nesta branch foram removidos. O commit `5cf5b50e45bdde3febe86b20c47f428c7ff6aa2f` registrou a remoção e o plano; esta atualização corrige referências antigas e alinha o AGENTS à decisão sobre auditoria. `git diff --check` passou; nenhum teste novo ou teste de escrita foi executado nesta atualização documental. A PR permanece em rascunho, sem merge e sem publicação. A validação da fundação técnica anterior consistiu em `npm run typecheck`, conforme o registro acima; não foi executada novamente nesta atualização documental.

### Revisão documental da matriz de edição — 2026-12-24

**Matriz de campos — revisão documental em 2026-12-24.** A documentação descreve `PATCH /tickets` como atualização parcial: o corpo deve conter apenas o que se quer mudar. Isso prova que a API documenta um caminho de edição, mas não prova que cada campo será aceito na conta do usuário. Nenhum campo abaixo foi testado por escrita.

| Campo(s) | Classe para o MVP | Regra e dependência confirmadas |
|---|---|---|
| `subject` | **Candidato direto** | Texto de até 350 caracteres; mostrar o título atual e o novo. |
| `type` | **Candidato com impacto** | Inteiro `1` (interno) ou `2` (público). A confirmação deve destacar a mudança de visibilidade; categoria e status precisam continuar compatíveis com o tipo. |
| `category` | **Candidato dependente** | Nome existente; deve combinar com tipo e serviço, se houver. Entrada manual é permitida, mas não dispensa essas regras. |
| `urgency` | **Candidato dependente** | Nome existente; deve combinar com a categoria atual ou proposta. Entrada manual não transforma valor arbitrário em urgência válida. |
| `status` + `justification` | **Candidatos em par** | Ao alterar um, enviar ambos; status precisa existir e combinar com tipo, e justificativa precisa existir e combinar com o status. A justificativa é obrigatória quando a configuração exigir. |
| `owner` + `ownerTeam` | **Candidatos em par** | Enviar responsável e equipe juntos; a equipe escolhida precisa estar associada ao responsável. |
| `serviceFirstLevelId` | **Candidato dependente** | Código numérico do serviço; nomes dos níveis são somente leitura. Confirmar atividade e compatibilidade com tipo/categoria antes da confirmação. |
| `tags` | **Candidato com efeito em cadastro** | Lista completa: qualquer lista enviada substitui a existente. Uma tag inexistente será criada no cadastro do Movidesk. A proposta deve avisar esse efeito e mostrar a substituição completa antes da elicitação. |
| `clients` | **Candidato com substituição integral** | Lista completa de clientes; os clientes omitidos podem ser excluídos do ticket. Mostrar todos os IDs/nome atuais e a lista final, com inclusões e remoções. |
| `sequence` | **Candidato numérico** | Inteiro armazenado no campo Sequência. O contrato não documenta dependência adicional; aceitar entrada numérica validada e mostrar o valor anterior e o novo. |
| `resolvedIn`, `closedIn` | **Candidatos condicionais** | Datas UTC descritas pela API. A relação com status e históricos não está esclarecida; não inferir efeitos. Antes de habilitar, obter comportamento documentado para a mudança isolada e para mudanças em conjunto com status. |
| `slaSolutionDate` | **Candidato condicionado ao impacto** | Data UTC; informá-la altera manualmente o SLA e a API associa essa alteração ao usuário que criou a ação. A confirmação deve explicitar o efeito no SLA. |
| `customFieldValues` | **Bloqueado até leitura integral segura** | A API diz que valores existentes omitidos no PATCH são excluídos, mas a leitura retorna apenas campos cujas regras de exibição estão ativas naquele momento. Sem definições e visão completa dos valores a preservar, a entrada manual não evita apagar dados ocultos. Não habilitar até garantir preservação integral e validação por tipo/regra/linha. |
| `parentTickets`, `childrenTickets` | **Condicionais; sem critério de aceite ainda** | São listas no objeto, mas os efeitos de atualização e a reciprocidade nos outros tickets não estão descritos com clareza nesta pesquisa. Confirmar o contrato e como apresentar alterações nos dois lados antes de habilitar. |
| `assets` | **Não editável segundo o esquema documentado** | As propriedades documentadas do ativo são somente leitura. |
| `cc` | **Somente leitura** | A documentação portuguesa marca o campo como somente leitura. |
| `id`, `protocol`, `baseStatus`, `origin`, `createdDate`, `originEmailAccount`, `createdBy`, `serviceFull`, `serviceFirstLevel`, `serviceSecondLevel`, `serviceThirdLevel`, `contactForm`, `reopenedIn`, `lastActionDate`, `actionCount`, `lastUpdate`, tempos de vida/parada, indicadores de chat, dados calculados de SLA, `ownerHistories`, `statusHistories`, `slaSolutionChangedBy`, `slaSolutionDateIsPaused`, `slaResponseDate`, `slaRealResponseDate`, `jiraIssueKey`, `redmineIssueId`, `satisfactionSurveyResponses` | **Somente leitura, derivados ou indisponíveis** | Não enviar no PATCH. `satisfactionSurveyResponses` é descrito como depreciado e não retornado. |
| `actions`, seus `timeAppointments`, `expenses`, `attachments` e tags da ação | **Fora desta ferramenta** | Criação e edição de ações/interações, seus apontamentos, despesas e anexos pertencem a outra ferramenta, conforme decisão do usuário. |

**Regra comum para listas:** antes de propor qualquer substituição, ler o conjunto completo atual, formar o conjunto final e mostrar inclusões e remoções. Se a leitura não provar completude, não habilitar aquela lista. O Movidesk pode levar alguns minutos para refletir alterações; após a escrita, reler para informar o resultado e não repetir automaticamente uma gravação de resultado incerto.

**Entrada manual:** permite ao analista informar o valor quando a ferramenta não possui catálogo completo. Não significa aceitar valor que viole formato, existência ou vínculos exigidos pela API. Quando não houver evidência suficiente para validar previamente, apresentar a limitação antes da confirmação e tratar eventual rejeição da fonte como erro; não fazer sondagem de escrita.

### Resultado informado pelo usuário — urgências e categorias em HML (2026-12-24)

O relatório da Íris MCP HML informa duas chamadas somente leitura, sem erro, com `top=50`, `skip=0` e `order_by_id=true`. `movidesk_list_urgencies` retornou 5 registros e `movidesk_list_categories` retornou 14; em ambos `sourceCount` coincidiu com a quantidade recebida, `nextSkip=null`, `mayHaveMore=false` e `coverage=page_only`. Não houve segunda página indicada. Isso encerra a paginação da coleção recebida, sem provar que a origem disponibilizou todos os cadastros. A ordenação por ID é feita pela Íris sobre a coleção recebida. A evidência é o relatório do usuário, sem acesso independente aos retornos brutos.

Urgências observadas: 193757 (1 - Prioridade), 184904 (2 - Urgente), 184901 (3 - Alta), 184902 (4 - Média), 184903 (5 - Baixa). Categorias observadas: 287142 (1 - Implantação Sistema+Máquina), 287143 (1.1 - Implantação Sistema), 287144 (1.2 - Implantação Máquina), 287151 (2 - Erro Máquina), 287152 (2.1 - Máquina Inoperante), 287145 (3 - Erro Sistema), 287146 (3.1 - Sistema Inoperante), 287148 (3.2 - Cadastros), 287149 (3.3 - API), 287150 (3.4 - Relatórios/Fichas), 287153 (4 - Treinamento), 287159 (5 - Envio de Insumos), 287835 (6 - Dúvida/Sugestão), 306798 (7 - Melhoria).

Todos os registros foram relatados com `attributes={}`. Não foi possível confirmar relações com serviço, tipo, urgência ou categoria-pai. A numeração dos nomes sugere hierarquia, sem comprová-la. Nenhum chamado, ação ou pessoa foi consultado e não houve escrita, conforme o relatório. Não repetir a sondagem apenas para obter os mesmos dados.

### Consultas para edição — implementação local de 2026-12-23

A pedido do usuário, foram adicionadas as consultas de equipes vinculadas a uma pessoa (`movidesk_get_agent_teams`), ativos vinculados à pessoa (`movidesk_get_person_assets`) e valores de campos adicionais do chamado (`movidesk_get_ticket_custom_fields`). Todas exigem `movidesk:read`, usam as rotas existentes de pessoas e chamados e declaram os limites de cobertura. Dados não informados são distintos de listas vazias. Não são catálogos globais de equipes, ativos ou opções de campos.

A pesquisa no índice oficial de APIs e nos documentos de [Pessoas](https://atendimento.movidesk.com/kb/pt-br/article/189/movidesk-person-api), [Tickets](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api), [Serviços](https://atendimento.movidesk.com/kb/pt-br/article/7440/api-servicos) e [campos adicionais](https://atendimento.movidesk.com/kb/pt-br/article/354161/manipulacao-campos-adicionais) não confirmou endpoints públicos de leitura dos catálogos completos de urgências, status personalizados, justificativas, tags, ativos ou definições e opções de campos adicionais. A API de opções de campos adicionais documenta operações de alteração do cadastro, que não foram usadas. A urgência padrão continua disponível por serviço em `movidesk_list_metadata`. Não foram criadas ferramentas que afirmem fornecer catálogos indisponíveis.

A regra geral de consistência de ferramentas novas foi acrescentada ao AGENTS raiz. Os rótulos administrativos e as instruções MCP foram atualizados. O usuário autorizou ajustar as expectativas dos testes de catálogo para os novos nomes, ordem e escopos, preservando as verificações existentes. Testes locais usam fontes sintéticas. A disponibilidade dos campos relacionados na conta real e o consumo em clientes autenticados seguem sem validação. Nenhum chamado real foi consultado ou alterado nesta etapa.



**Verificação desta implementação:** suíte TypeScript completa aprovada, incluindo descoberta e contratos OAuth MCP. Os testes de catálogo conferem os 31 nomes, ordem, escopos, anotações e esquemas. A impressão digital dos 28 contratos anteriores permaneceu igual. Typecheck, build, 25 testes de renderização, validador semântico e lint dos arquivos novos passaram. O lint amplo dos arquivos tocados ainda aponta seis erros preexistentes em linhas não alteradas de mcp-tools.ts e user-admin-panel.tsx. Não houve publicação ou teste contra dados reais.

### Inventário da edição de chamados — pesquisa de 2026-12-23

**Escopo e evidência.** Pesquisa da documentação pública do Movidesk, leitura do código do MCP e consultas somente leitura ao conector Íris de Homologação. Nenhum chamado foi consultado ou alterado nesta pesquisa. Não houve teste de escrita. A documentação descreve campos e formatos, sem garantir que cada alteração seja aceita na conta. As consultas de Homologação não provam que a fonte Movidesk seja uma base separada da Produção.

**Decisões vigentes.** O MVP terá uma única ferramenta de escrita para editar dados de chamados existentes, incluindo título, categoria e os demais campos suportados que sejam validados. Criação de chamados e criação/edição de ações ou interações ficam fora dela. Consultas internas podem ser reutilizadas sem expor uma ferramenta pública por campo. A proposta deve mostrar valores atuais e novos, receber confirmação explícita pelo mecanismo MCP escolhido e revalidar identidade, permissão e estado antes de escrever. Recusa, cancelamento, falha ou cliente sem suporte impedem a escrita. A permissão movidesk:write é separada e desativada por padrão. O nome movidesk_update_ticket é uma sugestão de projeto.

**Matriz da API de Tickets.** A possibilidade abaixo é documental e não representa teste de edição.

| Campo | Situação e cuidado |
|---|---|
| subject | Título, até 350 caracteres. |
| category, urgency | Categoria e urgência cadastradas; conferir compatibilidade com tipo, serviço e categoria. |
| status, justification | Status e motivo relacionado. A documentação portuguesa orienta informar ambos na alteração de status; a justificativa é obrigatória quando a configuração exigir. |
| type | 1 interno, 2 público. Destacar mudança de visibilidade. |
| owner, ownerTeam | Responsável por ID e equipe associada. Validar ambos em conjunto. Trocar vínculo não altera cadastro da pessoa. |
| serviceFirstLevelId | ID do serviço selecionado, inclusive na hierarquia. Nomes e níveis retornados são derivados. Verificar atividade e elegibilidade. |
| tags | Lista de etiquetas; nomes novos podem criar registros no cadastro. Não criar etiquetas implicitamente. |
| clients | Lista de solicitantes. Atualizar arrays pode substituir a lista inteira; mostrar inclusões e remoções. |
| customFieldValues | Valores dos campos adicionais, com IDs do campo e da regra, linha e valor ou itens conforme tipo. Não confundir com edição de opções do cadastro. |
| assets, parentTickets, childrenTickets | Vínculos documentados no objeto do chamado; confirmar comportamento de atualização e efeitos antes de habilitar. |
| sequence | Campo descrito sem indicação explícita de somente leitura; edição não comprovada. |
| slaSolutionDate | Prazo de solução com efeito manual no SLA; destacar o impacto. |
| resolvedIn, closedIn | Datas documentadas em UTC; efeito de edição e relação com status/histórico não comprovados. |
| cc | Documentação portuguesa marca somente leitura; referência inglesa não explicita a restrição. Manter indisponível até esclarecer. |
| id, protocol, baseStatus, origin, createdDate, createdBy, serviceFull e nomes dos níveis, históricos e indicadores | Somente leitura ou derivados. Datas de criação e criador são imutáveis após criação. Não enviar no pedido de edição. |
| actions | Fora do MVP desta ferramenta. Ações, apontamentos, despesas e anexos de ações pertencem ao fluxo separado. |

A API documenta PATCH /tickets com os campos a alterar. Listas como clients são substituídas pelos valores enviados; actions, timeAppointments, expenses e attachments de ações são exceções documentadas ao apagamento de itens. Não enviar listas parciais como se fossem alterações individuais. Após gravação, considerar atraso de replicação e conferir o resultado sem repetir a escrita automaticamente.

**Campos adicionais.** A API de Tickets documenta valores simples e itens selecionados, inclusive buscas de pessoa, cliente ou agente. A API ticketCustomFieldValue com InsertValues, UpdateValues e DeleteValues altera opções de listas no cadastro do campo, com suporte documentado para listas de valores. Não é uma consulta de definições nem uma alteração de valor de um chamado. Não usar essas operações na ferramenta de edição de chamado. A pesquisa não comprovou uma API pública de leitura completa de definições, regras e opções; confirmar com o fornecedor ou obter configuração autorizada antes de oferecer opções não verificadas.

**Sequência proposta pelo usuário — 2026-12-23.** Primeiro ampliar a cobertura de leitura sob movidesk:read para descobrir opções cadastradas e reutilizá-las na validação; depois iniciar movidesk:write. A intenção é cobrir cada grupo de campos necessários, mantendo consultas existentes e avaliando se uma consulta por domínio resolve vários campos. A quantidade e os nomes de ferramentas novas ainda dependem da cobertura comprovada da API. Não criar consultas fictícias para catálogos que a API não expõe. A busca de pessoas permanece seletiva, sem listagem ampla. Opções observadas em tickets não constituem catálogo completo. O escopo de escrita e a confirmação já descritos continuam preservados. A implementação de novas ferramentas de leitura e de escrita ainda não ocorreu.

**Consultas e cobertura atual.**

| Necessidade | API e MCP disponíveis | Lacuna |
|---|---|---|
| Serviços e categorias por serviço | GET /services; movidesk_list_services e movidesk_list_metadata. Retornam serviço, atividade, categorias configuradas, indicação de todas as categorias e padrões quando informados. | Lista vazia com allowAllCategories=true não é ausência de categorias. Conferir também tipo e elegibilidade do serviço. |
| Urgências | /services expõe defaultUrgency; list_metadata retorna o padrão. | Catálogo completo e relação categoria/urgência não comprovados na consulta atual. |
| Status e justificativas | list_metadata retorna seis valores fixos de baseStatus. | Status personalizados, justificativas permitidas e obrigatoriedade não são fornecidos por essa ferramenta. Não foi localizada consulta pública completa na pesquisa. |
| Responsáveis, equipes e clientes | GET /persons via movidesk_search_people com critério seletivo. A documentação de pessoas descreve teams e perfil. | Validar quais campos a API efetivamente retorna e a associação de equipe ao agente. Não há ferramenta dedicada de catálogo de equipes. Busca ampla de pessoas é bloqueada. |
| Campos adicionais | GET /tickets pode retornar customFieldValues preenchidos; documentação descreve estrutura. | Campos vazios podem não aparecer. Definições, regras de exibição e catálogo completo de opções não estão disponíveis na ferramenta atual. |
| Tags e ativos | /tickets descreve tags e ativos vinculados; /persons descreve ativos ligados à pessoa. | Não foi comprovado catálogo público completo de tags ou ativos pela pesquisa. Não há consulta dedicada no MCP. |
| Validação da edição | Nenhuma ferramenta de escrita de chamados implementada nesta etapa. | Projetar validação, confirmação, tratamento de erro, auditoria e verificação posterior. Não usar escrita exploratória como validação. |

**Evidência de Homologação.** Em 2026-12-23, movidesk_list_metadata com top=5 e skip=0 retornou cinco serviços, todos inativos, com allowAllCategories=true, sem categoria ou urgência padrão, e truncated=true. Os seis grupos base foram retornados. Uma consulta movidesk_list_services com filtro isActive eq true e top=5 retornou zero registros. Isso não comprova ausência de serviços ativos na conta inteira nem a cobertura de todos os serviços; não foi feito inventário integral. A consulta anterior de 25 serviços também era uma página parcial. O limite publicado é de 10 requisições por minuto; evitar paginação automática em massa. Nenhuma pessoa, ativo ou chamado foi consultado nesta etapa.

**Fontes.** [Tickets](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api), [Tickets em inglês](https://support.movidesk.com/kb/pt-br/article/161485/tickets-api), [Serviços](https://atendimento.movidesk.com/kb/pt-br/article/7440/api-servicos), [Pessoas](https://atendimento.movidesk.com/kb/pt-br/article/189/movidesk-person-api), [manutenção de opções de campos adicionais](https://atendimento.movidesk.com/kb/pt-br/article/354161/manipulacao-campos-adicionais), [configuração de campos adicionais](https://atendimento.movidesk.com/kb/pt-br/article/63674/campos-adicionais-para-tickets). Implementação de consulta em worker/mcp-tools.ts e worker/mcp.ts.

**Fundação de `movidesk:write` — 2026-12-23:** a PR #186 foi integrada no SHA `7bb1fadf9437603435b4cafceb3106f2e9d7138b` e publicada em Produção v140, conforme [evidência do Revisor](../../revisor/DOSSIER.md). O OAuth reconhece o escopo separado de escrita e o painel master permite concedê-lo ou revogá-lo por conta. O padrão é desativado para analistas e masters, sem herdar concessão de tokens antigos. A ferramenta de edição ainda não existe e nenhuma alteração no Movidesk foi executada.

**Correção do verificador OAuth — 2026-12-23, local:** o contrato de descoberta e a resposta simulada do smoke agora incluem `movidesk:write`. A comparação continua exigindo a lista exata. Os 8 testes de contrato e smoke sintético passaram. A correção é do verificador no repositório e não altera o Site. O usuário orientou que as próximas entregas funcionais sejam tratadas em Homologação.

**Validação da fundação OAuth:** 81 testes focados passaram, incluindo descoberta no Worker, autorização, concessão e revogação. Typecheck, build e 25 testes de renderização passaram. O ESLint dos arquivos alterados apontou um erro preexistente em `user-admin-panel.tsx`, na chamada `loadTokenLifetime` dentro de um efeito React. A linha está fora da alteração. Nenhum chamado foi consultado ou alterado.

**Registro anterior ao merge — 2026-12-23:** a PR #186 estava aberta. O checkout de Homologação retornou fonte Sites `7f091d62af681835ede3c0ce2be468f2ad56c0`. O dry-run previa remover três arquivos Cencihub que correspondiam à PR #184. A sincronização não foi executada para preservar o trabalho concorrente. A publicação posterior em Produção está registrada acima e no dossier do Revisor.

**Estado atual — 2026-12-16:** PR #177 aberta, sem merge ou publicação. As sete migrations do Supabase compartilhado foram aplicadas e registradas com autorização expressa, com ledger 30/30 e sondagens SQL somente leitura. O conector HML respondeu a buscas e consultas sintéticas; listagens com parâmetros específicos apresentaram divergências ainda não esclarecidas. UAT em Codex Windows e ChatGPT Web permanece pendente. Evidências e sequência no [plano de restauração](../../docs/plans/iris-mcp-restoration-plan.md) e no [dossier Supabase](../../infra/supabase/DOSSIER.md).

**Fase 1/Onda operacional — correção local de 2026-12-16:** o adaptador de fontes exigia uma linha extra apesar de a RPC retornar até o limite com `has_more`. Corrigido com regressão. O mapeador de propostas agora omite propriedades opcionais indefinidas; a causa do erro observado no conector ainda requer validação no cliente. Suíte 379 aprovados e 1 opcional ignorado, typecheck, catálogo, build e 25 renderizações aprovados. Sem publicação desta correção. Detalhes no [plano](../../docs/plans/iris-mcp-restoration-plan.md).

**Homologação v15 — 2026-12-16:** deployment `appgdep_6b226a3b56588191afb5ec8bd1e03802`, fonte Sites `b5795752a315c7be25fc37c207aebce026f33fd4`, monorepo `b4cefbd12134b71d58f29bff32ceac997fed69ae`. O health profundo respeita o schema, processo inexistente retorna sucesso com found=false e o cursor de propostas preserva microssegundos. O conector percorreu 4 fontes e 8 propostas sem duplicação; health saudável em homologation. Detalhes no [plano](../../docs/plans/iris-mcp-restoration-plan.md). UAT nos dois clientes prioritários permanece pendente.

**PR #174 integrada e Homologação v12 publicada (2026-12-16):** a revisão encontrou dois erros de semântica no envelope estruturado de anexo; `attachment_too_large` agora usa `RESOURCE_EXHAUSTED`, e o 404 que pode significar arquivo ausente ou credencial upstream inválida não é mais classificado como ticket inexistente. O Revisor aprovou e integrou a PR #174 em `main` no SHA `e3ac2433622f7716d7d72ced0fbab5124200c0fd`; CI #49683751767 passou integralmente. Testes locais: runtime MCP 35/35, caracterização 61/61 e typecheck aprovado. Homologação recebeu versão 12, fonte Sites `2f49d0ea7ba4104474a2e8e5d1288b01f3df850b`, deployment `appgdep_6b21dcea7d508191bdc9354e01e5a261` (`succeeded`), URL `https://beta-mcp-homolog.thngrns.chatgpt.site`, audiência pública e revisão de ambiente 10 preservadas. O conector MCP autenticado confirmou scopes, D1, Movidesk e Supabase online por `iris_health_check`, sem consultar tickets; requisições HTTP anônimas do executor retornaram 403 em GET e 406 em POST, por isso o smoke HTTP direto não foi validado. Não houve validação manual no Codex Windows/ChatGPT Web. Produção não foi alterada; a consulta read-only confirmou v135 pública. `npm ci` relatou nove vulnerabilidades moderadas/deprecated e não houve atualização de dependências.

**Plano de evolução funcional — Fase 1/Onda 1.3 na PR #174 (2026-12-15):** Ondas 1.1 e 1.2 passaram CI run #398 (8/8); CI #49596899194 passou integralmente na Onda 1.3, incluindo testes de navegador, SQL/pgTAP e integração MCP/Supabase. Onda 1.3 adiciona duas tools de consulta de propostas, paginação keyset e revisão humana para contas ativas `support`/`master`, sem restrição por autoria. Suíte TypeScript passou 320/321 (um teste opcional pulado); typecheck, build, 23 testes de renderização, 27 testes `.mjs` e validador semântico passaram. Revisão independente e smokes Codex Windows/ChatGPT Web seguem pendentes. Nenhuma migration foi aplicada remotamente, sem merge ou publicação. Onda 1.2 acrescentou `work_process_get` e `work_process_list`; `get` retorna título/resumo genéricos, itens vigentes visíveis no escopo exato e relações ativas de entrada/saída; `list` retorna metadados genéricos. Processo aposentado e seus metadados seguem consultáveis, mas revisões anteriores e itens aposentados não são retornados. Migration/lint e 115 testes pgTAP no conjunto passaram em Supabase efêmero na Onda 1.2. Decisões vigentes: lexical antes de embeddings; qualquer analista autorizado consulta/aprova propostas independentemente do autor; recuperar qualquer arquivo Movidesk dentro dos limites e controles; sem integração ClickUp duplicada; foco em Codex Windows e ChatGPT Web. SLA depende das regras oficiais e Tasks não é requisito básico. O plano detalhado de seis fases está em [`docs/plans/iris-mcp-implementation-roadmap.md`](../../docs/plans/iris-mcp-implementation-roadmap.md); o plano separado de 15 ondas do protocolo MCP permanece em [`docs/plans/iris-mcp-capability-evolution.md`](../../docs/plans/iris-mcp-capability-evolution.md).

**Atualização de execução — Fase 1/Onda 1.3 na PR #174 (2026-12-15):** implementadas `work_process_get_proposal` e `work_process_list_proposals` com `knowledge:read`, saída estruturada para os três estados, alterações, conteúdo da revisão-base, autoria e decisão/motivo, mais paginação keyset estável. A revisão humana agora está disponível a contas ativas nos papéis `support` e `master`, sem restrição por autoria; o painel permite registrar observação opcional da decisão. O link público de navegação só aparece para contas autorizadas, a página e a API validam o papel ativo, e o painel de controle/gestão de contas continua restrito a master. A submissão MCP continua com `knowledge:write`; a aprovação não ganhou ferramenta MCP. Suíte TypeScript passou 320/321 (um teste opcional pulado); typecheck, build, 23 renderizações, 27 testes `.mjs` e validador semântico passaram. CI #49596899194 passou integralmente, inclusive SQL/pgTAP, integração MCP/Supabase e navegador. Sem migration remota, merge, homologação ou publicação.

**Onda 1.4 — análise de viabilidade (2026-12-15):** adiada. Itens de processo armazenam regra/condição/exceção como texto livre e a busca é lexical; coincidência de termos serve para recuperar candidatos, mas não prova duplicidade semântica nem contradição. Sem predicados/negação/precedência estruturados, emitir “conflito” seria enganoso. Um detector futuro pode avaliar correspondência textual exata normalizada e mesmo escopo como indício de duplicidade, exibindo evidência e sem bloquear a decisão humana; esse critério ainda não foi implementado.

**Fase 2/Onda 2.1 — concluída em CI na PR #174 (2026-12-15):** além de `knowledge_get_record`, `knowledge_search` agora filtra por fonte/tipo/período e pagina com cursor vinculado à consulta, filtros e limite (até 100 resultados); fornece IDs de registro/trecho, origem e datas de atualização/importação. `knowledge_list_sources` pagina por ID e mostra contagens indexadas, estado do índice e datas conhecidas, sem alegar sincronização em tempo real (`syncStatus=not_checked`). Busca e catálogo preservam o acesso somente a registros não excluídos, fontes ativas e classificação `internal`/`shareable`; suas RPCs usam `search_path=pg_catalog` e EXECUTE apenas para `service_role`. A paginação não é snapshot: reinicie a busca após mudanças no índice. TypeScript 327/327 (um teste opcional pulado, local), typecheck, build/render 23/23, testes `.mjs` 27/27 e catálogo semântico passaram localmente. CI #49603219759 e #49608198332 passaram; a segunda execução validou migrations/lint/pgTAP, integração MCP/Supabase, navegador, build/typecheck e CodeQL. Nenhuma migration foi aplicada remotamente, sem homologação ou publicação. A Fase 2/Onda 2.2 iniciou: revisar e evoluir o resultado da importação e seu controle de atualização.

**Fase 2/Onda 2.2 — importação controlada, concluída em CI na PR #174:** a análise encontrou que `upsert_movidesk_knowledge_record` sempre substituía chunks e a tool só retornava `imported=true`. A RPC agora registra `outcome=created|updated|unchanged`, valida chunks antes de mutações, compara conteúdo/metadados armazenados e preserva IDs quando registro e índice conferem; import explícito repara índice/metadados parciais. Revisão com `source_updated_at` anterior é rejeitada com diagnóstico `supabase_revision_conflict`. A tool mantém campos anteriores e acrescenta `outcome`; `chunks` significa a contagem final presente. Auditoria mantém `operation=upsert` e adiciona resultado sem reinterpretar linhas históricas. Testes focados 83/83, TypeScript 330/331 (um opcional pulado), typecheck, build/render 23/23, `.mjs` 27/27 e catálogo semântico passaram localmente. CI #49613075382 passou 9/9, inclusive migration, lint SQL, 20 pgTAP, integração MCP/Supabase, browser, build/typecheck e CodeQL. Nenhuma migration remota, homologação ou publicação.

**Fase 2/Onda 2.3 — diagnóstico de saúde (2026-12-15, CI aprovado na PR #174):** `iris_health_check` foi adicionada ao catálogo legado e moderno com `movidesk:read`, anotação read-only e indicação de acesso externo. Informa ambiente/versão, protocolos e capacidades declarados, identidade autenticada sem dados pessoais, permissões efetivas, estado/latência/diagnóstico sanitizado das dependências e limites dos probes nos módulos. A chamada Movidesk usa filtro de ID negativo e seleciona somente `id`; o Supabase faz consulta PostgREST com `limit=0`; corpos são cancelados e segredos/URLs não retornam. D1 mantém coluna compatível `trace_id` nos eventos e a ferramenta devolve o mesmo UUID para correlação. Saída estruturada descreve cada campo e limitações dos probes. Testes focados 12/12; suíte Node 334 aprovados, 1 opcional pulado, 0 falhas; typecheck, build e ESLint nos arquivos alterados passaram. `worker/mcp.ts` foi excluído do lint focado porque mantém quatro `any` preexistentes no instrumentador, linhas 85/90; a suíte e o typecheck cobriram o arquivo. CI #49617545473 passou 8/8 jobs, inclusive integration MCP/Supabase, migration/lint/pgTAP isolados, build/typecheck e browser. Nenhuma migration remota, publicação ou homologação.

**Fase 3/Onda 3.1 — listar anexos por interação (PR #174, commit `bb0a226`, 2026-12-15):** nova ferramenta `movidesk_list_ticket_attachments` exige `movidesk:read`, aceita ID/protocolo, escolhe explicitamente tickets atuais ou arquivo, retorna hash `path`, nome e datas vinculados à interação, e pagina com cursor vinculado ao snapshot consultado. Distingue lista vazia de resposta inválida e metadados incompletos; nomes têm caracteres de controle removidos e são tratados como conteúdo não confiável. A documentação da [API oficial de tickets](https://support.movidesk.com/kb/pt-br/article/161485/tickets-api) descreve hash, nome e data, mas não tamanho/MIME: ambos retornam `null`. Testes focados dos contratos e transportes moderno/cliente local: 104/104; suíte Node completa: 338 aprovados, 1 teste opcional pulado, 0 falhas; typecheck e build passaram. `git diff --check` passou. CI #49622204077 passou 8/8, Analyze e CodeQL passaram. Revisão independente e teste autenticado em Codex Windows/ChatGPT Web ainda pendentes.

**Fase 3/Onda 3.2 — recuperar conteúdo dos anexos (PR #174, commit `fa2f366`, 2026-12-15):** a [API oficial de anexos do Movidesk](https://atendimento.movidesk.com/kb/pt-br/article/518585/api-de-anexos) documenta `GET /public/v1/storage/download?token=...&id=...`, limite de 10 requisições/min e 404 ambíguo entre arquivo/hash inválido ou ausente e credencial upstream inválida. `movidesk_get_attachment` exige `movidesk:read`, recebe ticket ID ou protocolo mais hash `path`, confirma o vínculo em uma interação e só então busca o arquivo diretamente do Worker. Não há rota pública de proxy por hash. O stream é interrompido acima de 10 MiB; timeout e cancelamento são encaminhados; não há retry automático. A resposta é um resource MCP embutido com bytes originais e MIME upstream validado sintaticamente, sem inspeção de assinatura. Nome, interação e ticket são fornecidos como metadados; conteúdo é explicitamente não confiável. Testes locais: suíte Node 341 aprovados, 1 opcional pulado, 0 falhas; typecheck, build e ESLint focado passaram. CI #49629922538 e #49630581512 passaram 8/8, Analyze e CodeQL também passaram. Revisão independente do SHA `25ab39e` não encontrou bloqueios. Homologação v9 publicada em `appgdep_6b21a094eb68819180543b4e648308a0` (fonte Sites `dedd9da7d5cc54e33bed971930bfb655585c356b`), audiência pública preservada; smokes públicos confirmaram raiz/OAuth/protected-resource, discovery moderno, catálogo de 25 ferramentas e desafio OAuth sem token. Smokes autenticados dentro do Codex Windows e ChatGPT Web ainda pendentes; automação de interface CUA falhou ao inicializar nesta sessão. Nenhum arquivo real foi baixado; Produção não alterada.

**Discovery OAuth no Sites (2026-12-15):** o caminho exato `/.well-known/oauth-protected-resource/mcp` em Produção anuncia OAuth gerenciado do Sites, enquanto suas variantes e Homologação anunciam o emissor da Íris. A [arquitetura OAuth](../../docs/architecture/iris-mcp-oauth.md) registra a comparação com #112, #147 e #168, define a propriedade do Worker e prevê a validação pós-publicação. A correção de manifesto preserva as capacidades do runtime e requer verificar separadamente o uso do plugin nativo provisionado. Smoke público em Homologação passou nos cinco endpoints. Em Produção falhou somente no caminho exato acima. Typecheck, build e 47 testes focados passaram. Login real nos dois clientes e comportamento do plugin nativo após publicação continuam pendentes.

**Passo 6 — transparência do feedback e autodiagnóstico (2026-12-15, local):** Termos e Aviso de Privacidade explicam que, quando habilitada, a Íris pode registrar autodiagnóstico sem pedir autorização por evento somente quando confiabilidade preliminar estiver em 0–60% junto de lacuna material observada; score baixo ou linguagem ofensiva isolados não comprovam frustração. Os documentos agora informam que a captura permanece desligada e que o Cron teve execução bem-sucedida observada. Instruções MCP ligam os documentos e descrevem o escopo. A mudança material elevou `IRIS_TERMS_VERSION` a `2026-12-15-v7`, exigindo novo aceite. Validação local: build/typecheck, suíte MCP combinada 210/210, renderização 22/22, Playwright 21/21, testes Python do plugin 79/79, validadores de skills/roteamento/identidade e lint focado passaram; `git diff --check` passou. PgTAP isolado, CI da PR e smoke OAuth/painel autenticado permanecem pendentes. Contato/canal organizacional e aprovação do texto público continuam pendentes. Não ativar a captura até esses gates serem resolvidos.

**Privacidade e retenção operacional (PR #169 merged, 2026-12-14):** o log de falhas do Worker passa a manter no máximo 100 linhas em D1; cada gravação remove os eventos mais antigos por `occurred_at` e `id`, além da retenção móvel de sete dias. A listagem também poda excedentes preexistentes. O aviso de privacidade descreve o conteúdo, isolamento e ciclo de vida atual das Tasks MCP (parâmetros durante execução; resultado até 15 minutos/1 MB; remoção oportunista depois do vencimento). A mudança material eleva `IRIS_TERMS_VERSION` de `2026-12-14-v5` para `2026-12-14-v6`; usuários precisarão aceitar a nova versão quando ela for publicada. O squash merge integrou a PR no SHA `23fc108a13a72a2bd94aeb88c7f1dc3f194d9276`, com CI 8/8. A versão Sites 134 foi salva, mas duas tentativas de deployment falharam antes de iniciar o workflow (`appgdep_6b208c9acec08191921d0102fbceed3f` e `appgdep_6b208cd8c880819180de476db4f268bf`; `Failed to start the deployment workflow`). A versão 133 permanece como último deployment bem-sucedido; portanto o novo comportamento e o aceite v6 ainda não estão em Produção. O patch não adiciona limitação de frequência de gravações nem limites agregados de payloads das Tasks. Issues #149 e #150 seguem abertas para limitação da frequência de gravações, limpeza em ociosidade e limites agregados de payloads das Tasks. Typecheck, build, 301 testes TypeScript, 26 testes JavaScript, validação semântica e lint dos arquivos alterados passaram. O lint global ainda falha com 30 erros em arquivos não alterados; um teste local de integração Supabase foi ignorado, mas o job de integração isolada no CI passou.

**Atualização posterior de publicação — Sites v134 (2026-12-14):** este registro supersede somente o estado de deployment acima, que refletia o momento anterior à terceira tentativa. O deployment `appgdep_6b209073ba208191ba807e917ae1702d` foi concluído como `succeeded`, com fonte Sites `8142c2e97a2aed8e6673c0c3ad27568b01b9a035`, URL `https://beta-mcp.thngrns.chatgpt.site`, `has_mcp=true`, Site ativo/público e revisão de ambiente 18. O aceite `IRIS_TERMS_VERSION=2026-12-14-v6` está em Produção; os usuários precisam reautorizar/aceitar a versão atualizada.

Smokes pós-deploy registrados em 2026-12-14: raiz, Authorization Server, Protected Resource e Protected Resource em `/mcp` responderam 200; o handshake MCP e `tools/list` sem autenticação responderam 200, com `serverInfo` `iris-mcp` 1.1.0 e 17 ferramentas, todas declarando `securitySchemes`. A chamada anônima a `knowledge_list_sources` foi negada com `invalid_token` e `resource_metadata` canônico. Isso confirma catálogo e gate de autorização, não execução autenticada das ferramentas. O conector Íris desta sessão pediu reautenticação, então o smoke funcional autenticado permanece pendente até a reconexão. Nenhuma variável, audiência, D1 ou dado Supabase foi alterado nesta publicação.

A nomenclatura de marca neste dossier foi normalizada para Íris por solicitação do usuário em 2026-12-05. Datas, versões, endpoints e resultados abaixo são registros históricos e não confirmam o estado remoto atual.

**Autodiagnóstico por confiabilidade (2026-12-14, local):** a descrição MCP de `record_feedback` agora orienta um único `self_diagnosis` seletivo diante de lacuna acionável observada, sem confirmação por evento, preservando OAuth `feedback:write`, aceite vigente, feature flag, identidade OAuth, sanitização e idempotência. Um teste de contrato foi preparado, mas não executado a pedido do usuário. O schema e as RPCs existentes já suportam o evento; não foi criada migration. `FEEDBACK_CAPTURE_ENABLED` permanece desligada e nenhuma captura real foi verificada.

**Contexto de termos ofensivos no painel (2026-12-14, local):** `/admin/feedback` já agrupava ocorrências, mostrava autor/categoria e permitia abrir contexto dos grupos. A tela agora abre eventos detalhados por termo com paginação, separando motivo declarado de hipótese e apresentando a categoria como classificação registrada; eventos de grupos também podem ser paginados. A rota continua master-only e as chamadas usam RPC `service_role`. Migration/rollback da RPC foram preparados, ainda sem aplicação remota. Foram acrescentados testes de contrato e navegador; não executados conforme pedido de adiar validações.


> **Modo de leitura para LLM:** leia primeiro “Resumo canônico atual”, depois “Regras de autoridade”, “Arquitetura”, “Ferramentas e contratos”, “Fases”, “Estado de entrega” e “Pendências”. Consulte a linha do tempo, ledger de commits e histórico retroativo apenas para rastreabilidade. Em caso de conflito, prevalece a ordem de autoridade definida abaixo.

## Cartão de contexto rápido

Use este bloco quando for necessário entender o projeto antes de uma ação curta. Para qualquer alteração, continue a leitura nas seções detalhadas.

| Pergunta | Resposta canônica |
|---|---|
| O que existe? | Ferramentas Movidesk/OAuth, busca lexical `knowledge_search` e `work_process_search`; Produção recebeu v134 depois da PR #169 e mantém MCP nativo do Sites provisionado (`has_mcp=true`). O smoke autenticado permanece pendente porque a conexão atual solicita reautenticação; detalhes da publicação em [`docs/components/sites.md`](../../docs/components/sites.md). PR #112 foi integrada no SHA `59567b2061c6ef39943956198ccbf5be4a1e3f14`, CI #168 passou em 8/8 e Homologação recebeu a v6, deployment `appgdep_6b1f1168feb081918a6ec6fca32da54d`, revisão de ambiente 10, fonte Sites `69c455c60fe311d02e9fce9fcde4b316e259a885`. Smokes anônimos confirmam roteamento, catálogo e desafio OAuth; falta o cliente reconectar para validar a execução autenticada das ferramentas. A audiência atual reportada pelo Sites é `public`, preservada. Não houve teste de escrita nem mudança de dados. Produção e Supabase seguem conforme os estados separados em [`docs/components/sites.md`](../../docs/components/sites.md). |
| Onde roda? | O runtime consolidado, incluindo OAuth/PKCE, REST interno e `/mcp/` customizado no Worker, está em dois pr…163155 tokens truncated…e3o nova cobre declaração explícita e legada de suporte, ausência de capacidade na primeira chamada, retomada sem repetir capacidade, rejeição do campo anterior, cancelamento, recusa, estado adulterado e repetição. A compatibilidade com a janela em uma sessão real permanece para validação após publicação.

A suíte TypeScript local terminou com 535 aprovados, um ignorado e zero falhas. Typecheck e inventário dos 35 contratos passaram.


### 2026-12-28 — Revisão do histórico da confirmação até v153

A revisão independente comparou #193, #206, #207, #209, #210, #212, #214 e #215. O bloqueio por capacidade na primeira chamada já existia na #206. As mudanças posteriores não demonstram remoção de capacidade pelo servidor. O relato da v153 confirma título preservado e bloqueio antes de PATCH, trace bdecef43-422b-40fc-9b41-ccd6be190625. A causa da mudança observada no cliente permanece sem tráfego histórico.

A mensagem de bloqueio agora distingue ausência de metadados, ausência de elicitação, modalidade URL e formulário inválido. Somente categorias fixas são expostas. O fluxo de aprovação permanece protegido e depende da capacidade declarada. A documentação OpenAI descreve aprovação da ferramenta pelo host sem estabelecer comprovante independente de clique para o servidor. A adoção desse mecanismo exigiria definir a confiança no cliente OAuth para autorizar escrita. Referências https://developers.openai.com/plugins/build/mcp-server e https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt .

A correção de compatibilidade integral continua pendente. Os testes focados e typecheck passaram. Nenhuma escrita real foi executada.

### 2026-12-28 — Aprovação nativa gerenciada pelo ChatGPT

O usuário confirmou que aceita confiar na aprovação da ferramenta gerenciada pelo cliente MCP. A edição deixa de solicitar elicitação MCP e utiliza as indicações de escrita e operação destrutiva já publicadas. O cliente decide quando mostrar a janela conforme suas permissões. O servidor não recebe comprovante independente do clique e uma chamada direta com credenciais válidas pode escrever.

A Íris valida campos, permissões, releitura e mudanças concorrentes durante a execução, e verifica o resultado. O cliente deve apresentar os valores atuais e propostos antes de solicitar a chamada. A verificação entre duas leituras no servidor cobre o período de execução. A aprovação de uso único por estado assinado foi removida junto com a elicitação. Em resultado incerto, consultar o chamado antes de qualquer nova tentativa.

O teste sintético cobre escrita com cliente sem capacidade de formulário e negação de autorização. Os testes de campos, reconciliação e contrato foram adaptados. A janela real depende do cliente e de suas configurações de aprovação.

### 2026-12-28 — Revisão da limpeza da aprovação nativa

Dois revisores independentes identificaram consultas de nomes e um formatador exclusivos da prévia removida. Foram eliminados os mapas, consultas adicionais, formatador e testes exclusivos dele. A validação de responsável, serviço e permissões foi preservada. Os valores legados de resultado permanecem no esquema público por compatibilidade.

O teste de transporte moderno verifica os indicadores de escrita e um único PATCH sintético sem elicitação. Ele usa registro simplificado e não comprova a janela do ChatGPT nem a autorização real do ambiente. A revisão posterior não encontrou bloqueio funcional no diff. Nenhum chamado real foi alterado.

### 2026-12-28 — Justificativa nula na edição de chamados

A documentação oficial orienta usar uma justificativa válida para o novo status ou `null`, e informa que a obrigatoriedade é configurada por status. Fontes [solução de erros](https://atendimento.movidesk.com/kb/pt-br/article/560756/resolucao-de-problemas-de-gerenciamento-configuracoes-e-acessos), [API de tickets](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api) e [configuração de justificativas](https://atendimento.movidesk.com/kb/en/article/134/criando-justificativas-para-os-status-dos-tickets). O exemplo de leitura com status Novo e justificativa nula não comprova aceitação de PATCH em toda conta.

O contrato de `movidesk_update_ticket` aceita texto ou null explícito na justificativa. Omissão continua distinta e a mudança de status exige o par. O planejamento e o JSON enviado preservam null. Quando o catálogo informa obrigatoriedade, a Íris bloqueia a remoção; sem essa informação, a API decide. Testes locais sintéticos cobrem schema, envio, releitura, obrigatoriedade e omissão. Aceitação na conta real permanece pendente de teste autorizado com chamado disponível.

### 2026-12-28 — Leitura de relações e diagnóstico do SLA

A consulta de chamado passa a incluir parentTickets e childrenTickets quando retornados, preservando null e distinguindo ausência. Não consulta os chamados relacionados. A edição de relações e campos adicionais continua fora do contrato.

Quando uma edição aceita de SLA ainda não corresponde à releitura, o resultado permanece accepted_pending e informa o prazo retornado sem conversão adicional, ou sua ausência, nulidade ou formato desconhecido. Não há nova tentativa automática. Isso auxilia o diagnóstico e não comprova a causa da diferença de três horas.

Fonte [API de tickets Movidesk](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api). Testes sintéticos cobrem a projeção e os resultados de releitura. Nenhuma escrita real foi executada.

### 2026-12-28 — Evidência de teste controlado de SLA em Produção

O usuário trouxe o relatório do teste autorizado. Uma edição foi aceita com resultado accepted_pending. A releitura mostrou diferença nominal de três horas entre o valor enviado com Z e o valor retornado sem fuso. O indicador de alteração manual passou de false para true e lastUpdate permaneceu igual. A origem da diferença continua inconclusiva. Não houve restauração no teste.

A resposta de edição agora preserva o texto original de slaSolutionDate em changes.before. A comparação interna anterior acrescentava Z a datas sem fuso, embora a leitura original não o informasse. O valor enviado ao Movidesk permanece exatamente o proposto. Nenhuma compensação automática de três horas foi introduzida.

Para concluir a investigação, comparar a leitura com o horário exibido no Movidesk e, se disponível por meio autorizado, a resposta bruta do provedor. Qualquer restauração exige avaliar também o indicador de alteração manual, que mudou durante o teste. A evidência veio do relatório fornecido pelo usuário e não de uma nova consulta nesta implementação.
### 2026-12-28 — Chamado autorizado para os próximos testes

O usuário substituiu o chamado de teste anterior pelo ID interno `7869`, protocolo `20261228000000305`. A consulta somente leitura pela Íris PRD confirmou a correspondência entre ID e protocolo. A autorização para usar este chamado em testes futuros continua sujeita à aprovação específica de cada alteração. O chamado anterior permanece apenas nos registros históricos. Nenhuma escrita no Movidesk foi realizada nesta troca.

### 2026-12-28 — Aceite funcional do título após a PR #216

O relatório fornecido pelo usuário informa 11/11 etapas concluídas na Íris PRD, no chamado 7869, protocolo `20261228000000305`. O título `teste` foi alterado para `Teste de aceite Íris PRD` e restaurado para `teste`, com autorização explícita para cada operação. Ambas retornaram `verified`; as leituras posteriores confirmaram os valores. Os identificadores informados são `90c7e796-68b2-4fa3-b6f5-71bb9426c8b7` e `4db9e270-fae8-4a47-a6e6-be771fb168a5`. O `lastUpdate` mudou de `2026-12-28T17:52:22.3512437` para `2026-12-28T17:55:48.2645093`.

O relatório não comprova a renderização visual da janela do ChatGPT. A aprovação é gerenciada pelo cliente conforme a decisão da #216, sem comprovante independente no servidor. O aceite cobre título e restauração. O SLA continua sem comparação de escrita comprovada após a #216. Não repetir testes de título.

### 2026-12-28 — Encerramento do MVP de escrita de chamados

O usuário autorizou encerrar o MVP com a pendência do SLA registrada. A entrega consiste em `movidesk_update_ticket` para os campos do contrato atual, com aprovação gerenciada pelo cliente MCP, validações, releitura e tratamento de resultado incerto. O aceite funcional de título e restauração em Produção após a #216 foi informado pelo usuário no registro anterior. A janela visual de aprovação não foi verificada independentemente e o servidor não recebe comprovante do clique.

A diferença aparente de horário do SLA permanece não explicada. O campo está disponível no contrato, com entrada UTC, e sua escrita não foi validada neste aceite. A investigação fica para uma operação especificamente autorizada, usando apenas o chamado 7869. Não foi aplicada correção fixa de fuso. Campos adicionais, relações entre chamados, criação de chamados e ações permanecem fora deste MVP pelos limites de contrato ou escopo. Os demais campos têm cobertura sintética e as evidências funcionais históricas registradas, sem presumir aceite real de cada campo na versão atual.

Nenhuma nova escrita no Movidesk ou publicação foi realizada para este encerramento.

### 2026-12-28 — Comparação do prazo na tela do Movidesk

O usuário forneceu uma captura da previsão de solução do chamado autorizado. A tela mostra 05/01/2027 às 18:18, coincidente até o minuto com o horário textual enviado com Z. A releitura anterior informou 21:18 sem fuso. A captura não informa o fuso configurado nem os segundos. A divergência entre a tela e a leitura está evidenciada; a origem da diferença permanece sem confirmação.

Não houve nova escrita ou restauração nesta comparação. Próximo passo é conferir o fuso configurado e a resposta bruta da API por meio autorizado, antes de alterar a interpretação das datas.

### 2026-12-28 — Confirmação conservadora do prazo de solução

A ferramenta deixa o resultado em accepted_pending quando a releitura de SLA não informa fuso, mesmo que os números do horário coincidam com o UTC proposto. Exibe o texto recebido e orienta conferir a previsão no Movidesk. Quando a proposta parece igual ao prazo atual sem fuso, bloqueia toda a edição antes de enviar qualquer campo, pois a comparação não comprova o mesmo instante. Datas com fuso explícito continuam comparáveis pelo instante.

A entrada UTC e o JSON enviado permanecem inalterados. Nenhuma compensação fixa foi aplicada. A captura não comprova a configuração de fuso ou a resposta bruta do provedor. Testes sintéticos cobrem os três cenários. Nenhuma escrita real foi executada nesta correção.

Na revisão da PR #219, foi identificada perda de evidência de fuso entre a proposta e a leitura anterior à gravação. A verificação agora bloqueia a edição de SLA quando a presença de fuso muda entre essas leituras, mesmo que o horário nominal coincida. Teste sintético cobre a regressão.

### 2026-12-28 — Diagnóstico de campos adicionais

A consulta movidesk_get_ticket_custom_fields mantém o contrato estruturado existente e acrescenta à mensagem o estado da lista recebida, a quantidade de registros visíveis e a contagem de identidades incompletas ou repetidas por campo, regra e linha. O diagnóstico usa a mesma leitura, sem consultar outros chamados.

A [documentação de tickets](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api) informa que regras de exibição inativas podem ocultar valores no GET e que valores omitidos no corpo da atualização são excluídos. A lista visível não comprova preservação integral. A edição segue fora do contrato até existir fonte autorizada que comprove a lista completa e as regras aplicáveis. Não foi executada escrita real. Testes locais cobrem ausência, null, lista vazia, identidades repetidas e chamada única.

### 2026-12-28 — Expansão documentada dos campos adicionais

O usuário autorizou investigar a cobertura. A consulta pela Íris PRD do único chamado autorizado retornou values=[] na versão publicada naquele momento. Esse resultado não comprova ausência de valores ocultos. Nenhuma escrita foi executada.

O [guia oficial de expansão](https://atendimento.movidesk.com/kb/pt-br/article/303777/expand-campos-adicionais-consultas-api) documenta customFieldValues($expand=items). A consulta específica passa a solicitar essa expansão fixa para incluir os itens de seleção quando retornados. Outras consultas mantêm o comportamento anterior. A expansão não comprova acesso a valores com regras inativas. A validação funcional da nova versão publicada permanece pendente.

### 2026-12-28 — Campos adicionais na edição existente

A pedido do usuário, customFieldValues foi adaptado a movidesk_update_ticket com o mesmo fluxo de aprovação do cliente, revalidação e releitura. A lista enviada é a lista final completa. O código exige os mesmos identificadores de campo, regra e linha dos registros visíveis, impede troca de tipo observável e bloqueia arquivos ou estruturas não reconhecidas. A leitura desses campos solicita a expansão de itens.

O analista deve confirmar a lista completa antes da chamada. Valores ocultos podem ser excluídos pelo Movidesk se forem omitidos; a API não comprova a cobertura integral. A confirmação de 2/2 informada pelo usuário vale somente para o chamado de teste. A validação de opções pelo cadastro e o aceite de escrita real permanecem pendentes. Testes sintéticos cobrem preservação, concorrência e bloqueios. Nenhuma escrita real foi executada.

### Decisões de experiência e escopo da edição

- O usuário pediu adaptar o novo campo à ferramenta existente e limitar a alteração ao código necessário. A finalidade é manter uma única experiência de edição de chamado no ChatGPT, com os mesmos passos que já funcionam para os demais campos.
- A Íris apresenta os valores atuais e propostos ao analista antes de chamar movidesk_update_ticket. A aprovação da chamada é gerenciada pelo cliente MCP conforme suas configurações. Não há formulário adicional de elicitação, segunda confirmação, armazenamento de aprovação ou comprovante independente do clique no servidor.
- O backend mantém a autorização movidesk:read e movidesk:write, revalida o chamado antes de enviar um único PATCH e relê o resultado. Em caso de resultado incerto, a orientação é consultar antes de tentar novamente. O cliente pode apresentar a aprovação conforme suas permissões configuradas.
- customFieldValues segue a semântica de lista final completa já usada para clientes e tags. A edição preserva os identificadores visíveis de campo, regra e linha, bloqueia duplicidades, estruturas incompatíveis e arquivos, e solicita os itens na leitura. Criação ou remoção de linhas e edição de arquivos ficam fora deste ajuste.
- A confirmação dos campos visíveis do chamado de teste veio do usuário. A API pode ocultar campos por regras inativas e excluir valores omitidos no PATCH. O analista precisa conferir a lista completa antes de aprovar. A Íris não consegue comprovar automaticamente essa cobertura nem validar todas as opções de cadastro.
- A mudança foi preparada na PR #223. Os testes locais são sintéticos e não comprovam gravação em Produção. Nenhum chamado real foi alterado nesta implementação. Um teste de escrita futuro exige proposta específica e autorização do usuário para o chamado 7869.

### Revisão da PR #223 — bloqueio de segurança

A revisão identificou que a lista retornada pode omitir campos ocultos e que o PATCH pode excluí-los. A conferência humana descrita na proposta não comprova cobertura completa no servidor. A PR permanece bloqueada para merge até existir fonte autorizada completa ou mecanismo documentado que preserve valores ocultos. A confirmação de 2/2 no chamado de teste não resolve esse risco para outros chamados.

A validação de agentes foi ajustada para bloquear perda de personId quando a equipe permanece. Teste sintético cobre a regressão. Nenhuma escrita real foi executada.
### 2026-12-28 — Aceite de leitura dos campos adicionais na v157

O relatório fornecido pelo usuário informa uma consulta somente leitura ao chamado 7869. A ferramenta retornou dois registros, um com item selecionado e outro com valor textual, com IDs de campo e regra e linha preenchidos. O diagnóstico informou zero identidades incompletas ou repetidas. O usuário confirmou que estes são todos os campos adicionais desse chamado, estabelecendo cobertura de 2/2 neste cenário.

O relatório não confirma independentemente a versão nem o protocolo pela ferramenta utilizada. A diferença frente à lista vazia anterior não pode ser atribuída exclusivamente à expansão. A confirmação do usuário vale para este chamado e não garante a cobertura de outros chamados ou regras inativas. Nenhuma escrita foi executada. A edição de campos adicionais permanece fora do contrato.

## Auditoria das ferramentas sem escrita Movidesk — 2026-12-28

A [matriz de revisão](docs/contract-standardization-audit-20261228.md) registra o inventário local da main `222ea253`, as referências de testes e os limites da evidência. Foi reproduzida uma divergência entre o esquema publicado e a escolha exclusiva de ID ou protocolo exigida pelo servidor em cinco consultas. A implementação experimental alterou a referência de catálogo de um teste existente e foi retirada até autorização para atualizar esse teste. Os detalhes e a evidência estão na matriz. A revisão restante está em Próximos passos.

**Decisão de sequência em 2026-12-28:** o usuário determinou retomar a padronização da escrita Movidesk após concluir o MVP. A pendência está em Próximos passos.

**Revisão adicional das consultas em 2026-12-28:** corrigido o limite de registros retornados quando a origem excede a página pedida, com rejeição de linhas malformadas. A listagem de serviços recusa deslocamentos acima de 10.000 antes da origem. Os catálogos recusam contagens incompatíveis que impediriam avanço da paginação. As regressões novas e seus limites estão na [matriz](docs/contract-standardization-audit-20261228.md). A proposta de publicar a escolha exclusiva de identificador ainda depende da autorização registrada em Próximos passos.

### 2026-12-28 — Onda 1, investigação de preservação dos campos adicionais

A [API de manutenção de campos adicionais](https://atendimento.movidesk.com/kb/pt-br/article/354161/manipulacao-campos-adicionais) documenta InsertValues, UpdateValues e DeleteValues para campos do tipo lista de valores. O exemplo de UpdateValues usa customfieldid e oldname/newname, sem identificador de chamado. Trata-se de manutenção das opções do cadastro; não há evidência de edição individual de um valor de chamado por essa operação.

A [API de chamados](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api) informa que a consulta retorna apenas campos cujas regras de exibição estejam sendo atendidas e que campos omitidos na atualização serão excluídos. A [expansão documentada](https://atendimento.movidesk.com/kb/pt-br/article/303777/expand-campos-adicionais-consultas-api) não estabelece cobertura de regras inativas. A pesquisa não encontrou garantia de leitura integral nem de atualização parcial segura.

Próximo passo da investigação — solicitar ao fornecedor confirmação sobre preservação de campos ocultos quando apenas um valor é alterado, identificação por campo/regra/linha e proteção contra alterações concorrentes. Não executar testes de escrita para descobrir esse comportamento em dados reais. A #223 segue bloqueada. Nenhuma chamada de escrita ou alteração de chamado foi feita nesta investigação.

### 2026-12-28 — Orientação do usuário para a Onda 2

O usuário orientou considerar completa a consulta dos campos personalizados quando ele garantir que todos foram retornados. A adaptação já preparada na #223 usa a lista final completa no fluxo existente de edição. Não foram adicionados parâmetros, ferramentas ou confirmações. A garantia relatada vale para a consulta confirmada; a API não demonstra cobertura geral e a revisão anterior permanece bloqueada para merge. Nenhuma escrita real foi executada nesta rodada.

### 2026-12-28 — Padrão de edição dos campos personalizados

O usuário orientou seguir o mesmo fluxo das ferramentas de escrita existentes, considerando a consulta completa quando confirmada por ele. A #223 reutiliza movidesk_update_ticket, com proposta dos valores atuais e novos, aprovação do cliente, revalidação, um PATCH e releitura. A descrição e o aviso seguem o padrão de substituição de listas já usado para clientes e tags. Não foram acrescentados parâmetros ou confirmações. A API ainda pode ocultar valores por regras de exibição; a confirmação do usuário vale para a consulta confirmada. A revisão anterior precisa ser reavaliada antes de merge.

### 2026-12-28 — Encerramento das ondas 1 e 2

A investigação documental da Onda 1 foi encerrada com a limitação registrada acima. Para a consulta que o usuário confirmou completa, adotamos a lista retornada como base. A API pode omitir campos por regras de exibição em outros casos. A Onda 2 está implementada na #223 no fluxo existente de movidesk_update_ticket. A orientação anterior à chamada inclui o risco e a cobertura na mesma aprovação da alteração, aproveitando confirmação já fornecida. Sem novo parâmetro ou formulário. A Onda 3 segue em revisão, sem escrita real ou publicação nesta rodada.

### 2026-12-28 — Revisão da Onda 3 dos campos personalizados

O Revisor reavaliou o SHA 87853330f09784a4e280622d676e27bf47e9e90d da #223. A descrição orienta apresentar o risco de omissão antes da chamada e incluir a cobertura na mesma aprovação quando ainda não confirmada. O parecer considera resolvida a lacuna de orientação. A cobertura depende da confirmação humana e não é verificável pelo servidor. A combinação de propriedades de itens permanece uma limitação P2, sem nova validação nesta entrega.

A execução [Quality checks](https://github.com/gmtth/beta-all/actions/runs/52370943797) concluiu com sucesso nesse SHA. Typecheck, build e suíte local passaram, com 557 testes aprovados e 1 ignorado. A escrita real não foi testada. Merge e publicação permanecem pendentes de solicitação explícita e do fluxo do Revisor.

**Correção dos identificadores (2026-12-28):** com autorização explícita do usuário, os esquemas de cinco consultas passaram a publicar a escolha exclusiva entre ID e protocolo. O teste existente de catálogo teve somente as duas referências de hash atualizadas após comparação dos contratos serializados. A diferença se limita a `oneOf` nos cinco esquemas de entrada. O novo teste verifica as combinações válidas e inválidas. A validação no servidor permanece ativa. A validação em clientes conectados segue pendente.

### 2026-12-28 — Versão do Sites no diagnóstico

O health check passa a ler IRIS_SITES_VERSION e apresentar o número do Sites com prefixo v. A versão do protocolo MCP permanece independente. Sem número válido, o diagnóstico retorna unknown. O fluxo de publicação deve configurar o número da versão salva no ambiente antes de implantar, conforme [Sites](../../docs/components/sites.md). A configuração dos Sites existentes depende da próxima publicação autorizada.

Validação local desta correção em 2026-12-28 — typecheck, inventário dos 35 contratos e build aprovados. Suíte de regressão com 559 aprovados e 1 ignorado. O novo teste cobre número válido, ausência, entradas inválidas e retorno textual e estruturado. Nenhuma publicação foi realizada.

### 2026-12-28 — Diagnóstico da escrita de campos personalizados

O relatório do usuário informou sete tentativas com HTTP 400 e preservação dos valores observados na releitura. A causa original permanece desconhecida. O classificador anterior descartava mensagens sem uma categoria reconhecida de campos personalizados; os registros operacionais consultados não continham os identificadores informados.

O tratamento existente agora reconhece menções a campos personalizados, regras, pessoas, valores e itens em respostas JSON ou texto, retornando somente categorias fixas. A resposta bruta, o corpo enviado e credenciais não são registrados nem expostos. A categoria identifica a área mencionada, sem provar a causa da rejeição. Um teste com transporte simulado verifica o método, destino, corpo JSON e envio único; nenhuma escrita real foi feita.

### 2026-12-29 — Diagnóstico da preparação de campos personalizados

O relato de bloqueio ao editar campos existentes não identifica a causa específica. A escrita valida a lista inteira; uma estrutura incompatível em outro registro pode bloquear a edição. A consulta existente de campos adicionais passa a informar se a estrutura é reconhecida pela escrita e, em caso de falha, o primeiro registro e motivo estrutural seguro. A mensagem da escrita usa o mesmo diagnóstico, sem incluir valores. A validação e o fluxo de confirmação permanecem iguais. Testes sintéticos cobrem identificação e ausência de envio. O registro real causador ainda precisa ser identificado pela consulta somente leitura após publicação autorizada.

### 2026-12-29 — Preservação de arquivo existente em campos adicionais

A consulta autenticada somente leitura após a v163 identificou uma propriedade de arquivo não reconhecida na preparação da lista. O retorno continha uma referência de arquivo existente. O tratamento passa a preservar essa referência recebida do servidor ao editar outros campos, sem permitir edição ou remoção do arquivo pela ferramenta. A referência participa da comparação antes e depois da escrita e é omitida da apresentação da proposta. Se a releitura não confirmar o arquivo, o resultado informa incerteza e orienta conferir o chamado sem repetir a escrita.

A [documentação de tickets](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api) descreve arquivos como somente leitura e informa que valores omitidos podem ser excluídos. A aceitação da referência inalterada no PATCH ainda depende de validação funcional autorizada no Movidesk; testes locais usam dados sintéticos. Nenhum chamado foi alterado nesta implementação.

### 2026-12-28 — Auditoria funcional informada pelo usuário

Fonte: auditoria de conversa fornecida pelo usuário, com parte do histórico recuperada de resumo. Nove cenários da primeira rodada foram relatados como HTTP 400, inclusive com a versão 162 confirmada. O reenvio de valores idênticos resultou em unchanged, sem PATCH. Uma tentativa com domínio convencional foi verificada por releitura, com o outro campo preservado.

Na segunda rodada, três escritas foram confirmadas pelas releituras independentes. Duas retornaram accepted_pending inicialmente. Um cenário foi bloqueado por verificação de segurança do cliente e cinco permaneceram pendentes. O relatório informa que não houve nova restauração. Esses resultados fortalecem a hipótese de validação do conteúdo, sem comprovar a regra exata ou a causa de cada rejeição.

A comparação posterior pode precisar de investigação sobre IDs numéricos/textuais e atributos opcionais nulos/ausentes. O teste de tipo de ID também alterou outros atributos, portanto não isolou essa variável. A proposta de catálogo de metadados e persistência permanece uma sugestão do relatório, sem decisão de implementação. Nenhum dado de chamado ou corpo bruto é armazenado neste dossier.

**Decisão posterior do usuário:** os campos têm validações diferentes conforme a configuração. Não restaurar o valor do chamado de teste e não presumir uma regra universal de domínio. A edição mantém a validação do Movidesk. A comparação local dos campos personalizados passa a tratar IDs numéricos e textuais equivalentes e atributos opcionais nulos ou ausentes como a mesma representação. Valores de texto, pessoas, itens e identidades continuam sendo comparados. Os testes sintéticos cobrem a releitura e a detecção de mudanças reais. A causa dos resultados pendentes anteriores permanece uma hipótese sem captura das respostas originais.

**Verificação local da comparação:** typecheck, build e inventário dos 35 contratos passaram. A suíte local aprovou 564 testes, com 1 ignorado. Os testes novos cobrem formatos equivalentes, alterações reais, campos ausentes e verificação após escrita simulada. A mudança não modifica o JSON enviado nem as regras de validação do Movidesk. Nenhuma escrita real ou publicação foi executada nesta rodada.

### 2026-12-29 — Reconciliação da comparação com arquivos

A comparação de representações equivalentes foi integrada ao tratamento de arquivos da #230. A referência do arquivo permanece na comparação antes e depois do envio. Um teste sintético confirma que referências diferentes continuam detectadas. A validação funcional do arquivo no Movidesk permanece pendente.

### 2026-12-28 — Homologação v37, versão do Sites no diagnóstico

A pedido do usuário, a Homologação foi sincronizada com main e7e1b5816297b3ee9102fb801a0052d29b2d8a47, incluindo as PRs #225 e #226. O dry-run indicou 131 arquivos, três auxiliares antigos removidos conforme a fonte e quatro URLs ajustadas para Homologação. Build concluído. O Site salvou a v37 da fonte efe34db3432e952b3eecd8296c4b715a409930d9; IRIS_SITES_VERSION foi configurada como 37 antes do deployment appgdep_6b32f408f64c8191a334cf760c709093, succeeded, revisão de ambiente 21. Audiência pública preservada.

O health check autenticado em Homologação retornou healthy, homologation e v37, trace 56d355b7-f4f3-42e1-b294-d6eb068a00a4. A verificação basic cobriu conectividade, sem validar RPCs profundas ou gravação de feedback. Nenhum chamado foi consultado ou alterado e Produção permaneceu intacta.

### 2026-12-29 — Aceite funcional da edição de campos personalizados

Uma edição autorizada de um campo de texto em um chamado de teste em Produção retornou `verified`. O código retorna esse resultado após reler e comparar a lista enviada; a verificação também confere a referência do arquivo existente. Uma consulta independente confirmou o novo texto, a quantidade de 22 registros retornados e a presença de referência de arquivo. Nenhum arquivo ou outro chamado foi editado nesta verificação.

O aceite cobre este caso e os valores observáveis pela ferramenta. Não há uma cópia independente de todos os valores anteriores para demonstrar a igualdade de cada registro, nem evidência de que a API exponha campos ocultos. A presença da referência não comprova a abertura do arquivo. Não houve nova escrita para investigar essas limitações. Não foram armazenados valores de chamados ou identificadores pessoais neste registro.

### 2026-12-29 — Revisão e encerramento do MVP de escrita

A revisão foi feita por leitura do contrato, da implementação e das evidências existentes. O contrato de `movidesk_update_ticket` exige ID interno e alterações, declara os tipos e devolve resultado estruturado com valores anteriores/propostos e notas. O fluxo mantém autorização, releitura anterior ao envio, um único envio e comparação posterior. Resultados incertos e aceitos ainda sem confirmação orientam consultar antes de repetir. A aprovação é gerenciada pelo cliente. O aceite de título e campos personalizados consta dos registros anteriores, inclusive a #233. Os demais campos têm cobertura de testes locais conforme o histórico; esta revisão não executou escrita ou novos testes funcionais.

O MVP fica encerrado no escopo entregue. A lista de campos personalizados substitui a lista existente e a API pode omitir campos com regras de exibição não atendidas. O aceite observado não comprova cobertura de campos ocultos. A validação dos valores depende da configuração de cada campo no Movidesk. A orientação permanece conferir a lista completa e preservar os demais valores.

A investigação do SLA foi somente documental. A API documenta horários UTC, e a leitura histórica devolveu horário sem fuso. A captura anterior e a leitura divergiram em aproximadamente três horas. Sem resposta original da API e configuração de fuso comprovadas, a causa permanece inconclusiva. O código sinaliza confirmação pendente quando não há fuso e não aplica compensação fixa. A pendência é condicional e não bloqueia o MVP.

### Evoluções decididas após o MVP

- Linhas de campos personalizados são previstas pela API quando a regra permite novas linhas. O contrato atual edita apenas registros existentes e preserva suas identidades. Criar ou remover linhas exige definir o comportamento de substituição e preservar valores não visíveis. Fica fora da entrega atual até haver contrato e validação próprios.
- Arquivos de campos personalizados são documentados como somente leitura. A implementação preserva a referência recebida ao editar outros valores. A edição ou remoção direta de arquivos fica fora do escopo por ausência de contrato de escrita documentado para esse campo.
- Relações entre chamados são a próxima evolução prioritária, antes de criar chamados ou editar ações. A documentação descreve `parentTickets` e `childrenTickets` com IDs. A atualização de listas substitui seus itens. É necessário confirmar a semântica de alteração dos vínculos, reciprocidade e preservação antes de liberar escrita. A leitura existente preserva os vínculos retornados. Nenhuma escrita foi usada nesta investigação.
- Depois das relações, planejar criação de chamados e, em ferramenta separada, criação e edição de ações/interações. Cada entrega terá contrato e autorização próprios.

Fonte da investigação [API de Tickets do Movidesk](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api), seções de campos adicionais, tickets pais/filhos e atualização. A documentação descreve a estrutura, sem comprovar todos os efeitos de edição no ambiente real.

### 2026-12-29 — Desenho da edição de relações entre chamados

Após a #234, o usuário priorizou vínculos pai/filho antes de criar chamados e ações. A [API de tickets](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api) descreve `parentTickets` e `childrenTickets` com ID e informa que listas enviadas substituem os itens existentes. A documentação consultada não apresenta exemplo específico que comprove a reciprocidade ou os efeitos de remover vínculos. A leitura atual preserva os dois campos quando retornados. Nenhum chamado foi consultado ou alterado nesta investigação.

Proposta para a próxima entrega, ainda sem código de escrita de vínculos. Reutilizar `movidesk_update_ticket` e sua aprovação no cliente. Apresentar os vínculos atuais e finais por ID, preservando todos os demais da lista enviada. Revalidar o chamado antes de enviar e reler os vínculos após o envio. Se a lista atual estiver ausente ou o resultado não puder ser confirmado, interromper ou informar incerteza sem repetir a escrita. Não presumir que omitir a lista oposta equivale a limpá-la.

Antes de liberar, confirmar com o fornecedor ou por teste especificamente autorizado como a API aplica inclusão e remoção nos dois sentidos, inclusive preservação de vínculos existentes. Uma validação real de reciprocidade exige autorização para dois chamados de teste e para o efeito do vínculo em ambos. Até essa confirmação, criação e remoção de relações ficam fora do contrato publicado. Cobrir o comportamento confirmado com testes sintéticos, incluindo lista vazia, IDs repetidos, autorreferência, mudança concorrente e releitura inconclusiva.

### 2026-12-29 — Implementação da edição de relações

A pedido do usuário, `movidesk_update_ticket_relation` é uma ferramenta separada para adicionar ou excluir um vínculo de pai ou filho. Reutiliza autorização de leitura e escrita e aprovação do cliente MCP. Consulta os dois IDs, preserva os demais IDs da lista retornada, relê o chamado principal antes de enviar um único PATCH e confere a lista após a resposta. Lista ausente, IDs repetidos e autorreferência são bloqueados. Não repete uma escrita incerta. A edição comum de campos permanece separada.

A implementação foi validada com dados simulados para inclusão, exclusão e bloqueios. A leitura posterior confere a lista principal e a presença ou ausência do vínculo inverso no outro chamado. Sem confirmação nos dois lados, o resultado permanece pendente ou incerto. A reciprocidade real continua dependente de teste autorizado. A API pode alterar vínculos relacionados como consequência do PATCH. Para aceitar funcionalmente a entrega, conferir ambos os chamados antes e depois, com autorização explícita para os dois e para o efeito da alteração. Nenhum chamado real foi alterado na implementação.

### 2026-12-30 — Correção da remoção do último vínculo

O relatório funcional de Produção informou inclusão confirmada nos dois lados e remoção com `accepted_pending`. As releituras independentes mantiveram o vínculo. O estado final divergiu do inicial. O relatório é retrospectivo e não contém captura do corpo HTTP recebido pelo Movidesk.

O código serializa a lista vazia em JSON. A documentação oficial descreve substituição de listas, mas não demonstra a remoção do último vínculo pai/filho. A hipótese de a lista vazia ser ignorada permanece sem comprovação. A remoção do último vínculo passa a enviar a lista inversa do chamado relacionado, preservando os demais IDs retornados, após conferir novamente ambos os chamados. É enviado um único PATCH, sem tentativa automática pelo outro lado. A inclusão e remoções com outros vínculos na lista principal permanecem como antes.

Testes sintéticos cobrem remoção pelo lado inverso, preservação de outros vínculos e bloqueio quando o inverso não é observável. A releitura continua exigindo confirmação dos dois lados. O comportamento real da API após a mudança depende de teste autorizado em Produção. Os dois chamados do teste anterior permaneciam vinculados na última evidência fornecida. Não houve escrita real nesta correção.

### 2026-12-30 — Reprovação funcional da remoção inversa na v166

Após a publicação da #236, a consulta autorizada aos dois chamados de teste confirmou o vínculo existente. Uma única tentativa de remoção pela lista inversa retornou `accepted_pending`. As duas consultas independentes posteriores mantiveram o vínculo pai/filho. A remoção continua reprovada e o estado inicial anterior ao teste de inclusão ainda não foi restaurado. Nenhuma nova tentativa foi feita.

A alternativa pela lista inversa não resolveu o caso observado. O código prepara JSON com a lista restante, mas não há captura do corpo recebido pelo Movidesk. A causa permanece inconclusiva. O retorno `accepted_pending` representa aceite sem confirmação da mudança, sem comprovar persistência.

**Próximo passo:** confirmar com o fornecedor o contrato de desvinculação de pai/filho, especialmente quando a lista final fica vazia, e obter evidência segura da requisição/resposta sem tokens ou dados pessoais. Manter a inclusão validada e evitar novas tentativas de remoção sem mudança fundamentada e autorização específica. O vínculo de teste continua ativo conforme a última leitura.

### 2026-12-30 — Relações limitadas à inclusão

Por decisão do usuário, `movidesk_update_ticket_relation` passa a permitir somente adicionar vínculos de pai ou filho. A operação `remove` deixa de fazer parte do contrato e é bloqueada antes de consultar ou gravar. A inclusão mantém autorização, aprovação do cliente, preservação da lista retornada e releitura dos dois chamados.

A remoção permanece indisponível pela integração. As tentativas com `childrenTickets` e `parentTickets` foram aceitas sem confirmação da mudança. A captura da interface mostrou uma operação interna que usa um identificador de relacionamento e verificação de sessão. A documentação e os [metadados públicos](https://api.movidesk.com/public/v1/$metadata) consultados não anunciam essa operação nem o identificador nos tipos de vínculo. O usuário confirmou que conseguiu remover o vínculo manualmente na tela. Nenhuma credencial da sessão é necessária ou armazenada.

Uma futura inclusão da capacidade de excluir exige contrato público suportado e identificação do vínculo por meio autorizado. O histórico anterior permanece como evidência das tentativas e da limitação. Esta alteração não executa operações no Movidesk.

### 2026-12-30 — Padronização da escrita Movidesk após a #238

A revisão comparou `movidesk_update_ticket` e `movidesk_update_ticket_relation` com o contrato obrigatório do AGENTS. A primeira edita campos existentes, inclusive listas com substituição integral. A segunda somente adiciona vínculos e confere os dois chamados. A exclusão permanece fora do contrato conforme a decisão da #238. Ambas exigem leitura e escrita e usam aprovação nativa do cliente, revalidação e releitura sem repetir o PATCH.

A revisão identificou que o rastreamento de execução não abrangia a ferramenta de vínculos e que a auditoria de indicadores não a classificava. Os dois pontos foram alinhados ao padrão da edição. Os handlers agora validam autorização antes das leituras e novamente antes da releitura. Se a autorização cair após um envio aceito, o resultado permanece pendente de confirmação. A rejeição de vínculos inclui o status HTTP e a categoria sanitizada do provedor quando disponíveis. Os esquemas públicos foram preservados.

O AGENTS foi atualizado para reconhecer as duas ferramentas e exigir rastreamento, autorização e tratamento de efeitos incertos. Os testes novos cobrem recusa antes da leitura e revogação após envio aceito. A suíte TypeScript passou com 578 aprovações e 1 ignorado. Typecheck, build, inventário de 36 contratos e auditoria de indicadores passaram. Testes com fontes simuladas não comprovam a aprovação no cliente nem a gravação real. Nenhum chamado foi consultado ou alterado nesta rodada.


### 2026-12-30 — Criação de chamados preparada

A ferramenta separada movidesk_create_ticket prepara título, descrição inicial, tipo, criador e os campos opcionais de cadastro. O criador é resolvido pelo e-mail OAuth validado, com correspondência exata e única a um cadastro ativo no Movidesk. A ferramenta bloqueia ausência, duplicidade ou divergência e não aceita autoria fornecida pelo modelo. A consulta usa o filtro Emails/any e expande emails conforme a [documentação de Pessoas](https://atendimento.movidesk.com/kb/pt-br/article/189/movidesk-person-api). Tags inexistentes podem ser criadas pelo Movidesk, efeito indicado na descrição da ferramenta. A descrição inicial é enviada como primeira ação do próprio chamado, com a visibilidade do tipo informado. O texto é escapado para o formato HTML esperado pela API. Não há edição de ações existentes ou criação de ações avulsas.

O contrato exige movidesk:read e movidesk:write, aprovação nativa do cliente, rastreamento seguro e releitura dos campos solicitados do chamado. A descrição inicial não é relida por esta ferramenta. Um resultado incerto ou aceito sem confirmação não provoca nova tentativa automática. A API documenta POST em /tickets com retorno do ID. [Documentação Movidesk](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api).

A implementação foi validada com fontes sintéticas. Não houve criação de chamado real ou publicação nesta etapa. O aceite funcional depende de teste autorizado no ambiente publicado.


### 2026-12-30 — Aceite da criação bloqueado na identificação

O usuário informou uma tentativa de criação na Íris PRD após a publicação v169. O retorno foi “Não foi encontrado um único cadastro Movidesk para o usuário autenticado. Nada foi enviado”, Trace ID ae286d64-f3dd-4177-9ce6-76fe133930e1. O relatório informa uma chamada MCP e zero criações enviadas. A leitura posterior não ocorreu. O relato não distingue ausência de cadastro de múltiplos resultados.

A mensagem anterior abrangia zero ou mais de um resultado. O diagnóstico foi separado para indicar ausência, duplicidade, falha da consulta, divergência de e-mail e cadastro sem atividade/código confirmados. Nenhum desses casos permite o POST. O resultado da consulta real continua inconclusivo até nova evidência; não foi repetida a criação nem consultado o cadastro pessoal nesta alteração.


### 2026-12-31 — Busca simples de pessoas por e-mail

Uma consulta somente leitura na Íris PRD pelo parâmetro email retornou HTTP 400 do Movidesk, trace 1650ab3c-1872-4f5e-822d-fc0e665c0f6c. A busca anterior com filtro Emails/any havia retornado zero registros para o endereço informado. A causa desse resultado vazio permanece inconclusiva.

A busca simples agora converte email para Emails/any, conforme a [documentação de Pessoas](https://atendimento.movidesk.com/kb/pt-br/article/189/movidesk-person-api). A consulta mantém os outros filtros e não expande endereços adicionais automaticamente. Para receber a lista de e-mails, solicite expand=emails. A mudança foi testada localmente com respostas sintéticas e requer publicação para novo aceite funcional.

### 2026-12-31 — Decisão sobre frequência das consultas

O usuário definiu que o controle interno de frequência fica restrito a `movidesk_get_ticket_timeline`, `movidesk_summarize_ticket` e `movidesk_classify_ticket_issue`, por serem análises maiores. A sessão existente usa padrão de 10 requisições por 60 segundos e cache local. O histórico aponta sua introdução no commit 15238110, anterior à padronização recente.

O AGENTS agora orienta a não adicionar limites próprios de frequência, filas ou esperas artificiais às demais consultas, inclusive em testes e roteiros. Testes do controle existente podem usar relógio simulado, como em `tester/tests/mcp/movidesk-analysis.test.ts`. Limites e respostas impostos pelo Movidesk continuam sendo tratados conforme retornados. Não houve alteração do runtime, de testes existentes ou de ambientes nesta rodada.

### 2026-12-31 — Criação e edição de pessoas

O usuário pediu uma ferramenta para criar e editar pessoas. A investigação anterior encontrou um cadastro ativo cujo login e e-mail cadastrado diferem. A criação de chamados continua dependendo do e-mail autenticado constar na lista de e-mails do cadastro. Essa lógica permanece inalterada.

Foi implementada `movidesk_manage_person`, com operações explícitas de criação e edição, usando POST e PATCH de /persons conforme a [API de Pessoas](https://atendimento.movidesk.com/kb/pt-br/article/189/movidesk-person-api). Exige `movidesk:read` e `movidesk:write`. A edição envia somente campos informados, confere o cadastro antes de escrever e tenta confirmar o resultado por releitura. As listas de e-mails e equipes substituem a lista existente quando enviadas. O contrato contempla os campos descritos no schema, sem senha, exclusão ou alterações automáticas na identidade OAuth.

Os testes usam dados sintéticos. A API pode demorar a refletir mudanças, portanto uma escrita aceita sem releitura confirmada deve ser conferida antes de repetir. Não houve escrita em pessoas reais nem publicação nesta etapa. Próximo passo é revisão e integração, seguida de aceite funcional autorizado.

### 2027-01-02 — Criação de pessoa e vínculos explícitos

O HTTP 400 de uma criação em HML não trouxe motivo suficiente para identificar o campo responsável. A documentação da API admite vínculos de organização e exige serviços quando o acesso global é falso. A obrigatoriedade de vínculo depende da configuração do Movidesk e não foi comprovada.

O contrato de criação passa a aceitar vínculos explícitos de organizações e serviços existentes, sem acesso global nem propagação a filhos ou pais. A confirmação do cliente deve mostrar IDs e limites. A edição não aceita vínculos. A releitura solicita organizações e serviços quando enviados; ausência de confirmação mantém o resultado pendente. A rejeição pode indicar uma área fixa mencionada pelo provedor, sem expor seu corpo. Não há retentativa automática nem criação real nesta validação. Consulte a [API de Pessoas](https://atendimento.movidesk.com/kb/pt-br/article/189/movidesk-person-api).


### 2027-01-02 — Homologação v39, PR #258

A [PR #258](https://github.com/gmtth/beta-all/pull/258) foi integrada em `3b2b04bcadf6b27bf5d9fbb85a2de388aa24b3f8`. A [CI da PR](https://github.com/gmtth/beta-all/actions/runs/53284901373) e a [CI pós-merge](https://github.com/gmtth/beta-all/actions/runs/53285216612) passaram. A versão Sites 39 de Homologação foi publicada com fonte `b9d1d29e0dc3bc65ceed59c28585c311542635d0`, deployment `appgdep_6b38d2e9db3c8191a17d2526f602c3d0` em `succeeded`, revisão de ambiente 23. O smoke público de descoberta OAuth e redirecionamento passou. Produção não foi publicada.

O HTTP 400 original continua sem diagnóstico de campo comprovado. O contrato agora permite vínculos explícitos na criação e apresenta somente rótulos sanitizados de erro. A criação real autenticada em HML e a eventual exigência de vínculo pela parametrização ainda dependem de validação autorizada com IDs existentes. Nenhuma pessoa real foi criada nesta rodada.

### 2027-01-02 — Diagnóstico da rejeição de criação de pessoa

O trace `96b625bd-f521-4143-99e5-19c738d31939` foi localizado no D1 de HML como `movidesk_manage_person`, erro HTTP 400, duração de 4,05 s. Os eventos não guardam o corpo do provedor e os logs do Worker consultados não contêm esse trace. A causa do 400 permanece desconhecida.

A ferramenta agora distingue corpo vazio, não JSON, JSON sem campo reconhecido, corpo excessivo, timeout e erro de leitura. Quando há campo mencionado, retorna somente o rótulo fixo. O código sanitizado também fica no evento operacional associado ao trace. Não são gravados corpos, credenciais ou valores de campos. A leitura é limitada a 4 KiB e dois segundos, sem novo POST. A validação de criação real permanece pendente de aprovação nativa em HML.

### 2027-01-02 — Homologação v40, PR #260

A [PR #260](https://github.com/gmtth/beta-all/pull/260) foi integrada em `4286d1336a8cb7fdaa808da0a74ca7c7a447fbbb`, com [CI aprovada](https://github.com/gmtth/beta-all/actions/runs/53287547988). A fonte Sites `8eba0dcb93907e8896a03e250fff333ba45a1370` foi publicada em HML no deployment `appgdep_6b38d8bfbcc881918db03c7707648c58`, `succeeded`, revisão de ambiente 24. O smoke público de descoberta OAuth passou. Produção não foi alterada.

A instrumentação distingue o formato da rejeição sem guardar o corpo. Ainda falta nova evidência autorizada de HML para identificar a causa do 400 original. Nenhuma criação real foi feita nesta rodada.

### 2027-01-02 — Uso de armazenamento no painel Supabase

O painel existente passa a exibir a medição física do banco e dos grupos de relações dedicadas, com indicação explícita de quota e atribuição por fonte indisponíveis. A rota administrativa exige master e usa somente a credencial de servidor. A atualização do painel Supabase também atualiza a medição.

A RPC proposta permanece sem aplicação remota. Sem ela, a interface informa indisponibilidade. A validação local passou em typecheck, build e testes TypeScript e Playwright com API simulada. A revisão independente não encontrou bloqueios de código. Falta validar a RPC em banco efêmero e o fluxo autenticado real em HML após integração coordenada. Nenhum ambiente foi publicado nesta etapa. Ver [proposta](../../docs/plans/admin-database-usage.md).
