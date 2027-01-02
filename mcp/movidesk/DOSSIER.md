# Dossiê do projeto MCP Movidesk

## Second Brain — SQLSTATE HML, 2027-01-02

O trace `2da6424a-ae0e-4336-8562-e67ec595a806` em HML v47 retornou `57014` e foi correlacionado ao HTTP 500 no D1. O código indica query canceled. A causa exata requer logs correlacionados. Uma leitura anterior retornou dois candidatos em 6,3 s. Nenhuma nova repetição foi feita após a falha informada. [Experimento e limites](../../docs/plans/iris-second-brain-performance-2027-01-02.md).


## Second Brain — diagnóstico de busca, 2027-01-02

Três traces HTTP 500 foram encontrados no D1 HML, com duração aproximada de 10 s. O D1 não contém a causa upstream. O adaptador de busca passa a extrair apenas SQLSTATE allowlisted de corpos 5xx limitados a 2 KiB, 32 chunks e 500 ms, retornado opcionalmente no detalhe estruturado com o trace. O fallback conserva o erro original. Não há mudança de SQL, ranking ou timeout da busca. Ver [QA e traces](../../docs/plans/iris-second-brain-runtime-qa-2027-01-02.md).
## Second Brain — verificação de busca HML, 2027-01-02

Leituras em HML v45 reproduziram dois HTTP 500 nas perguntas da baseline, traces `71390c50-7438-4b38-baed-71a1f468c996` e `f6fb614e-7d4b-44a3-b44b-952817306301`. O controle curto retornou cinco resultados. O adaptador mapeia falha upstream sem expor o corpo e os logs disponíveis não trouxeram correlação suficiente para distinguir SQL, timeout ou transporte. Sem snapshot imutável, não se conclui regressão de ranking. Nenhuma escrita ou mudança de contrato MCP foi feita. O teste integrado novo utiliza autorização sintética e banco descartável.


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
| Onde roda? | O runtime consolidado, incluindo OAuth/PKCE, REST interno e `/mcp/` customizado no Worker, está em dois projetos Sites independentes: Produção e Homologação. A publicação mais recente registrada para Homologação é a v8; smokes anônimos passaram, mas o cliente ainda não foi validado autenticado. Na Produção v134, `has_mcp=true` confirma que a integração MCP nativa do Sites foi provisionada; o endpoint customizado `/mcp/` continua como runtime Worker. A audiência atual reportada pela API Sites é `public`, preservada. O antigo servidor autônomo `source-bundle` foi removido da árvore de código. |
| Qual é a regra de segurança? | Não mutar tickets; não expor segredo/PII; não publicar sem confirmar manifesto e deployment. |
| Qual é a fonte semântica? | YAML legível + snapshot JSON validado; grupos semânticos têm papéis separados. |
| O que está estabilizado? | Fases 0–2, 3A, 3B e implementação de 3C, conforme o estado/evidência de cada seção. |
| Qual é o estado do feedback/autodiagnóstico? | PR #21 integrada em `main` no merge commit `8b5bdde81417c40d3bb40355b91392b22910b522`; Sites v106 publicada com sucesso (deployment `appgdep_6ad9bda83660819188560a8dbc8d1d27`, fonte Sites `6aeb37b2af573e34c209398153af4e32448feec0`). Build e 10 testes passaram. Smokes live confirmaram `/privacy` e `/terms` em 200, `/api/admin/feedback` sem sessão em 401, `POST /mcp/` sem token em 401 `invalid_token` e metadados OAuth em 200. `/admin/feedback` redireciona para login sem sessão. Captura permanece desligada; Cron ativo, ainda sem execução registrada. Falta validação autenticada e piloto após designação do contato organizacional e revisão dos textos públicos. O helper Sites teve falha no Windows para resolver npm/tar; o pacote foi produzido pelo empacotador oficial após o build bem-sucedido. Ver [`../../docs/architecture/feedback-and-self-diagnosis.md`](../../docs/architecture/feedback-and-self-diagnosis.md). |
| O que ainda precisa ser confirmado? | A API Sites confirma a versão 6 publicada e o smoke sem bearer confirma 401 OAuth; isso não prova a sessão do cliente. Após reconectar o ChatGPT, confirmar discovery/lista de todas as ferramentas e executar uma consulta somente leitura `work_process_search`. Seguem pendentes o ciclo de proposta/aprovação e o teste multi-analista, que depende de Supabase isolado; nenhuma escrita foi feita na base atual. A audiência reportada como `public` precisa ser alinhada ao propósito de Homologação por decisão do proprietário, sem mudança automática neste deploy. |
| Qual o próximo caminho? | A baseline pré-reranking e seus resultados estão em [`infra/supabase/evaluations/knowledge-search-baseline-2026-10-22.md`](../../infra/supabase/evaluations/knowledge-search-baseline-2026-10-22.md); o conjunto adjudicado v1 está em [`infra/supabase/evaluations/knowledge-search-v1.md`](../../infra/supabase/evaluations/knowledge-search-v1.md). O reranking não mostrou ganho geral; próximos passos de busca estão no dossier Supabase. |
| O que nunca inferir? | Commit ≠ merge; merge ≠ deploy; deploy ≠ manifesto ativo; teste local ≠ produção. |

### Remoção de documentos legados da árvore ativa — 2026-12-13

Por solicitação do usuário, `CONVERSA_LEGADA.md` e `legado/README.md` foram removidos da árvore ativa. Seus conteúdos continuam recuperáveis no histórico Git anterior a esta alteração. O contexto normativo e operacional permanece em `AGENTS.md` e neste dossiê; não depende da exportação antiga da conversa.

### Classificação das informações deste dossiê

- **Fato de estado:** commit, branch, versão, PR, saída de teste ou URL explicitamente observada.
- **Decisão:** escolha do usuário ou regra consolidada com motivo.
- **Contrato:** entrada/saída/invariante que não pode regredir.
- **Histórico:** ordem de prompts, testes e correções.
- **Planejamento:** trabalho futuro ainda não implementado.
- **Lacuna:** item que precisa de confirmação; não preencher por inferência.

## Resumo canônico atual

**Estado operacional após PR #174 — 2026-12-16:** PR #174 foi integrada em `main` (`e3ac2433622f7716d7d72ced0fbab5124200c0fd`) e publicada em Homologação v12 (`appgdep_6b21dcea7d508191bdc9354e01e5a261`, Sites source `2f49d0ea7ba4104474a2e8e5d1288b01f3df850b`). Health check autenticado confirmou scopes, D1, Movidesk e conectividade Supabase; três consultas sintéticas — `work_process_get_proposal`, `work_process_get` e `knowledge_get_record` — retornaram indisponibilidade. O health check não prova existência das RPCs. As sete migrations da PR não têm aplicação remota comprovada; o ledger remoto não foi consultado nesta atualização. HML usa a única base Supabase Beta de Produção. Nenhuma migration, consulta com dado real ou escrita foi realizada. Smokes HTTP direto foram inconclusivos (403 GET/406 POST); UAT Codex Windows/ChatGPT Web segue pendente. Ver também os dossiers [Supabase](../../infra/supabase/DOSSIER.md) e [Sites](../../docs/components/sites.md).


**Produção v133 — 2026-12-14:** após publicação da capability MCP da PR #147, o Site Produção recebeu a versão 133, fonte Sites `c7f116bd9b78ea405cf9529cde48a508f883dca7`, derivada do runtime da `main` no SHA `af7870a9f36252329b7e408a005771830f6dc9c3`. Deployment `appgdep_6b207047e7d081919764f5c8593140ef` terminou `succeeded`; audiência `public` e env revision 18 foram preservadas. O controle Sites reporta `has_mcp=true` e a conexão nativa foi provisionada. Metadados OAuth e Protected Resource responderam 200; POST anônimo em `/mcp` respondeu 401 com challenge Bearer. A conexão MCP de Produção existente solicitou reautenticação em `knowledge_list_sources`; não houve teste autenticado de catálogo/ferramenta, nem mudança de variável, dado Supabase ou ticket. O runtime foi sincronizado sem remoções; build Vinext passou. O `npm ci` do checkout isolado reportou 31 advisories (1 baixa, 16 moderadas, 14 altas), sem fix automático.


**Texto redundante na lista de permissões — PR #142 integrada (2026-12-14):** removidas da UI de contas autorizadas as frases de que o token recebe somente os escopos solicitados pelo ChatGPT e de que todos os escopos são habilitados automaticamente para master. Rótulos dos escopos, indicação de conta/token, travamento dos controles master e concessão de scopes no backend permanecem. O teste estrutural exige a ausência das duas frases e preserva a indicação acessível de escopo master permanente. `node --test tests/rendered-html.test.mjs` passou 22/22 e `git diff --check` passou; Quality checks CI #305 passou em 8/8 jobs, e o Revisor não encontrou bloqueadores. PR [#142](https://github.com/gmtth/beta-all/pull/142) foi mesclada por squash em `main` no SHA `a5656281c66f31f5eaed7387e52b9da2db1727ba`, confirmado como ancestral da branch remota. O Site não foi publicado nesta tarefa.

**Fila de feedback/autodiagnóstico em foco único — PR #141 (registro inicial) (2026-12-14):** o panorama mantém os totais e divisões por categoria, nível e origem, enquanto a investigação apresenta um grupo por vez com posição, navegação anterior/próxima, progresso e carregamento sob demanda dos eventos. A gestão de histórico por analista fica recolhida em um disclosure separado; correção, revisão, resolução, descarte, confirmação/remoção de agrupamento e exclusões com confirmação mantêm os mesmos contratos. A nova regressão Playwright cobre navegação entre grupos, carregamento da próxima página de 25, carregamento sob demanda dos eventos, ações preservadas e viewport estreito. `npm run test:admin-browser` passou 12/12; `npm test` passou build Vinext e 22/22 testes renderizados; `npm run typecheck`, ESLint focado e `git diff --check` passaram. O commit de implementação `e187c8127bb0d724ff7b4f3d367463daaf66c456` e a atualização documental `d5392ff4c6f5d7f2c60a2dfed12e72fb3f482ac9` estão na branch `codex/admin-feedback-review-ux`, PR [#141](https://github.com/gmtth/beta-all/pull/141) teve CI 8/8 no head 9d43e9a antes da reconciliação documental. Próximo passo: concluir CI/revisão e, após publicação autorizada, conferir a UI autenticada sem alterar registros.

**Fila de propostas de processos — verificação autenticada em Produção v131 (2026-12-14):** PR #138 foi integrada e publicada; em uma aba autenticada do painel master confirmei uma proposta por cartão, indicador `1 de 3` e o placeholder `Ex.: 999 - Cenci`. A verificação foi somente leitura; nenhuma proposta foi submetida, editada, aprovada ou recusada. Isso resolve a pendência operacional de validação autenticada descrita anteriormente; detalhes de commit, versão e deployment permanecem no histórico da PR #138 e na PR documental #140.

**Correções após diagnóstico de ferramentas — PR #128 integrada (2026-12-14):** a PR #128 foi mesclada por squash em `main`, SHA `8588e2a3cbdd978fdeaf88f91bbf9ff84288059a`; a CI `Quality checks` passou (run `49313821068`) e o GitHub confirmou `main` no SHA integrado. O patch normaliza IDs numéricos de `beta.source_system`; omite `processTitle` de `work_process_search` e do Resource MCP; recusa pesquisas de pessoas/serviços sem critério seletivo, inclusive `active` sozinho; e fixa por regressão que `status` em `movidesk_search_tickets` é encaminhado literalmente, “Aberto” não é alias e omitir status não restringe resultados. Suíte TypeScript local: 299 aprovados, 0 falhas, 1 integração preexistente ignorada; typecheck, build Vinext, catálogo semântico e `git diff --check` passaram. A checagem ESLint focada encontrou regras `no-explicit-any` nos arquivos examinados, sem evidência de falha nova atribuível ao patch. Nenhuma chamada ou escrita remota foi feita. Produção ainda não foi publicada nem validada após esta integração; Homologação legada não foi usada.

**Verificação autenticada de Produção e gates das ondas 12/14 (2026-12-14):** Sites informou a versão 130 do Site `appgprj_6a7e4b46e0488191bf0e58066ab738d6`, deployment `appgdep_6b20279ecb9881919231756ece4fba7d` (`succeeded`), fonte Sites `d2446da22fa8dc9feafe45f090e48241de0bbb1d`, revisão de ambiente 18 e audiência `public`. Essa versão já estava publicada quando a verificação foi feita; esta sessão não publicou nem alterou o Site. Depois do deployment, a conexão MCP autenticada de Produção respondeu a `knowledge_list_sources` com quatro fontes: Movidesk, ClickUp, Documentos administrativos e Processos de trabalho. Isso confirma uma chamada autenticada de leitura, mas não a lista completa de ferramentas, `resources/list`/`resources/read`, notificações de assinatura, cancelamento ou reconexão do cliente. A interface de ferramentas disponível nesta sessão não expõe chamadas MCP genéricas para `resources/subscribe`, `resources/unsubscribe` ou escuta de notificações. Sites reportou `automations: []`; esse campo descreve tarefas agendadas do Site e não comprova se há Cron Trigger do Worker. Nenhuma API de configuração de Cron do Worker está disponível no conector Sites usado nesta sessão; portanto a configuração e uma execução real de `scheduled()` permanecem não verificadas. `has_mcp=false` continua descrevendo a integração nativa MCP do Sites, não a rota customizada `/mcp/`.

**Histórico da #139 antes da #145** — **Alta — verificar limpeza de Tasks em Produção:** código prevê o handler `scheduled()` e a limpeza oportunista, mas não foi possível confirmar nem configurar Cron Trigger pela API Sites disponível. Inspecionar o painel/control plane do Worker; concluir somente após confirmar o cron `*/1 * * * *` associado ao Site e observar uma execução/limpeza sem alterar dados de negócio. Não confundir tarefas agendadas de conteúdo do Sites com Cron do Worker.

A #145 removeu o handler agendado e substituiu esse requisito pela limpeza oportunista.

**Reteste de Produção fornecido pelo usuário (2026-12-14, aproximadamente 12:00):** `knowledge_list_sources({})` repetiu `invalid_backend_response`; o catálogo observado ainda expunha `processTitle`. O relatório não expôs versão do servidor, deployment nem resposta bruta do Supabase. O horário precede a integração de #128 às 12:20, e o deployment v128 registrado acima usa o SHA `4b22dbfe76373c9bccc6b4bdb0ab9b0f65fa42d5`: nesse código, o parser aplicava `safeText` ao ID numérico de `beta.source_system` (`smallint`), causando rejeição da linha. A normalização para ID numérico e a remoção de `processTitle` do contrato público entraram em #128; portanto, o reteste é compatível com esse defeito anterior e não contradiz a correção integrada. Ainda falta publicar a correção em Produção e repetir a leitura para confirmar o resultado real.

**Diagnóstico sanitizado de respostas inválidas do inventário (PR #131 aberta, 2026-12-14):** a validação agora mantém o diagnóstico externo `invalid_backend_response` e acrescenta somente um motivo fechado (`invalid_json`, `unexpected_shape`, `response_limit_exceeded`, `invalid_row`, `missing_identifier` ou `invalid_response`), sem incluir o corpo ou valores da resposta do provedor. Isso permite localizar qual classe de formato falhou se a resposta voltar a ser incompatível. A suíte MCP padrão passou 197/197, zero falhas e zero skips; typecheck, build Vinext, validador semântico e `git diff --check` passaram. ESLint focado terminou com 10 ocorrências preexistentes de `no-explicit-any` em scaffolding/testes/assinaturas dos arquivos examinados; esta mudança não adiciona `any`. Nenhuma chamada autenticada, escrita ou publicação remota foi realizada nesta etapa. A causa do erro de Produção v128 é explicada pelo caminho do ID numérico no código publicado à época, mas o retorno bruto do Supabase não foi capturado; a confirmação operacional ainda exige publicar as correções integradas e repetir `knowledge_list_sources` e o catálogo autenticado em Produção.

**Produção v128 — marco após PRs #124/#125/#126 (2026-12-14):** PRs integradas; SHA confirmado de `main`: `4b22dbfe76373c9bccc6b4bdb0ab9b0f65fa42d5`. Site de Produção recebeu v128, deployment `appgdep_6b1ff31f5ef481919069851517248cff`, fonte Sites `ba4ca990c7f7b27c391b20978653d6b5aa5a2675`, revisão de ambiente 17. Foram feitos somente smokes anônimos; autenticação OAuth no cliente e catálogo/chamada autenticada no ChatGPT seguem pendentes, portanto disponibilidade funcional ao cliente não está confirmada. A audiência observada é `public` e não foi alterada; `has_mcp=false` significa apenas que o Site não declara integração MCP nativa e não invalida `/mcp/` customizado do Worker. A resposta da ferramenta `get_site` incluiu um campo bearer e o valor apareceu no retorno; ele não foi usado nem copiado intencionalmente para estes dossiers. Recomenda-se avaliar e, se aplicável, rotacionar o valor pela plataforma.

**Registro de Homologação v8 após PR #115 (2026-12-14):** a PR [#115](https://github.com/gmtth/beta-all/pull/115), head revisto `74fb545de901d4c23726e12de184775747e5cfa7`, foi integrada por squash em `main` no SHA `f26a3a9a4c44dfacecdc7246f4784d5587ea7aa8`. CI da PR passou 8/8 jobs, incluindo integração MCP/Supabase isolada; o GitHub não reportou workflow pós-merge para o SHA integrado. A publicação foi feita somente no Site Homologação `appgprj_6b1d6e73142c8191b258adbbe464b01e`: versão 8, deployment `appgdep_6b1feb9b532c8191aa097bb36c8f7eff` (`succeeded`), URL `https://beta-mcp-homolog.thngrns.chatgpt.site`, fonte Sites `895ce31478991288db193b6369717bc282b870a3`, revisão de ambiente 10. Dry-run/sync: 105 arquivos copiados, 0 remoções, 4 URLs ajustadas; build Vinext passou. Smokes anônimos: OAuth authorization-server e Protected Resource Metadata (raiz e escopo `/mcp`) 200; `/mcp/` com initialize sem bearer 401 JSON `invalid_token` e challenge Bearer; `/` 307 para login. Não houve catálogo ou ferramenta autenticada no ChatGPT. Sites reporta audiência `public`, preservada sem alteração, embora a descrição textual do Site diga “privado”. Naquele momento, Produção ainda constava como v127/deployment `appgdep_6b178a69cbdc81919c0bca46764f9c89`; esse estado foi superado pela publicação v128 registrada acima. A PR #124 foi integrada posteriormente, junto às PRs #125/#126. Ondas 12 não implementada e 14 parcial; aceitação da fase segue condicionada a completar essa capacidade e os smokes autenticados do cliente. Ver histórico em [`docs/components/sites.md`](../../docs/components/sites.md).

**Visualização de falhas do Worker (integrada e publicada em Homologação v7, 2026-12-14):** a seção recolhível “Logs do Worker” fica ao final do painel master, consultando `/api/admin/worker-logs`. A tabela D1 dedicada guarda classe de rota, método, status HTTP, duração, categoria segura e horário; não persiste URL/query, cabeçalhos, payload, identidade, IP ou mensagem de exceção. A interface apresenta até 100 falhas e contagens agregadas dos últimos sete dias. `mcp_tool_events` e sua retenção de 90 dias não foram alteradas. Corte/expurgo ocorre em novas gravações ou consultas; sem uso do Worker, remoção física pode atrasar além de sete dias, conforme aviso. O aviso atualizado exige aceite `2026-12-13-v4`. Testes locais registrados antes da integração: suíte 232/0/1 ignorada, foco D1/Worker/UI 35/35, typecheck, build Vinext, validador semântico e lint direcionado; lint geral do painel manteve achado preexistente `react-hooks/set-state-in-effect`. CI pós-merge #195 retry passou 8/8. Publicação homolog v7: deployment `appgdep_6b1f47a98ff48191919c90b0ff787226`, fonte Sites `35f3ed3813ded814aed0c3bad40bdbcd19e0de47`, URL `https://beta-mcp-homolog.thngrns.chatgpt.site`, env revision 10. Smokes de raiz/OAuth/protected-resource passaram e MCP anônimo respondeu 401 com challenge; ainda não se verificou o painel de logs autenticado, incluindo 403 para não-master. Produção, env vars, D1 e Supabase não foram alterados.

**Evolução dos detalhes dos Logs do Worker — commit local `f1d5b8b` (2026-12-14):** por aprovação do usuário, o painel passa a mostrar caminho da rota sem query, tipo da exceção e até quatro quadros de localização da pilha; remove a primeira linha da stack, redige padrões reconhecidos de identificadores/credenciais e não captura corpo, cabeçalhos, identidade ou IP. O D1 atualiza a tabela existente de forma idempotente na primeira utilização do Worker; a janela de sete dias e o limite de 100 eventos permanecem. O texto de privacidade informa que a redação é heurística e que nem toda informação sensível pode ser reconhecida; a versão de aceite passa a `2026-12-14-v5`. Após sincronizar o ajuste paralelo da main `226f000`, passaram regressões de Logs/UI/OAuth/renderização (36/36), MCP Tasks/Worker integrado (31/31), typecheck, build Vinext, ESLint direcionado e `git diff --check`. `npm ci` reportou 31 vulnerabilidades no grafo de dependências (1 baixa, 16 moderadas, 14 altas), sem correção automática. PR e publicação ainda pendentes; Produção e Homologação permanecem inalteradas.

**Busca de tickets por período (PR #123 integrada em `4ff00ce7e3d06f1795174e6be9bc454f55a71789`, 2026-12-14):** `last_update` agora converte o alias legado em filtro de dia único (`from_date` e `to_date`) quando usado sozinho; intervalos usam ambos os limites explícitos e o `date_field` escolhido. A descrição/schema explicam que `include_past` escolhe somente `/tickets/past` ou `/tickets`, e que período atravessando a divisão aproximada de 90 dias exige duas consultas e combinação sem duplicatas. Não se mudou o padrão para arquivo histórico, pois isso excluiria tickets atuais. A cobertura adicionada verifica intervalo, campo de data, modo histórico, alias e descrição. O dossier anterior registrava suíte MCP 143/143, typecheck, build Vinext, validador semântico e `git diff --check`; o CI pós-merge e a chamada específica do usuário não são afirmados sem evidência atual.

**Falha de conexão ChatGPT — correção integrada e publicada em Homologação (2026-12-13):** logs read-only anteriores mostraram OAuth concluído (`POST /oauth/token` 200), seguido por chamadas do cliente `openai-mcp/1.0.0` a `POST /mcp/%E2%81%A0` com `server/discover`/protocolo `2026-07-28`, que recebiam 404. O runtime rejeitava `server/discover` e não reconhecia o sufixo invisível U+2060 no caminho. PR #112 (`59567b2061c6ef39943956198ccbf5be4a1e3f14`) habilita MCP 2026-07-28 na rota canônica, normaliza somente esse sufixo, devolve metadados OAuth path-scoped com recurso canônico e expõe o catálogo existente pelo transporte moderno, preservando Streamable HTTP legado. Regressões sintéticas verificam descoberta, 17 ferramentas/scopes mínimos, autenticação, metadados e negação de chamada sem scope (sem escrita): 208 testes passaram, 0 falhas e 1 integração isolada foi ignorada; typecheck/build passaram e CI #168 aprovou 8/8. Homologação v6 foi sincronizada pelo fluxo dedicado (94 arquivos, 0 remoções, 4 URLs ajustadas), fonte Sites `69c455c60fe311d02e9fce9fcde4b316e259a885`; build Vinext passou. Deployment `appgdep_6b1f1168feb081918a6ec6fca32da54d` (`succeeded`), revisão de ambiente 10. Smokes diretos: raiz, OAuth metadata e as duas variantes protected-resource responderam 200; `POST /mcp/` moderno sem bearer respondeu 401 JSON `invalid_token` com challenge do recurso. Isso confirma roteamento e proteção, não o catálogo autenticado. A API Sites agora informa audiência `public`, divergente da descrição e do registro prévio privado; preservou-se essa configuração sem alterá-la. `has_mcp=false` significa ausência da integração MCP nativa Sites e não invalida a rota customizada testada. Nenhum OAuth autenticado novo, chamada ChatGPT, teste de escrita, mutação Supabase ou operação Movidesk ocorreu; aguarda reconexão do usuário.

### Registro histórico: tentativa OAuth PR #110

**2026-12-13 — evidência de conexão customizada, deployment v4 (histórico):** numa configuração ChatGPT separada para Homologação, o consentimento terminou em `POST /oauth/authorize` HTTP 302, mas o cliente informou que não conseguiu confirmar a conexão. Os logs observados continham esse POST, sem `POST /oauth/token` ou requisição a `/mcp/`. A explicação de que a borda privada bloqueou a troca backend-to-backend foi apenas hipótese, não uma causa confirmada. `has_mcp=false` refere-se à integração MCP nativa do Sites e não diagnostica a rota customizada. Não houve alteração de audiência, autorização ou dados, e Produção não foi tocada. O resultado não comprova que o código atual reproduz a falha; a evidência original está na [PR #110](https://github.com/gmtth/beta-all/pull/110).

## Revisão de capacidades e metadados MCP — 2026-12-13

**Plano da fase aprovado para decomposição — 2026-12-13, escopo atualizado em 2026-12-14:** a fase contém 15 ondas. A decisão inicial tratava as ondas 8–15 como opcionais; o usuário autorizou implementá-las nesta fase. Cada onda tem MVP, limites, dependências, critérios de aceite e expansão posterior. A aprovação não autoriza publicação; estado, evidências e gates ficam neste dossier e no [plano executável](../../docs/plans/iris-mcp-capability-evolution.md).

**Ondas 8–10, 13 e 15 — implementação local na PR #115 (2026-12-14):** ondas 8–10 foram implementadas no commit `5be1d24d14094d090166bc9f7e07a0219f277fd5`: template/resource somente leitura de processos gerais aprovados com `knowledge:read` revalidado; prompt MCP genérico orientado por evidências sem duplicar skills nem consultar stores; completion limitada a quatro categorias fixas e não sensíveis. A suíte MCP passou 176/176, typecheck/build e lint focado passaram nesse commit. O commit `fb67da086aef14fdac3d932040ff5685f3441f6c` adiciona paginação moderna (Onda 13), com cursor versionado, hash do catálogo completo e teste sintético de 237 itens, e o ícone aprovado em `serverInfo` (Onda 15). Nesse SHA, suíte 178/178, typecheck/build e lint focado nos arquivos novos passaram; lint incluindo `worker/mcp.ts` aponta quatro `any` preexistentes (linhas 71/76), fora do escopo. CI #233 passou em 8/8 jobs. A paginação não afeta a lista legada. PR #115 foi integrada na `main` pelo merge commit `f26a3a9a4c44dfacecdc7246f4784d5587ea7aa8`; a CI pós-merge não foi confirmada neste registro. A validação autenticada no ChatGPT/Homologação segue pendente.

**Onda 11 — elicitation para esclarecer busca vazia (implementação local, 2026-12-14):** `work_process_search` moderno solicita um detalhe quando a fonte responde com sucesso, mas sem resultados, e o cliente declara `elicitation.form`. A resposta validada é acrescentada à consulta refinada, sem persistência; sem capability, a resposta indica fallback conversacional. `tests/oauth-mcp-local-runtime.test.ts` cobre pedido, reconsulta, fallback, cancelamento e ausência de escrita por RPC sintética. Suíte indicada passou 179/179; typecheck, build e lint focado passaram. CI #234 passou 8/8 no SHA `6a4d0de`; `git diff --check` passou. Falta resposta malformada explicitamente testada, revisão independente e confirmação no ChatGPT; onda não formalmente aceita.

**Ondas 12 e 14 — PR #134 e correção #135 integradas (2026-12-14):** PR #134 foi mesclada por squash no SHA `9060357cf2ee8c6542b9fbd8c4e5256f9b55eb9f`; PR #135 corrigiu o teto de fingerprints e foi mesclada por squash no SHA `22ca6aff6247115ed59323450312b8f59149d4b5`. As CI #283/#288 passaram 8/8. Onda 12: Tasks `2026-07-28` para `movidesk_detect_recurrent_issues` somente com capability por chamada, estado isolado em D1 por `user_id + resource`, reautorização OAuth em consulta/cancelamento, pedido até 100 KB, resultado até 1 MB, lease retomável de 10 s e limite de três tasks imposto por INSERT condicional atômico. A task fica logicamente indisponível após 15 minutos. **Decisão operacional atualizada em 2026-12-14:** a pedido do usuário, não configurar Cron no Site; remover payloads vencidos quando chegam chamadas de Tasks e depois que um evento de ferramenta MCP é registrado. Quando não há tráfego, a remoção física espera a próxima chamada/evento, mas a task expirada já não pode ser consultada. Sem capability, o caminho síncrono continua; cancelamento transmite `AbortSignal` ao upstream. Onda 14: `resources.subscribe` é anunciado; `subscriptions/listen` do resource de processo requer `knowledge:read`, usa bus D1 entre isolates e renova URI em memória enquanto houver listener. D1 mantém somente fingerprints HMAC (sem conteúdo/URI legível), sem TTL temporal e com limite estrito de 500 URIs; regressão 501→500 e teste com relógio avançado após 6 minutos passaram. Testes wire cobrem discovery, negação sem scope, acknowledgement e notificação. A suíte MCP local no head antes do ajuste final passou 301, 0 falhas e 1 integração isolada ignorada; teste focado final passou 3/3, e CI #283/#288 passaram 8/8 incluindo testes completos, build, typecheck e integração MCP/Supabase. Não houve publicação em Homologação ou Produção. Pendências: validar a limpeza oportunista em Hml, smoke autenticado no host MCP real e teste wire explícito de unsubscribe/reconexão.

**Registro histórico anterior a esta PR — Onda 14:** a versão com `InMemoryServerEventBus` estava restrita ao processo e a Onda 14 era parcial. A implementação corrente usa D1, descrita na entrada atual acima; a detecção ainda depende de nova leitura e não existe evento push de aprovação vindo do Supabase.

**Registro histórico anterior a esta PR — Onda 12:** o runtime Tasks ainda não existia porque o SDK moderno não o implementa. O adaptador HTTP e o store D1 corrente estão descritos acima; validação pelo host e aceitação formal continuam pendentes.

**Contrato mínimo reutilizável para novas ferramentas — 2026-12-14:** consolidada em `mcp/movidesk/AGENTS.md`, na seção “Contratos das ferramentas”, a tradução das ondas 1–7 em checklist para cada ferramenta nova: operação não duplicada e nome/ordem estáveis; título, descrição, schemas e annotations corretos no JSON wire; scope mínimo aplicado no backend por chamada; resultado vazio distinguível de invalidez/falha/fonte indisponível; limites e truncamento; sanitização e proteção de dados; matriz MCP positiva/negativa sem efeito não autorizado. Para escrita, aplicam-se intenção, autoria, idempotência e revisão humana conforme o fluxo. As ondas 8–15 estão autorizadas nesta fase; suas capacidades não são requisito automático de cada ferramenta nova. Teste novo/fortalecido em `tests/tool-security-schemes.test.ts` valida o inventário explícito das 17 operações, scopes wire, títulos/descrições, schemas de entrada/saída e os valores de annotation esperados por tipo de operação, além da igualdade dos demais metadados wire e SDK. `tests/oauth-mcp-local-runtime.test.ts` já protege descoberta/identidade, ordem, cache privado, scopes e paridade moderno/legado. Execução focada e suíte MCP indicada: 26/26 e 142/142 testes passaram em 2026-12-14. Nenhuma Homologação, Produção, credencial ou fonte remota foi acessada.

**Onda 2 — identidade estável e versão central (implementação local em 2026-12-13):** o runtime agora usa `MCP_SERVER_INFO` centralizado em `worker/mcp-identity.ts` para o handler legado, registro do catálogo e servidor moderno. A identidade pública passa a `iris-mcp`; a versão existente `1.1.0` foi preservada. `tests/oauth-mcp-local-runtime.test.ts` verifica `serverInfo` no `_meta["io.modelcontextprotocol/serverInfo"]` moderno e o handshake legado via cliente SDK. Suíte completa: 232 aprovados, 0 falhas, 1 ignorado; typecheck e build passaram. ESLint isolado do arquivo novo e do teste pendente; ESLint também sobre `mcp.ts` encontra quatro `any` preexistentes nas linhas 67/72, fora do diff. CI e smoke visual/autenticado após deployment ainda pendem; nada foi sincronizado ou publicado. ID do cliente OAuth, host/URL, scopes, ferramentas e resource permanecem inalterados.

**Onda 3 — metadados completos das ferramentas (testes locais ampliados em 2026-12-13):** `tests/oauth-mcp-local-runtime.test.ts` agora confere no JSON `tools/list` moderno as descrições, schemas de entrada/saída, estrutura booleana das annotations presentes e os 17 scopes mínimos. Inicializa também cliente SDK legado autenticado com fixture sintética e compara, para cada uma das 17 ferramentas, `name`, `title`, `description`, `inputSchema`, `outputSchema`, `annotations`, `_meta` e `securitySchemes`, preservando campos que cada contrato realmente publica. O teste focado passou 13/13; suíte completa 232 aprovações, 0 falhas e 1 integração isolada ignorada; typecheck, build, ESLint do teste e `git diff --check` passaram. Sem alteração de runtime. CI, revisão e smoke do cliente em Homologação continuam pendentes; nenhum dado remoto foi usado.

**Onda 4 — escopos mínimos e enforcement (implementação/testes locais em 2026-12-13):** o wire moderno e legado já compara as declarações `securitySchemes` das 17 ferramentas contra a tabela de scopes esperados; `instrumentToolUsage` deriva o enforcement desses mesmos schemes. `tests/oauth-mcp-local-runtime.test.ts` amplia a regressão com token read-only tentando enviar proposta, importar chamado e registrar feedback: cada operação devolve `insufficient_scope` com o scope correto, sem requisição Movidesk nem RPC/gravação Supabase. Casos positivos de leitura Movidesk/busca de conhecimento/proposta e bloqueio por falta de `knowledge:read` já são cobertos pela integração local; testes unitários cobrem os caminhos de importação e feedback. Teste focado 13/13; suíte completa 232 aprovados, 0 falhas e 1 integração isolada ignorada; typecheck, ESLint do teste e `git diff --check` passaram. CI da PR no commit anterior `01679d9` concluiu com sucesso (Quality checks, run #177); o novo commit ainda precisa de sua execução. Smoke no ChatGPT/Homologação pendente; nenhum deploy ou acesso remoto foi feito.

**Onda 5 — OAuth e Protected Resource Metadata (contratos verificados localmente e metadados públicos lidos em Homologação em 2026-12-13):** GETs anônimos a `/.well-known/oauth-authorization-server` e `/.well-known/oauth-protected-resource` do Site Homologação responderam HTTP 200. Os corpos informam issuer/endpoints do próprio host, code + refresh grants, PKCE S256, client ID `movidesk-mcp-app`, `offline_access` somente em scopes do servidor de autorização e os quatro scopes funcionais no recurso MCP. `oauth-auth-challenge.test.ts` compara integralmente os dois objetos gerados, e `oauth-mcp-local-runtime.test.ts` verifica o Protected Resource Metadata servido pelo Worker com recurso canônico e scopes exatos. O fluxo OAuth sintético ponta a ponta já exercita PKCE, consentimento, troca por token, ferramenta autorizada, scope reduzido e falhas de token/resource/conta/consentimento nos testes de principal, Workerd e grants. Suíte completa: 233 aprovados, 0 falhas, 1 integração isolada ignorada; typecheck, ESLint dos testes e `git diff --check` passaram. CI #180 concluiu com sucesso (8/8 jobs) no commit `80640f3`; a primeira execução do job de Supabase isolado falhou antes dos testes por colisão transitória na porta 54322, mas o retry isolado passou. O aceite final da Onda 5 continua pendente até reconexão e uma ferramenta autorizada pelo ChatGPT em Homologação; nenhum token ou operação autenticada remota foi usado.

**Onda 6 — respostas estruturadas, vazio, erro e parcial (correção local parcial em 2026-12-13):** listas de Movidesk diferenciam vazio válido de formato inválido e indicam `truncated` quando a página atinge o limite; busca por conteúdo e similaridade sinalizam limite possível, e recorrência expõe `hasMore` além dos metadados de truncamento da amostra. Lookup individual de ticket normaliza o objeto direto da rota em `results` quando há ID/protocolo, preservando falha para objetos sem identidade. Ticket vazio, coleção inválida, falha upstream e enriched parcial têm respostas/códigos sanitizados; nenhum corpo upstream bruto é devolvido. Fontes e busca lexical do conhecimento agora usam lookahead para indicar `truncated`, rejeitam fonte sem identificador e separam formato inválido de base indisponível. O limite de conhecimento permanece em 10 por compatibilidade com a RPC Supabase; para página máxima cheia, `truncated` é conservador, pois a RPC não permite pedir o 11º item. Testes MCP pelo Worker cobrem erro de lista, conteúdo, similaridade, recorrência e busca por ID, inclusive sanitização. A suíte completa passou 260 testes, 0 falhas e 1 integração Supabase isolada ignorada; typecheck, build, validador semântico e `git diff --check` passaram. CI #191 no SHA `710cb2a` concluiu com sucesso. A Onda 6 permanece parcial: falta cobrir por transporte as classes típicas/vazias/indisponíveis/falha de todas as ferramentas e confirmar no ChatGPT a interpretação distinta de vazio/erro. Nenhuma chamada remota autenticada, publicação ou gravação foi realizada.

**Onda 6 — desafio OAuth para credencial Movidesk recusada (smoke local, 2026-12-14):** novo cenário em `tests/oauth-mcp-local-runtime.test.ts` retorna HTTP 401 sintético com `error=invalid_token` no upstream e confirma, pela chamada Streamable HTTP autenticada, `isError`, `mcp/www_authenticate` com o mesmo erro e `resource_metadata` canônico, ausência do corpo privado e que só a requisição sintética permitida foi feita. A regressão cobre upstream distinto de token inválido do próprio analista. O teste usa resposta fixa; nenhuma chamada Movidesk real foi feita. Smokes adicionais cobrem `movidesk_search_ticket_content` com correspondência, vazio e falta de escopo antes de consultar candidatos; `movidesk_list_open_tickets` com vazio/truncamento e filtros padrão de data/status; e rejeição wire de IDs inválidos nas ferramentas de ticket, timeline, resumo e classificação sem chamada à fonte. Worker+project-smoke passou 39/39; a suíte MCP recomendada passou 177/177; typecheck, validador semântico e `git diff --check` passaram. CI #214 passou 8/8 no commit anterior `a13cd69`; a execução para este novo commit ainda depende do push. A Onda 6 segue parcial, com as demais lacunas listadas em `## Próximos passos`.

**Onda 7 — ordem determinística e cache de catálogo (implementação local parcial em 2026-12-13):** o Worker agora marca todas as respostas POST em `/mcp/` como `Cache-Control: private, no-store` e `Pragma: no-cache`, inclusive o sufixo invisível usado pelo cliente; metadados públicos servidos por GET mantêm cache público curto. Testes de transporte verificam `tools/list` repetido, ordem idêntica no protocolo moderno e legado, e no-store em sucesso e 401 sem bearer. Typecheck passou; suíte completa: 260 aprovados, 0 falhas, 1 integração isolada ignorada; build, validador semântico e `git diff --check` passaram. Revisão independente não encontrou bloqueadores. Onda 7 segue parcial até prova no cliente real e teste de isolamento concorrente entre identidades/scopes; o runtime não habilita cache de respostas MCP autenticadas.

**Onda 7 — regressões de cache e identidade (validação local em 2026-12-14):** `tests/oauth-mcp-local-runtime.test.ts` agora exige `Cache-Control: private, no-store` e `Pragma: no-cache` nas respostas autenticadas de `server/discover`, `tools/list` moderno e lista legada via SDK. Duas identidades sintéticas com grants diferentes solicitam o catálogo simultaneamente; ambas recebem a mesma lista ordenada, e a identidade só com `knowledge:read` não pode chamar busca Movidesk nem disparar fetch externo. O teste focado passou 25/25; `npm run typecheck`, ESLint do teste e `git diff --check` passaram. Esse cenário valida a aplicação no Worker e a ausência de estado/cache MCP no processo de teste, não o comportamento da borda Sites nem o ChatGPT real; a prova autenticada do cliente continua pendente. Nenhum runtime, D1 remoto, Homologação ou Produção foi alterado.

**Onda 7 — smoke público da borda Homologação (2026-12-14):** GETs read-only a `/.well-known/oauth-protected-resource` e `/.well-known/oauth-authorization-server` responderam 200; o protected-resource trouxe `public, max-age=300` e o authorization-server `no-store, public, max-age=300`. POST anônimo de `tools/list` a `/mcp/` respondeu 401 com challenge `invalid_token`, `Cache-Control: private, no-store` e `Pragma: no-cache`. Isso confirma os headers da borda para metadados e desafio anônimo, mas não a lista autenticada do deployment atual. Nenhum token, dado de ticket, escrita, D1 ou Supabase foi acessado. O teste autenticado segue bloqueado porque a conexão Íris MCP (Homologação) desta sessão Codex pede reautenticação.

**Mudança de decisão e Onda 8 — Resources (2026-12-14; registro histórico):** o usuário pediu implementar as 15 ondas, substituindo a decisão anterior de tratar as ondas 8–15 somente como opcionais a avaliar/fechar sem código. O plano e o `AGENTS.md` do MCP foram atualizados: as oito ondas adicionais foram autorizadas nesta fase; consumo no ChatGPT continua gate separado e não será presumido. `worker/mcp-work-process-resources.ts` registra no servidor moderno o template `iris://work-processes/search/{query}`; cada leitura revalida `knowledge:read`, consulta somente itens aprovados e sem escopo de cliente, limita a resposta a oito resultados e sinaliza `hasMore`. A regressão pelo Worker usa fixture RPC sintética e confirma listagem do template, leitura aprovada, rejeição sem scope no wire e ausência de consulta Supabase quando negada. Suíte MCP indicada no `AGENTS.md`: 175/175; `npm run typecheck`, `npm run build` e `git diff --check` passaram; ESLint focado em teste e arquivo novo passou. A validação é local, ainda sem revisão independente/CI; não houve deploy, merge, acesso à base remota ou validação no ChatGPT.

**Ondas 9–10 — Prompts e Completion (implementação local, 2026-12-14):** o transporte moderno agora oferece o prompt `evidence-first-process-diagnosis`, com pergunta de entrada e instruções gerais para evidências, fatos/hipóteses, contexto faltante e conteúdo de origem não confiável; não replica uma skill nem lê dados ao ser listado/gerado. O argumento `area` tem completion limitado a quatro categorias genéricas fixas em português; não consulta nomes de clientes, pessoas, tickets ou outras fontes. O teste wire verifica `prompts/list`, `prompts/get`, `completion/complete` e ausência de consultas a stores para esses métodos. A suíte MCP completa passou 176/176; `npm run typecheck`, `npm run build`, ESLint focado e `git diff --check` passaram após estas duas ondas. Homologação e consumo pelo ChatGPT não foram verificados.

**Decisão de produto:** o MVP oferece um servidor MCP focado nas ferramentas atuais, com descoberta, autenticação e contratos completos. A especificação inclui capacidades opcionais fora das 15 ondas autorizadas; não é objetivo implementar toda a especificação. A matriz normativa, inclusive benefício, condições para o futuro e exclusões, está em [`AGENTS.md`](./AGENTS.md#contrato-de-capacidades-e-metadados-mcp).

| Grupo | Decisão | Benefício/justificativa |
|---|---|---|
| `server/discover`, Streamable HTTP moderno, `tools/list` e `tools/call` | **Obrigatório agora**; preservar legado apenas onde testado. | Permite ao host descobrir e invocar as 17 ferramentas autorizadas. |
| Identidade do servidor, versão, capabilities e metadados de descoberta/cache | **Obrigatório agora**, com objeto completo verificado no wire. | Permite identificar a Íris, negociar corretamente e evitar cache inseguro. |
| Metadados de ferramenta (`name`, `title`, `description`, schemas, annotations, `_meta` e extensões de autorização realmente consumidas) | **Obrigatório agora**; incluir ícones só se aprovados e suportados. | Melhora seleção, validação e apresentação sem conceder escopo amplo. `securitySchemes` é extensão do conector, não campo universal MCP. |
| OAuth/resource metadata, scopes mínimos, erros sanitizados, saída estruturada | **Obrigatório agora**. | Protege dados por ferramenta e torna autorização/falhas entendíveis ao host. |
| Resources/templates (onda 8), prompts (9), completion (10), paginação moderna (13) e ícone do servidor (15) | **MVP implementado localmente na PR #115; CI/revisão/aceite de cliente pendentes.** | Navegação segura de processos aprovados, fluxo genérico, filtros fixos, crescimento do catálogo e identificação visual. |
| Elicitation (11) | **MVP moderno implementado localmente na PR #115; CI/revisão/aceite de cliente pendentes.** | Pergunta única após busca vazia, resposta validada e busca refinada sem gravação. |
| Tasks/progresso/cancelamento (12) | **Autorizada nesta fase; ainda não implementada.** | Depende de estado isolado, operação longa útil, reautorização, cancelamento e retomada; ver plano da fase. |
| Notificações/assinaturas (14) | **Autorizada nesta fase; implementação parcial na PR #115, sem aceite.** | Detecção depende de nova leitura, bus é process-local e faltam wire, origem confiável de eventos e consumo compatível no host. |
| Roots, sampling e logging herdados; elicitation por URL; ícones por ferramenta | **Fora do escopo atual**. | Evita protocolos auxiliares sem necessidade e reduz duplicação/manutenção. |
| Imagem/áudio multimodais, MCP Apps e Skills sobre MCP | **Fora das 15 ondas; ideias exploratórias pós-fase**, sem decisão de implementar. | Imagem/áudio pode apoiar diagnóstico visual; MCP Apps pode apresentar evidências interativas; Skills sobre MCP pode alcançar clientes genéricos. Exigir caso de uso real, suporte do cliente, segurança, privacidade e ausência de duplicação. Rascunho no plano de evolução. |

**Evidência em código:** `worker/mcp.ts` atende duas rotas/transports: fluxo moderno com `createMcpHandler` e legado Streamable HTTP. O catálogo passa 17 ferramentas, schemas de entrada/saída, títulos, descrições, annotations e `securitySchemes` restaurados no wire. No fluxo moderno, `serverInfo` inclui o ícone de servidor aprovado; o catálogo atual de ferramentas não publica ícones individuais. Ondas 8–10 adicionam recursos, prompts e completion; Onda 13 pagina apenas o catálogo moderno quando excede 100 itens.

**Lacunas restantes da auditoria:** as assertions locais cobrem identidade moderna/legada e metadados públicos das 17 ferramentas entre transports. O ícone do servidor é verificado em discovery e no arquivo local; falta comprovar resposta HTTP do asset e exibição pelo host. Permanecem revisão semântica das annotations, capabilities/cache completos e comprovação de que o ChatGPT renderiza/consome os campos que anuncia.

**Limites da evidência:** as Ondas 2–5 têm verificação sintética local; a Onda 5 inclui apenas GETs públicos sem sessão ao metadata atual de Homologação. Isso não comprova autenticação/callback no ChatGPT, exibição da conexão ou uma ferramenta autenticada no cliente, compatibilidade universal, nem descoberta integral de capabilities/cache. A audiência `public` reportada pela Sites API continua divergente do caráter esperado e não foi modificada.

**Retirada da GPT Action — PR #111 integrada em 2026-12-13:** a rota de configuração, schema OpenAPI dedicado, endpoint REST exclusivo de busca textual e cliente OAuth legado foram removidos do runtime ativo. A rota `/api/tickets` e as ferramentas MCP foram preservadas; históricos e snapshots permanecem como legado. A suíte runtime MCP passou 204 testes, com uma integração Supabase isolada ignorada, renderização 21/21, typecheck, build e catálogo semântico. Cenários novos cobrem descoberta MCP, bloqueio sem `movidesk:read` e busca de sintoma sintético em interação. Testes positivos GPT Action foram removidos; permanecem apenas as regressões negativas de aposentadoria. PR #111 (`4084b18542f4fd858a866b7d2da069b45bd8867d`) passou CI pré e pós-merge em 8/8 e a versão 5 de Homologação foi publicada com sucesso; veja a evidência em [`docs/components/sites.md`](../../docs/components/sites.md). A página inicial, documentação e OAuth discovery foram verificadas em sessão autenticada; rotas legadas testadas deram 404. Não houve chamada MCP autenticada porque a conexão do app ChatGPT está desabilitada e não há token ativo. Nenhum dado Supabase foi alterado.

**Publicação mais recente após PR #97 (2026-12-08):** Produção está na versão Sites 127, deployment `appgdep_6b178a69cbdc81919c0bca46764f9c89` (`succeeded`), fonte Sites `0e09467320eb775f98af19b146d722a89fa22b47`, audiência pública e revisão de ambiente 15. Foram removidos somente seis assets públicos não usados; smokes read-only passaram para OAuth/OpenID/protected-resource (200), endpoint MCP anônimo (401), wireframe (200) e assets removidos (404). O controle Sites registra `has_mcp=false`; não houve chamada autenticada de ferramenta nem validação de conector nativo. Consulte [`docs/components/sites.md`](../../docs/components/sites.md) para o registro completo.

**Homologação após PR #106 (2026-12-12):** versão 3, deployment `appgdep_6b1dabe59fb08191bfccbc816bf78f8c` (`succeeded`), revisão de ambiente 8, acesso privado somente ao proprietário. A fonte Sites foi sincronizada da `main` no SHA `8ce30ee787d71c9ea50a06152db5543416dd5a14` e salva como commit `226139a736dc72a52968770199301161a75a2fcf`; build Vinext passou. Inspeção visual autenticada confirmou master e Movidesk `ONLINE`; health check autenticado de Supabase reportou credencial recusada e a lista read-only de processos reportou RPC sem permissão. A env secret está presente e mascarada, URL aponta à única base Beta de Produção, e nenhuma escrita foi executada. A conta master está sem `knowledge:write`, sem tokens ativos; ciclo MCP/entre analistas não executado. `has_mcp=false` refere-se à integração nativa Sites; a rota customizada `/mcp/` aparece no build, mas falta smoke com bearer válido. Ver [`docs/components/sites.md`](../../docs/components/sites.md).

**Homologação recriada e publicada (2026-12-12):** o novo Site `appgprj_6b1d6e73142c8191b258adbbe464b01e` está na versão 2, deployment `appgdep_6b1d74ce781081919075a5a53c8f2189` (`succeeded`), URL `https://beta-mcp-homolog.thngrns.chatgpt.site`, audiência privada limitada ao proprietário e revisão de ambiente 0. Build Vinext passou; fonte baseada no SHA integrado `31e4c6a9f3ddf332cfb0ada290543bbb03b97435`, commit-fonte Sites `14b2952c29458f91f7b0495cd520e8585c252e39`. O inventário encontrou zero variáveis configuradas. GETs anônimos à raiz e aos metadados OAuth retornaram 401 pelo acesso privado; não foram executados smokes autenticados, chamada MCP real ou testes de Movidesk/Supabase. O projeto anterior `appgprj_6b0979d5f1e081918325fab3e8b962c6` e suas versões são históricos separados; D1, segredos e versões não foram copiados. `has_mcp=false` não informa se a rota `/mcp/` customizada funciona. Evidências e procedimento em [`docs/components/sites.md`](../../docs/components/sites.md).

**Snapshot da configuração anterior à PR #106 (2026-12-12):** no deployment v2 `appgdep_6b1da0fa25ec8191ad1d9777d80e69c7`, revisão 8, as variáveis foram configuradas e `SUPABASE_URL` corrigida. O browser identificou uma primeira resposta de raiz desatualizada; com URL nova, mostrou conta administradora e Movidesk online. A consulta somente leitura do binding D1 `DB` confirmou `oauth_users` com a conta master ativa. `/api/admin/overview` respondeu como master; o health check fez GET ao endpoint Supabase e reportou `invalid_credentials`, sem dados retornados e sem alterações. A chave secreta permaneceu mascarada, sem confirmação do formato. Esse runtime antecedia o helper de chaves `sb_secret_` incluído na PR #106; depois da integração, Homologação v3 também continuou reportando credencial recusada, conforme o registro de [`Homologação após PR #106`](#homologação-após-pr-106-2026-12-12). Não foi alterada autorização nem feito teste mutável no Supabase.

**Ampliação da CI — validada em 2026-12-07:** `.github/workflows/quality.yml` inicia por PR, push em `main` e manualmente (`workflow_dispatch`); executa todos os testes Node `.test.mjs` do MCP (incluindo o layout de métricas que antes ficava fora), o spike MCP v2 em job separado, actionlint, os testes TypeScript, build/typecheck, testes e validadores do plugin, scripts do monorepo, migrations Supabase, lint SQL e pgTAP. No run #16, commit `c1ae240184d15496e7407656848ce1f8715383ca`, todos os cinco jobs passaram, incluindo actionlint e 15/15 asserts pgTAP. `supabase db lint` foi executado após as migrations no stack local efêmero, limitado a `beta,public`, e não encontrou erros; emitiu um aviso de variável não usada `v_edit_count` em `beta.review_work_process_proposal`. A declaração está em uma migration já aplicada e foi preservada; o lint bloqueia erros SQL, não esse aviso. A workflow não usa credenciais nem aponta para Produção. ESLint global segue fora do gate até reconciliar os problemas preexistentes registrados abaixo.

**PR #91 integrada e runtime publicado (2026-12-07):** a PR [#91 — Quality: paginate proposals and validate core workflows](https://github.com/gmtth/beta-all/pull/91) entrou em `main` por squash no SHA `131ac92209eac6772b2ec26e88b8d39fd0ea5d1e`; a execução final da CI na branch foi verde nos três jobs. Ela adiciona paginação à fila master, torna idempotente/estrito o bootstrap do schema OAuth D1, estabelece typecheck para Workers/MCP e workflow de qualidade com PostgreSQL efêmero/pgTAP. A migration corretiva de aprovação de proposta nova foi aplicada separadamente ao Supabase Beta de Produção e sua verificação read-only está em [`infra/supabase/DOSSIER.md`](../../infra/supabase/DOSSIER.md). O runtime integrado foi publicado em Produção Sites v125, deployment `appgdep_6b173665b7a08191955c045b0950eb1b` (`succeeded`), fonte Sites `c67a5742567406713352a6b1aacdcf12d0843709`, mantendo audiência pública e revisão de ambiente 15. Smokes anônimos: raiz 307 para login; discovery OAuth/OpenID/protected-resource 200; wireframe 200; `POST /mcp/` sem bearer 401 com challenge canônico. Não houve chamada autenticada de ferramenta, teste conversacional pós-deploy nem sincronização do plugin/marketplace; não afirmar validação funcional autenticada com base nesses smokes.

**Ampliação da CI pela PR #93 (2026-12-07):** run #24, commit `e90df30bc17ced53b0e0fb918a55c971913e219c`, passou nos sete jobs: typecheck/build/testes Node e catálogo MCP, testes do spike v2, actionlint, scripts multiplataforma (incluindo Windows), validadores/testes do plugin, migrations + `db lint` + 18 asserções pgTAP em Supabase efêmero e quatro regressões Chromium do painel master. O smoke via Streamable HTTP verifica no fio o catálogo de 17 ferramentas, schemas e scopes mínimos; não anuncia `beta_record_feedback`. A regressão de paginação verifica páginas sucessivas a partir do limite 50; demais cenários exercitam retry, aprovação com edição, rejeição confirmada/cancelada, auditoria, atomicidade, aposentadoria/histórico e privilégios. A execução usa PostgreSQL isolado sem credenciais; não executa fixtures, testes mutáveis ou chamadas MCP autenticadas em Produção. A checagem Windows levou a trocar comparação de caminhos por `git rev-parse --show-cdup`, além de cobrir rejeição de diretório aninhado; sincronização e destinos dos Sites não mudaram. Suíte local: typecheck/build, 160 testes TypeScript, 23 testes `.mjs`, catálogo semântico, quatro testes Chromium, sete testes de scripts e 37 testes Python do plugin passaram; validadores de skills (22), roteamento (30 casos) e identidade passaram estruturalmente. Smokes autenticados no cliente, instalação/sync real do marketplace e as dez avaliações humanas seguem fora da CI.

**Qualidade automatizada (2026-12-07):** a fila master de propostas agora oferece paginação além das primeiras 50; o bootstrap DDL OAuth foi extraído e fica em cache por binding D1, ignorando apenas coluna duplicada, com seed de contas master mantido por chamada. Foi configurado typecheck estrito para o app/Worker MCP com tipos Cloudflare e o adapter de segurança do SDK; os achados reais no escopo foram corrigidos. Testes completos locais desta branch: build Vinext + 22/22 testes de renderização, 159/159 testes TypeScript, typecheck e catálogo semântico passaram. O ESLint direcionado ainda aponta erros `no-explicit-any` preexistentes em `worker/mcp.ts` e `worker/movidesk-insights.ts`; eles também fazem parte do baseline conhecido e não foram incluídos como gate da CI. A workflow `.github/workflows/quality.yml` executou com sucesso no run #8 para o commit `120a1364beffacccfca5e122c3fd041decfb097b`; os jobs Node, plugin e Supabase efêmero passaram.

**Registro histórico logo após o merge da PR #89 (2026-12-07, antes da PR #91):** `main` incluía a identidade técnica Íris e as capacidades reconciliadas da #85. `record_feedback` era o único nome público ativo; `beta_record_feedback` foi preservado somente como nome histórico, não como alias. A autorização continuava em `feedback:write`; host OAuth/MCP, payload e persistência Supabase `beta` permaneciam. O merge `5aa022cea9e2c49ecf60e5462a3704cd657c7a23` foi verificado localmente com 178/178 testes MCP em todos os 20 arquivos TypeScript e renderização, incluindo os 3 novos smokes; `npm test` concluiu build Vinext e 21/21 testes de renderização; passaram também o validador semântico e validadores do plugin (37/37 testes Python, 22 skills, 30 casos de roteamento). O runtime foi publicado em Produção v124, deployment `appgdep_6b171f6b7b00819186be729ea1d56e86`, fonte Sites `57fb00b215f4fac548f70e2eb91aad607c2d0b51`, mantendo audiência pública. Smokes read-only confirmaram raiz redirecionando ao login (307), metadados OAuth/OpenID/protected-resource 200, wireframe 200 e `/mcp/` sem bearer 401 com challenge canônico. O lint direcionado ao novo smoke passou; lint global continuou com 41 problemas reproduzidos também no head-base. Validação autenticada no cliente, instalação/sync do plugin e avaliação humana das 10 situações de identidade continuavam pendentes.

**Estado após a PR #91 e release posterior (2026-12-07):** `main` continua incluindo a identidade técnica Íris e as capacidades reconciliadas da #85. `record_feedback` é o único nome público ativo; `beta_record_feedback` é apenas uma referência histórica, não um alias. A autorização continua em `feedback:write`; host OAuth/MCP, payload e persistência Supabase `beta` permanecem. Após a PR #91, o dossier do Revisor registra o runtime na Produção v125, deployment `appgdep_6b173665b7a08191955c045b0950eb1b`, fonte Sites `c67a5742567406713352a6b1aacdcf12d0843709` e smokes públicos read-only aprovados. Não houve nova consulta ao Site nesta atualização documental. Chamada autenticada de ferramenta, instalação/sync do plugin no cliente e avaliação humana das 10 situações de identidade continuam pendentes.

**Smokes transversais (2026-12-07):** [`docs/plans/iris-project-smoke-scenarios-v1.md`](../../docs/plans/iris-project-smoke-scenarios-v1.md) cataloga 25 cenários com status e pré-requisitos. `tests/project-smoke.test.ts` usa o servidor MCP e o transporte Streamable HTTP reais com store sintético para busca por escopo exato, bloqueio sem `knowledge:read` e proposta pendente com autoria OAuth; não usa OAuth real, SQL/RPC remoto nem cliente ChatGPT. Os cenários SQL, Homologação autenticada, cliente e avaliação humana permanecem não executados.

**Apresentação local Íris (2026-12-02):** textos da página principal, painel de conexão, guias/políticas, consentimento OAuth, rótulos administrativos e ferramenta de feedback foram alinhados à marca Íris. O nome público em instruções e descrições também foi ajustado. Host/domínio, nomes de ferramentas, OAuth/scopes, schema Supabase e dados continuam com seus identificadores existentes. A suíte do MCP não chegou à renderização: `npm test` parou no build porque `vinext` não está instalado; testes TypeScript isolados também não iniciaram porque `tsx` não está instalado. Dependências não foram instaladas. Alteração somente local no pacote/código desta branch; nenhum Site externo foi renomeado, sincronizado ou publicado.

**Identidade técnica Íris — atualização local de 2026-12-05:** o identificador público MCP da ferramenta de feedback foi neutralizado para `record_feedback`, sem marca no nome/título; autorização OAuth, scope `feedback:write`, payload, persistência e feature flag permanecem iguais. Testes de registro e `tools/list`, instruções e rótulo administrativo foram alinhados. A alteração aguarda execução das suítes porque `tsx` e `js-yaml` não estão instalados; nenhuma dependência foi instalada. Endpoint, schema/dados Supabase, outras ferramentas e conexões não foram alterados. Nada sincronizado ou publicado.

### Remediação de advisories de dependências de produção — 2026-12-01

Na branch `codex/security-dependency-advisories-20261201`, atualizados `@modelcontextprotocol/sdk` para 1.32.2, `js-yaml` para 4.3.2 e `zod` para 4.6.7, além dos transitivos vulneráveis (`@hono/node-server`, `body-parser`, `cross-spawn`, `fast-uri`, `hono`, `ip-address`, `proxy-addr` e `qs`) pelo lockfile. A auditoria inicial `npm audit --omit=dev` reportava 11 grupos vulneráveis; após a atualização, a mesma auditoria reportou zero. A migração major para Zod 4 também removeu do teste de contrato uma checagem de campo interno da versão 3, mantendo verificações de formato dos schemas e XOR dos parâmetros.

**Validação local isolada:** `npm ci` concluiu em cópia temporária; `npm audit --omit=dev` encontrou zero vulnerabilidades; build Vinext e 19/19 testes de renderização passaram; suíte TypeScript MCP passou 132/132 via `node --import tsx --test tests/*.test.ts`; `npm run validate:semantic-catalog` passou. O `npm ci` ainda reportou 32 vulnerabilidades no grafo completo de desenvolvimento (1 baixa, 16 moderadas, 14 altas e 1 crítica); isso não aparece na auditoria de produção e permanece fora desta remediação. A Homologação recebeu a versão 4 em 2026-12-01, deployment `appgdep_6b0f4c4fc0948191979af4ba9f8153ff` (`succeeded`), fonte Sites `a31ed05cf1324f0daaca80e36d463622a89167f4`; smokes confirmaram raiz, metadados OAuth e protected-resource em HTTP 200 e `POST /mcp/` sem bearer em HTTP 401, com challenge/resource do host de Homologação. Não foi feita chamada autenticada de ferramenta. A PR #69 continua aberta; a mudança ainda não está integrada em `main` nem publicada em Produção.

- **Objetivo:** consultar/analisar tickets Movidesk sem alterá-los e copiar chamados explicitamente solicitados para a base interna Supabase.
- **Superfícies:** o código ativo dá suporte ao MCP, REST interno e OAuth/PKCE. A GPT Action foi retirada nesta branch; seu histórico é legado, e deployments anteriores só deixam de expô-la após publicação autorizada. O MCP roda no Worker consolidado (`worker/index.ts`, `worker/mcp.ts`, `worker/mcp-tools.ts`). O ciclo de reconexão durante chamada ainda não foi testado em conversa real do ChatGPT.
- **Endpoints MCP:** Produção `https://beta-mcp.thngrns.chatgpt.site/mcp/`; Homologação `https://beta-mcp-homolog.thngrns.chatgpt.site/mcp/`. O Worker aceita `/mcp` sem a barra final nos dois Sites. OAuth e tokens são vinculados ao resource/origin; ao migrar o conector do host antigo ao novo, é necessária uma nova autorização.
- **Verificação do runtime — 2026-11-18:** Sites confirmou `Íris MCP`, versão 113, deployment `appgdep_6adaa8703b6881918a33d8220e18b5a3` (`succeeded`) e revisão de ambiente 14. O inventário contém `SUPABASE_URL` e `SUPABASE_SECRET_KEY`; o valor da chave secreta permanece oculto. Uma chamada autenticada e somente leitura a `knowledge_list_sources` retornou Movidesk, ClickUp e Documentos administrativos. Isso confirma a operação de listagem via MCP/Sites/Supabase, não a busca de conteúdo ou escrita. O metadado `has_mcp: false` refere-se ao vínculo MCP nativo do Sites; não invalida por si só a rota customizada `/mcp/` do Worker.
- **Raiz local canônica:** `D:\Google Drive\Documents\ChatGPT\Beta\beta-all\mcp\movidesk`.
- **GitHub:** a branch `codex/oauth-reconnection-step-1` foi mesclada à `main` pela PR #2 em 2026-10-21; commit squash `aaf93342c211d74d24a54f9be43722d1374a8952`. Arquivos locais não rastreados `node_modules/` e `infra/supabase/.temp/` foram preservados fora do escopo.
- **PR #3 — validade de access token:** mesclada por squash em `main` no commit `4afbec5c800788e8f96eb5ef538273962ddcb29b`. Smoke autenticado master em produção confirmou o GET de `432000000 ms` (5 dias), o PUT de gravação com sucesso e o mesmo valor no GET após recarga; não alterou a configuração vigente. GitHub não reportou checks configurados para o head. A execução local de `npm test` nesta sessão não iniciou porque `vinext` não está instalado; o PR preserva evidência de testes anteriores aprovados.
- **Atualização de estado — 2026-10-22:** PR #7 foi mesclada em `main` no commit `6f3ca80bb9edeb87a409e9166fb015143e07493f`. Ela resolve chamados por ID interno e protocolo, recusa identificadores ambíguos e persiste o ID interno canônico. O build de produção passou; 20 testes focados (ingestão e painel de banco) passaram após integrar a `main` atualizada. O runtime foi publicado na versão 96, saved version `appgprj_6a7e4b46e0488191bf0e58066ab738d6~appgver_ab25b0ffa8ec81919b5bb17b911d69cc`, deployment `appgdep_6ad9851d38888191b686d7233453a432` (`succeeded`). A fonte do Site está no commit `a0e9eaa27d8d6368a7a6fb4d22b54457d2fcbe46`; o acesso público e a URL `https://movidesk-oauth-proxy-pkce.thngrns.chatgpt.site` foram preservados. Não foi feita uma nova importação real; o protocolo do chamado piloto ainda não foi confirmado. O wrapper Sites falhou no Windows ao resolver `npm-prefix.js` e a primeira tentativa de push encontrou bloqueio DNS do sandbox; o commit e o pacote foram preservados e, após habilitar a operação de rede, o push normal e o empacotamento concluíram. Nenhum push forçado foi usado.
- **Retorno do protocolo em `movidesk_get_ticket` — 2026-10-22:** a allowlist de saída descartava `protocol`; agora o preserva quando o Movidesk fornece o campo. PR #17 foi mesclada por squash à `main` no commit `50741c392293f004ad5cf1154e9d46738bb9cd59`. Os 24 testes de caracterização passaram, assim como build Vinext e validação do catálogo semântico. O runtime foi sincronizado para a fonte Sites no commit `65fcddae9735eb0f1edebde79dc15cd055462362` e publicado como versão 103, deployment `appgdep_6ad9a91b13348191a90ffdf03e0bdc56` (`succeeded`), preservando a URL e audiência pública. Smoke pelo conector após o deploy: `movidesk_get_ticket` para `5835` retornou `protocol: 20260702000000016`. O helper oficial do Sites falhou no Windows nas etapas automáticas de npm/tar; build com `npm.cmd` e pacote pelo `package-site.mjs` oficial foram usados para completar a publicação. A correção permanente do helper segue pendente.
- **Busca da cópia Supabase — implementação local em 2026-10-22:** o usuário confirmou que o chamado piloto foi importado como `external_id = 5835`, com 14 trechos, e que os vetores lexicais contêm termos do caso. A migration `20261022100000_add_knowledge_search.sql` cria `beta.search_knowledge()`; o MCP registra `knowledge_search`, exige `knowledge:read`, limita query e resultados e retorna trechos com referência. A primeira versão é lexical e retorna apenas registros ativos/não excluídos classificados como `internal` ou `shareable`; não usa embeddings. A migration foi aplicada e as versões pendentes foram confirmadas em Remote; o runtime não foi publicado e a ferramenta ainda não foi validada no cliente.
- **Deslogar conta no painel — 2026-10-21:** publicado no Sites v83 e corrigido na v84. A revogação atômica remove todos os access tokens e códigos de autorização pendentes do e-mail e marca refresh tokens como revogados, sem desativar a conta ou seu papel; assim, nova autorização OAuth é necessária. A rota exige conta master e a interface confirma a ação. A tela publicada mostrou o botão junto de “Remover”, porém o log de produção de 2026-10-21 registrou `POST /api/admin/users/logout` como HTTP 404 (request `b719147d…`), então nenhuma revogação aconteceu naquele request. O build local lista a rota. O código foi commitado como `1f22bff`, incluído na PR #3 e mesclado à `main` em `4afbec5c800788e8f96eb5ef538273962ddcb29b`. A tentativa via wrapper do monorepo falhou no helper Windows ao procurar `node_modules/npm/bin/npm-prefix.js`; contornei executando o build com `npm.cmd` diretamente no checkout isolado, e depois usei o helper para push e pacote. A v84 foi implantada com sucesso; smoke sem identidade retornou 401. A correção permanente do helper continua pendente.
- **Workflow Sites pelo monorepo:** `npm run sites:workflow` abre o helper em workspace temporário isolado. Nas publicações v85, v87 e v88, o wrapper no Windows falhou na resolução do npm interno e/ou na localização de `tar.exe`; o build e empacotamento foram concluídos em fallback. Correções posteriores para npm e `tar.exe` nativo estão descritas em `docs/components/sites.md`. A sincronização agora também oferece aliases fixos para Homologação e valida o `project_id` selecionado contra o manifesto; esta mudança ainda está em revisão e não deve ser considerada integrada até o merge.
- **Diagnóstico administrativo Supabase (v78):** a verificação separa conectividade da Data API e disponibilidade de `get_knowledge_admin_overview()`. O painel informa categorias seguras para configuração, acesso, timeout e falhas temporárias. Indicadores Supabase permanecem independentes da telemetria MCP abaixo.
- **Telemetria MCP para o painel (publicada na v80):** todas as ferramentas registradas na rota MCP são envolvidas para gravar sucesso/erro, nome da ferramenta, categoria de erro permitida e horário no D1 do próprio Sites. O painel consulta uma rota master separada de `/api/admin/overview`: gráfico de uso por ferramenta, erros diários em 30 dias e dez erros mais recentes. Retenção de até 90 dias. Não grava argumentos, respostas, texto bruto de erro nem identidade; não usa Supabase para essas métricas. A migration reproduzível fica em `drizzle/0001_mcp_tool_events.sql`; o Worker também cria a tabela sob demanda. Build e deployment confirmados; a presença de eventos reais ainda não verificada.
- **Expansão da telemetria MCP (2026-10-22):** PR #4 integrada à `main` no commit `fd13f12`. Adiciona duração de chamada aos eventos D1 e exibe taxa de sucesso e latência média por ferramenta. A migration `0004_mcp_tool_event_latency.sql` adiciona a coluna sem reescrever a migration publicada. Chamadas antigas sem duração continuam na taxa de sucesso, mas não entram na média. Build Vinext aprovado; testes completos do componente não foram executados neste ciclo. Fonte do Site enviada no commit `87d0cbb`; versão 94 implantada com sucesso no deployment `appgdep_6ad96f162c648191ba03b66129bcc7e6`.
- **Insights de telemetria administrativa (2026-10-22):** PR #14 mesclada por squash à `main` no commit `80414b982662ff6e8d0141720dbfe8569882abe3`. O painel compara volume, erros e taxa de erro entre períodos de 30 dias; mostra chamadas diárias divididas entre sucesso e falha, comparação por categorias seguras, até cinco contas autenticadas com mais falhas e P50/P95 de latência por ferramenta. Build Vinext e validação do catálogo semântico passaram; nenhuma migration ou mudança na coleta foi necessária. Fonte Sites sincronizada a partir do runtime mesclado no GitHub e enviada como commit `ca8888a944c13b411465b312a8003adc511704bb`; Sites v102 publicada com sucesso em `appgdep_6ad99c33056481918a593ce41d6218e2`, URL pública preservada. A resposta ao vivo da consulta D1 e a inspeção visual autenticada dos novos gráficos ainda não foram verificadas. O wrapper Windows concluiu dependências e build, mas falhou ao resolver `npm-prefix.js` e iniciar `tar.exe`; o pacote foi gerado pelo helper oficial `package-site.mjs` com `C:\Windows\System32` no `PATH`.
- **Diagnóstico de erros no painel (2026-10-22):** PR #10 integrada à `main` no commit `751d2b2`. O resumo dos erros recentes mostra e-mail autenticado quando disponível, duração, status HTTP, categoria segura, ferramenta e horário. A identidade é registrada apenas em falhas após OAuth validado, fica restrita à rota master e segue retenção de até 90 dias; sucessos e falhas sem identidade validada não incluem e-mail. Argumentos, respostas e mensagens brutas continuam excluídos. D1 adiciona `user_email` via migration `0006_mcp_tool_event_error_identity.sql`; aviso de privacidade e AGENTS atualizados. Build Vinext passou. Sites v99 publicada a partir do commit de fonte `ca45aec4da6f215b7010afc16a3d9f5d4e6082d1`; deployment `appgdep_6ad9917718b48191bfd3859d8f1e705e` concluído. O wrapper Sites falhou ao resolver npm no Windows; o build e o helper oficial de empacotamento/publicação foram executados em fallback preservando o checkout isolado.
- **Identidade e autorização na página inicial:** o e-mail vem dos cabeçalhos autenticados do ChatGPT (`app/chatgpt-auth.ts`). O selo de acesso é dinâmico: `getUserRole` consulta `oauth_users` em cada renderização e considera autorizados apenas os papéis master/suporte com `active = 1`; a interface agora o chama `AUTORIZADO`/`SEM ACESSO` para não confundir autorização da conta com saúde das APIs. Os indicadores Movidesk e Supabase também são dinâmicos: cada renderização faz probes HTTP reais (`app/integration-status.ts`), com timeout de 4 s. O texto principal foi atualizado para explicar o apoio à análise de chamados e diagnóstico. O rodapé agora aponta GPT Action, MCP, painel (somente master) e privacidade; `/mcp` e `/setup/mcp` são páginas equivalentes, portanto apenas uma aparece na navegação. Build local aprovado; ainda não publicado.
- **Interfaces de acesso — v85:** o consentimento OAuth mantém o envio automático em 10 s, exibe a contagem no botão e explica escopos em linhas próprias. A home explica o objetivo de apoiar análise de chamados/diagnóstico, diferencia “AUTORIZADO/SEM ACESSO” de saúde das APIs e oferece links para GPT Action, MCP, painel master e privacidade. O painel de acesso consulta `oauth_users` com `active = 1`; os estados de Movidesk/Supabase são probes HTTP reais a cada renderização. A árvore de acessibilidade da página publicada confirmou a nova mensagem, status e quatro links. Os avisos toast e a remoção de rótulos redundantes também entraram no pacote v85.

## Plano de implementação da reconexão OAuth no ChatGPT

### Padrão decidido

Todas as ferramentas MCP protegidas devem declarar `securitySchemes` com os scopes mínimos efetivamente exigidos. A autorização e o erro devem seguir o mesmo contrato compartilhado: token validado para o recurso correto; renovação automática quando houver refresh token; e, se a autorização não puder ser renovada, resultado da ferramenta com `isError: true` e `_meta["mcp/www_authenticate"]` contendo `error`, `error_description` e `resource_metadata`. A diretriz normativa está em [`AGENTS.md`](./AGENTS.md#padrão-obrigatório-de-autenticação-das-ferramentas-mcp).

### Evidência da auditoria — 2026-10-21

- O Protected Resource Metadata (`/.well-known/oauth-protected-resource`) e os metadados do servidor OAuth (`/.well-known/oauth-authorization-server`) respondem HTTP 200 no Site e anunciam `authorization_code`, PKCE S256 e os scopes cadastrados.
- O manifesto real via `tools/list` retornou 13 ferramentas; nenhuma incluía `securitySchemes`.
- Uma chamada `knowledge_list_sources` com token de teste inválido retornou HTTP 200 do transporte e `isError: true`, mas não incluiu `_meta["mcp/www_authenticate"]`. Uma chamada sem Bearer recebe HTTP 401 com `resource_metadata` e scopes, porém o desafio observado não contém `error` nem `error_description`.
- O endpoint de token aceita somente `authorization_code`, entrega access token por 30 dias e não implementa refresh-token grant. Não foi encontrado fluxo de refresh token.
- O armazenamento OAuth tem `resource`, mas a função de validação consultada não seleciona nem compara esse valor ao URI canônico do recurso antes de autorizar a ferramenta.
- A interface nativa de reconexão dentro de uma conversa ChatGPT não foi exercitada. A documentação oficial exige metadados, `securitySchemes` por ferramenta e `_meta["mcp/www_authenticate"]` no resultado de erro para o fluxo iniciado por ferramenta.
- O SDK `@modelcontextprotocol/sdk@1.30.0` ignora `securitySchemes` na configuração de `registerTool` e o exclui de `tools/list`. A etapa 1 usa um adaptador pós-serialização localizado que envolve apenas o handler registrado pelo SDK para `tools/list`; o teste exercita o resultado produzido por esse handler. Esse ponto usa o mapa interno `_requestHandlers` porque a versão instalada não expõe um hook público. Reavaliar e remover o adaptador quando o SDK oferecer suporte público e o teste confirmar o mesmo contrato.

### Etapas sequenciais

| Etapa | Trabalho e critério verificável | Estado |
|---:|---|---|
| 1 | Declarar `securitySchemes` em cada ferramenta MCP com scopes mínimos: `movidesk:read` nas ferramentas Movidesk; `knowledge:read` na listagem de fontes; `movidesk:read` + `knowledge:write` na importação. Verificar o campo no `tools/list` serializado e cobrir todas as configurações de ferramenta. | Implementada e mesclada pela PR #2; publicada no Sites v81. A saída `tools/list` precisa ser confirmada por uma chamada autenticada do cliente. |
| 2 | Centralizar validação e autorização dos tokens opacos atuais: hash/identidade, expiração, usuário ativo, scopes, client_id reconhecido e recurso/audiência exatos; rejeitar token destinado a outro recurso antes de executar qualquer ferramenta. | Implementada e mesclada pela PR #2; publicada no Sites v81. `getAuthorizedOAuthPrincipal` é o caminho compartilhado para MCP e rotas REST; tokens antigos sem `resource` falham de forma fechada e exigem nova autorização. JWT não é usado pelo fluxo atual. |
| 3 | Criar helper comum para falhas dentro da ferramenta. Retornar `isError: true` e `_meta["mcp/www_authenticate"]` para token ausente, inválido, expirado, revogado ou scope insuficiente; incluir `invalid_token` ou `insufficient_scope`, `error_description` e o URI correto de `resource_metadata`, sem segredos. | Implementada e mesclada pela PR #2; publicada no Sites v81. `mcpAuthorizationError` padroniza o desafio; falta exercitar o retorno `_meta` por chamada a ferramenta no cliente MCP real. |
| 4 | Padronizar 401 do transporte com `WWW-Authenticate` completo. Manter e testar o Protected Resource Metadata e os metadados OAuth: URI canônico, `authorization_servers`, scopes, endpoints e grants devem corresponder ao runtime. | Implementada e publicada no Sites v81. Em 2026-10-21, os dois endpoints de descoberta responderam HTTP 200 e o POST sem token respondeu 401 com `invalid_token` e o URI correto de `resource_metadata`. |
| 5 | Implementar renovação automática quando o access token expirar: refresh grant, persistência protegida, rotação e uso único do refresh token. Se refresh falhar ou tiver sido revogado, produzir o desafio MCP da etapa 3. | Implementada, mesclada pela PR #2 e publicada no Sites v81. O refresh é limitado a clientes MCP com `offline_access`; os tokens são armazenados por hash, vinculados ao usuário ativo, cliente, scopes e recurso, girados atomicamente e expiram em até 90 dias sem extensão pela rotação. Reutilização revoga a família; scopes não podem ser ampliados. GPT Action permanece somente Authorization Code. 22 testes locais passaram. O catálogo D1 publicado contém `oauth_refresh_tokens`; não lemos linhas nem hashes. O ciclo real no cliente ChatGPT continua pendente. |
| 6 | Cobrir logs seguros e evitar loops: registrar somente categoria técnica de autenticação, não tokens/códigos/erros brutos; após tentativa de renovação sem sucesso, pedir nova autorização uma vez e devolver falha diagnosticável se continuar inválida. | Parcial: falhas de ferramentas MCP já entram na telemetria D1 apenas como categoria segura `authorization`; um refresh inválido responde uma vez com HTTP 400 `invalid_grant` sem ecoar dados, e o servidor não tenta repetir o refresh. Não implementar retries no servidor; confirmar no cliente ChatGPT se há loop e só então definir um limite de interação compatível. Logs específicos de falhas de infraestrutura do endpoint de token seguem pendentes. |
| 7 | Validar o ciclo ponta a ponta no ChatGPT após deploy: token válido e operação; access token expirado com renovação; refresh/revogação inválida com interface nativa; nova autorização; repetição da operação original. Registrar resultado da ferramenta e versão/deployment sem dados sensíveis. | Pendente; requer deployment e cliente ChatGPT real. |

As etapas 1 a 5 foram mescladas pela PR #2 e publicadas no Sites v81. Em 2026-10-21, a leitura do catálogo D1 confirmou `oauth_refresh_tokens`, `oauth_tokens`, `oauth_codes`, `oauth_users` e `mcp_tool_events`; os metadados OAuth responderam HTTP 200, uma inicialização MCP sem token recebeu HTTP 401 com desafio `WWW-Authenticate` (`invalid_token` + `resource_metadata`) e refresh com token inválido respondeu HTTP 400 `invalid_grant`. Isso confirma descoberta, desafio no transporte e falha segura do refresh; não confirma o desafio `_meta` de uma ferramenta nem o fluxo nativo do cliente. Não declarar a reconexão pronta até a etapa 7 passar.

**Integração MCP→PostgREST em CI (concluída em 2026-12-11):** o run #119 (`48855828945`) passou em 8/8 jobs. Em containers temporários do runner GitHub, o teste atravessou MCP Streamable HTTP, store, PostgREST e RPCs; cobriu proposta pendente invisível, aprovação, nova sessão, revisão 2 e isolamento por cliente. A migration `20261211100000` corrige resumo omitido e as regressões passam. Não foi criado projeto Supabase cloud de homologação nem tocada a única base remota de Produção. OAuth/D1 real, identidade Sites, rota master autenticada, cliente ChatGPT e conversa real permanecem pendentes.

**Second brain — autorização exercitada com SQLite e D1 Workerd local (2026-12-11):** `authorizeOAuthPrincipal` delega a decisão para `app/oauth/principal-authorization.ts`. O teste SQLite cobre os ramos de token, recurso/cliente/expiração, conta ativa, grants e termos. `tests/oauth-principal-workerd.test.ts` compila um Worker sintético que chama o mesmo helper, usa `ensureOAuthSchema` e `areUserScopesEnabled` de produção e executa contra D1 efêmero real do Miniflare; cobre sucesso, token expirado, recurso errado, grant desligado e termos vencidos/ausentes. Typecheck, 187 testes TypeScript (186 aprovados, um teste de integração existente pulado), 23 testes `.mjs`, build e catálogo semântico passaram localmente. O fixture não é a entrada Worker de produção: não valida o wrapper `cloudflare:workers`, a sessão master HTTP, cabeçalhos reais do Sites nem o cliente ChatGPT; esses gates continuam pendentes. Miniflare/esbuild já eram instalados transitivamente via Wrangler; foram declarados diretamente para a dependência do teste ficar explícita, sem alterar versões.

**Second brain — smoke local do fluxo OAuth→MCP (2026-12-11):** no servidor de desenvolvimento Vinext, com D1 local e identidade master sintética, PKCE concluiu página OAuth (`200`), consentimento (`302`) e troca de código (`200`). Cliente MCP real listou 17 ferramentas; `work_process_search` sem configuração Supabase falhou de forma fechada e token sintético inválido retornou `isError` com `_meta["mcp/www_authenticate"]` contendo `invalid_token`. `.dev.vars` com endereço `.invalid` foi removido e o servidor foi encerrado. O smoke não chamou Supabase e não comprova cabeçalhos de identidade do Sites, sessão master real, busca autorizada com backend conectado ou cliente ChatGPT. Uma tentativa de executar o bundle Vinext compilado diretamente no Miniflare foi bloqueada antes da execução: módulos Rolldown foram interpretados como CommonJS (`ERR_MODULE_PARSE`); forçar ESM encontrou import dinâmico não literal (`ERR_MODULE_DYNAMIC_SPEC`). Nenhuma chamada externa ocorreu; não foi criado workaround que enfraquecesse o isolamento.

**Second brain — regressão Node do wrapper OAuth→MCP (2026-12-11):** `tests/oauth-mcp-local-runtime.test.ts` carrega o `worker/index.ts` real por esbuild e invoca seu `fetch` em Node, com D1 Miniflare efêmero (`d1Persist:false`), usuário/cabeçalhos sintéticos e shims de teste para `cloudflare:workers`, `next/headers`, `next/navigation` e os módulos de app-router/imagens do Vinext. O shim de app-router encaminha `/oauth/authorize` e `/oauth/token` aos handlers reais; as requisições `/mcp/` atravessam o wrapper e chegam ao `worker/mcp.ts` real. O teste percorre consentimento, aceite, PKCE e troca de código, valida `tools/list` no JSON wire e o scope mínimo, verifica 401 sem bearer e desafio `_meta` `invalid_token`. Com token válido, cobre a falha fechada sem configuração Supabase e uma busca por RPC sintética: o interceptor permite exclusivamente `POST https://iris-test.supabase.co/rest/v1/rpc/search_work_processes`, sem query string, confere perfil `beta` e payload (`p_query`, escopo nulo e limite 9), e rejeita qualquer outro destino/método. A fixture retorna um registro geral aprovado `shareable`; o teste confere o mapeamento MCP de conteúdo, IDs, revisão, classificação e horário de aprovação. O teste usa um hostname e uma chave sintéticos, sem credencial de serviço real. Typecheck, ESLint direcionado, suíte TypeScript (192 aprovados, 1 teste de integração preexistente pulado, 0 falhas), teste focado (6/6 incluindo subtestes) e `git diff --check` passaram. CI #128 (`48916594574`) passou em 8/8 jobs no commit `f940e42` para a versão anterior, que invocava os handlers diretamente; CI #130 (`48917940140`) passou em 8/8 jobs no commit `e7c07d3` com o wrapper `worker/index.ts` exercitado em Node. Nenhum `.openai/hosting.json`, segredo Supabase, dado remoto ou Site foi carregado/acessado. Limite: o wrapper é invocado em Node com adapters de teste, não como Worker completo em Workerd; não valida o app-router/assets real do Vinext nem os cabeçalhos/bindings do Sites. O bundle de produção com imports dinâmicos continua sem ser executável diretamente no Miniflare; isolamento entre clientes é coberto separadamente pelos testes de integração de CI/pgTAP.

**Second brain — proposta via OAuth no wrapper real (2026-12-12):** o teste Node acima agora autoriza uma conta sintética com `knowledge:write`, valida o scope mínimo anunciado para `work_process_submit_proposal` e envia uma proposta pelo cliente MCP ao `worker/index.ts`/`worker/mcp.ts` reais. A única escrita externa interceptada é `POST` ao endpoint sintético exato `submit_work_process_proposal`; a asserção confirma que ID/e-mail do autor vieram da identidade OAuth/D1 e que o MCP retornou `status: pending`, aguardando decisão humana. Busca e escrita compartilham allowlist fechada de duas RPCs, sem query string; perfil `beta`, cabeçalhos e chave sintéticos. Teste focado: 7/7 (incluindo subtestes); suíte TypeScript: 193 passaram, 1 teste de integração preexistente foi pulado; typecheck, ESLint direcionado e `git diff --check` passaram. CI #135 (`48986999390`) passou em 8/8 jobs, incluindo execução desta regressão, plugin, painel, pgTAP e integração MCP→PostgREST em Supabase efêmero. Não acessou Supabase remoto, não aprovou a proposta nem validou identidade Sites/cliente ChatGPT. O teste continua invocando o wrapper em Node com adapters, não um Worker integral em Workerd.

**Second brain — smoke B02 da entrada Worker em Workerd (2026-12-12):** `tests/worker-index-workerd.test.ts` compila `worker/index.ts` com esbuild e o executa em Miniflare/Workerd com D1 efêmero e adaptadores sintéticos para módulos do Vinext fora da rota MCP. O teste focado passou em 1/1: `POST /mcp/` sem bearer retornou `401` e `invalid_token`, os metadados do recurso foram conferidos e não houve chamada externa. Não usa `vite.config.ts`, `dist/server`, `.openai/hosting.json`, Sites, credenciais ou Supabase remoto. O adapter substitui app-router, image optimization e `cloudflare:workers`; o smoke não valida rotas OAuth autenticadas, identidade Sites, sessão master, app-router/assets reais do Vinext nem cliente ChatGPT. O critério local B02 está concluído; integração autenticada continua pendente.

**Second brain — escopos solicitados versus grants e papel master (2026-12-13):** o usuário forneceu prints que mostram cinco grants marcados no painel e quatro scopes funcionais no consentimento, além de um token ativo. Os prints não permitem inspecionar os claims do token; quatro scopes exibidos são compatíveis com o cliente solicitar apenas parte dos grants, pois o servidor concede a interseção. A revisão identificou que defaults existentes para papel master não ativavam `knowledge:write` e não reparavam grants master previamente desligados. A mudança local detecta o papel master no D1, habilita/restaura todos os `SUPPORTED_OAUTH_SCOPES`, impede desligá-los via API (409), bloqueia seus controles na UI e distingue os grants da conta da união de scopes observados em tokens ativos. Consentimento esclarece que lista apenas scopes pedidos pelo ChatGPT e habilitados na conta. Analistas conservam defaults existentes e `knowledge:write` opcional. Typecheck, build Vinext, testes focados de escopos/clientes (21/21), renderização HTML (21/21) passaram. ESLint passou nos arquivos sem o problema preexistente `react-hooks/set-state-in-effect` em `user-admin-panel.tsx:236`; com essa regra desativada apenas nesse arquivo também passou. Revisão estática independente não encontrou bloqueador; lacuna não bloqueante: falta teste direto da resposta HTTP 409 na API. Não houve consulta/escrita remota, integração, deployment nem chamada MCP. |

**Second brain — concessão OAuth mínima para cliente MCP (2026-12-13):** ao tentar configurar uma conexão separada para Homologação em ChatGPT, a descoberta automática OAuth falhou. A configuração manual mostrou endpoints preenchidos, mas foi cancelada antes de criar o plugin ou autorizar qualquer acesso; nenhuma ferramenta foi chamada. A revisão do código identificou que o OAuth emitia todos os scopes habilitados na conta mesmo quando o cliente solicitava apenas o scope de uma ferramenta. A implementação local agora limita os scopes MCP à interseção entre solicitação do cliente e permissões ativas da conta; o GPT Action mantém o comportamento existente. A regra foi atualizada em `AGENTS.md`. Testes focados OAuth/Worker/renderização passaram em 43/43; suíte MCP padrão + OAuth passou em 136/136; typecheck, build Vinext e validador do catálogo passaram. `npm ci` observou 31 avisos de vulnerabilidade no grafo de dependências, não investigados neste ajuste. A mudança ainda não foi integrada/publicada, e o comportamento do conector personalizado no ChatGPT segue não verificado.

### Diagnóstico autenticado de catálogos — PR #189, 2026-12-23

Implementada a ferramenta temporária `movidesk_probe_catalog`, registrada somente na origem exata de Homologação e protegida por `movidesk:read`. Consulta GET individual em statuses, urgencies, categories e services (controle documentado), com limite de 128 KiB e até cinco itens sanitizados. Distingue falha HTTP, formato inválido, indisponibilidade e limite. A amostra não comprova catálogo completo. Não consulta chamados nem altera dados.

A [documentação oficial de Serviços](https://atendimento.movidesk.com/kb/pt-br/article/7440/api-servicos) confirma /services e informa limite de 10 requisições por minuto. As demais rotas permanecem hipóteses. O MCP de Homologação pode consultar a mesma origem Movidesk de Produção.

**Entrega em Homologação:** versão 26, fonte Sites c93cc8973c98a8b2174adeadf7adb50fa5ee8ba5, deployment appgdep_6b2c0c3128ac81919e8163bbf0de1d29 (succeeded), URL https://beta-mcp-homolog.thngrns.chatgpt.site, revisão de ambiente 20 e audiência pública preservada. O checkout de Homologação já continha a implementação Cencihub da #184. Seus arquivos foram conciliados com o runtime atual para preservar essa implementação, sem integrar a PR #184 em main. Essa combinação específica existe na fonte Sites indicada e não corresponde somente à árvore da #189.

**Verificação:** typecheck e build passaram na combinação de Homologação. Em cópia isolada, 30 testes focados passaram após adequar apenas a expectativa do teste de escopos ao cencihub:read presente nessa combinação. A suíte completa dessa combinação não foi executada. Na branch da #189 passaram typecheck, suíte TypeScript, build e 25 testes de renderização. Raiz e metadados OAuth responderam 200. A listagem MCP sem cache confirmou 32 ferramentas, incluindo o diagnóstico read-only com movidesk:read. Chamada sem autenticação foi rejeitada sem resultado de diagnóstico. A ferramenta existente movidesk_list_metadata no conector IRIS HML retornou uma página com um serviço, controle autenticado parcial. O conector disponível não expôs a ferramenta nova para chamada autenticada. As três rotas candidatas continuam sem comprovação autenticada. Nenhum chamado foi consultado ou alterado.

### Resultado informado pelo usuário — sondagem autenticada em Homologação, 2026-12-23

O usuário trouxe o relatório de quatro chamadas de `movidesk_probe_catalog` no MCP Íris HML, em ordem services, statuses, urgencies e categories, com intervalo informado de pelo menos 65 segundos. Cada chamada retornou HTTP 200, outcome ok, shape array, cinco itens e coverage diagnostic_sample_only. Foram 4 sucessos e 20 itens de amostra. A evidência é o relatório fornecido pelo usuário, sem acesso independente aos retornos brutos ou aos logs dessa sessão. Nenhum chamado, pessoa ou ação foi consultado, conforme o relato. Nenhuma escrita foi executada.

| Rota | Amostra informada | Limite da conclusão |
|---|---|---|
| services | 1146358 — 2 Sistema, 1146359 — 3 Máquina, 1146360 — Usuário (Criar, editar, inativar), 1146363 — Cadastros, 1146365 — Funções do Sistema | Os cinco estavam inativos, com defaultCategory e defaultUrgency nulos e categories vazia. O estado dos demais serviços é desconhecido. |
| statuses | 305449 — Aguardando, 305450 — Novo, 305451 — Em atendimento, 305452 — Cancelado, 305453 — Resolvido | Há nomes de status na resposta autenticada. A amostra não confirma todos os status nem a relação de cada um com baseStatus e justificativas. |
| urgencies | 193757 — 1 - Prioridade, 184904 — 2 - Urgente, 184901 — 3 - Alta, 184902 — 4 - Média, 184903 — 5 - Baixa | Cinco níveis foram observados. A quantidade total e a validade por serviço permanecem desconhecidas. |
| categories | 287142 — 1 - Implantação Sistema+Máquina, 287143 — 1.1 - Implantação Sistema, 287144 — 1.2 - Implantação Máquina, 287151 — 2 - Erro Máquina, 287152 — 2.1 - Máquina Inoperante | Os nomes sugerem hierarquia. O vínculo pai/filho e a relação com serviços não foram comprovados. |

As quatro rotas responderam com dados nesta conta durante o teste. Isso comprova a amostra relatada e não estabelece contrato público, estabilidade, paginação ou cobertura integral. A ferramenta atual envia `$top=5` e não oferece `$skip`. A [documentação geral de paginação do Movidesk](https://atendimento.movidesk.com/kb/pt-br/article/122106/criaratualizar-artigo) descreve `$top`, `$skip` e limite de 1.000 registros por consulta. A [API de Serviços](https://atendimento.movidesk.com/kb/pt-br/article/7440/api-servicos) também documenta esses parâmetros. O suporte deles nas outras três rotas ainda precisa ser testado. Não usar os exemplos como lista completa ou prova de que todos os valores são editáveis.

## Revisão das instruções — 2026-12-30

A [PR #239](https://github.com/gmtth/beta-all/pull/239), integrada em `main` no SHA `34a13af5`, já alinhou os contratos de escrita, relações, autorização e catálogo. A revisão da PR #240 preservou essas regras e acrescentou ao fluxo do AGENTS a exigência de autorização para alterar testes existentes, conforme a regra raiz. A aprovação prévia de mudanças nos AGENTS está definida no [AGENTS raiz](../../AGENTS.md). Esta revisão documental não comprova publicação ou execução das ferramentas.

Na revisão local de 2026-12-30, foram conferidos os caminhos de autorização antes da leitura e escrita, revalidação e tratamento de resultado incerto das ferramentas de edição e vínculo, além do rastreamento e das anotações. Os testes selecionados passaram 41/41, a verificação de tipos passou, a auditoria de anotações encontrou 0 problemas em 36 ferramentas e o inventário confirmou 36 ferramentas com transportes equivalentes. Os testes são locais e sintéticos. A PR #240 preserva o código integrado pela #239 e não publica o runtime.

## Próximos passos

- **Relações entre chamados:** inclusão disponível; exclusão manual na tela. Retomar exclusão na integração somente com contrato público confirmado.

- **Próxima evolução da escrita:** validar a criação de chamados em teste autorizado após publicação. A criação de ações avulsas permanece uma ferramenta futura separada.
- **Condicional — SLA:** confirmar interpretação de fuso quando houver evidência autorizada da API e da tela; não aplicar ajuste fixo.


- **Campos personalizados — aceite funcional concluído:** o relatório de 2026-12-28 confirmou gravações com valores aceitos e preservação dos demais campos observados. O usuário decidiu manter o valor atual do chamado de teste, sem restauração. A causa exata das rejeições anteriores continua sem confirmação da regra configurada.


- **P1 — Padronização das ferramentas fora da escrita Movidesk (2026-12-28):** a [matriz da auditoria](docs/contract-standardization-audit-20261228.md) registra as 34 ferramentas. A escolha exclusiva de ID ou protocolo nas cinco consultas foi corrigida no esquema e tem regressão local. A edição de chamados permanece fora desta frente. Concluir a revisão quando as divergências restantes tiverem evidência por ferramenta.
- **P1 — Completar revisão das condições e dos erros das consultas:** priorizar critérios seletivos, datas, combinações e respostas de falha. Reproduzir cada divergência no contrato publicado e adicionar regressão antes de considerá-la resolvida. Ver matriz e padrão obrigatório no AGENTS.
- **P2 — Compatibilidade dos clientes:** verificar, com acesso autorizado, como cada cliente consome esquemas, indicadores e paginação. Registrar cliente, versão e limitações. A listagem local não comprova a interface real.
- **P2 — Infraestrutura em PRs separadas:** acompanhar [#149](https://github.com/gmtth/beta-all/issues/149) (limites dos logs), [#150](https://github.com/gmtth/beta-all/issues/150) (retenção de Tasks) e [#151](https://github.com/gmtth/beta-all/issues/151) (dependência do SDK). As três issues estavam abertas em 2026-12-28. Cada frente deve cumprir seus próprios critérios e preservar os contratos das ferramentas.


- **P1 — confirmação nativa no ChatGPT em Produção:** após publicação da implementação que aceita exclusivamente a resposta nativa, verificar se a Íris consegue abrir a aprovação no cliente. Encerrar após cancelamento sem alteração e validação manual de aceite, gravação e restauração com nova aprovação no único chamado de teste autorizado. O usuário optou por tratar a compatibilidade no código da Íris, sem encaminhar o caso à OpenAI.

- **Plano de trabalho — MVP `movidesk:write` (2026-12-24):** organizar a entrega em ondas, sem criar PRD como etapa obrigatória. O escopo aprovado é uma ferramenta para editar campos do chamado; criação de chamados e edição de ações/interações ficam fora desta ferramenta.
  - **Onda 1 — mapa de edição concluído para iniciar a implementação:** a matriz classifica campos, dependências, efeitos de substituição e limites. Os relatórios de HML encerraram as páginas recebidas de status, urgências e categorias; não provaram completude da origem nem vínculos. `customFieldValues`, datas e relações entre tickets permanecem condicionais conforme a matriz. **Saída:** critérios documentados para implementar sem sondagens de escrita; as lacunas não viram validações presumidas.
  - **Onda 2 — fluxo implementado na branch da PR #193 (2026-12-24):** `movidesk_update_ticket` exige `movidesk:read` e `movidesk:write`, lê o chamado, prepara a proposta, solicita confirmação por formulário e revalida autorização e estado antes de um PATCH. Após aceitar, relê o chamado. A saída distingue gravação confirmada, aceita ainda sem reflexo e resultado incerto. Não repete PATCH automaticamente. Inclui título, categoria, urgência, status/justificativa, tipo, serviço, responsável/equipe, clientes, tags, sequência e data de SLA. Campos adicionais, datas de resolução/fechamento e relações entre chamados permanecem condicionais conforme a matriz. A validação de vínculos usa dados disponíveis e informa limites para entrada manual. **Evidência:** `npm run typecheck` e `npm run build` passaram. Critérios de catálogo e de campos em testes existentes foram ajustados, sem execução local da suíte ou chamada de escrita real. A implementação aguarda revisão e validação no cliente.
  - **Onda 3 — revisar contratos e segurança:** revisar permissões, lista permitida de campos, comportamento de valores manuais, erros e compatibilidade do cliente com elicitação; cobrir os cenários de confirmação e não mutação com verificações locais apropriadas. **Saída:** revisão independente sem bloqueadores e evidências registradas.
  - **Onda 4 — entregar em Homologação e validar com o usuário:** publicar a mudança validada somente em Homologação e fornecer o roteiro para o usuário testar no cliente MCP. Testes funcionais com alteração usam exclusivamente `20261127000000454` e exigem autorização específica para aquela mutação; o Codex não automatiza esse teste manual do cliente. **Saída:** resultado do teste do usuário registrado e correções necessárias concluídas.
  - **Onda 5 — encerrar a entrega:** após a validação, registrar evidências, limitações e pendências. Merge e publicação em Produção seguem exclusivamente o fluxo e a autoridade do Revisor definidos no `AGENTS.md`, mediante pedido explícito; não fazem parte da entrega atual em Homologação.
  - **Decisões já fechadas:** qualquer chamado consultável pelo analista; sem armazenamento de auditoria próprio; valores podem ser informados manualmente; autoria no histórico nativo será observada na prática depois que a ferramenta estiver pronta e não bloqueia o MVP.
  - **Revisão da PR #193 (2026-12-24):** o Revisor bloqueou o SHA `9523eafa` após a CI #601 falhar na ordem pública do catálogo e na integração Supabase por conflito de porta 54324. A ordem de registro foi corrigida e valores inativos conhecidos são bloqueados. Valores sem correspondência na página consultada continuam permitidos conforme a decisão de entrada manual, com aviso de que validade e vínculos não foram comprovados. A confirmação assinada e a releitura reduzem alterações desatualizadas, mas duas retomadas simultâneas ainda podem emitir PATCH. Não existe consumo único persistente nem trava atômica comprovada. A revisão também apontou ausência de testes focados para confirmar, recusar, falhar e concorrência. A [revisão do Revisor](../../revisor/DOSSIER.md) mantém o bloqueio.
  - **Revalidação da PR #193 (2026-12-24):** no SHA `145e2c97`, CI #604 concluiu 9/9. O Revisor confirmou ordem e bloqueio de inativos no registro `52bf4359` da main. Foi acrescentado `tests/movidesk-ticket-edit-transport.test.ts`, com transporte MCP moderno, assinatura real e cliente Movidesk simulado. Cobriu confirmação, recusa, cancelamento, ausência de formulário, estado adulterado, identidade diferente, autorização simulada negada, proposta desatualizada, escrita incerta e falha da releitura. O teste focado passou localmente. A integração completa de OAuth e o cliente real permanecem sem validação nesta etapa. A concorrência distribuída continua sem garantia de consumo único.
  - **Revisão final do código `52cce9dc` (2026-12-24):** CI #609 concluiu 9/9. O Revisor confirmou o histórico preservado (83 adições e nenhuma remoção no dossier contra main), a apresentação de inclusões/remoções e os nomes disponíveis. O teste de transporte passou com dados simulados. Não houve acesso ou escrita em chamados reais. A PR permanece em rascunho. A confirmação no cliente real e o risco de duas retomadas simultâneas continuam sem validação de ponta a ponta.
  - **Homologação v33 publicada em 2026-12-24:** a pedido do usuário, o Site HML `appgprj_6b1d6e73142c8191b258adbbe464b01e` recebeu a fonte Sites `869cfe01e4535e65e010db0bb2f6689c11d178c6`, baseada na PR #193 e preservando a sobreposição CenciHub já existente em HML. Deployment `appgdep_6b2cb410616881919a056ffe80db406a` concluiu `succeeded` em https://beta-mcp-homolog.thngrns.chatgpt.site, audiência pública e revisão de ambiente 20 preservadas. Build oficial passou. Raiz, metadados OAuth e protected-resource responderam 200; tools/list moderno retornou 36 ferramentas e confirmou `movidesk_update_ticket` com `movidesk:read` e `movidesk:write`. A descoberta pública não comprova confirmação no cliente autenticado. Nenhum chamado foi consultado ou alterado nesta publicação. Produção não foi alterada.
  - **Descoberta no cliente Codex após v33 (2026-12-24):** a lista de ferramentas disponibilizada nesta sessão para Íris HML ainda não contém `movidesk_update_ticket`, apesar de o catálogo público do servidor já contê-la. A causa da divergência não foi comprovada. A documentação da OpenAI orienta atualizar a conexão customizada no ChatGPT e iniciar nova conversa após mudanças de catálogo. Ver https://developers.openai.com/plugins/deploy/connect-chatgpt#refresh-metadata. Validar no cliente após a atualização, sem executar escrita automaticamente.
  - **Integração confirmada em 2026-12-28:** a PR #193 foi mesclada em 2026-12-24 no commit `74244a91019a83329c4945a01ec052ebc4a8d304`, confirmado no GitHub e ancestral da main consultada em `b7ede8a0`. Os registros de rascunho acima descrevem o período anterior ao merge. A publicação HML v33 é uma evidência histórica e não comprova o estado atual de Produção.
  - **Verificação de encerramento em 2026-12-28:** a suíte local TypeScript passou com 493 testes aprovados, 1 ignorado e nenhuma falha; 12 testes focados, typecheck, inventário de contratos, catálogo semântico, build e 26 testes de renderização passaram. A revisão independente confirmou que a mesma confirmação é consumida uma única vez por ID no D1 antes do PATCH. O registro temporário contém apenas ID da confirmação e expiração, com janela de 10 minutos e limpeza na próxima operação; não guarda histórico de edição. Propostas diferentes ainda podem concorrer entre a última leitura e o PATCH, pois não há trava atômica no Movidesk. A rejeição HTTP é reconciliada com os campos observáveis e não há retentativa automática.
  - **HML consultada em 2026-12-28:** Sites confirmou publicação v35, deployment `appgdep_6b2d832f883481919ea32c8db3ae0ba8`, fonte Sites `ba1a808130167862c394e72fd42bcd6c65df5cb7`. A descoberta pública retornou 36 ferramentas e incluiu `movidesk_update_ticket`; o catálogo da Íris HML também passou a exibi-la nesta conversa. Isso não comprova equivalência integral do código com a main nem a confirmação interativa. Nenhum chamado foi consultado ou alterado nesta verificação.
  - **Cancelamento validado pelo usuário em 2026-12-28:** o teste manual na Íris HML usou somente o chamado autorizado 20261127000000454. O cliente informou recusa da execução e o usuário confirmou que o cancelamento funcionou. Nenhuma gravação foi confirmada no relato. Não foi fornecido trace ID.
  - **Apresentação da confirmação revisada em 2026-12-28:** a proposta da ferramenta passa a usar nomes de campos em português, valores legíveis, linhas separadas e avisos próprios. Pessoas e serviços aparecem pelo nome quando disponível, com código para identificação; para clientes novos, são consultados até três nomes adicionais somente na preparação, com retorno ao código quando indisponíveis. A retomada preserva a comparação dos IDs sem repetir essas consultas. Controles de texto e direção são escapados. A escolha adicional confirm/cancel foi retirada do novo formulário; o aceite ou recusa nativos determinam o resultado. Respostas no formato anterior continuam compatíveis. O estado assinado e o consumo único permanecem ativos.
  - **Auditoria funcional relatada pelo usuário em 2026-12-28:** o relatório anexado da Íris HML informa 18 cenários planejados, 16 executados, 15 aprovados, 1 inconclusivo e 2 não executados. As alterações foram agrupadas em três propostas, com duas respostas verified e uma accepted_pending. Título, categoria, urgência, tipo, responsável/equipe, clientes, tags, sequência e alteração conjunta foram relatados como persistidos. Status/justificativa e serviço ficaram sem execução por falta de vínculos ou serviço ativo disponível. As seis validações de entrada foram relatadas como aprovadas. A leitura independente foi informada pelo cliente; não foi reproduzida nesta conversa. O trace informado é apenas do health check. A interface visual da nova confirmação não foi validada pelo relatório.
  - **SLA inconclusivo:** o relatório informa proposta UTC de 16:46:48 e retorno 19:46:48 sem fuso, com diferença de três horas e accepted_pending. A [documentação oficial do Movidesk](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api) declara slaSolutionDate em UTC e exemplifica retorno sem sufixo. O código envia o valor UTC em JSON sem conversão adicional e interpreta valores sem fuso como UTC. Não há evidência suficiente para atribuir a diferença ao servidor, à API ou à apresentação. Evitar compensação fixa de três horas sem confirmar o contrato e os valores brutos sanitizados.
  - **Próximas ações:** investigar o SLA comparando entrada UTC, corpo efetivamente enviado e resposta bruta sanitizada ou evidência do fornecedor, sem repetir a gravação. Validar no cliente HML o formulário de confirmação revisado após publicação autorizada. Avaliar vínculos de status/justificativa e serviço quando houver fonte confiável; preservar a limitação de catálogos. Qualquer nova alteração real exige autorização específica para o chamado de teste. Propostas distintas ainda podem concorrer. Merge e publicação em Produção seguem o fluxo exclusivo do Revisor.

  - **Reconciliação de 2026-12-24:** preservado o histórico da main, incluindo auditoria P0 e reconciliações das PRs #189 e #194. A confirmação de listas mostra inclusões e remoções, IDs e nomes de clientes quando disponíveis. Nomes não retornados são identificados como indisponíveis. O teste sintético de transporte cobre a apresentação das listas.


- **Alta — validar paginação e vínculos em HML:** paginação de status validada no relatório de 2026-12-23. Validar páginas distintas, término, ordenação e duplicatas de urgências e categorias; verificar serviços e seus vínculos em teste separado. Investigar justificativas por status. A sondagem de justificativas é candidata e não possui contrato confirmado. Registrar os resultados antes de declarar cobertura completa.

- **Padronização transversal dos contratos MCP:** o fluxo de confirmação e edição de título e a atualização de conhecimento tiveram aceite funcional informado em Produção em 2026-12-28, conforme registro ao fim deste dossier. Para outros campos de edição, validar somente quando houver necessidade funcional e autorização específica. Acompanhar os limites reais dos catálogos na origem e as pendências condicionadas do [plano de padronização](../../docs/plans/iris-mcp-contract-standardization.md), sem repetir o aceite já informado.

- **Alta — validar as rotas candidatas com leitura autenticada:** confirmar origem e permissões do token no servidor, obter autorização explícita para publicar diagnóstico em Homologação e testar somente GET das rotas candidatas, com limites e saída sanitizada. Concluir apenas após verificar formato, dados e contrato de cada rota. Ver sondagem pública registrada acima.

- **Alta — concluir cobertura dos catálogos para escrita:** confirmar com o fornecedor ou fonte administrativa autorizada as consultas completas ainda não documentadas. Validar em Homologação o retorno de equipes, ativos e campos adicionais com dados autorizados. Não inferir opções disponíveis a partir de valores de um chamado.

- **Etapa `movidesk:read`:** consultas de serviços, pessoas, status, urgências e categorias foram implementadas. Equipes, ativos e campos adicionais retornam vínculos ou valores observados. Para ampliar a cobertura, confirmar fonte e contrato de cada catálogo completo antes de criar consultas novas.

- **Alta — fechar a cobertura de configuração para edição:** confirmar com documentação ou fornecedor a disponibilidade de catálogos de status, justificativas, urgências, campos adicionais, tags e ativos; validar retorno seletivo de equipes. Registrar fonte e limites por campo. Ver [inventário de edição](#inventário-da-edição-de-chamados--pesquisa-de-2026-12-23). Não presumir que valores observados em chamados formam catálogo completo.
- **Edição de chamados — MVP concluído no escopo aprovado:** a PR #216 usa a aprovação gerenciada pelo cliente MCP. A Íris revalida permissões e estado e confere a gravação. O cliente pode permitir a chamada conforme suas configurações; o servidor não recebe comprovante independente do clique. Campos sem contrato comprovado permanecem bloqueados. Ações e criação ficam fora desta ferramenta.
- **SLA — pendência não bloqueante do MVP:** investigar a diferença aparente de três horas quando houver necessidade e autorização específica para o chamado 20261228000000305. A leitura histórica não comprova o valor enviado à API. Não aplicar compensação fixa de fuso sem evidência.


**Reconciliação de status — 2026-12-16:** a lista abaixo contém snapshots escritos antes da aprovação, merge e publicação da PR #174. Revisão/CI/merge/publicação das entregas registradas ali foram concluídos; não trate referências a esses itens como PR aberta nem como tarefa de implementação pendente. Pendências reais atuais: verificar remotamente, somente leitura, o ledger e as RPCs das sete migrations; definir uma execução segura por a base ser compartilhada com Produção; depois repetir probes sintéticos e fazer UAT manual no Codex Windows/ChatGPT Web. Onda 1.4 permanece adiada; SLA exige configuração oficial antes de qualquer métrica de conformidade. O fechamento operacional e evidências estão no resumo canônico acima e no [dossier Supabase](../../infra/supabase/DOSSIER.md#próximos-passos).

- **Snapshot pré-merge da PR #174 — Fase 4/Onda 4.1c:** `movidesk_get_ticket_metrics` está no SHA `5412cae` da PR #174. Todos os checks da CI #49657355774 passaram. Revisão independente e smokes autenticados Codex Windows/ChatGPT Web permanecem pendentes.
- **Snapshot pré-merge da PR #174 — Fase 4/Onda 4.2:** análise dos contratos públicos confirmou que a API retorna prazo e realização de resposta/solução e alguns tempos em horas úteis; não expõe, nesse conjunto de campos, a configuração efetiva de calendário, feriados, regras e pausas. Não calcular conformidade SLA até conferir configuração e preenchimento reais. Detalhes e fontes oficiais no [roadmap](../../docs/plans/iris-mcp-implementation-roadmap.md#onda-42-atendimento-e-sla).
- **Snapshot pré-merge da PR #174 — Fase 4/Onda 4.3:** commit `3da5bdb` está na PR #174 e CI #49660005386 passou integralmente. A ferramenta seleciona atual/arquivo, pagina candidatos em blocos de até 8 e sinaliza cobertura isolada; revisão independente e smokes autenticados Codex Windows/ChatGPT Web permanecem pendentes. Nenhuma chamada remota, publicação ou merge.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.1a:** commit `3a5bff4` está na PR #174 e CI #49663378501 passou integralmente. `movidesk_get_ticket` devolve `NOT_FOUND` estruturado no 404 específico do proxy e separa 401 do Movidesk de falha OAuth MCP, evitando desafio incorreto de reconexão; OAuth MCP inválido continua gerando challenge. Respostas 429 preservam `Retry-After` validado (0–3600 s) e retornam `RATE_LIMITED` com intervalo, sem corpo upstream. Envelope inclui origem, HTTP status, retryabilidade/intervalo, `traceId`, detalhes sanitizados, parcialidade e efeitos colaterais; telemetria reconhece `NOT_FOUND`, `UNAUTHENTICATED` e `RATE_LIMITED`. Runtime integrado 33/33, recorte caracterização/smoke 79/79, suíte TypeScript completa (`tests/*.test.ts`) 356 aprovados/1 opcional ignorado/0 falhas, build/render 24/24, typecheck, catálogo semântico, lint direcionado (rota, teste e helper novo) e diff check passaram. Lint amplo dos arquivos tocados aponta nove `no-explicit-any` em trechos preexistentes de `mcp.ts`/`mcp-tools.ts`, fora das alterações desta subonda.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.1b:** alterações locais normalizam erros de `movidesk_get_ticket_timeline`, `movidesk_summarize_ticket` e `movidesk_classify_ticket_issue` com o mesmo envelope; 404 é `NOT_FOUND` sem retry e separado de retorno vazio, 503 é `UPSTREAM_UNAVAILABLE` retryable, e erros OAuth permanecem no fluxo de autorização. A rota HTTP sanitiza o corpo upstream em 429 e preserva somente `Retry-After` validado. Runtime integrado 34/34, recorte focado 103/103, suíte TypeScript completa 357 aprovados/1 opcional ignorado/0 falhas, build/render 25/25, typecheck, catálogo semântico, lint focado e diff check passaram. CI e revisão para este commit pendentes; a Onda 5.1 continua aberta para os outros handlers. Sem consulta remota, publicação ou merge.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.1c:** commit `ec6001f` está na PR #174 e CI #49666248919 passou integralmente. `movidesk_search_tickets`, `movidesk_list_open_tickets`, `movidesk_search_people` e `movidesk_list_services` padronizam falhas e respostas malformadas; erros upstream tipados não são confundidos com resultados vazios. Busca sem critério seletivo retorna `INVALID_ARGUMENT` antes de chamar o provedor. Filtros, paginação e sucesso permanecem iguais. Runtime integrado 34/34, smoke/caracterização 79/79, suíte TypeScript completa 357 aprovados/1 opcional ignorado/0 falhas, typecheck, catálogo semântico e diff check passaram. Build/render passou 25/25 na 5.1b.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.1d:** alterações locais padronizam erros de `movidesk_get_backlog` e `movidesk_get_ticket_metrics`, incluindo corpo malformado, 5xx, 429/`Retry-After` e datas inválidas. As duas fontes concorrentes são aguardadas até conclusão; nenhuma é exibida como completa quando a outra falha. Runtime integrado 35/35, recorte de caracterização/esquema MCP 66/66, suíte TypeScript completa 358 aprovados/1 opcional ignorado/0 falhas, build/render 25/25, typecheck, catálogo semântico, lint focado e diff check passaram. CI desta subonda pendente; a Onda 5.1 segue aberta para os demais handlers. Sem consulta remota, publicação ou merge.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.1e:** `movidesk_list_ticket_attachments`, `movidesk_get_attachment` e `movidesk_list_metadata` agora declaram o envelope comum e estruturam falhas. O download continua condicionado à associação do hash com o ticket; associação ausente retorna `NOT_FOUND` sem baixar conteúdo. Rate limit mantém o intervalo recomendado validado; limite local de tamanho é `INVALID_ARGUMENT`; respostas malformadas são falha, nunca catálogo vazio. Cursor inválido também é `INVALID_ARGUMENT`. Testes focados 58/58; suíte TypeScript integral 358 aprovados, 1 opcional ignorado, 0 falhas; build/render 25/25; typecheck, validador semântico, lint focado no normalizador e diff check passaram. Lint amplo dos arquivos tocados aponta apenas os usos `any` preexistentes, fora do diff. CI pendente; Onda 5.1 segue aberta. Nenhuma consulta real, publicação ou merge.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.1f:** `movidesk_search_ticket_content`, `movidesk_find_similar_tickets` e `movidesk_detect_recurrent_issues` usam o envelope comum tipado. Respostas inválidas resultam em `INTERNAL_ERROR`; erros upstream são `UPSTREAM_UNAVAILABLE`, `RATE_LIMITED` ou `NOT_FOUND` conforme status, com `Retry-After` limitado a 0–3600 s. A busca por conteúdo inclui `error` no schema e não transforma falha em lista vazia. Similaridade e recorrência publicam `error` tipado; recorrência por enriquecimento parcial continua resultado parcial com `meta.partial=true`. `isError: false` é preservado no sucesso síncrono/Tasks. Testes focados 60/60, runtime Tasks e smoke de parcialidade aprovados; TypeScript integral 360 aprovados/1 opcional ignorado/0 falhas; build/render 25/25, typecheck, catálogo semântico, lint focado do normalizador e diff check passaram. CI pendente; nenhuma consulta real, publicação ou merge.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.2a:** `movidesk_search_people` recebeu `name` como critério seletivo por igualdade exata em `businessName`/`corporateName`; o valor é escapado como literal OData e pode se combinar a filtro adicional. Busca ampla continua bloqueada. Filtros combinados acima de 1.000 caracteres são rejeitados localmente como `INVALID_ARGUMENT`, sem chamada ao Movidesk. A API documenta igualdade/intervalo e não publica operador de substring; `movidesk_list_services.name` portanto continua exato. Não varreremos todo o catálogo de serviços para simular `contains`, pois o custo, limite de 10 req/min e completude não seriam controláveis. Testes focados 61/61; suíte TypeScript 361 aprovados/1 opcional ignorado/0 falhas; build/render 25/25; typecheck, catálogo semântico, lint focado e diff check passaram. CI #49673129035 passou integralmente. Fontes: [API de Pessoas Movidesk](https://atendimento.movidesk.com/kb/pt-br/article/189/movidesk-person-api) e [guia oficial de filtros OData](https://atendimento.movidesk.com/kb/pt-br/article/304284/filter-operadores-quantitativos-expressoes-lambda). Sem consulta real, publicação ou merge.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.2b:** `movidesk_search_tickets` agora recusa a combinação de ID interno e protocolo como `INVALID_ARGUMENT` antes de consultar o Movidesk, alinhando o handler à descrição já publicada. Testes focados 62/62; suíte TypeScript 362 aprovados/1 opcional ignorado/0 falhas; typecheck e diff check passaram; build/render 25/25. CI #49673946083 passou integralmente.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.2c:** busca textual e similaridade distinguem a página de candidatos dos resultados encontrados nela: retornam contagem, offset, tamanho e truncamento de candidatos, e sinalizam que cada análise de similaridade é isolada à página fornecida. Descrições documentam que total não é global e que skip pagina candidatos. Suíte TypeScript 362 aprovados/1 opcional ignorado/0 falhas; typecheck; build/render 25/25; contrato MCP HTTP e diff check passaram. CI #49675359501 passou integralmente.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.3a:** `movidesk_get_ticket_timeline`, `movidesk_summarize_ticket` e `movidesk_classify_ticket_issue` agora podem consultar IDs e protocolos em `/tickets/past` por `include_past=true`, mantendo `false` como conjunto atual. A busca de protocolo e a recuperação do registro completo usam o mesmo modo. Testes direcionados 76/76; suíte TypeScript 363 aprovados/1 opcional ignorado/0 falhas; typecheck; build/render 25/25; diff check passaram. CI #49676107816 passou integralmente. Fontes oficiais: [API de Tickets](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api) e [API de Tickets/Past](https://atendimento.movidesk.com/kb/pt-br/article/446011/movidesk-ticket-api-past).
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.3b:** resumos e classificações incluem `evidenceReferences`, com trecho, origem e, para ações, ID/índice/data da interação quando fornecidos. A conversão aceita IDs de ação numéricos e os campos `evidence` atuais continuam disponíveis. Testes focados 76/76; suíte TypeScript 363 aprovados/1 opcional ignorado/0 falhas; typecheck; build/render 25/25; diff check passaram. CI #49676810399 passou integralmente.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.3c:** timeline informa `returnedActionCount`, `expectedActionCount` e `complete` quando a API expõe `actionCount`; valor desconhecido fica `null`, e divergência fica `false`. Resumos marcam `incomplete` se o contador indicar ações ausentes. Testes direcionados 87/87; suíte TypeScript 365 aprovados/1 opcional ignorado/0 falhas; typecheck; build/render 25/25; diff check passaram. CI #49677422742 passou integralmente. Fonte: [API oficial de Tickets/Past](https://atendimento.movidesk.com/kb/pt-br/article/446011/movidesk-ticket-api-past).
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.4a:** `knowledge_list_sources`, `knowledge_get_record`, `knowledge_search` e `knowledge_import_movidesk_ticket` retornam erros MCP estruturados; parâmetros/cursors inválidos são `INVALID_ARGUMENT`, falhas internas/unavailability informam origem e rastreamento, e timeout de importação marca possível efeito colateral. Testes focados 36/36; suíte TypeScript 366 aprovados/1 opcional ignorado/0 falhas; typecheck; build/render 25/25; diff check passaram. CI #49678519658 passou integralmente.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.4b:** `record_feedback` retorna erros tipados para argumentos, ferramenta desabilitada e armazenamento; timeout pode ter persistido o registro e informa que repetição deve manter a mesma chave idempotente. Testes focados 45/45; suíte TypeScript 367 aprovados/1 opcional ignorado/0 falhas; typecheck; build/render 25/25; diff check passaram. CI #49679213554 passou integralmente.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.5a:** revisão dos metadados MCP identificou ausência de `idempotentHint` e `openWorldHint=false` incorreto para leituras externas do Movidesk. As 28 ferramentas agora declaram idempotência explicitamente; catálogo Movidesk marca interação com mundo externo, operações internas continuam mundo fechado. O teste via Streamable HTTP verifica quatro hints e equivalência SDK/wire. Testes focados 68/68; suíte TypeScript 367 aprovados/1 opcional ignorado/0 falhas; typecheck; build/render 25/25; JS 29/29. CI #49679885258 passou integralmente.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.5b:** schema de `movidesk_detect_recurrent_issues` tipa grupos, tendências, métricas, sinais e metadados de cobertura, com teste do contrato serializado em `tools/list`. Testes direcionados 66/66; suíte TypeScript 367 aprovados/1 opcional ignorado/0 falhas; typecheck e diff check passaram. CI #49680445801 passou integralmente.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.5c:** timeline agora declara eventos e campos de atribuição com tipos explícitos; resumo/classificação declaram IDs e protocolos como texto ou número; similaridade declara resultados, pontuação, sinais e confiança. O wire test valida as formas MCP anunciadas. Testes direcionados 66/66; suíte TypeScript 367 aprovados/1 opcional ignorado/0 falhas; typecheck e diff check passaram. CI #49680944708 passou integralmente.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.5d:** consultas de tickets, pessoas, serviços e busca textual agora publicam objetos com propriedades conhecidas tipadas e preservam campos adicionais selecionados/expandidos por OData; backlog usa o mesmo contrato de ticket. Testes direcionados 66/66; suíte TypeScript 367 aprovados/1 opcional ignorado/0 falhas; typecheck; build/render 25/25; diff check passaram. CI #49681762404 passou integralmente.
- **Snapshot pré-merge da PR #174 — Fase 5/Onda 5.5e:** campos `details` dos erros de Movidesk, knowledge e feedback usam schema de JSON recursivo e sanitizado; o wire test verifica a referência de tipo em vez de anunciar valores arbitrários. A auditoria não encontrou outros `z.unknown()` em tools knowledge/process/health. Testes focados 50/50; suíte TypeScript 367 aprovados/1 opcional ignorado/0 falhas; typecheck e diff check passaram. CI pendente.
- **Fechamento técnico da Onda 5.5:** inventário das 28 ferramentas registradas encontrou 30 declarações de saída no runtime e nenhuma ocorrência de `z.unknown()`, `z.any()` ou records de unknown. Schemas com propriedades abertas mantêm os campos OData selecionados/expandidos. A compatibilidade real com Codex Windows e ChatGPT Web ainda requer UAT na Fase 6; checks MCP HTTP sozinhos não comprovam a experiência nesses clientes.

- **Snapshot pré-merge da PR #174 — Fase 4/Onda 4.1a — `movidesk_list_metadata` (parcial, PR #174):** CI #49648895161 passou integralmente no commit `77779e5`; a revisão independente encontrou uma lacuna P2 de descrição do `outputSchema`, corrigida e confirmada como resolvida. O run #49649616874 teve disputa do runner pela porta 54324 antes de iniciar os testes de integração; CI #49650197582 passou integralmente no commit `55ecbbd`. Smoke autenticado em Homologação no Codex Windows e ChatGPT Web continua pendente. Metadados completos de status customizados/urgências não são fornecidos pelo endpoint `/services`; manter essa limitação explícita. Backlog e métricas básicas foram implementados na Onda 4.1; veja os registros de estado atualizados acima.
- **Snapshot pré-merge da PR #174 — Fase 4/Onda 4.1b — `movidesk_get_backlog` (implementação local, PR #174):** ferramenta nova consulta `/tickets` e `/tickets/past` sem filtro de data, exclui estados `Resolved`, `Closed` e `Canceled` e retorna páginas separadas, com `current_skip`/`historical_skip`, truncamento, próximo offset e completude agregada. Se uma fonte falhar ou vier malformada, não apresenta a outra como sucesso completo. A ferramenta antiga `movidesk_list_open_tickets` ficou intacta. Testes focados passaram 89/89; suíte TypeScript integral 374 aprovados, 1 teste opcional ignorado, 0 falhas; build/render 24/24; typecheck e validador semântico passaram. ESLint focado reporta somente erros preexistentes: `any` antigos em `mcp-tools.ts`/fixture de teste e regra `react-hooks/set-state-in-effect` em `user-admin-panel.tsx`. CI workflow #424 (`49653519161`) passou integralmente no SHA `dc88a56`. Revisão independente e smokes autenticados Codex Windows/ChatGPT Web ainda pendentes. Não houve chamada real ao Movidesk, publicação ou merge.
- **Snapshot pré-merge da PR #174 — Fase 4/Onda 4.1c — `movidesk_get_ticket_metrics` (implementação local, PR #174):** consulta uma métrica por chamada (criação, última resolução, fechamento ou pendências atuais) em `/tickets` e `/tickets/past`. Períodos são dias UTC inclusivos e usam intervalos OData com limite superior exclusivo; agrupamentos refletem atributos atuais dos tickets, não o estado da dimensão na data do evento. O Movidesk documenta listas paginadas, sem endpoint de agregação; por isso, a resposta soma somente as páginas retornadas, sinaliza `complete`, continua offsets independentes, deduplica IDs e explicita que métricas de evento não são aditivas entre si. Paginação respeita o teto de offset 10.000 e indica quando esse teto impede completar a coleta; uma chamada faz duas requisições, diante do limite oficial de 10/minuto. Suíte, build e CI #49657355774 passaram; revisão independente e smokes autenticados Codex Windows/ChatGPT Web permanecem pendentes. Sem consulta real, publicação ou merge.
- **Snapshot pré-merge da PR #174 — Fase 3/Onda 3.1 — revisão e homologação:** a implementação está commitada na PR #174 e CI #49622204077 passou 8/8; obter revisão independente e, após autorização de publicação em Homologação, validar a ferramenta autenticada no Codex Windows e ChatGPT Web.
- **Snapshot pré-merge da PR #174 — Fase 3/Onda 3.2 — compatibilidade autenticada:** revisão independente concluída sem bloqueios; CI passou em #49629922538 e #49630581512; Homologação v9 publicada e smokes HTTP anônimos passaram. Falta autenticar a conexão de Homologação no Codex Windows e ChatGPT Web e testar um arquivo sintético para confirmar apresentação/limites do resource binário. Ainda sem teste autenticado nos clientes ou arquivo real.
- **Snapshot pré-merge da PR #174 — Fase 2/Onda 2.1 — homologação:** obter revisão independente e testar `knowledge_get_record`, `knowledge_search` e `knowledge_list_sources` em Codex Windows e ChatGPT Web. CI #49608198332 passou; migrations não foram aplicadas remotamente e publicação segue fora do escopo atual.
- **Snapshot pré-merge da PR #174 — Fase 2/Onda 2.3 — homologar diagnóstico de saúde:** obter revisão independente e validar `iris_health_check` em Codex Windows e ChatGPT Web. A suíte Node tem 334 aprovados, 1 teste opcional pulado e 0 falhas; typecheck/build e ESLint dos demais arquivos alterados passaram; contrato de trace ID foi verificado ponta a ponta no D1; CI #49617545473 passou 8/8. Nenhuma migration remota.

- **Evolução de autodiagnóstico:** após concluir a fase 1 do índice no Plugin, planejar `record_feedback` para receber automaticamente somente autodiagnósticos acionáveis, sustentados por resultado observado e motivados por lacuna de conhecimento/capacidade/experiência. Preservar `feedback:write`, aceite OAuth, sanitização, idempotência, `FEEDBACK_CAPTURE_ENABLED` desligada até gates próprios, e separação entre score baixo, falha operacional e frustração. Revalidar o payload/Supabase antes de propor migration; testar sucesso, falha sem bloquear resposta, scope/flag ausentes, duplicidade e inferência não confirmada. Plano transversal: [`feedback-and-self-diagnosis.md`](../../docs/architecture/feedback-and-self-diagnosis.md#evolução-priorizada-confiabilidade-aprendizagem-e-autodiagnóstico-2026-12-14).

- **Alta — integrar e publicar os detalhes sanitizados dos Logs do Worker:** após testes e CI, revisar pela PR desta branch; publicação em Produção continua sob o fluxo exclusivo do Revisor. Após o deploy autorizado, conferir leitura autenticada master, negar viewer e confirmar que caminho/quadros aparecem sem query, mensagem original, payload, identidade ou IP.


- **Alta — validar limpeza oportunista de Tasks em Produção.** Confirmar expiração lógica e remoção física após tráfego MCP conforme #145. Sem tráfego a remoção pode aguardar.
- **Alta — validar subscriptions no cliente:** a chamada autenticada `knowledge_list_sources` funcionou após a versão Sites 130, mas a conexão disponível expõe ferramentas MCP e não os métodos genéricos de recursos/stream. Testar com cliente que permita `resources/list`, `resources/read`, subscribe, acknowledgement, notificação, unsubscribe e reconexão; registrar limites específicos do ChatGPT sem inferir suporte a partir do código do servidor.

- **Validar a credencial e as RPCs no runtime após a correção da Issue #117:** o código desta branch separa HTTP 401 (`invalid_credentials`), 403 (`permission_denied`), 404 (`rpc_not_found`) e falhas de serviço; testes locais cobrem health check, overview, navegador, RPCs de processos e diagnóstico seguro no painel. Isso corrige a classificação e visibilidade do erro, mas não confirma a validade da chave mascarada nem os grants no Supabase remoto. Após merge/publicação autorizados, confirmar `SUPABASE_URL`/`SUPABASE_SECRET_KEY` pelo inventário sem expor valores e fazer leituras autenticadas com `knowledge:read`; conferir os grants de `service_role` somente se o 403 persistir. Não executar migrations ou escritas remotas como parte desta correção. Manter a Issue [#117](https://github.com/gmtth/beta-all/issues/117) aberta até essa evidência live.

- **Alta — validar feedback após publicação da #141.** Conferir em sessão master o panorama, navegação, detalhes, ações de revisão e layout mobile sem alterar registros. CI inicial 49358922280.

- **Publicar e validar as correções do diagnóstico em Produção:** PR #128 integrada no SHA `8588e2a3cbdd978fdeaf88f91bbf9ff84288059a`, CI `49313821068` aprovada. Após autorização/publicação pelo fluxo do Sites, validar em Produção `knowledge_list_sources`, buscas seletivas de pessoas/serviços, saída de processo sem título e semântica de status. Homologação legada não é evidência; disponibilidade funcional em Produção ainda não foi confirmada.

- **Descrições nativas de uso para todas as ferramentas (PR #124, 2026-12-14):** a norma estabelece `title`, `description`, `inputSchema` e, quando útil, `outputSchema` como o canal nativo para ensinar o ChatGPT a selecionar, preencher e interpretar cada ferramenta. A revisão cobre as 17 ferramentas; o teste de catálogo verifica descrições não genéricas e descrição em cada propriedade de entrada serializada. Foram corrigidas divergências de filtros em `movidesk_search_people` e `movidesk_list_services`, mapeamento de `active` para `isActive` e semântica substitutiva do `filter` em `movidesk_list_open_tickets`. A branch `codex/mcp-tool-guidance-completeness` foi reconciliada com `origin/main` em `4f465c5f466e4aff91e7896bcb61e877f2febf1f`; head local/remoto confirmado à época `9ad1455ab563b8a2d0d8293176e278fc288c4c46`; workflow `49298651089` (`#251`) estava em andamento naquele registro. No head reconciliado, a suíte MCP recomendada passou 185/185 e o foco de contratos 68/68; typecheck, build Vinext, validador semântico e `git -c core.whitespace=cr-at-eol diff --cached --check` também passaram. A PR #124 foi integrada na sequência de PRs #124/#125/#126; a publicação atual v128 está registrada acima. O consumo das descrições deve ser validado em `tools/list` no MCP integrado e no ChatGPT após publicação autorizada.
- **Concluir os gates da fase MCP das 15 ondas:** PR #115 está integrada em `f26a3a9a4c44dfacecdc7246f4784d5587ea7aa8`; CI pré-merge passou 8/8. Ondas 12 e 14 estão implementadas localmente na PR atual, com testes D1/Workerd; faltam CI da nova PR, revisão, teste wire completo de `subscriptions/listen`/unsubscribe e confirmação do host real. Homologação v8 publicada anteriormente é legado e não serve como evidência deste código; após merge/publicação autorizados, atualizar o ambiente correto e validar o consumo autenticado no host real. Fechar os critérios de aceite das 15 ondas antes de declarar a fase concluída. Plano por onda em [`iris-mcp-capability-evolution.md`](../../docs/plans/iris-mcp-capability-evolution.md).

- **Onda 6 — contratos de respostas por ferramenta (PR #115):** smokes Streamable HTTP sintéticos cobrem busca de processos, conhecimento, tickets similares/recorrentes, pessoas/serviços, consulta/análise de ticket, busca lexical e ferramentas de escrita. Casos existentes verificam vazio, falha de fonte, truncamento/continuação, argumentos inválidos, autorização e sanitização, conforme aplicável. A revisão final adicionou cobertura wire para coleções malformadas em busca de tickets/pessoas/serviços; busca de conteúdo com correspondência, vazio, falta de escopo e truncamento; classificação conservadora com histórico insuficiente; importação com sucesso, falha de persistência, ticket inexistente/incompatível, fonte Movidesk indisponível e ID inválido sem lookup; feedback com sucesso, falha de persistência e rejeição semântica antes de gravar. Similaridade/recorrência cobrem sucesso, vazio, paginação/continuação, falha de detalhe, enriquecimento parcial (`meta.partial`) e o teto de 100 candidatos com truncamento. A timeline confirma a preservação integral de 30 eventos sintéticos e textos acima de 500 caracteres.

**Fila de propostas no painel — incompatibilidade com RPC legada e erro/vazio (2026-12-14):** o relatório fornecido confirma uma proposta nova sem `proposed_process_summary`; os logs de Produção mostram falhas 500/503 na leitura da fila, mas não incluem o corpo bruto da RPC. A implementação rejeitava `process_summary: null`, embora a migração que converte resumo omitido para `''` ainda não esteja aplicada ao Supabase remoto. `SupabaseWorkProcessStore.listProposals` agora trata `null` como resumo vazio para compatibilidade retroativa, sem alterar dados nem exigir migration. O painel mostra diagnóstico específico para `invalid_response`/`rpc_unavailable` e não apresenta “Não há propostas pendentes” quando a leitura falha. Regressão local coberta; não comprova a resposta da RPC remota nem a visibilidade da proposta real até publicar e consultar novamente.

**Produção v130 — correção e smoke da fila de propostas (2026-12-14):** PR #131 foi revisada, CI #276 passou em 8/8 e a alteração entrou em `main` no SHA `d364e19056f9b019ef48ecdd768ab79f83e43add`. O Site Produção `appgprj_6a7e4b46e0488191bf0e58066ab738d6` recebeu v130 no deployment `appgdep_6b20279ecb9881919231756ece4fba7d` (`succeeded`), fonte Sites `d2446da22fa8dc9feafe45f090e48241de0bbb1d`, env revision 18, URL `https://beta-mcp.thngrns.chatgpt.site`; audiência `public` preservada. O smoke sem sessão ao GET administrativo da fila retornou 401 JSON, como esperado; a leitura autenticada não foi verificada. Não houve escrita em Supabase nem nova submissão/aprovação. A confirmação de visibilidade da proposta requer atualizar o painel com sessão master.

**Histórico das verificações anteriores e do acompanhamento na v130 (PR #136).** A confirmação posterior consta na verificação da v131.

 **Alta — restaurar e confirmar leitura da fila em Produção:** evidência live adicional de 2026-12-14: o D1 de telemetria registra três chamadas recentes `work_process_submit_proposal` com resultado `success` (incluindo uma próxima ao erro mostrado), enquanto `GET /api/admin/work-processes?status=pending&limit=50&offset=0` repetiu HTTP 503. Isso indica que o handler da ferramenta reportou sucesso e que o bloqueio observado no painel está na leitura administrativa; telemetria não contém ID nem linha bruta da proposta e não prova persistência por inspeção direta no Supabase. O Site estava na v129, deployment `appgdep_6b2012c6b2d8819181bbbc55c3952e93`, fonte Sites `542c6c9ecf059b027f85eba3dfc26568e3b5f518`, audiência `public`, env revision 17. PR #131 continuava não integrada; portanto, não presumir que a v129 inclua sua correção retrocompatível para `process_summary: null` ou a exigência de resumo no envio. Não reenviar nem aprovar as propostas potencialmente já registradas; depois da correção integrada/publicada, apenas atualizar a fila e verificar a proposta existente. A resposta bruta da RPC administrativa permanece necessária para confirmar a causa específica do 503.

 **Alta — confirmar a leitura da proposta pendente em Produção:** em 2026-12-14, a conversa reportou uma nova proposta submetida com `proposed_process_summary` omitido, mas a fila do painel mostrou erro e também a mensagem incorreta de fila vazia. Logs do Site registraram respostas 500/503 em `GET /api/admin/work-processes` e 500 em `/api/admin/overview` entre 16:10–16:13 UTC. A migration `20261211100000_default_work_process_proposal_summary.sql` foi aplicada em 2026-12-15 e normaliza resumo omitido na RPC; ainda falta smoke autenticado no painel para confirmar que a proposta existente aparece. Não reenviá-la nem aprová-la nesse teste. `knowledge_list_sources` não substitui essa validação da fila. A regressão também impede que erro de consulta seja apresentado como ausência de pendências. O contrato de envio agora exige ao ChatGPT um resumo para novos processos; isso não altera propostas já gravadas.

**Alta — confirmar fila com sessão master em Produção:** PR #131 foi integrada no SHA `d364e19056f9b019ef48ecdd768ab79f83e43add` após CI #276 passar 8/8 e publicada em Produção v130, deployment `appgdep_6b20279ecb9881919231756ece4fba7d`, fonte Sites `d2446da22fa8dc9feafe45f090e48241de0bbb1d`, env revision 18; audiência `public` preservada. O smoke anônimo a `GET /api/admin/work-processes?status=pending&limit=50&offset=0` retornou 401 JSON esperado, portanto não confirmou a fila autenticada. Usar a sessão master já autorizada para atualizar o painel e verificar a proposta existente; não reenviar nem aprovar. Se a consulta autenticada ainda falhar, capturar o diagnóstico sanitizado da RPC. Os três eventos anteriores de envio MCP estão como sucesso, sem IDs/conteúdo; os 503 observados são anteriores à v130.

**Resumo obrigatório ao criar processo (2026-12-14):** após a confirmação do usuário de que o ChatGPT deve preencher o campo, a ferramenta `work_process_submit_proposal` passou a instruir nativamente que `proposed_process_summary` seja uma síntese curta e fiel às mudanças ensinadas, sem inventar regras, e a rejeitar campo omitido, nulo ou vazio antes de autorizar/escrever ao criar processo novo. A validação continua condicional: edições de processo existente omitem os metadados do processo. A normalização de `null` na leitura da fila permanece necessária para compatibilidade com propostas antigas e não é substituída por esta validação. Testes unitários e via MCP cobrem orientação serializada, ausência/nulo sem escrita, envio válido e atualização de processo existente. Alteração ainda está na PR desta conversa; não publicada em Produção.

**Envio reportado como sucesso versus painel 503 em Produção (2026-12-14):** a imagem do usuário mostra a mensagem “A base ou as RPCs de processos ainda não estão disponíveis. Não há propostas pendentes.” e três erros `API administrativa · GET · HTTP 503` no mesmo intervalo. A leitura somente leitura da telemetria D1 encontrou três eventos recentes `work_process_submit_proposal` marcados como sucesso e falhas repetidas na rota GET da fila; chamadas próximas à janela do print coincidem temporalmente. O registro funcional confirma o resultado comunicado pelo handler, mas não guarda ID/conteúdo da proposta nem substitui leitura da tabela/RPC no Supabase. Não repetir envios nem aprovações para evitar duplicatas; após correção e publicação, atualizar o painel e conferir a proposta já submetida. A versão live consultada era v129; a PR #131 ainda não estava integrada. Causa exata do 503 permanece sem confirmação porque a resposta bruta da RPC não está disponível.

**Experiência de revisão das propostas — foco em um cartão por vez (branch `codex/admin-process-proposal-cards`, 2026-12-14):** o painel passou de uma lista longa para uma fila navegável com um único cartão em foco, posição entre itens carregados e controles anterior/próxima; a próxima página busca mais 50 propostas sob demanda. O cartão separa tipo/status/autoria/data, resumo do processo, “O que muda”, alterações numeradas, conteúdo atual e proposto, classificação/escopo e consequências das decisões. A recusa continua encerrando a proposta e a aprovação continua ativando os itens após confirmação; não houve mudança nos contratos MCP, RPCs ou persistência. O placeholder de cliente foi substituído por `Ex.: 999 - Cenci`. Referências de padrão: [UX Patterns Guide — Review queue](https://uxpatternsguide.com/patterns/review-queue/) e [UI Patterns — Approval inbox e decisão individual](https://envydesign.jp/patterns/en/parts/approval/). Testes: typecheck, lint focado e build passaram; Playwright do painel 8/8; `npm test` build + 22/22 renderização; `git diff --check` passou. PR [#138](https://github.com/gmtth/beta-all/pull/138) foi revisada, passou CI #295 em 8/8 e integrada em `main` no SHA `e718194217efc227ea3c492c54e43f67f5be1e94`. Publicação em Produção v131: deployment `appgdep_6b202eaf06388191bb34857e03344ceb` (`succeeded`), fonte Sites `b5c37ae24980f8fa0929d74bc5cf4103ccda2e40`, revisão de ambiente 18, audiência `public` preservada. Build oficial Sites passou; smokes sem sessão deram 307 na raiz e 401 esperado nas APIs admin. Não houve nova escrita. **Estado deste registro à época, antes do deploy v131:** a inspeção visual/autenticada da fila master ainda estava pendente; foi concluída depois e está documentada em “Pós-deploy da fila em foco único”.

**Pendência histórica encerrada pela v131** — **Alta — validar a fila autenticada e a nova experiência de revisão em Produção:** a Produção recebeu v130 (`appgdep_6b20279ecb9881919231756ece4fba7d`), mas o GET sem sessão respondeu 401 esperado e não confirmou a lista. A nova UI em `codex/admin-process-proposal-cards` apresenta uma proposta por vez e aguarda revisão/integração/publicação. Após a publicação pelo fluxo autorizado, atualizar o painel com sessão master e confirmar que as propostas existentes aparecem sem reenviá-las ou aprová-las automaticamente. A PR desta UI ainda será criada; evidências e escopo estão no registro abaixo.

**Pós-deploy da fila em foco único — Produção v131 (2026-12-14):** PR [#138](https://github.com/gmtth/beta-all/pull/138) passou revisão independente e CI #295 em 8/8, foi integrada em `main` no SHA `e718194217efc227ea3c492c54e43f67f5be1e94` e publicada no projeto Sites de Produção `appgprj_6a7e4b46e0488191bf0e58066ab738d6`: v131, deployment `appgdep_6b202eaf06388191bb34857e03344ceb` (`succeeded`), fonte Sites `b5c37ae24980f8fa0929d74bc5cf4103ccda2e40`, env revision 18, URL `https://beta-mcp.thngrns.chatgpt.site`, audiência `public` preservada. Build oficial passou. Smokes read-only sem sessão: `GET /` respondeu 307 para o login; `GET /api/admin/work-processes` e `GET /api/admin/overview` responderam 401 JSON esperado. D1 registrou esses dois 401; não houve novo evento 503 após o deploy e logs Worker recentes não mostraram erro. Esses smokes confirmam somente a proteção e o deploy. Não houve escrita no Supabase nem decisão sobre propostas. Depois da publicação, conferi em nova aba autenticada como master: o painel carregou um único cartão por vez, exibiu a posição `1 de 3` e mostrou o campo de cliente com o exemplo `Ex.: 999 - Cenci`. A proposta já pendente foi apresentada; não aprovei, recusei, editei nem reenviei nada. Esta leitura confirma a renderização e a fila na sessão autenticada neste momento; a aba antiga pode continuar com assets pré-v131 até ser atualizada. Nenhum novo 503 foi observado nesta verificação.

**Proposta operacional provisória para respostas grandes (2026-12-14; não é aceite final da onda):** preservar integralmente o envelope e todos os campos atuais de `movidesk_get_ticket` e `movidesk_get_ticket_timeline`, sem corte ou teto numérico inventado, para não reduzir comportamento esperado sem evidência do limite do cliente. A documentação MCP `2026-07-28` define o formato do resultado e tratamento de erro, mas não fixa um tamanho máximo; a documentação OpenAI consultada para construir servidores MCP tampouco publica um teto para o conector ChatGPT. O limite de 4 MiB encontrado nas docs da Agents API pertence a outra integração e não deve ser transferido para o conector MCP. Validar no cliente autenticado em Homologação usando uma fixture grande e segura; somente uma falha reproduzível justifica propor paginação explícita ou teto medido, sem truncar silenciosamente. Fontes consultadas: [MCP Tools 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/server/tools), [OpenAI Build an MCP server](https://developers.openai.com/plugins/build/mcp-server), [Agents API tool result size](https://developers.openai.com/api/docs/guides/agents-api/tools/functions#result-size). Esta é a proposta de continuidade, não uma mudança de contrato nem aceite formal da Onda 6; o teste no ChatGPT autenticado permanece pendente.

A revisão agregada independente de 2026-12-14 não encontrou outras lacunas locais de paginação, entradas inválidas ou autorização; resta validar a interpretação de erro/vazio no ChatGPT autenticado. A suíte MCP/OAuth/contrato passou 185/185, sem falhas ou skips; typecheck, build Vinext, validador semântico e `git diff --check` passaram. Smokes adicionais exercitam o Worker com D1 sintético: grants incompletos não acessam fontes, HTTP 503 falha sem fallback e HTTP 404 tenta a rota `tickets/past` para ID/protocolo antes de reportar `ticket_not_found`; páginas offset retornam registros distintos e argumentos inválidos param antes das fontes. Revisão independente não encontrou bloqueador na regressão de HTTP 503; a checagem agregada confirma que o bloqueio restante da Onda 6 é a validação no ChatGPT autenticado. CI run `49229988193` concluiu 8/8 no head `db68ab4`; os checks do head `58f8d8c` ainda não têm conclusão terminal de workflow. Fixtures sintéticas; nenhuma fonte remota foi consultada. Esse trecho registra estado anterior à integração de #123 e à sincronização atual da PR #115; não representa o status corrente. Permanecem a confirmação autenticada no ChatGPT e a decisão de aceite da matriz. Ações de escrita não recebem casos de “lista vazia” ou paginação, pois não são consultas de coleção.

- **Fase de evolução das capacidades MCP — 15 ondas autorizadas; aceites ainda parciais:** PR #113 (ondas 2–7, implementação parcial) foi integrada; CI pós-merge #193 passou em 8/8. PR #114 foi integrada; retry pós-merge #195 passou 8/8. PR #110 foi integrada em `18c4f73ffd267459cd282c08f791fa0524c49235`; CI pós-merge #197 passou em 8/8 e a tentativa OAuth v4 foi mantida como histórico. O lote foi publicado em Homologação v7 (`appgdep_6b1f47a98ff48191919c90b0ff787226`, fonte `35f3ed3813ded814aed0c3bad40bdbcd19e0de47`); Smokes anônimos passaram sem provar catálogo autenticado. PR #115 foi integrada pelo merge commit `f26a3a9a4c44dfacecdc7246f4784d5587ea7aa8`; as regressões de vazio/fonte indisponível/paginação estão na main. CI pós-merge e consumo autenticado pelo ChatGPT permanecem sem confirmação neste registro. A proposta operacional provisória para saídas grandes mantém a resposta completa sem teto inventado; a validação autenticada ainda deve verificar o limite efetivo do cliente antes do aceite final. A matriz local por classes de resposta foi concluída e revista. Onda 7 também tem regressão concorrente com dois usuários/grants distintos e cabeçalhos no discovery, list moderno e legado. Smoke público da borda Homologação confirmou cache público curto dos metadados e `private, no-store`/`no-cache` no 401 anônimo; faltam catálogo autenticado e comportamento do cliente ChatGPT. Onda 12 não implementada; Onda 14 parcial; ondas implementadas localmente ainda precisam cumprir seus gates de revisão e aceitação. Não iniciar expansão pós-fase antes da revisão integral. Critérios por onda em [`iris-mcp-capability-evolution.md`](../../docs/plans/iris-mcp-capability-evolution.md).
- **Explorar multimodal, MCP Apps e Skills sobre MCP depois da fase:** após fechar e revisar as 15 ondas, decidir se há caso de uso e suporte real do cliente para imagem/áudio num diagnóstico, visualização interativa read-only de evidências no chat, ou fluxo de skill interoperável para clientes MCP genéricos. Fazer primeiro estudo de compatibilidade, classificação dos dados, privacidade e sobreposição com busca/painel Sites/plugin; sem benefício demonstrado, fechar sem código. Ideias e MVPs candidatos em [`docs/plans/iris-mcp-capability-evolution.md`](../../docs/plans/iris-mcp-capability-evolution.md).

- **Validar os logs estruturados no ambiente integrado:** após autorização do fluxo de merge/publicação, confirmar em Homologação autenticada que o painel master consulta os eventos e que uma conta sem papel master recebe 403; não inserir dados artificiais na D1 do Sites. A limpeza física pode atrasar em períodos sem atividade; agendamento independente não foi configurado nem confirmado como disponível no Sites.

- **Concluir a Onda 5 — OAuth no cliente ChatGPT:** após deployment autorizado e reconexão do usuário em Homologação, confirmar callback/token e executar uma leitura com scope mínimo. Os GETs de metadata público já foram observados com HTTP 200; o smoke autenticado não foi feito.

- **Smoke MCP autenticado em Homologação:** depois da reconexão do ChatGPT, confirmar `server/discover`, os metadados reais de `tools/list` e uma leitura `work_process_search`; sem escrita nem ticket real. Esta validação é separada dos testes sintéticos de metadados.

- **Reautenticar a conexão MCP disponível nesta sessão:** em 2026-12-14, a chamada somente leitura `work_process_search` com consulta sintética retornou `UNAUTHORIZED` e “requires reauthentication” antes de fornecer resultado. A inspeção de permissões mostra a conexão `Primary` com todos os escopos registrados (`movidesk:read`, `knowledge:read`, `knowledge:write`, `feedback:write`), mas isso não prova que o token ativo já foi renovado. O bloqueio indica necessidade de reautenticar esta conexão de app no ambiente Codex; não determina o estado da instalação do usuário no ChatGPT Web nem confirma se a requisição chegou ao Worker. Após reconectar o app Íris MCP (Homologação), repetir o smoke autorizado acima; não usar ferramentas de escrita.

- **Retomar conexão autenticada do ChatGPT em Homologação:** após PR #112 integrada e Homologação v6 publicada, o usuário deve reconectar `https://beta-mcp-homolog.thngrns.chatgpt.site/mcp/` no ChatGPT Web. Confirmar em logs recentes `server/discover`, `tools/list` e presença das 17 ferramentas; então executar somente `work_process_search` com `knowledge:read`. Smokes sem bearer já provaram 401/challenge, não discovery autenticado. Não usar escrita Supabase nem tickets reais neste passo.

- **Alinhar audiência da Homologação:** Sites API confirmou `access_mode=public` na publicação v6, apesar da descrição do Site dizer ambiente privado e do dossier anterior registrar allowlist do proprietário. O deploy preservou a audiência atual; confirmar com o proprietário se deve voltar a `custom` somente para o dono antes de qualquer outra alteração externa.

- **Completar validação autenticada de Homologação:** a conexão ainda não foi retestada após o deploy v6. Após reconectar, verificar os grants/scopes efetivos no painel e executar apenas `work_process_search` com `knowledge:read`; registrar sucesso, quantidade e latência. Não aceitar consentimento em nome do usuário. Homologação aponta à única Beta Supabase de Produção: não inserir fixtures nem testar proposta/aprovação. Ciclo multi-analista exige Supabase isolado aprovado. Acompanhar [`docs/components/sites.md`](../../docs/components/sites.md).

- **Regressões do runtime integrado (2026-12-12):** antes do merge, no head de código `b346ce9`, `npm test` passou (build Vinext e 22/22 testes de renderização), `npm run typecheck` passou e a suíte TypeScript teve 202 aprovados, 0 falhas e 1 teste de integração preexistente ignorado. Os testes cobrem os headers para chaves Supabase novas e JWTs legadas por mocks, sem validar credencial real. Após o merge da PR #106, CI pós-merge #140 (`49020440181`) passou em 8/8 jobs no SHA integrado `8ce30ee787d71c9ea50a06152db5543416dd5a14`, incluindo a integração com Supabase efêmero. Uma primeira tentativa do job integrado encontrou a porta local 54322 ocupada antes dos testes e o retry passou. Isso valida o código/contratos no CI, não as credenciais remotas nem o comportamento no cliente ChatGPT.

- **MCP — compatibilidade da chave da Data API (2026-12-12):** os oito callsites do runtime compartilham helper que envia chaves `sb_secret_...` somente em `apikey` e preserva `Authorization: Bearer` para chaves JWT legadas. Testes exercitam o helper e os quatro grupos de callsites (knowledge, processos, feedback e health check). A suíte local completa passou com 202 testes aprovados, zero falhas e 1 integração ignorada; typecheck e build também passaram. CI pós-merge #140 (`49020440181`) passou em 8/8 no SHA integrado `8ce30ee787d71c9ea50a06152db5543416dd5a14`; a validação usa credenciais/instância efêmeras e não comprova a secret mascarada da Homologação. A revisão independente não encontrou bloqueador no código. Naquele deployment a verificação remota ainda reportava credencial recusada/RPC sem permissão; o painel na revisão 9 confirmou Data API e RPC de métricas, mas não a RPC de busca MCP.

- **Second brain — progresso da integração:** PR #112 está integrada (`59567b2061c6ef39943956198ccbf5be4a1e3f14`), CI #168 passou em 8/8 e Homologação v6/deployment `appgdep_6b1f1168feb081918a6ec6fca32da54d` contém o runtime. Smokes diretos confirmaram rotas OAuth e negação sem bearer; falta reconectar ChatGPT e verificar `server/discover`, `tools/list` e `work_process_search` com `knowledge:read`. O Site atualmente reporta audiência `public`, embora o registro anterior fosse privado; nenhuma alteração de audiência foi feita. A base remota continua sendo a única Beta de Produção, portanto não criar fixtures, propostas nem testar aprovações nela. Recuperação entre analistas exige Supabase isolado. Acompanhar [`docs/components/sites.md`](../../docs/components/sites.md).

- **Second brain — handler HTTP da fila de aprovação (11/12/2026):** a rota `/api/admin/work-processes` foi extraída para handlers com injeção de sessão, papel master e store, sem mudar o contrato HTTP. Seis testes cobrem GET/POST sem sessão ou papel master, paginação, autoria derivada da sessão autenticada, classificação inválida sem escrita e erro de store sanitizado. Typecheck e testes focados passaram; CI #121 (`48858421512`) passou em 8/8 jobs. Playwright da fila passou em 4/4 localmente e no CI. Os testes simulam dependências: não validam OAuth/D1, os cabeçalhos reais do Sites ou backend remoto. Nenhum projeto Supabase cloud de homologação nem identidade real foi usado.

- **Second brain — matriz C02 da revisão humana (12/12/2026):** conferidos o retorno da RPC `list_work_process_proposals`, seu mapeamento/validação no Worker, o GET master e os campos renderizados no painel. A matriz rastreável está no [roteiro executável](../../docs/plans/iris-second-brain-roteiro-executavel.md#c-painel-de-aprovação-e-sites). Os campos centrais estão presentes; status “Pendente” é exibido conforme o filtro da fila, enquanto status retornado, classificação/escopo para operações sem edição e metadados de decisão não são apresentados por não se aplicarem à decisão pendente. A leitura é estática do contrato local; C03–C07 ainda precisam validar fluxo integrado, estados e experiência no cliente. Nenhum teste, acesso remoto ou publicação foi feito neste incremento.

- **Second brain — vazio, erro e escopo OAuth (B05, 12/12/2026):** o contrato existente de `work_process_search` retorna `results: []` sem erro para busca vazia; falha técnica retorna `isError: true` e mensagem de indisponibilidade; autorização insuficiente retorna `isError: true` com `mcp/www_authenticate` e o scope requerido. A skill já orienta o modelo a distinguir esses estados. Mapeamento estático registrado no [roteiro executável](../../docs/plans/iris-second-brain-roteiro-executavel.md#b-mcp-e-autorização); não houve alteração de código, teste ou chamada remota. A semântica no cliente segue pendente.

- **Second brain — estado de proposta mudou durante revisão (12/12/2026):** a RPC `review_work_process_proposal` sinaliza com SQLSTATE `55000` proposta já decidida, alvo indisponível ou revisão-base obsoleta. Store reconhece apenas o campo de código estruturado nessa RPC, limitando a leitura do erro a 1 KB e descartando mensagem/detalhes; a rota responde `409 proposal_state_changed` e outros erros mantêm `503`. O painel agora orienta atualizar e revisar a proposta após `409`. Regressões de Store, handler e browser foram adicionadas, mas **não executadas nesta etapa**, conforme a cadência de validação combinada. C04 permanece aberto até a rodada da fase. Nenhuma migration, acesso remoto ou publicação.

- **Second brain — sinalização do limite de busca (2026-12-11):** `work_process_search` solicita um resultado de lookahead, devolve até o limite informado e expõe `hasMore` quando há mais resultados aprovados. Testes unitários cobrem busca vazia, quantidade abaixo/no limite, truncamento, cliente e scope; o smoke Streamable HTTP valida o campo no contrato servido. CI passou em 7/7 jobs no run `48839434647`; a mudança consumidora da skill também passou em 7/7 no run `48842638551`. Os testes MCP locais não foram executados: `tsx` estava ausente e a tentativa lockfile-only (`npm ci`) foi interrompida sem completar nem alterar arquivos rastreados. Nenhuma publicação foi feita.
- **Concluído em 2026-12-07:** a workflow `.github/workflows/quality.yml` passou no run #8 para o commit `120a1364beffacccfca5e122c3fd041decfb097b`, cobrindo typecheck, build, testes MCP, validadores do plugin e pgTAP em Supabase efêmero.
- Substituir a inicialização de schema D1 por migrations versionadas somente após planejar compatibilidade e estratégia operacional de implantação; até lá, o bootstrap OAuth roda uma vez por binding e retém o seed idempotente de contas master em cada chamada.

**Migração técnica da identidade Íris:** plano aprovado; Fase 0 de inventário local concluída em [`docs/plans/iris-technical-identity-migration-v1.md`](../../docs/plans/iris-technical-identity-migration-v1.md). O URL MCP, resource OAuth e scopes ficam preservados; aliases de ferramentas e constantes só serão removidos após testes de compatibilidade. Nenhuma mudança de runtime ou publicação foi feita.

### Escrita no Movidesk — planejamento técnico (2026-11-26)

**Origem e limite:** a análise foi solicitada no texto colado pelo usuário e revisada contra `main` de `gmtth/beta-all` e a documentação oficial atual da API de Tickets. Este registro é planejamento e não muda a regra normativa de somente leitura em [`AGENTS.md`](./AGENTS.md), não autoriza escrita em tickets reais e não substitui aprovação do plano antes de alterações estruturais. A API oficial documenta `POST` e `PATCH` em `/tickets` e `POST` em `/ticketFileUpload`; também documenta dependências entre status/justificativa, responsável/equipe, ações públicas/internas, sobrescrita de arrays, rate limiting e replicação potencialmente atrasada ([API de Tickets](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api), [referência em inglês](https://support.movidesk.com/kb/pt-br/article/161485/tickets-api)).

| Prioridade | Próximo passo | Evidência / condição para concluir |
|---|---|---|
| Alta | Concluir o spike de compatibilidade do SDK v2/MRTR com o runtime Worker e clientes reais. | Decisão do usuário em 2026-11-27: testar na produção existente, sem criar outro Site/ambiente. Site público, versão 115, deployment `appgdep_6b095f532a1c8191a0ffd3261e44ece4`, fonte Sites `33429b0245cc602de989d3b509eb3ef720473d9b`, `MCP_V2_SPIKE_ENABLED=true` (revisão de ambiente 15). Smoke com cliente SDK v2 listou 12 ferramentas (11 leituras + probe sem efeito); probe rejeitou token inválido e `/mcp/` existente manteve 401 sem autenticação. Resultado manual reportado pelo usuário em 2026-11-27: `mcp_v2_elicitation_probe` ficou `UNAVAILABLE`, com erro `McpServerError: Cannot request input 'confirm' (elicitation/create): the request's client capabilities do not declare the required capability`; a confirmação não apareceu. Nenhum ticket foi consultado ou alterado e nenhuma confirmação foi simulada. O erro identifica capacidade não declarada pelo cliente usado; não prova sozinho defeito do servidor. O teste no Codex permanece pendente. |
| Alta | Implementar aprovação por elicitação MCP dentro da chamada da ferramenta, vinculada à proposta exata. | Decisão do usuário em 2026-11-26: opção 2, elicitação MCP. O servidor deve mostrar a proposta da operação e receber resposta explícita do cliente MCP; executar somente em `accept` confirmado, revalidando identidade/permissões e estado do ticket. `decline`, `cancel`, timeout, capability ausente, resposta inválida ou erro de transporte devem falhar sem mutação. O usuário reportou que o ChatGPT Web não declarou a capacidade exigida por `elicitation/create`, então a solicitação não apareceu. Investigar incompatibilidade entre capacidade/protocolo negociado e suporte do cliente, sem presumir que a causa está na ferramenta do servidor. O teste no Codex ainda não foi feito; o usuário executará os testes manuais e enviará os resultados. Não substituir por aprovação em página externa sem nova decisão do usuário. |
| Alta — bloqueador | Fechar autorização por conta, operação e ticket, e a identidade de autoria enviada ao Movidesk. | Definir quem concede cada permissão, quais tickets cada analista pode alterar e como mapear com segurança a identidade OAuth Íris para um `createdBy` permitido no Movidesk. A credencial de serviço compartilhada, isoladamente, não prova autorização por ticket nem autoria individual. |
| Alta — bloqueador | Fechar política de auditoria e privacidade das escritas. | Definir armazenamento separado da telemetria operacional, campos auditados, retenção, acesso, correção/exclusão e minimização do conteúdo registrado. Auditoria deve permitir reconstruir solicitante, proposta, aprovação, chamada e verificação sem tokens, segredos ou payload sensível desnecessário. |
| Alta | Especificar o contrato seguro de preparação, aprovação, execução e verificação posterior. | A proposta deve ser imutável, identificada, expirar, apresentar estado atual e mudança exata; qualquer mudança exige nova aprovação. Antes de executar, revalidar token/permissões, consumir aprovação uma única vez, reler o ticket e abortar se houver divergência. Depois, consultar e validar a persistência sem retry cego quando o resultado for incerto. |
| Alta | Definir valores e regras configuráveis da conta Movidesk. | Identificar fonte e validação para status, justificativas, responsáveis, equipes, categoria, serviço e urgência; cobrir compatibilidade com tipo de ticket e associação pessoa/equipe. Não há homologação configurada no Site atual; o usuário escolheu testar a compatibilidade MCP na produção existente, sem criar outro ambiente. Para qualquer teste funcional que use ticket, o usuário designou `20261127000000454` como o único ticket permitido. Essa designação não autoriza, sozinha, alteração do ticket: antes de teste de mutação ainda são necessários procedimento operacional e autorização específica para a operação. |
| Alta | Implementar fundação de escrita fechada por padrão, após aprovação do planejamento. | Feature flag global desativada por padrão, scope de escrita separado de `movidesk:read`, nenhum grant novo implícito, permissões por operação e verificações no backend. Auditoria de negócio não deve reutilizar a telemetria D1 existente como se ela armazenasse payload, aprovação e estado anterior/posterior. |
| Alta | Entregar o MVP com uma única ferramenta para editar campos de um ticket existente. | A ferramenta cobre título, categoria e os demais campos editáveis de tickets/chamados suportados pela API Movidesk. Não cria tickets e não inclui criação/edição de ações ou interações; campos imutáveis/sistêmicos e propriedades exclusivas de ação devem ser identificados no contrato oficial e excluídos. Prévia exata, elicitação vinculada à proposta, autorização e verificação se aplicam à alteração do conjunto de campos. |
| Média | Em ferramenta de escrita separada, avaliar operações relacionadas a ações/interações; também avaliar criação de tickets em escopo próprio. | A ferramenta de ações não faz parte do MVP de campos e terá contrato, autorização, confirmação e idempotência próprios; confirmar na API quais operações de ação podem ser criadas ou editadas. Criação de tickets fica fora do MVP. |
| Média | Projetar envio de anexos em etapa própria. | Confirmar limites e tipos de arquivo; vincular upload a ticket e ação já existentes; validar resposta por arquivo e falhas parciais, sem expor credenciais ou armazenar conteúdo desnecessário. |
| Alta | Criar estratégia de testes e critérios de disponibilização por superfície. | Mocks e testes de contrato cobrem autorização, aprovação ausente/inválida/reutilizada, concorrência, duplicidade, falhas/timeout/429, sucesso sem persistência e regressão de leitura. Testes de compatibilidade MCP usam o Site de produção existente (decisão do usuário, 2026-11-27), com smokes separados no ChatGPT e Codex; nenhum ambiente novo será criado. A autorização para essa prova de compatibilidade não permite mutação de tickets. GPT Action só entra se seu escopo for decidido explicitamente; não presumir que o MCP a atualiza. |
| Futura | Avaliar fluxos compostos ClickUp → Movidesk e escrita em lote. | Definir reconciliação, prévias e aprovações individuais; concluir tarefa no ClickUp não pode, por si só, resolver chamado. Lotes exigem idempotência, limites, resultado parcial e autorização próprios. |

**Decisão funcional registrada (2026-11-26):** usar elicitação MCP durante a chamada da operação. Depois de ler o estado atual, a Íris apresenta uma proposta contendo ticket, tipo de operação, campos/ação e conteúdo exatos. O servidor pede confirmação estruturada diretamente ao cliente MCP. Somente `accept` explícito autoriza prosseguir; `decline`, `cancel`, timeout, resposta malformada ou incapacidade do cliente de elicitar encerram a operação sem mutação. Após o aceite, o backend revalida identidade, scopes e permissão por operação, relê o ticket, aborta se o estado relevante mudou, executa uma única vez e consulta novamente para verificar persistência. Alteração da proposta exige nova chamada e nova elicitação. Confirmações nativas do host são proteção complementar; a Íris não usa página externa de aprovação neste desenho.

**Compatibilidade técnica ainda pendente:** `worker/mcp.ts` cria `WebStandardStreamableHTTPServerTransport` com `sessionIdGenerator: undefined`, e o projeto fixa `@modelcontextprotocol/sdk` em `1.30.0`. Portanto, não assumir que a elicitação servidor→cliente funciona no runtime stateless atual. A etapa técnica deve identificar o protocolo/SDK apropriado (incluindo eventual migração para um fluxo MCP com suporte a múltiplas rodadas ou transporte compatível), preservar OAuth e contratos de leitura e validar as versões reais do ChatGPT e Codex. Se algum cliente não suportar elicitação, a ferramenta deve negar escrita com explicação clara; não usar aprovação via argumento do modelo nem trocar para uma página externa sem nova decisão. Referências: [orientação da OpenAI sobre ferramentas MCP e elicitação](https://developers.openai.com/plugins/build/mcp-server), [configuração de aprovação por ferramenta no Codex](https://developers.openai.com/plugins/build/plugins), [transporte HTTP stateless no SDK oficial MCP](https://csharp.sdk.modelcontextprotocol.io/v2/concepts/stateless/stateless.html), [elicitação no SDK TypeScript MCP](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/servers/elicitation.md).

**Resultado do spike local (2026-11-26, parcial):** foi adicionado `tests/mcp-elicitation-transport.test.ts`, usando o SDK MCP `1.30.0` fixado no projeto e um cliente MCP local simulado. Em transporte stateful com servidor mantido, aceite, recusa e cancelamento retornam corretamente; capability ausente, resposta incompatível com o schema e timeout falham sem resultado de sucesso. Na simulação do endpoint atual — novo `McpServer` e novo transporte stateless em cada POST — a ferramenta retorna `Client does not support form elicitation`: o novo servidor não reteve a capability negociada na inicialização anterior. Comandos executados em `mcp/movidesk/`: `node_modules/.bin/tsx.cmd --test tests/mcp-elicitation-transport.test.ts` (4/4 passou), `node_modules/.bin/tsc.cmd --noEmit --target ES2022 --moduleResolution bundler --module esnext --strict --skipLibCheck tests/mcp-elicitation-transport.test.ts` (passou) e `node_modules/.bin/eslint.cmd tests/mcp-elicitation-transport.test.ts` (passou). A verificação TypeScript do projeto inteiro também foi tentada e falhou em múltiplos módulos/declarações fora do novo teste, então não é evidência de build tipado global aprovado.

**Alternativa MRTR caracterizada em ambiente temporário (2026-11-26):** o último SDK v1 publicado consultado é `@modelcontextprotocol/sdk@1.32.2`; o pacote não expõe `inputRequired`/`input_required`. Os pacotes TypeScript v2 `@modelcontextprotocol/server@2.4.0` e `@modelcontextprotocol/client@2.4.0` foram testados sem alterar dependências do repositório. Um harness com `createMcpHandler` (servidor novo por requisição), negociação automática para a era `2026-07-28` e cliente MCP local completou o MRTR stateless: aceite explícito retornou resultado final; `decline` e `cancel` encerraram sem sucesso nem mutação. Resposta aceita malformada fez o cliente pedir input de novo até o limite de 10 rodadas; a implementação real deverá discriminar a ação e encerrar erro/recusa inválida em vez de reoferecer aprovação. Essa prova confirma uma alternativa de protocolo para investigação, não a compatibilidade dos clientes ChatGPT/Codex reais nem a compatibilidade do SDK v2 com as customizações OAuth, wire e runtime Worker deste projeto.

**Spike integrado isolado do SDK v2 (2026-11-26, local):** criado `spikes/mcp-v2/`, pacote independente com versões fixadas `@modelcontextprotocol/server@2.4.0`, `@modelcontextprotocol/client@2.4.0` e `zod@4.6.7`, sem alterar `package.json`/lock do runtime existente. `createMcpHandler` negocia MRTR moderno e fornece `requestInfo` para cada requisição; a prova lê o Bearer dessa requisição e chama uma validação de autorização injetada em cada execução da ferramenta, inclusive na rodada posterior à resposta do usuário. O harness verificou ferramenta de leitura com token aceito e negado, ferramenta de confirmação sem efeito externo, recusa/cancelamento sem sucesso e os `securitySchemes` no JSON bruto retornado em `tools/list`. O SDK v2 ainda não aceita `securitySchemes` como configuração normal de ferramenta; o spike usa um adaptador pós-serialização que acessa `_requestHandlers` interno. Isso mantém o contrato wire na prova, mas conserva uma dependência interna semelhante ao adaptador v1 e requer revisão de suporte/manutenção antes de uso. Comandos em `mcp/movidesk/spikes/mcp-v2/`: `npm test` (5/5 passou) e `npm audit --omit=dev` (nenhuma vulnerabilidade reportada após fixar Zod 4.6.7). As primeiras tentativas do harness detectaram schemas Zod 3 incompatíveis com v2 e o formato obrigatório de `inputRequired.elicit`; corrigidos e cobertos pelo teste. O teste não inicializa o Worker Cloudflare, não usa `authorizeOAuthPrincipal`/D1 real, não reutiliza o registro das ferramentas existentes e não envolve Movidesk.

**Spike integrado ao Worker e OAuth (2026-11-26, local):** adicionada a dependência paralela `@modelcontextprotocol/server@2.4.0` ao pacote do MCP, mantendo `@modelcontextprotocol/sdk@1.30.0` para `/mcp`. `worker/mcp.ts` cria uma rota experimental distinta em `/mcp-v2-spike`, ativada somente quando o binding de ambiente `MCP_V2_SPIKE_ENABLED` vale `true`; sem a flag responde 404. A rota usa `createMcpHandler` v2 e, por requisição, registra as mesmas 11 ferramentas exclusivamente de leitura `movidesk_*` usando o registro v1 como ponte de compatibilidade: o SDK v1 gera os schemas JSON públicos, o v2 os anuncia, e o handler v1 aplica o `safeParseAsync` existente para preservar conversões e valores padrão do Zod 3. O middleware atual `instrumentToolUsage` continua revalidando OAuth e registrando telemetria; `securitySchemes` é restaurado no objeto de ferramenta da resposta wire. Nenhuma ferramenta de escrita, feedback ou importação Supabase é registrada na rota de experimento.

**Verificação local da rota Worker (2026-11-26):** `npm run build` passou. Com a flag local ativada em `.dev.vars` (removido após o smoke), o cliente SDK v2 listou 11 ferramentas; a captura da resposta HTTP bruta confirmou `inputSchema`, `outputSchema` e `securitySchemes: [{type: oauth2, scopes: [movidesk:read]}]` em `movidesk_get_ticket`. Uma chamada com Bearer sintaticamente válido mas inexistente foi recusada por `authorizeOAuthPrincipal` com `isError: true` e desafio `invalid_token`; não consultou nem alterou ticket Movidesk. Sem a flag, `/mcp-v2-spike` respondeu 404. O `/mcp` existente, chamado sem token, manteve a resposta 401 e o `WWW-Authenticate` com metadados do recurso. O Worker foi executado apenas localmente; nenhum token OAuth válido foi usado, e a autorização positiva, o D1 remoto e os clientes ChatGPT/Codex reais continuam sem verificação. ESLint do arquivo modificado reporta quatro usos preexistentes de `any` no middleware v1 (`instrumentToolUsage`, linhas 64/69); o novo adaptador não adicionou ocorrências. A checagem `tsc` focada continua limitada por tipos Cloudflare ausentes e erros preexistentes (incluindo `registerFeedbackTools`); o build Vite/Worker passou. Não houve publicação, merge ou escrita no Movidesk.

**Teste em produção autorizado pelo usuário (2026-11-27):** o usuário esclareceu que não quer criar homologação nem outro ambiente e autorizou testar a compatibilidade usando a produção já existente. Publicação verificada: Site público em `https://movidesk-oauth-proxy-pkce.thngrns.chatgpt.site`, versão 115, deployment `appgdep_6b095f532a1c8191a0ffd3261e44ece4`, revisão de ambiente 15; a rota experimental `/mcp-v2-spike` está habilitada por `MCP_V2_SPIKE_ENABLED=true`, mantendo `/mcp/` existente. O smoke com cliente real do SDK v2 listou 12 ferramentas (11 ferramentas somente de leitura e `mcp_v2_elicitation_probe`). A chamada do probe com token inválido foi recusada pela autorização; `/mcp/` sem autenticação continuou respondendo 401 com desafio Bearer. Em seguida, o usuário autorizou conexão experimental no ChatGPT. A lista de plugins passou a exibir o plugin de teste e OAuth foi concluído. A solicitação OAuth indicou o recurso MCP canônico `/mcp/`, embora a URL do plugin estivesse configurada como `/mcp-v2-spike`. A primeira chamada automática pelo conector retornou `INVALID_ARGUMENT` e “Teste recusado. Nenhum chamado foi alterado.”; depois, o usuário executou manualmente o teste no plugin e reportou status `UNAVAILABLE` com o erro literal `McpServerError: Cannot request input 'confirm' (elicitation/create): the request's client capabilities do not declare the required capability`. Segundo o resultado reportado, a confirmação não apareceu, nenhum ticket foi consultado, nenhum chamado foi alterado, nenhuma outra ferramenta Íris foi executada e nenhuma confirmação foi simulada. A resposta do cliente aponta que ele não anunciou a capacidade necessária, mas não demonstra sozinha se isso decorre de negociação, endpoint selecionado ou suporte do host; não atribuir causa raiz ao Worker sem inspeção. `codex mcp list` confirmou que o Codex está configurado somente com `movidesk` em `/mcp/`; o teste experimental no Codex segue pendente e será executado manualmente pelo usuário. A conexão e o probe não autorizam implementação/ativação de escrita ou testes de mutação em produção.

**Direção técnica a validar:** a OpenAI documenta que servidores MCP registrados precisam de MRTR ([extensões MCP da OpenAI](https://developers.openai.com/plugins/build/extensions)); o fluxo `input_required` na especificação MCP de 2026 permite obter resposta do usuário e repetir a chamada no protocolo stateless ([especificação 2026-07-28](https://blog.modelcontextprotocol.io/posts/2026-07-28/), [guia de MRTR do SDK TypeScript v2](https://ts.sdk.modelcontextprotocol.io/v2/servers/input-required)). O endpoint antigo `/mcp` intercepta `Mcp-Method: server/discover` e responde 404; isso caracteriza apenas o endpoint legado. A rota separada `/mcp-v2-spike` é servida pelo `createMcpHandler` v2, e o probe retorna `input_required` com elicitação embutida, sem chamar `elicitation/create` diretamente no código da ferramenta. O SDK/cliente pode traduzir esse pedido para `elicitation/create` no modo de compatibilidade legado, que exige capacidade declarada pelo cliente. Portanto, o erro manual do ChatGPT é compatível com capacidade ausente no cliente e não é explicado, por si só, pelo resource OAuth canônico `/mcp/`. Esta leitura do código não identifica qual versão MCP o ChatGPT negociou nem prova se a elicitação falhou no cliente, adaptador ou transporte; falta o teste manual no Codex e, se disponível, evidência segura da negociação do cliente ChatGPT. Não migrar endpoints nem alterar suporte com base apenas nessa mensagem. A compatibilidade deve ser comparada por cliente antes de decidir a implementação.

O spike confirma que o padrão atual v1 falha e que o SDK v2 tem um caminho stateless promissor. A integração local no Worker preservou as 11 ferramentas de leitura Movidesk, rejeitou um token inválido com a autorização real e manteve `/mcp` isolado; não prova autorização positiva nem compatibilidade dos clientes ChatGPT/Codex reais. A fase 0 continua aberta. Nenhuma escrita no Movidesk foi executada.

**Estado em 2026-11-26:** mecanismo funcional de aprovação escolhido pelo usuário: elicitação MCP (opção 2). A compatibilidade de transporte/SDK/clientes e as decisões de autorização por ticket/operação, autoria e política de auditoria ainda precisam ser fechadas antes da escrita operacional. Este registro não implementa nem ativa ferramentas de escrita, não altera o `AGENTS.md` normativo e não autoriza mudanças em tickets reais. Os próximos passos continuam sendo backlog, não autorização automática para executá-los; qualquer implementação segue o fluxo de worktree/branch/PR/publicação do [`AGENTS.md` raiz](../../AGENTS.md).

**Inspeção do código após o teste do ChatGPT (2026-11-27):** `worker/mcp.ts` calcula `canonicalResource(url.origin)` tanto em `/mcp` quanto em `/mcp-v2-spike`, e o OAuth aceita somente esse recurso canônico; a diferença entre a URL configurada no plugin (`/mcp-v2-spike`) e o resource exibido (`/mcp/`) é, portanto, intencional no desenho atual. Na rota spike, `mcp_v2_elicitation_probe` retorna `inputRequired({ inputRequests: { confirm: inputRequired.elicit(...) } })`, lê a resposta em `inputResponses` e não chama o Movidesk. Já `/mcp` usa o SDK v1 e responde 404 a `server/discover`. A especificação/documentação oficial explica que MRTR carrega elicitações dentro da resposta `input_required`, mas o cliente precisa processar a elicitação; o SDK v2 fornece uma compatibilidade que pode usar `elicitation/create` em conexões da era antiga. O erro reportado pelo usuário, que cita `elicitation/create` e ausência da capacidade correspondente, é evidência de que o caminho de confirmação não prosseguiu no cliente ChatGPT; não permite distinguir sozinho a versão negociada nem atribuir causa ao Worker. Fontes: [MRTR no SDK TypeScript v2](https://ts.sdk.modelcontextprotocol.io/v2/migration/support-2026-07-28), [especificação MCP 2026-07-28](https://blog.modelcontextprotocol.io/posts/2026-07-28/). Nenhum código, teste ou configuração de produção foi alterado nesta inspeção.

**Complemento e correção da interpretação após o handoff do usuário (2026-11-27):** o handoff informa duas execuções independentes do probe com o mesmo erro e uma consulta `movidesk_get_ticket` bem-sucedida em execução separada. Assim, a leitura comprova funcionamento de uma ferramenta Movidesk, mas não ocorreu dentro das execuções com falha; nenhuma consulta/alteração foi observada pelo probe. A dependência fixada em `mcp/movidesk/package.json` é `@modelcontextprotocol/server@2.4.0`. No código instalado desse SDK, a mensagem literal reportada é lançada por `MissingRequiredClientCapabilityError` ao validar a resposta `input_required`: para requisições da era moderna, `_inputRequestCapabilityView` lê `clientCapabilities` do envelope daquela requisição e a checagem ocorre antes de o SDK devolver o resultado `input_required`. A chamada `inputRequired.elicit(...)` do probe exige `elicitation.form`. O caminho do shim legado gera texto diferente; portanto, a mensagem observada localiza o bloqueio imediato no guard moderno do servidor SDK e mostra que `elicitation.form` faltava no contexto de capacidades visto por ele. Isso não identifica por que a capacidade estava ausente/incompleta, nem comprova se houve perda no host/intermediário/envelope; o payload bruto, a revisão negociada e os logs do deployment não estão disponíveis. Complementa e corrige a hipótese anterior: não há evidência de que `elicitation/create` tenha sido enviado ao cliente; o SDK pode rejeitar o pedido antes de serializá-lo. Não declarar capacidade artificialmente nem alterar o endpoint com base apenas no erro. Fontes: pacote fixado `@modelcontextprotocol/server@2.4.0`, [guia oficial MRTR do TypeScript SDK](https://ts.sdk.modelcontextprotocol.io/v2/migration/support-2026-07-28) e [especificação MCP 2026-07-28](https://blog.modelcontextprotocol.io/posts/2026-07-28/). Nenhum código, teste ou configuração de produção foi alterado nesta inspeção.

**Reexecução solicitada pelo usuário via conector Íris MCP (2026-11-27):** uma chamada de `mcp_v2_elicitation_probe` por esta conversa retornou `structuredContent.error_code = INVALID_ARGUMENT` e o texto `Teste recusado. Nenhum chamado foi alterado.`. A confirmação não apareceu; o conector não expôs a exceção interna, as capacidades ou o código JSON-RPC original. Nenhum ticket foi consultado ou alterado. Este resultado reproduz o retorno externo previamente relatado para a chamada automática via conector, mas não confirma nem refuta a origem no guard do SDK identificada estaticamente. Não foi feita nova chamada após esta resposta.

**Correção local do probe após a repetição de `INVALID_ARGUMENT` (2026-11-27):** `worker/mcp.ts` agora verifica, pela chave pública `CLIENT_CAPABILITIES_META_KEY` do SDK, a capacidade de formulário da chamada moderna antes de retornar `input_required`. Quando a capacidade não está declarada, o probe encerra com resultado estruturado `status: unavailable`, `reason: client_capability_missing` e `requiredCapability: elicitation.form`, além de uma explicação em português; não solicita input nem consulta/altera tickets. O caminho de confirmação continua disponível quando a capacidade é declarada. A regra fica em `worker/mcp-elicitation.ts` e tem regressão unitária em `tests/mcp-elicitation-capability.test.ts` (2/2 passaram). `npm run build` passou. O ESLint nos dois arquivos novos passou; no `worker/mcp.ts`, o lint direcionado ainda reporta quatro `no-explicit-any` já existentes no middleware compartilhado (linhas 66 e 71). A mudança está somente nesta branch local/remota e ainda não foi mesclada nem publicada; não houve novo teste pelo conector. Ela melhora a falha explícita e segura, mas não habilita elicitação em cliente que não declara capacidade; a compatibilidade interativa real continua pendente.

**Merge, publicação e smokes do probe (2026-11-27):** a PR #59 foi mesclada por squash no commit `737d19cc3f36d77db265bb2d7d66eaf13a76ae27`; a branch exclusiva deste chat foi atualizada por fast-forward para o commit integrado. O dry-run do Sites previu 93 arquivos para copiar e nenhum obsoleto para remover; após a sincronização, o diff do checkout continha somente os dois caminhos MCP alterados (`worker/mcp.ts` e `worker/mcp-elicitation.ts`). O workflow oficial fez build e publicou a versão 116 para a fonte Sites `c8cf1b4dd1daf193bd99427376cc629de0ad794c`. Deployment `appgdep_6b0988dc014c8191b769fa179467225a` concluiu com `succeeded` na URL `https://movidesk-oauth-proxy-pkce.thngrns.chatgpt.site`; a audiência pública existente e a revisão de ambiente 15 foram preservadas. Smokes sem autenticação: `/` HTTP 200; `/.well-known/oauth-authorization-server` HTTP 200; inicialização MCP por `POST` em `/mcp/` e `/mcp-v2-spike` HTTP 401 com desafio Bearer. Nenhum token foi enviado nesses smokes, nenhuma ferramenta MCP foi executada e nenhum ticket foi consultado ou alterado. A resposta do probe autenticado na conexão do ChatGPT e a compatibilidade com Codex ainda dependem de testes manuais do usuário. O deployment do Sites reportou `has_mcp=false`; os smokes confirmaram que as rotas Worker respondem e exigem autenticação, mas não comprovaram que uma conexão/plugin de cliente esteja usando a publicação.

### Sequência de desenvolvimento proposta

Esta sequência detalha o backlog acima para orientar a retomada. A ordem é deliberada: a compatibilidade da aprovação é um gate arquitetural; o MVP é uma única ferramenta para editar campos de um ticket existente, enquanto ações/interações ficam em outra ferramenta. Nenhuma fase habilita escrita real automaticamente.

| Fase | Trabalho | Superfícies prováveis | Critério de saída |
|---|---|---|---|
| 0 — Spike de elicitação | Investigar o erro de capacidade reportado no ChatGPT e identificar se a solicitação chegou ao endpoint experimental correto. O usuário fará testes manuais nos clientes e enviará os resultados; não automatizar novas chamadas ao probe. Depois, avaliar a compatibilidade do `WebStandardStreamableHTTPServerTransport` stateless e SDK `1.30.0`; se insuficiente, comparar a menor alternativa de protocolo/SDK/transporte. | `mcp/movidesk/worker/mcp.ts`, dependências e evidências manuais dos clientes MCP. | Causa da falha classificada com evidência; ida e volta de elicitação demonstrada nos clientes previstos sem operação de escrita, ou incompatibilidade documentada como bloqueador. Não introduzir página externa ou aceite por argumento como fallback. |
| 1 — Regras de autorização e autoria | Definir concessão por conta e operação, elegibilidade/limites por ticket e identidade efetiva do autor no Movidesk. O usuário designou `20261127000000454` como único ticket para testes funcionais; antes de mutação, validar que ele é apropriado/dedicado e definir procedimento operacional e autorização específica. | Contrato OAuth e `authorizeOAuthPrincipal` em `worker/mcp.ts`/`app/oauth/`; tela e persistência de grants somente se necessárias. | Matriz aprovada de papéis, operações, tickets e autoria; nenhum grant de escrita implícito; adequação do ticket de teste confirmada e procedimento de mutação definido e autorizado separadamente. |
| 2 — Auditoria e privacidade | Definir eventos mínimos para solicitação, proposta, decisão, chamada e verificação; local de persistência separado da telemetria operacional, acesso, retenção, minimização e tratamento de correção/exclusão. | Backend e persistência a selecionar; `recordMcpToolEvent` em `worker/mcp.ts` é telemetria técnica e não deve ser reaproveitada como auditoria de negócio. | Esquema e política aprovados, sem tokens, segredos ou conteúdo sensível desnecessário; acesso e retenção definidos antes de registrar operações reais. |
| 3 — Fundação fechada por padrão | Adicionar feature flag global desativada, scope próprio e autorização server-side por conta/operação; manter leitura intacta e não ampliar scopes legados. | `worker/mcp.ts`, `worker/mcp-tools.ts`, `worker/tool-security-schemes.ts`, `app/oauth/` e UI/grants apenas conforme decisão da fase 1. | Escrita negada por padrão e em toda combinação não autorizada; leitura continua com os contratos atuais. |
| 4 — MVP: editar campos do ticket | Criar uma única ferramenta para atualizar título, categoria e todos os demais campos de ticket que a API permita editar. Excluir criação de tickets e criação/edição de ações ou interações. Antes de codificar, inventariar campos editáveis versus imutáveis/sistêmicos e dependências (por exemplo, status/justificativa e responsável/equipe); mostrar exatamente os campos alterados; pedir elicitação; após aceite, revalidar identidade/grant/estado, consumir aprovação uma vez, enviar a atualização e reler para verificar. | Ferramenta nova em `worker/mcp-tools.ts` e fronteira de escrita própria no cliente/adaptador Movidesk; avaliar `worker/mcp.ts` sem acoplar escrita incidental ao `LocalMovideskClient`, atualmente leitor. Schemas e mapeamentos devem refletir a API oficial. | Uma ferramenta cobre os campos editáveis suportados, com validação por campo e da combinação; nenhuma mutação acontece diante de recusa, falha de elicitação, permissão insuficiente ou estado divergente. Testes de contrato cobrem campos, combinações/dependências, erros, concorrência, resultado incerto e regressão das leituras; teste de mutação em produção exige autorização específica e procedimento definido. |
| 5 — Ferramenta separada para ações e expansão | Planejar e implementar em outro contrato MCP as operações relacionadas à criação/edição de ações/interações, confirmando primeiro o que a API Movidesk suporta. Anexos que pertençam a uma ação ficam nessa análise própria. Manter criação de tickets fora do MVP e como escopo futuro independente. | Ferramenta, schema e adaptador próprios, separados da ferramenta de atualização de campos. | Autorização, prévia, elicitação, idempotência e verificação próprios; documentação oficial confirma quais operações são suportadas. Não misturar campos de ação no payload de atualização do ticket. |
| 6 — Prontidão por superfície | Executar testes automatizados; usar a produção existente para o smoke de compatibilidade autorizado; revisar diff e PR; verificar manifesto/snapshot e executar smoke separado no ChatGPT e Codex. GPT Action somente entra após decisão explícita de escopo. | CI/testes do MCP; fluxo Git/PR e Sites do `AGENTS.md` raiz e `docs/components/sites.md`; clientes MCP. | Evidência registrada separadamente para testes, merge, publicação e disponibilidade. Não afirmar disponibilidade ao usuário sem conexão/manifesto confirmado e smoke da operação autorizada. |

**Decisões ainda necessárias antes das fases dependentes:** resultado do spike de elicitação nos clientes reais; matriz de autorização por conta/operação/ticket e autoria; política de auditoria/privacidade; valores e regras da conta Movidesk; e, antes de qualquer mutação, confirmar a adequação do ticket de teste designado (`20261127000000454`), definir procedimento operacional e obter autorização específica para a operação. A escolha do ambiente para compatibilidade MCP foi resolvida: produção existente, sem criar outro ambiente. O plano ordena a investigação, mas não autoriza mudança de grants ou mutação de tickets.

**Escopo do MVP confirmado pelo usuário (2026-11-26):** começar com exatamente uma ferramenta de escrita para editar o título, a categoria e todos os campos editáveis disponíveis para chamados/tickets existentes, de acordo com o contrato da API Movidesk. Essa ferramenta não cria tickets e não cria nem edita ações/interações. Operações relacionadas a ações/interações serão tratadas em uma ferramenta separada. A relação definitiva dos campos e as dependências entre eles precisam ser inventariadas antes da implementação; o pedido não torna campos imutáveis ou de sistema graváveis quando a API não os permite alterar.

| Prioridade | Item | Evidência / condição para concluir |
|---|---|---|

| Média | **Passo 4 — incorporar os ajustes de resposta no plugin/skills.** | Os comentários sobre evidências por afirmação, ausência de percentuais de certeza sem calibração e remoção do resumo técnico foram enviados à conversa responsável pelo plugin/skills; acompanhar naquele componente, sem duplicar instruções aqui. |

| Alta | Validar reconexão nativa no ChatGPT, incluindo access token expirado, refresh bem-sucedido, refresh revogado/reutilizado, nova autorização e repetição da operação. | Implementação mesclada pela PR #2 e publicada no Sites v81; tabela D1 presente e metadados/desafio HTTP smoke-testados em 2026-10-21. Falta executar o ciclo pelo cliente MCP real sem copiar credenciais. |
| Alta | Testar logout e reautenticação com uma conta descartável; manter a correção permanente do helper Windows como melhoria operacional. | Sites v84 publicado pelo commit `2c6860511760c6a5b988bf3c5205536033fc65dd`, deployment `appgdep_6ad8db1b112c8191b7f74972c426f50f`. `POST` sem identidade retorna 401 `unauthorized`, confirmando a rota; não houve revogação. |
| Média | Implementar a etapa 6: observabilidade segura de falhas OAuth e prevenção de loops de renovação/reconexão. | Adicionar testes para falha de refresh e limite de tentativas; não registrar tokens, códigos ou erros brutos. |
| Média | Integrar e exercitar a correção do workflow Sites no Windows. | Implementação local em `codex/fix-sites-publish-windows`: usar `cmd.exe /c npm.cmd run build`, manter o `archivePath` Windows nativo, limpar apenas variáveis de lifecycle npm herdadas e priorizar `System32` para o `tar.exe`. Ainda falta revisão/merge e um publish real pelo fluxo corrigido. |
| Alta | Completar a revisão formal do aviso de privacidade. | Identificar controlador e canal de contato, confirmar base/finalidade legal, região e transferências aplicáveis, processo para pedidos de titulares e a política de retenção/exclusão da base. Coordenar retenção Supabase com `infra/supabase/DOSSIER.md`; não afirmar conformidade legal sem revisão adequada. |
| Média | Avaliar avisos de dependências do build do Sites. | O `npm ci` na cópia isolada de publicação reportou 35 vulnerabilidades (1 crítica, 24 altas, 9 moderadas e 1 baixa). Na publicação v116, em 2026-11-27, reportou 41 (2 críticas, 19 altas, 19 moderadas e 1 baixa); o `package-lock.json` permaneceu igual. Revisar `npm audit` para separar dependências de produção e desenvolvimento antes de decidir atualizações; nenhuma dependência foi alterada. |
| Média | Tornar `tsc --noEmit` e o lint completo verificações confiáveis e verdes. | A execução local de 2026-10-21 falhou por tipos de Cloudflare Worker ausentes e erros de tipagem em outros arquivos; o lint completo também apontou dívida preexistente. Gerar/configurar os tipos Worker corretos, corrigir os erros remanescentes e validar novamente. Não bloqueia o build e testes OAuth atuais. |
| Baixa | Substituir o adaptador de `tools/list` que usa `_requestHandlers` internos, quando a versão do SDK oferecer uma API pública equivalente. | Atualizar o SDK somente após confirmar compatibilidade; manter o teste de `securitySchemes` no manifesto serializado. |
| Alta | Validar integração e concluir o piloto de feedback/autodiagnóstico. | Implementação integrada pela PR #21 e publicada no Sites v106. Build e 10 testes passaram; smokes sem sessão confirmaram proteções e rotas públicas. Migrations aplicadas e jobs ativos, ainda sem execução registrada. Falta teste autenticado de MCP/painel, inspeção visual, execução do Cron e piloto. Captura permanece desligada até revisão dos textos públicos e designação do contato organizacional. Ver plano canônico e `infra/supabase/README.md`. |
| Média | Validar sugestão opcional de agrupamento junto com o registro MCP. | `record_feedback` aceita chave canônica, rótulo, resumo e confiança >=0,8 quando a skill reconhece um padrão reutilizável; Worker grava o evento primeiro e tenta associar somente evento recém-inserido via RPC com janela de 10 minutos. Retry idempotente não altera vínculo existente; falha de sugestão não invalida o feedback. Grupos novos ficam pendentes e uma chave confirmada por master pode classificar eventos futuros. Painel rotula essa aprovação como “Chave aprovada” e esclarece que ela não confirma a causa de cada evento. Migration aplicada em Produção em 2026-12-15; testes preparados, inclusive smoke visual, ficam para rodada conjunta. Não há ferramenta de leitura de feedback para a skill nem garantia de similaridade semântica. |
| Média | Exibir a força heurística original dos agrupamentos pendentes. | O painel usa os campos adicionados à RPC `list_feedback_groups` e apresenta o score somente em grupos `suggested` de fonte `ai`, como “score original” com ressalva de que não é probabilidade calibrada. Grupos aprovados e eventos avulsos não reaproveitam o score como avaliação nova. Migration aplicada em Produção em 2026-12-15; teste SQL e cenários de interface preparados, não executados até a rodada conjunta. |
| Média | Mesclar grupos duplicados com revisão master. | A UI exige revisão dos eventos, destino explícito da mesma categoria e confirmação informada; não oferece desfazer. A RPC preserva a chave de origem como alias, move eventos, soma agregados em conflito, achata aliases e audita a identidade master. Migration/rollback, pgTAP, teste de RPC e Playwright preparados, não executados nem aplicados. A fusão consolida triagem, não causa, solução ou conhecimento. |
| Alta | **Permissões de escopo por conta no painel master.** | Implementação base integrada pela PR #26 e publicada no Sites v109. Na branch local `codex/fix-sites-publish-windows`, a autorização OAuth passa a conceder os scopes habilitados no painel por e-mail e ferramentas continuam revalidando o scope específico. Após integrar/publicar, confirmar o fluxo com conta de teste e bloqueio imediato no MCP. |
| Média | Validar configuração da GPT Action no editor e executar uma chamada de leitura no Preview. | A página `/action` agora orienta Authorization Code, envio de credenciais por POST no corpo, Client Secret e callback gerado pelo GPT; validar o fluxo autenticado após publicar, sem reutilizar configuração MCP. |
| Baixa | **Validar visualmente as seções recolhíveis com sessão master.** | PR #32 integrada ao `main` em `8558e26`; a versão Sites 111 foi publicada a partir do commit de fonte `27dd0b1b2a8f0838e713b0edf003b1700ee7ae88` e deployment `appgdep_6ada1455f0ac81918f5a72ce4ba04a96` concluiu com `succeeded`. Falta conferir no navegador os quatro cartões e as ações após expansão. |

Itens de ingestão e busca da base compartilhada permanecem no dossier Supabase; esta lista cobre o runtime MCP/OAuth.

### Diagnóstico da importação longa (2026-10-22)

O usuário informou que a importação do chamado `20260918000000203` falhou por exceder o limite do piloto. A ferramenta `movidesk_get_ticket` encontrou o registro; a inspeção de metadados/tamanhos mostrou 16 ações e cerca de 295.715 caracteres nos campos de texto consultados, sem copiar o conteúdo do ticket para esta documentação. A causa técnica identificada é o teto coordenado do piloto: `worker/knowledge-ingest.ts` limitava o registro a 50.000 caracteres e 50 trechos; `beta.upsert_movidesk_knowledge_record` rejeita mais de 50 trechos; a tabela de auditoria também restringe `chunk_count` a 50.

O código já fazia a divisão server-side em trechos de até 1.500 caracteres; portanto, não é necessário que o conector cliente pré-divida o chamado. A implementação local eleva os limites de forma coordenada a 350.000 caracteres e 250 trechos, mantém a RPC transacional e amplia o timeout do POST para 30 segundos. A migration `20261022160000_expand_movidesk_ticket_ingestion.sql` e seu rollback preservador de auditorias existentes foram preparados em `infra/supabase/`; o horário foi escolhido após detectar migrations `20261022140000` e `20261022150000` já integradas ao `main`. À época da preparação, os testes ainda aguardavam execução e a migration ainda não havia sido aplicada. A verificação subsequente passou 30/30 testes focados, lint dos módulos Worker e build; o lint do arquivo de testes apontou somente oito usos preexistentes de `any`. Em 2026-10-22, a migration foi aplicada no projeto `ywqoanfqcbcdecmkguze` e `supabase migration list` confirmou a versão em Local e Remote. Nenhuma chamada de importação foi repetida nesta etapa; o runtime ainda não foi publicado.

**Resolução registrada em 2026-10-22:** a PR #31 registrou que, após a publicação do Sites v107, o protocolo `20260918000000203` foi importado como registro Movidesk `6667` com 54 trechos; busca exata pelo protocolo e consultas à Interação 1 e à Interação 16 confirmaram o começo e o fim do histórico. A mesma PR informa que 55 tickets da amostra já estavam indexados e não foram reimportados. A evidência observada da busca está preservada em [`infra/supabase/evaluations/knowledge-search-baseline-2026-10-22.md`](../../infra/supabase/evaluations/knowledge-search-baseline-2026-10-22.md); a adjudicação dos casos está em [`infra/supabase/evaluations/knowledge-search-v1.md`](../../infra/supabase/evaluations/knowledge-search-v1.md). Esses resultados foram registrados na PR, não repetidos nesta atualização.

### Melhoria do fluxo de publicação Sites — 2026-10-20

- **Pedido:** automatizar o pré-voo para evitar falhas de dependências/build ou de empacotamento depois que o fluxo avançar para commit/push.
- **Decisão:** `scripts/run-sites-workflow.mjs` verifica correspondência do `project_id` com o resultado de abertura e o manifesto local, helpers de build/package, Git Bash no Windows e pasta de pacote absoluta, existente, gravável, nova e fora do checkout. Se `node_modules` estiver ausente/desatualizado, executa `npm ci` no checkout isolado, com fingerprint dos manifests e versão principal do Node; se for link/junction, não o modifica. Garante o comando `build-site.mjs` entre as etapas do helper antes do commit/push.
- **Evidência:** `node --check scripts/run-sites-workflow.mjs`, `npm run sites:workflow -- --help` e `git diff --check` passaram em 2026-10-20. O `git diff --check` emitiu apenas avisos de conversão LF/CRLF do Git no Windows. Nenhum workflow real, commit, push ou deploy foi iniciado por esta alteração.
- **Estado:** implementado localmente; fluxo real com Sites ainda não executado. Não confundir verificação estática com publicação validada.
- **MCP na versão publicada:** o código-fonte dessa versão contém `worker/index.ts` chamando `handleMcp` e `worker/mcp.ts` implementando `POST /mcp`. A integração nativa MCP do Sites reportou `has_mcp: false`; isso comprova a implementação personalizada no Worker, não uma declaração MCP nativa da plataforma.
- **`source-bundle`:** o antigo servidor independente foi removido da árvore de código por esta limpeza, pois o MCP do Site é implementado no Worker consolidado. O código local removido está preservado em `work/legacy-preservation/`; a alteração não desliga serviços externos. Deployment autônomo externo permanece não identificado.
- **Limitação de verificação:** não foi possível fazer smoke test HTTP direto ao endpoint publicado nesta checagem. A implementação e o deployment da versão 70 foram verificados por código e metadados Sites.
- **PRs desta consolidação:** #39 foi mesclada à branch `codex/vendor-source-bundle` (merge commit `0437be815023ed17fabdaee578a31cf92c7d7ac4`); a #38 foi mesclada em `main` (merge commit `46a4b69d4d526d151da6261f7dc758c9b6e79043`). Nenhum deploy Sites foi realizado nesta operação.
- **Working tree:** os backups locais do ZIP de publicação e do código legado permanecem fora do Git, conforme a seção de preservação.

## Regras de autoridade e precedência

Quando houver informação conflitante, a LLM deve usar esta ordem:

1. pedido explícito mais recente do usuário;
2. `AGENTS.md`, para regras normativas permanentes;
3. esta seção de resumo canônico;
4. contratos e testes atuais do código;
5. estado confirmado por GitHub/Sites;
6. decisões permanentes registradas no dossiê;
7. linha do tempo de prompts;
8. hipóteses, sugestões e diagnósticos históricos.

Um prompt antigo não autoriza uma ação nova. Um commit não prova merge. Um merge não prova deploy. Um deploy não prova manifesto MCP atualizado. Uma ferramenta existente no código não prova que o cliente a recebeu.

## Navegação do dossiê

| Ordem | Seção | Para que serve |
|---:|---|---|
| 1 | Resumo canônico atual | Estado imediato e fatos essenciais |
| 2 | Regras de autoridade | Resolver conflitos e evitar inferências |
| 3 | Arquitetura atual | Entender componentes e fronteiras |
| 4 | Ferramentas publicadas | Saber o que cada ferramenta faz |
| 5 | Fases e estado conhecido | Entender evolução funcional |
| 6 | Decisões permanentes | Regras de produto e contrato |
| 7 | Matriz de ferramentas e invariantes | Avaliar risco de regressão |
| 8 | Contratos e testes | Validar comportamento esperado |
| 9 | Estado de entrega e pendências | Saber o que está ou não publicado |
| 10 | Linha do tempo canônica | Rastrear decisões e mudanças |
| 11 | Ledger de commits/PRs/Sites | Auditoria técnica e temporal |
| 12 | Histórico retroativo | Contexto completo dos prompts |
| 13 | Pacote de contexto externo | Visão autossuficiente para LLM sem a conversa |
| 14 | Máquina de estados e critérios | Saber exatamente quando uma entrega está concluída |
| 15 | Índice de manutenção | Atualizar o dossiê sem apagar histórico |

### Índice por tipo de pergunta

| Se a pergunta for... | Consulte primeiro... |
|---|---|
| “Qual é o estado atual?” | Resumo canônico, Estado verificável, Snapshot do repositório |
| “O que posso alterar?” | AGENTS, Regras de autoridade, Decisões permanentes |
| “Como funciona esta ferramenta?” | Contexto histórico e operacional de cada ferramenta |
| “O que já foi implementado?” | Fases detalhadas, Linha do tempo canônica, Matriz de ferramentas |
| “Por que isso foi decidido?” | Decisões permanentes, Histórico retroativo, Cruzamento commit → decisões |
| “Como provar que está correto?” | Catálogo de autotestes, Matriz de testes, Critérios de aceitação |
| “Está publicado?” | Estados de entrega, Ledger Sites, Ledger PRs, manifesto/smoke test |
| “O que falta?” | Pendências e riscos, Lacunas verificadas, Próximo pacote de evidências |
| “Qual é o próximo trabalho?” | Fases planejadas para finalizar, mantendo status como planejamento |

## Modelo mental do sistema

```text
ChatGPT / GPT Action
        |
        v
OAuth + PKCE ----> token de leitura
        |
        +----> POST /mcp/ ----> registro MCP ----> MovideskReader ----> rotas protegidas
        |
        +----> REST Action ----> rotas /api ----> Movidesk OData

Catálogo YAML --> validação --> snapshot JSON --> políticas de análise
Tickets -------> timeline ----> resumo/classificação/similaridade/recorrência
```

O modelo deve separar quatro perguntas diferentes:

1. O código contém a ferramenta?
2. O schema MCP expõe a ferramenta?
3. A versão publicada contém o código?
4. A conexão ativa recebeu o manifesto atualizado?

Somente evidência específica de cada camada responde à pergunta correspondente.

Documento vivo de contexto, decisões e estado verificável do projeto. Atualize este arquivo após mudanças relevantes, PRs mescladas ou publicações confirmadas.

## Objetivo

Disponibilizar um MCP somente leitura para consultar e analisar tickets autorizados do Movidesk, com OAuth 2.0 Authorization Code + PKCE S256, respostas estruturadas e explicabilidade suficiente para uso pelo ChatGPT e por GPT Actions.

## Arquitetura atual

- Worker MCP/OAuth e rotas REST no mesmo projeto Sites.
- Endpoint MCP: `https://beta-mcp.thngrns.chatgpt.site/mcp/`.
- OAuth MCP separado do fluxo GPT Action; o conector MCP usa `movidesk-mcp-app` e PKCE.
- Cliente interno do Worker chama as rotas protegidas locais; não há hop HTTP desnecessário entre Workers.
- Fonte semântica: `config/movidesk_semantic_models.yaml`; snapshot runtime: `config/movidesk_semantic_models.json`.

## Ferramentas publicadas

Ferramentas de consulta:

- `movidesk_get_ticket`
- `movidesk_search_tickets`
- `movidesk_list_open_tickets`
- `movidesk_search_ticket_content`
- `movidesk_search_people`
- `movidesk_list_services`

Ferramentas analíticas:

- `movidesk_get_ticket_timeline`: ordenação, `sourceIndex`, autores, origem, tipo, status, manifestações do cliente, última resposta pública da equipe, anexos, terminal status e busca por ID/protocolo.
- `movidesk_summarize_ticket`: resumo factual, ações, pendências, evidências, hipóteses, confiança e indicação de histórico incompleto.
- `movidesk_classify_ticket_issue`: classificação conservadora, categorias compatíveis, categoria oficial, evidências e confiança.
- `movidesk_find_similar_tickets`: busca por keyword ou ticket, ranking explicável, `matchedSignals` e `signalDetails`, filtros e paginação.
- `movidesk_detect_recurrent_issues`: agrupamento de recorrências, tendência mensal, direção, evidências por campo, dimensões de status/urgência/categoria/serviço/equipe, clientes, exemplos, confiança e metadados de amostra.

## Contexto histórico e operacional de cada ferramenta

Esta seção registra não somente o que cada ferramenta faz, mas por que ela existe, quais problemas apareceram durante a conversa, quais decisões estabilizaram seu contrato e quais limites uma LLM deve respeitar. “Publicado” abaixo significa capacidade prevista/registrada no projeto; o estado efetivamente exposto ao cliente deve continuar sendo confirmado pelo manifesto e pelo smoke test.

### `movidesk_get_ticket`

- **Papel:** consulta direta de um ticket autorizado por `ticket_id` numérico; é a referência factual básica para outras análises.
- **Contexto da conversa:** foi usado repetidamente como controle para provar que autenticação, autorização e acesso ao Movidesk estavam funcionando quando ferramentas analíticas falhavam. O ticket 6280, por exemplo, retornou assunto, ações, cliente e resposta da equipe.
- **Decisões:** não alterar essa ferramenta durante correções de timeline, conteúdo ou similaridade; manter identificador interno direto e não convertê-lo indevidamente em protocolo; preservar envelope de ticket.
- **Contrato:** leitura somente; `ticket_id` numérico; retorno do ticket autorizado, incluindo `protocol` quando fornecido pelo Movidesk; erro de inexistente separado de resultado vazio.
- **Proteções:** caracterização do envelope e preservação do `protocol` em `mcp-tools.characterization.test.ts`, lookup direto em `rendered-html.test.mjs` e uso como fixture das ferramentas analíticas.
- **Não fazer:** usar `get_ticket` como prova de que outra ferramenta está publicada; modificar seu payload para resolver erro de análise; incluir mutações de ticket.

### `movidesk_search_tickets`

- **Papel:** pesquisa geral por `id`, `keyword`, período, `date_field`, equipe, status, categoria, serviço, cliente, responsável, urgência e filtro OData, com `top`/`skip`.
- **Contexto da conversa:** foi a busca comum usada como comparação quando `searchTicketContent` falhava por `$select`; confirmou que o acesso ao Movidesk e as consultas gerais continuavam disponíveis.
- **Decisões:** aceitar datas documentadas/normalizadas, aplicar `from_date` e `to_date` ao mesmo `date_field`, preservar filtros e paginação e manter consulta somente leitura.
- **Contrato:** coleção estruturada; filtros não podem desaparecer silenciosamente; erro técnico não deve virar lista vazia.
- **Proteções:** caracterização de filtros e envelope, testes de datas/identificador e documentação MCP/Action.
- **Não fazer:** embutir lógica semântica de similaridade ou conteúdo; assumir que uma palavra encontrada no assunto cobre interações; alterar filtros para corrigir uma ferramenta analítica.

### `movidesk_list_open_tickets`

- **Papel:** lista tickets não resolvidos para `created_date`, com filtro, ordenação e paginação.
- **Contexto da conversa:** sua publicação inicialmente retornava `Invalid tools/call result` / `expected record` em `structuredContent`; a correção do envelope chegou antes da nova busca de conteúdo.
- **Decisões:** retorno sempre como objeto com `results`; preservar `created_date`, `top`, `skip`, filtro de status aberto e `orderby`; considerar resolvido/fechado/cancelado fora da lista padrão.
- **Contrato:** aceita `YYYY-MM-DD`, `DD/MM/AAAA` ou `DD/MM`; retorno de coleção estruturado, inclusive quando vazio.
- **Proteções:** caracterização que verifica `results` como objeto; smoke test usado com `created_date=2026-08-16`, `top=20`, `skip=0`.
- **Não fazer:** reutilizar o erro antigo como diagnóstico atual; mudar a semântica de aberto sem atualizar contrato e testes.

### `movidesk_search_ticket_content`

- **Papel:** busca uma palavra/expressão no assunto, descrição inicial e ações/interações, sempre com keyword e escopo suficiente.
- **Contexto da conversa:** nasceu quando a busca de tickets comum não encontrava termos presentes em interações. O consumidor observou que `máquina`, `senha`, `biometria`, `Apollus`, `zeros` e outros apareciam na timeline, mas retornavam zero. Também foi corrigido o problema de `$select` obrigatório e a composição errada de `matchedIn`.
- **Decisões:** o backend define `$select` internamente; o caller não precisa conhecer OData; ações devem ser pesquisadas; `case_sensitive=false` deve normalizar acentos/caixa; `matchedIn` deve apontar para `subject`, `initialDescription` ou `interactions` conforme a origem real.
- **Contrato:** `keyword` mais pelo menos um escopo; filtros existentes; `top`/`skip`; retorno `{ keyword, results, total }`, vazio sem erro técnico.
- **Proteções:** testes de assunto/ação, objeto de ticket individual e match posterior classificado como interação; smoke tests em tickets 6246 e 6280.
- **Não fazer:** voltar a classificar ação como `initialDescription`; exigir `select` no schema sem decisão; alterar a busca que foi confirmada como funcional para corrigir outra ferramenta.

### `movidesk_search_people`

- **Papel:** pesquisa pessoas autorizadas, por filtros compartilhados, `active`, `id` ou filtro OData.
- **Contexto da conversa:** ferramenta de consulta básica mantida como contrato estável e usada na caracterização de Phase 0.
- **Decisões:** preservar filtros OData explícitos, retorno de coleção e escopo somente leitura.
- **Proteções:** caracterização executa `id`/`filter` e confirma chamada conhecida.
- **Não fazer:** misturar pessoas com autores de timeline sem aplicar as regras de atribuição; expor dados além do escopo autorizado.

### `movidesk_list_services`

- **Papel:** lista serviços autorizados, com `id`, `category`, `status`, `owner_team`, `active`, `filter` e paginação por página ou `top`/`skip`.
- **Contexto da conversa:** ferramenta estável de referência para filtros e recursos Movidesk; não foi alvo das correções semânticas.
- **Decisões:** preservar paginação e filtros, aceitar `page`/`page_size` sem quebrar o contrato compartilhado e manter retorno de coleção.
- **Proteções:** caracterização usa `isActive eq true`, página 2 e tamanho 10.
- **Não fazer:** usar serviço como evidência automática de causa ou similaridade; alterar sua saída ao melhorar ranking.

### `movidesk_get_ticket_timeline`

- **Papel:** transforma ações/interações em eventos cronológicos e produz `firstClientManifestation`, `lastTeamResponse` e `terminalStatus`.
- **Contexto da conversa:** foi desenvolvido na Phase 2 e recebeu várias correções após testes reais. O primeiro defeito foi `author=[object Object]`; depois, `firstClientManifestation` vazio e `lastTeamResponse` incorreto. Tickets 6273, 6280 e 5836 demonstraram que `type=1` é nota interna e que respostas públicas da equipe aparecem principalmente como `type=2`.
- **Decisões:** extrair autor textual de `createdBy`; ordenar por `createdDate`; manter `sourceIndex`; cruzar `type`, `origin`, perfil, autor e justification; não usar somente `origin`; aceitar exatamente um entre `ticket_id` e `protocol`; preservar ID interno e protocolo longo.
- **Contrato:** eventos com `summary` contendo o texto integral da ação, além de `status`, `justification`, `type`, `origin`, `hasAttachments`; terminal status separado.
- **Proteções:** sequência cliente/equipe, nota interna, origins 0/2/3/23, resolvido, fechado, ordem original, ID, protocolo longo, inexistente e regressões reais.
- **Não fazer:** trocar `summary` por descrição sem decisão; usar nota interna como resposta pública; reabrir `get_ticket` para resolver timeline.

### `movidesk_summarize_ticket`

- **Papel:** produz representação factual determinística: relato, ações, pendências, evidências, hipóteses, confiança e indicação de histórico incompleto.
- **Contexto da conversa:** foi criada junto com classificação como ferramenta analítica aditiva. A prioridade foi separar o que o ticket afirma do que a análise pode inferir, depois refinar Phase 3A com papéis de chat e catálogo semântico.
- **Decisões:** aceitar `ticket_id` ou `protocol` com XOR em runtime e schema explícito; não determinar causa raiz; não transformar texto administrativo em hipótese; manter evidências e histórico incompleto visíveis.
- **Contrato:** `summary`, `reportedProblem`, `actionsTaken`, `pendingItems`, `evidence`, `hypotheses`, `confidence`, `incomplete`, além de identificadores.
- **Proteções:** testes de separação factual, perguntas respondidas, baixa confiança, categoria contextual, markup escapado e caso 6246.
- **Não fazer:** elevar confiança apenas por contagem de palavras; apagar hipóteses explícitas; confundir ausência de resolução com histórico incompleto automaticamente.

### `movidesk_classify_ticket_issue`

- **Papel:** classifica o problema por sinais explícitos e contexto causal, sem substituir a categoria oficial.
- **Contexto da conversa:** foi introduzida com resumo na Phase 3A. Houve exigência de preservar `officialCategory` e tornar a confiança conservadora, pois a mesma categoria pode permanecer enquanto o conjunto de evidências muda.
- **Decisões:** separar `category`, `categories`, `officialCategory`, `evidence` e `confidence`; usar catálogo contextual; não inferir causa raiz de termo isolado; exigir evidências independentes para `high`.
- **Contrato:** entrada `ticket_id`/`protocol` XOR; classificação explicável e aditiva.
- **Proteções:** categoria oficial, sinais causais em vez de “funcionário”, ausência de categoria por termo isolado, hipóteses explícitas e schema.
- **Não fazer:** sobrescrever a categoria Movidesk; chamar uma hipótese de causa confirmada; tratar similaridade como classificação.

### `movidesk_find_similar_tickets`

- **Papel:** encontra tickets semelhantes por `ticket_id` ou `keyword`, com ranking, filtros, paginação e sinais explicáveis.
- **Contexto da conversa:** Phase 3B começou com HTTP 414 quando o modo por ID colocava descrição/interações na query. Depois o ID era resolvido mas retornava zero porque o conteúdo não alimentava o cálculo. Após correções, o caminho por ID passou a retornar similares e o foco migrou para ranking, tokenização e ruído de actions.
- **Decisões:** resolver ID e usar conteúdo interno; nunca enviar transcript extenso em URL; excluir ticket de origem; normalizar acentos; filtrar `object`, `[object Object]`, anos, IDs, status, nomes, contatos, assinaturas e disclaimers; classificar actions antes de ponderar; retornar `signalDetails` com termo, campo e peso.
- **Contrato:** `ticket_id` ou `keyword`; `top`, `skip`, filtros; `reference`, `results`, `total`, `returned`, `top`, `skip` e erro estruturado; `total`/`returned` representam a página conforme documentação atual.
- **Proteções:** busca por keyword/ID, acentos, termo inexistente, filtro `owner_team`, paginação, 404, ausência de 414, 502 estruturado/retry, ausência de `object`, actions técnicas/operacionais/genéricas e ranking.
- **Não fazer:** alterar `search_ticket_content` para resolver ranking; marcar todo texto de action como `actions.technical`; afirmar `confidence=high` por metadado genérico; converter objetos para string.

### `movidesk_detect_recurrent_issues`

- **Papel:** agrupa problemas recorrentes em janela temporal e mostra evidências, tendência mensal, dimensões, clientes, exemplos, confiança e qualidade da amostra.
- **Contexto da conversa:** foi criada na Phase 3C após levantamento de tickets do ano/últimos 100. As primeiras execuções com `top=50` excederam timeout; a implementação foi refinada com limite de candidatos, concorrência controlada, enriquecimento parcial e metadados de amostra.
- **Decisões:** aceitar `date_field`, `from_date`, `to_date`, `min_occurrences`, `top`, `skip`; aplicar datas ao mesmo campo; enriquecer candidatos; não agrupar falhas de enriquecimento; aplicar mínimo antes da paginação; preservar `candidateCount`, `enrichedCount`, `enrichmentFailures`, `maxCandidates`, `truncated`; deixar claro quando a amostra não representa todo o período.
- **Tendência:** `deltaPercentage > 0` = `rising`; `< 0` = `falling`; `=== 0` = `stable`; `insufficient_data` somente sem dados suficientes para comparar meses. Nenhuma direção pode contradizer `firstCount`/`lastCount`/delta.
- **Contrato:** grupos preservam `key`/`issue`, `occurrences`, `trend`, `confidence`, `examples`; exemplos preservam `id`, `protocol`, `subject`, `category`; envelope preserva `total`, `returned`, `top`, `skip`, `meta` e erro estruturado.
- **Proteções:** tendências positiva/negativa/zero/insuficiente, `min_occurrences`, paginação, truncamento, enriquecimento parcial, zero candidatos, nenhum grupo, datas explícitas, falhas de upstream e consistência numérica.
- **Não fazer:** processar o universo inteiro sem limite; esconder truncamento; inventar grupo a partir de ticket não enriquecido; renomear campos do grupo; alterar similaridade, resumo ou classificação no mesmo escopo.

### Relações entre ferramentas

- `get_ticket` fornece o fato bruto; não substitui análise.
- `get_ticket_timeline` fornece sequência e atribuição; resumo/classificação consomem conteúdo factual, mas não devem reescrever timeline.
- `search_ticket_content` localiza ocorrências; timeline pode confirmar contexto, mas ausência em uma busca não autoriza inferir ausência no ticket sem considerar escopo/filtros.
- `find_similar_tickets` compara problemas; não é classificador oficial nem detector de recorrência global.
- `detect_recurrent_issues` agrupa amostras; não determina causa raiz nem substitui investigação individual.
- O catálogo semântico alimenta regras compartilhadas, mas cada ferramenta consome grupos compatíveis com sua finalidade.

## Fases e estado conhecido

- **Phase 0 — caracterização:** concluída. Testes de contrato para ferramentas estáveis.
- **Phase 1 — camada de análise:** concluída. Sessão de consulta limitada e análises determinísticas.
- **Phase 2 — timeline:** concluída. Linha do tempo cronológica e atribuição de cliente/equipe, incluindo correções de notas internas e respostas públicas.
- **Phase 3 / 3A — resumo, classificação e catálogo semântico:** concluída. Regras factuais, catálogo externo e política semântica centralizada.
- **Phase 3B — similaridade:** implementada e refinada. Busca por ID e keyword, normalização, filtro de ruído de ações, ranking explicável e tratamento de erros upstream.
- **Phase 3C — recorrências:** implementada e refinada. Timeout/concurrency, amostra limitada, enriquecimento parcial, tendências e explicabilidade por campo.
- **Próximo passo:** somente iniciar nova fase após definir objetivo, contrato, impacto, testes e branch dedicada no dossiê.

## Fases detalhadas: realizado, evidência e caminho para finalizar

### Como ler o estado das fases

- **Concluída:** implementação e testes da fase existem; o contrato foi considerado estável no histórico. Ainda é necessário confirmar deploy/manifestações quando o marco de publicação estiver em dúvida.
- **Implementada/refinada:** há código e testes relevantes, mas pode haver PR, merge, deploy ou calibração pendente. Não tratar como “disponível ao cliente” sem prova.
- **Planejada:** é uma proposta de trabalho futuro, não uma funcionalidade existente. Não criar commit, branch ou promessa de publicação sem autorização.
- **Hotfix:** correção restrita a uma fase encerrada; não reabre toda a fase nem autoriza mexer em ferramentas protegidas.

### Phase 0 — fundação e caracterização

**Objetivo:** estabelecer um MCP de leitura, sua fronteira OAuth/Sites, contratos mínimos e testes de caracterização antes de adicionar análise.

**O que foi concretizado:**

- proxy OAuth/PKCE e endpoint MCP identificado;
- leitura autorizada do Movidesk sem operações de mutação;
- testes para congelar envelopes, filtros e ferramentas básicas;
- separação explícita entre MCP, GPT Action, OAuth e Site;
- fluxo de branch, PR, merge, deploy e reconexão documentado.

**Como foi concretizado:** por commits de fundação e `41e1505`/PR #1, com testes de caracterização das ferramentas estáveis e validações de rotas.

**Invariantes:** somente leitura, identificadores diretos, erros distinguíveis, nenhuma credencial/PII em artefatos e endpoint `/mcp/` com barra final.

**Critério de encerramento cumprido:** contratos básicos caracterizados e processo de entrega definido. O estado publicado ainda deve ser confirmado separadamente sempre que houver divergência entre branch, Site e conexão.

### Phase 1 — consulta limitada e exposição de schemas

**Objetivo:** consolidar busca, filtros, datas, paginação e a sessão analítica limitada, sem permitir que análise faça chamadas ilimitadas.

**O que foi concretizado:**

- consultas com `id`/`keyword`, datas e filtros OData;
- uso consistente de `top`/`skip`;
- normalização de datas compatível com Movidesk;
- cache de consultas idênticas e janela de requisições;
- registro explícito de análise parcial quando a janela é limitada;
- schema das ferramentas analíticas exposto com `ticket_id`/`protocol` e XOR em runtime.

**Como foi concretizado:** `1523811`/PR #2, correções de datas/identificadores e `6fa6de8`/PR #8 para schema, sem alterar a lógica interna de ferramentas já estáveis.

**Invariantes:** filtros não desaparecem; limite superior de datas é consistente; erro upstream não vira vazio; schema publicado não pode ser `{}` quando há parâmetros obrigatórios.

**Critério de encerramento cumprido:** busca e schemas caracterizados; smoke test de manifesto continua sendo obrigatório após qualquer publicação.

### Phase 2 — timeline factual

**Objetivo:** criar uma linha do tempo confiável, cronológica e rastreável para alimentar análise posterior.

**O que foi concretizado:**

- eventos ordenados por `createdDate`;
- `sourceIndex` preservado;
- extração de autor aninhado sem `[object Object]`;
- suporte a ID interno e protocolo longo;
- `status`, `justification`, `type`, `origin`, anexos e terminal status preservados;
- `firstClientManifestation` atribuído ao cliente;
- `lastTeamResponse` restrito à última interação pública da equipe;
- `type=1` mantido na timeline, mas excluído de resposta pública;
- 404 controlado para ticket inexistente.

**Como foi concretizado:** `3003855`/PR #3 e hotfixes `b040ef4`, `b788876`, `9a02c29`, com regressões dos tickets 6273, 6280 e 5836 e posterior merge/deploy para reteste.

**Invariantes:** nenhuma ação interna é resposta ao cliente; origem isolada não decide ator; a ordem original do upstream não pode substituir a ordem cronológica.

**Critério de encerramento cumprido:** suíte de timeline cobre sequência de atores, nota interna, origins, resolvido/fechado, IDs, protocolo e inexistente.

### Phase 3 / 3A — resumo, classificação e catálogo semântico

**Objetivo:** transformar a timeline e o conteúdo em análise factual determinística, com vocabulário semântico centralizado e confiança conservadora.

**O que foi concretizado:**

- `summarize_ticket` separa problema, ações, pendências, evidências e hipóteses;
- `classify_ticket_issue` preserva categoria oficial e expõe evidências/confiança;
- papéis de chat, markup escapado e bot tratados sem confundir atores;
- catálogo YAML como fonte humana e JSON como snapshot de runtime;
- grupos separados para aliases, sinais, stopwords, boilerplate e validação estrutural;
- fallback semântico reduzido a 10% conforme decisão registrada;
- hotfixes para contexto, stopwords, boilerplate posicional e evidências independentes.

**Como foi concretizado:** `341bd42`, `bb596bb`, `a6ee84b`, PRs #7, #10 e #13, seguidos por hotfixes 3A e validação do catálogo.

**Invariantes:** hipótese não vira fato; categoria oficial não é substituída; confiança alta não se baseia em palavra genérica; nenhuma lista semântica paralela deve ser recriada no código.

**Critério de encerramento cumprido:** Phase 3A foi considerada encerrada no histórico, com a ressalva documentada de que certos refinamentos semânticos podem continuar como hotfixes isolados.

### Phase 3B — similaridade de tickets

**Objetivo:** encontrar tickets relacionados por palavra-chave ou pelo conteúdo de um ticket de referência, com ranking explicável e sem ruído administrativo.

**O que foi concretizado:**

- busca por `keyword` e `ticket_id`;
- eliminação do HTTP 414 no modo por ID;
- uso do assunto/descrição/interações como referência real;
- exclusão do ticket de origem;
- normalização de acentos e palavras únicas como `máquina`/`erro`;
- filtros, paginação e retorno `total`/`returned`;
- tratamento de 404, 414, 502 e respostas não JSON;
- remoção do token `object`;
- filtragem de nomes, contatos, assinaturas, disclaimers, anos, IDs e status;
- separação entre ações técnicas, operacionais e ruído;
- `signalDetails` com termo, campo e peso.

**Como foi concretizado:** commits de `f7dd748` a `4693f7b`, PRs #18–#27, com retestes dos tickets 5871, 6069, 6631 e 6633 e keywords como senha, máquina, erro, sensor, reiniciando, Apollus e treinamento.

**Invariantes:** não enviar transcript em query string; não marcar toda action como técnica; não supervalorizar metadados; não reabrir a lógica de busca de conteúdo para corrigir ranking.

**Estado:** implementada/refinada. Antes de declarar encerramento operacional, confirmar a versão publicada e realizar smoke test no cliente conectado; refinamentos de relevância continuam permitidos como hotfixes restritos.

### Phase 3C — problemas recorrentes

**Objetivo:** agrupar padrões recorrentes em janela temporal, com amostra limitada, enriquecimento seguro e tendência coerente.

**O que foi concretizado:**

- agrupamento por termos de problema e evidências por campo;
- dimensões de status, urgência, categoria, serviço, equipe e clientes;
- candidatos limitados e enriquecimento com concorrência controlada;
- falhas de enriquecimento contabilizadas e excluídas dos grupos;
- `min_occurrences` antes de `top`/`skip`;
- `candidateCount`, `enrichedCount`, `enrichmentFailures`, `maxCandidates` e `truncated`;
- tendências mensalmente explicáveis e direção derivada do delta;
- retorno parcial quando alguns candidatos falham;
- zero candidatos/nenhum grupo sem erro técnico mascarado.

**Como foi concretizado:** `5008da6`, `5385d39`, `0b1c205`, `5748c2f`, PRs #29, #32, #33 e #35, após timeouts reproduzidos com `top=50`.

**Invariantes:** `rising`/`falling`/`stable` nunca contradizem contagens; `insufficient_data` exige dados insuficientes; amostra truncada não é universo completo; grupos não são inventados a partir de tickets não enriquecidos.

**Estado:** implementada/refinada; o último registro conhecido indica PR #35 e não confirma merge/deploy posterior. Esse ponto precisa ser revalidado antes de dizer que a fase está publicada.

## Próximas fases planejadas para finalizar o desenvolvimento

As fases seguintes são planejamento, não funcionalidades já implementadas. Cada uma precisa de branch, contrato, testes e autorização próprios.

### Fase 4 — hardening de contratos e publicação

**Objetivo:** fechar a diferença entre código local, `main`, Site, manifesto e conexão real.

**Passos obrigatórios:**

1. reconciliar branch funcional, `origin/main`, PRs abertas e alterações locais;
2. revisar PRs pendentes sem incluir `source-bundle`/artefatos não autorizados;
3. executar suíte completa, build e validação do catálogo;
4. mesclar somente após revisão explícita;
5. publicar o SHA mesclado no Sites;
6. verificar versão/URL/deployment;
7. reconectar/reautorizar MCP e conferir manifesto/schema;
8. executar smoke tests de todas as ferramentas analíticas e uma consulta básica;
9. registrar evidência no dossiê.

**Critério de saída:** o mesmo SHA deve ser rastreável de commit a PR, `main`, Site e manifesto ativo; divergências ficam bloqueadas.

### Fase 5 — calibração baseada em amostra real

**Objetivo:** medir qualidade sem alterar contratos estáveis, usando tickets recentes e fixtures sanitizados.

**Passos:**

- selecionar amostra representativa e documentar período/campos;
- medir falsos positivos/negativos de conteúdo, similaridade e recorrência;
- revisar apenas grupos semânticos do catálogo quando a causa for política;
- adicionar fixtures sem PII e testes de regressão;
- comparar antes/depois de scores, confiança, sinais e grupos;
- não aceitar melhora de ranking que regresse timeline, resumo ou consulta básica.

**Critério de saída:** métricas/limitações documentadas e mudanças explicáveis por campo/regra, sem score fixo ou confiança inflada.

### Fase 6 — observabilidade e resiliência

**Objetivo:** diagnosticar timeout, 404, 414, 429, 502/503 e falhas de enriquecimento sem expor dados sensíveis.

**Passos:**

- padronizar códigos/erros estruturados;
- registrar somente contagens, duração, modo de busca, tamanho de referência e status upstream;
- preservar retry com limites e não transformar indisponibilidade em vazio;
- testar concorrência, limite de candidatos, cancelamento e respostas parciais;
- incluir smoke/health checks separados do manifesto.

**Critério de saída:** cada falha observável aponta para uma camada e não exige transcript ou token para diagnóstico.

### Fase 7 — encerramento da beta e manutenção

**Objetivo:** transformar o sistema em uma base estável para novas funcionalidades sem reabrir decisões encerradas.

**Passos:**

- congelar contratos públicos e versionar mudanças incompatíveis;
- definir calendário de revisão do catálogo e do README;
- manter `AGENTS.md` para normas e `DOSSIER.md` para evidências;
- registrar releases como rollback;
- criar checklist de regressão para qualquer nova ferramenta;
- declarar explicitamente o que fica fora de escopo (mutação Movidesk, causa raiz automática, cobertura total sem amostra).

**Critério de saída:** novo trabalho começa por RFC/decisão, não por alteração direta em ferramenta estabilizada; estado publicado e rollback são sempre verificáveis.

### Ordem recomendada de execução futura

```text
Fase 4: reconciliar e publicar com evidência
  -> Fase 5: calibrar qualidade em amostra real
  -> Fase 6: robustez/observabilidade
  -> Fase 7: congelar beta e manutenção
```

Se uma falha aparecer em uma fase anterior, abrir hotfix isolado na fase responsável, atualizar testes e dossiê, e somente então retomar a sequência. Não iniciar uma fase posterior para contornar uma publicação ou contrato não verificado.

## Decisões permanentes

1. Não alterar ferramentas já validadas ao corrigir outra ferramenta.
2. Não publicar uma ferramenta apenas porque ela existe no código: confirmar manifesto MCP, versão Sites e endpoint correto.
3. O endpoint de conexão é `/mcp/`; a raiz do domínio serve à página protegida/OAuth.
4. `type=1` em ações é nota interna e não deve ser tratado como resposta pública da equipe.
5. Busca de conteúdo deve distinguir `subject`, `initialDescription` e `interactions` em `matchedIn`.
6. Similaridade deve ignorar `[object Object]`, nomes, assinaturas, disclaimers e metadados institucionais como evidência técnica.
7. `searchTicketContent` deve definir `$select` internamente; o consumidor não deve precisar conhecer detalhe OData.
8. Em recorrências, `min_occurrences` é aplicado antes da paginação; candidatos não enriquecidos não geram grupos; truncamento é explicitado em `meta`.
9. Tendência é derivada diretamente de `deltaPercentage`: positivo `rising`, negativo `falling`, zero `stable`; menos de dois meses `insufficient_data`.
10. O fallback semântico é reduzido e padronizado; alterações de política devem ocorrer no catálogo, não como listas espalhadas no código.

## Racional histórico das decisões técnicas

Registro histórico de razões e consequências que ajudaram a formar as regras atuais. Use-o para recuperar contexto; as regras normativas vigentes são as do `AGENTS.md` do componente e da raiz. Datas, estados e evidências de execução devem ser consultados na linha do tempo deste dossier.

### Arquitetura, superfícies e publicação

1. **MCP, GPT Actions, OAuth e Site são superfícies independentes.**
   - **Motivo:** código semelhante não implica manifesto, schema, transporte, autenticação ou ciclo de publicação iguais.
   - **Conseqüência:** testar uma Action não prova que a ferramenta MCP está publicada; testar OAuth não prova que o manifesto MCP mudou.

2. **O mesmo Site pode hospedar OAuth, páginas e MCP, mas as rotas são contratos separados.**
   - **Motivo:** o Site é um empacotamento/deployment comum, enquanto consumidores acessam caminhos diferentes.
   - **Conseqüência:** validar raiz, configuração/OAuth e `/mcp/` separadamente; nunca usar uma página `Not Found` da raiz como diagnóstico do endpoint MCP.

3. **O endpoint publicado do MCP é `/mcp/`; a rota aceita também `/mcp`.**
   - **Motivo:** `/mcp/` é a forma canônica recomendada, e o Worker normaliza barras finais antes de tratar a requisição.
   - **Conseqüência:** não trocar por `/`, `/api` ou pelo domínio OAuth ao atualizar README, Site ou instruções; não afirmar que a barra final é obrigatória.

4. **OAuth usa PKCE e não deve ser alterado por uma correção de ferramenta.**
   - **Motivo:** autorização e lógica de consulta têm riscos, credenciais e ciclos de vida diferentes.
   - **Conseqüência:** mudanças funcionais não podem alterar audiência, scopes, callbacks, domínio ou bindings sem pedido específico e teste próprio.

5. **Manifesto publicado é a prova de exposição de uma ferramenta.**
   - **Motivo:** existir uma função no repositório não garante que ela foi registrada, empacotada ou reconectada pelo cliente.
   - **Conseqüência:** para declarar uma nova ferramenta disponível, verificar o manifesto/conexão real, o schema de entrada e uma chamada de smoke test.

6. **Commit, push, PR, merge, release e deploy são estados distintos.**
   - **Motivo:** cada etapa pode falhar ou apontar para um SHA diferente.
   - **Conseqüência:** o relatório deve declarar cada estado separadamente; “publicado” só pode ser usado com evidência do deployment e da versão.

7. **Releases são pontos de rollback, não prova automática de correção.**
   - **Motivo:** uma versão recuperável ajuda a reduzir risco, mas não substitui testes nem validação do endpoint.
   - **Conseqüência:** registrar tag/versão, SHA e caminho de restauração quando houver publicação.

### Governança de código e fases

8. **Branch, worktree e PR seguem a diretriz transversal atual.**
   - **Motivo:** cada conversa precisa manter mudanças isoladas e rastreáveis.
   - **Conseqüência:** use worktree/branch exclusiva e ciclo de PR do AGENT raiz; nunca faça commit direto em `main`.

9. **Preservar histórico e distinguir estados remotos.**
   - **Motivo:** commit, push, PR, merge e deploy são etapas distintas.
   - **Conseqüência:** nunca reescrever histórico nem contornar proteções; siga os gatilhos e verificações do AGENT raiz.

10. **“Não alterar o que funciona” é uma restrição técnica, não apenas uma preferência.**
    - **Motivo:** o projeto foi validado incrementalmente por ferramentas e tickets reais; mudanças amplas reabrem defeitos já encerrados.
    - **Conseqüência:** limitar arquivos, funções e contratos; registrar explicitamente o que ficou intocado.

11. **Correções devem ser acompanhadas de testes de regressão públicos.**
    - **Motivo:** testes internos que não passam pelo mesmo contrato do consumidor podem esconder erro de schema ou publicação.
    - **Conseqüência:** testar entradas reais, envelopes, campos, paginação e falhas, não só funções auxiliares.

12. **Documentação e histórico não são runtime.**
    - **Motivo:** `AGENTS.md` orienta o futuro, enquanto `DOSSIER.md` explica o passado; nenhum dos dois deve virar banco de dados de tickets ou secrets.
    - **Conseqüência:** regras permanentes entram aqui; fatos, commits, PRs, versões e lacunas entram no dossiê.

### Catálogo semântico

13. **O YAML é a fonte legível/política; o JSON é snapshot de runtime.**
    - **Motivo:** separar autoria humana, validação e consumo determinístico evita duplicidade semântica escondida.
    - **Conseqüência:** editar a política no YAML, regenerar/validar o JSON conforme o pipeline e não manter listas paralelas no código.

14. **Aliases, sinais, stopwords, boilerplate, classificação de conteúdo e validação estrutural são grupos diferentes.**
    - **Motivo:** um alias ajuda a reconhecer termos; um sinal explica similaridade; validação estrutural decide se uma resposta é válida. Misturá-los causa falsos positivos e contratos frágeis.
    - **Conseqüência:** cada ferramenta deve consumir somente os grupos compatíveis com sua finalidade.

15. **Fallback semântico deve ser padrão, pequeno e controlado.**
    - **Motivo:** fallback amplo despeja sujeira no código e faz qualquer texto administrativo parecer evidência.
    - **Conseqüência:** manter no catálogo um fallback equivalente a 10% do conjunto fornecido, documentar o critério de seleção e preservar a cobertura essencial.

16. **Nenhuma informação semântica pode ser descartada silenciosamente durante a consolidação.**
    - **Motivo:** a redução do fallback não autoriza perder aliases, sinais ou regras que pertencem a grupos ativos.
    - **Conseqüência:** validar contagens, grupos, referências e diferenças entre YAML/JSON; registrar itens removidos apenas quando forem fallback deliberadamente reduzido.

### Timeline, conteúdo e análise de tickets

17. **`type=1` representa nota/ação interna e nunca é resposta pública da equipe.**
    - **Motivo:** uma nota interna pode ser posterior à resposta pública, mas não foi enviada ao cliente.
    - **Conseqüência:** mantê-la na timeline, porém excluí-la de `lastTeamResponse`; usar tipo, origem, perfil e autor em conjunto.

18. **`firstClientManifestation` e `lastTeamResponse` são atribuições semânticas.**
    - **Motivo:** `origin` isolado e posição na lista não distinguem cliente, equipe, nota interna e automação.
    - **Conseqüência:** ordenar por `createdDate`, preservar `sourceIndex` e cruzar metadados antes de escolher a primeira/última manifestação.

19. **Autor deve ser extraído de `createdBy` como identificador textual estável.**
    - **Motivo:** converter objeto diretamente produz `[object Object]` e destrói a rastreabilidade.
    - **Conseqüência:** preferir e-mail/identificador/nome textual explícito e nunca serializar objeto bruto em campos de saída.

20. **Busca de conteúdo pesquisa assunto, descrição inicial e ações/interações.**
    - **Motivo:** ocorrências reais frequentemente aparecem depois da abertura do ticket.
    - **Conseqüência:** `matchedIn` precisa apontar para a origem verdadeira; conteúdo de ações não pode ser rotulado como `initialDescription`.

21. **`$select` da busca de conteúdo é detalhe interno por padrão.**
    - **Motivo:** o backend/OData exige campos selecionados, mas o modelo não deve conhecer uma exigência técnica escondida no schema.
    - **Conseqüência:** definir seleção mínima no backend e expor `select` apenas se houver necessidade comprovada e contrato documentado.

22. **Resumo, evidência, hipótese e classificação não podem ser confundidos.**
    - **Motivo:** fato extraído do ticket tem grau de certeza diferente de inferência analítica.
    - **Conseqüência:** não transformar uma hipótese em evidência; manter `historyIncomplete`, confiança e a categoria oficial quando aplicável.

23. **Confiança alta exige evidências independentes e de qualidade.**
    - **Motivo:** contar palavras, metadados ou boilerplate pode elevar confiança sem aumentar a certeza factual.
    - **Conseqüência:** status, ano, ID, atendente, equipe, assinatura e disclaimer não sustentam sozinhos `high`.

### Similaridade e recorrência

24. **Busca por `ticket_id` usa o conteúdo carregado do ticket, não o protocolo em query textual.**
    - **Motivo:** colocar descrição/interações na URL causou HTTP 414; usar o protocolo como texto produziu zero similares.
    - **Conseqüência:** resolver o ID, extrair assunto/descrição com segurança, excluir o ticket de origem e processar o texto internamente.

25. **Similaridade prioriza o problema e explica seus sinais.**
    - **Motivo:** termos institucionais e textos padrão geram falsos positivos e scores inflados.
    - **Conseqüência:** filtrar `[object Object]`, `object`, IDs, anos, nomes, contatos, assinaturas, disclaimers e boilerplate; priorizar assunto/descrição e retornar `signalDetails` quando disponível.

26. **Ações são classificadas antes de receber peso.**
    - **Motivo:** toda interação não é técnica; saudações, acompanhamento, assinatura e disclaimer não comprovam o mesmo incidente.
    - **Conseqüência:** separar `actions.technical`, `actions.operational` e `actions.noise`; peso alto somente para conteúdo técnico real.

27. **Falhas transitórias do upstream não devem ser confundidas com defeito determinístico.**
    - **Motivo:** 502/timeout podem desaparecer em repetição, enquanto 414, schema inválido e 404 têm diagnósticos diferentes.
    - **Conseqüência:** preservar retry quando existente, retornar erro estruturado e registrar tentativa, resposta e classificação da falha.

28. **Recorrência limita candidatos e declara amostragem.**
    - **Motivo:** enriquecer centenas de tickets sequencialmente causa timeout e não permite afirmar cobertura total.
    - **Conseqüência:** manter `candidateCount`, `enrichedCount`, `enrichmentFailures`, `maxCandidates` e `truncated`; `truncated=true` significa análise parcial.

29. **Falha parcial de enriquecimento não inventa recorrência.**
    - **Motivo:** agrupar um ticket sem assunto/categoria confiável fabrica evidência.
    - **Conseqüência:** contar a falha, retornar grupos válidos dos enriquecidos e não incluir o candidato incompleto.

30. **`min_occurrences` é aplicado antes de `top`/`skip`.**
    - **Motivo:** paginação deve operar sobre grupos que realmente satisfazem o critério, não sobre candidatos brutos.
    - **Conseqüência:** preservar `total`, `returned`, `top`, `skip` e documentar se `total` representa a página ou o universo.

31. **Tendência é derivada diretamente de `deltaPercentage`.**
    - **Motivo:** rótulo contraditório destrói confiança na análise temporal.
    - **Conseqüência:** positivo = `rising`, negativo = `falling`, zero = `stable`; `insufficient_data` somente sem dados suficientes para comparar meses.

### Segurança, dados e rastreabilidade

32. **Nenhum segredo, PII ou URL assinada vai para código, logs, fixtures ou documentação.**
    - **Motivo:** histórico de tickets e tokens são dados operacionais sensíveis e podem permanecer em Git/artefatos.
    - **Conseqüência:** sanitizar transcripts e logs, usar identificadores mínimos e preferir comprimentos/contagens a conteúdo bruto.

33. **Toda afirmação de estado publicado precisa de evidência direta.**
    - **Motivo:** confundir commit local, origin/main, Site e conexão reconectada foi uma fonte recorrente de diagnósticos incorretos.
    - **Conseqüência:** informar SHA, PR, versão, URL, manifesto e smoke test; na ausência de qualquer item, dizer `não verificado`.

34. **Horários não disponíveis não devem ser inventados.**
    - **Motivo:** prompts e testes nem sempre carregam timestamp auditável.
    - **Conseqüência:** usar ordem conversacional e marcar a hora como indisponível; só registrar data/hora quando fornecida por Git, PR, Site ou log.

35. **O dossiê é retroativo, mas não deve criar causalidade artificial.**
    - **Motivo:** proximidade temporal entre prompt e commit não prova que um causou o outro.
    - **Conseqüência:** classificar relações como direta, contextual ou sem evidência explícita e manter lacunas visíveis.

## Linha do tempo canônica resumida

Esta é a linha do tempo que uma LLM deve usar primeiro; o histórico retroativo e o ledger de commits fornecem os detalhes.

| Ordem | Marco | Decisão/resultado | Evidência |
|---:|---|---|---|
| 1 | Fundação | OAuth PKCE e proxy somente leitura | commits iniciais de 2026-08-13/14 |
| 2 | Separação de clientes | GPT Action e MCP possuem OAuth/clientes distintos | `f011d62` |
| 3 | Contrato de consulta | datas UTC, IDs diretos, filtros e barra `/mcp/` | commits de 2026-08-15/16 |
| 4 | Phase 0 | caracterizar ferramentas estáveis antes de inovar | `41e1505`, PR #1 |
| 5 | Phase 1 | camada de análise limitada/determinística | `1523811`, PR #2 |
| 6 | Phase 2 | timeline cronológica factual | `3003855`, PR #3 |
| 7 | Timeline hotfix | autores, atores, notas internas e resposta pública | `b040ef4`, `b788876`, `9a02c29`, PRs #4–#6 |
| 8 | Phase 3 | resumo e classificação aditivos | `341bd42`, PR #7 |
| 9 | Schemas analíticos | `ticket_id`/`protocol` expostos, XOR em runtime | `6fa6de8`, PR #8 |
| 10 | Phase 3A | análise factual e confiança conservadora | `bb596bb`, PR #10 |
| 11 | Content search | busca em assunto, descrição e ações; `matchedIn` | `da9943a`, `38b47db`, `87f573e`, PRs #11–#12 |
| 12 | Catálogo semântico | YAML fonte, JSON snapshot, política separada | `a6ee84b`, PR #13 |
| 13 | OAuth compatível | callbacks, validade e conteúdo de token | commits de 2026-09-14/15, PR #15 |
| 14 | Limpeza | plugin obsoleto e artefatos gerados tratados separadamente | `dae3d5f`, `9f5d045`, `51c0c7f` |
| 15 | Phase 3B | similaridade por ID e keyword | `f7dd748`, PR #18 |
| 16 | Similaridade por ID | resolver referência sem query longa/transcript | `cc890a4`, `a9f0119`, PRs #19–#20 |
| 17 | Ranking | remover ruído e priorizar problema real | `ab32639`, `776d7fa`, `eac2816`, PRs #21–#23 |
| 18 | Proveniência | `signalDetails` com campo e peso | `0d93577`, PR #24 |
| 19 | Actions sem ruído | separar técnico, operacional e administrativo | `086f4f5`, `84cb711`, `b58ce65`, PRs #25–#27 |
| 20 | Recorrências | nova ferramenta agrupadora | `5008da6`, PR #29 |
| 21 | Política semântica | centralização e fallback controlado | `c43fd95`, PR #30 |
| 22 | Timeout | limite de candidatos e concorrência | `5385d39`, PR #32 |
| 23 | Explicabilidade | tendência, distribuição, dimensões e amostra | `0b1c205`, PR #33 |
| 24 | Documentação | README e instruções MCP atualizados | `806c6cd`, PR #34, Sites v65 |
| 25 | Tendência | direção derivada de `deltaPercentage`; falhas não geram grupos | `5748c2f`, PR #35 pendente |

## Fluxo operacional

1. Ler `AGENTS.md` e este dossiê.
2. Criar/usar branch `codex/...` por fase ou hotfix.
3. Fazer implementação isolada e testes de regressão.
4. Revisar diff e rodar suíte relevante/build/validações.
5. Abrir PR e só mesclar quando explicitamente solicitado.
6. Publicar o `main` mesclado no Sites quando explicitamente solicitado.
7. Confirmar versão/deployment e atualizar este dossiê.

## Estado verificável registrado

- Último commit funcional registrado no histórico desta conversa: `5748c2f` — correção da consistência de tendência e testes da ferramenta de recorrências.
- PR associada registrada: `#35`, criada para esse ajuste. O merge/deploy só deve ser marcado como concluído após confirmação direta.
- O projeto Sites possui publicação anterior confirmada na versão 65, baseada em `31adf33`; essa versão precede o commit `5748c2f`.
- O working tree pode conter alterações de UI/branding e `source-bundle` pertencentes a outros trabalhos. Não incluí-las automaticamente no escopo funcional.

## Pendências e riscos

- Confirmar no conector MCP real que o manifesto expõe todas as ferramentas após cada deploy; conexão antiga ou URL raiz pode mostrar um conjunto diferente.
- Manter testes de regressão para tendências, enriquecimento parcial, truncamento, paginação e zero resultados.
- Revisar o catálogo semântico quando novas classes de ruído, aliases ou campos forem introduzidos.
- Não declarar uma versão como publicada sem URL/estado de deployment confirmado pelo Sites.

## Histórico retroativo desta conversa

Registro cronológico reconstruído a partir dos prompts e avaliações fornecidos nesta conversa; cada entrada representa uma solicitação ou decisão do usuário e seu efeito no projeto.

**Como interpretar:** esta lista é história conversacional, não uma lista de commits. Uma entrada pode ter gerado vários commits, nenhum commit ou apenas uma regra. A associação técnica só é considerada direta quando o ledger de commits, diff ou PR fornece evidência; caso contrário, ela permanece contextual ou não verificada.

1. **Documento inicial de análise:** foi apresentado `analise_movidesk_validacoes_correcoes.md`; as instruções do arquivo deveriam ser distinguidas da solicitação do usuário antes de qualquer ação.
2. **Implementar depois de validar impactos:** ficou estabelecido que mudanças só deveriam ser implementadas após análise de impacto.
3. **Uso de Luna médio:** foi solicitado o uso de raciocínio/modelo Luna em esforço médio quando aplicável.
4. **Erro de push upstream:** foi relatado o erro de branch upstream divergente; a solução conceitual registrada foi escolher explicitamente `HEAD:main` ou `HEAD`, em vez de presumir o destino.
5. **Teste direto no MCP/plugin:** foi perguntado se alterações anteriores já poderiam ser testadas; a resposta operacional passou a exigir confirmação de deploy e reconexão do plugin.
6. **Manifesto antigo com cinco ferramentas:** foi reportado que `movidesk_search_ticket_content` não aparecia e que `list_open_tickets` ainda retornava `expected: record`; isso isolou o problema como publicação/conexão antiga, não como indisponibilidade geral.
7. **Publicação sincronizada no GitHub e Sites:** foi solicitada publicação sincronizada; passou a ser necessário separar commit, merge e deploy como etapas verificáveis.
8. **Dúvida sobre OAuth:** foi perguntado se somente OAuth precisava de commit e publish; ficou decidido que componentes compartilhados devem ser publicados conforme o artefato alterado.
9. **Correção parcial confirmada:** `list_open_tickets` passou a funcionar, enquanto a sexta ferramenta ainda não aparecia; a ausência do manifesto foi tratada como problema de exposição/deploy.
10. **GPT Actions versus MCP:** foi perguntado se Actions precisavam ter a mesma capacidade do MCP; a decisão foi evoluir os dois contratos sem misturar implementações.
11. **Novas pesquisas em GPT Actions:** foi solicitado que Actions ganhassem capacidades equivalentes de pesquisa; isso motivou o conteúdo de ticket e os ajustes de schema.
12. **Nova branch no GitHub:** foi solicitado salvar alterações em branch; o fluxo por branches `codex/...` tornou-se padrão.
13. **Verificação do Sites:** foi perguntado se o Sites estava atualizado; o dossiê passou a exigir confirmação direta da versão publicada.
14. **Publicação anterior do OAuth:** foi questionado se apenas OAuth precisava de commit/publish; a resposta consolidou a necessidade de mapear o componente efetivamente alterado.
15. **Problema `$select` em `searchTicketContent`:** foi fornecido diagnóstico detalhado de que o backend exigia `$select` ausente no schema.
16. **Preferência por `$select` interno:** foi definida a decisão de encapsular seleção OData internamente, sem impor detalhe técnico ao chamador.
17. **Critérios de aceite de conteúdo:** foram definidos busca em assunto, descrição e interações, paginação, acentos, ausência de resultados sem erro e distinção de erro técnico.
18. **Correção de `description` em actions:** foi fornecida orientação para não ler `description` do nível errado; o texto pertence às ações/interações conforme o payload real.
19. **Ajuste adicional do endpoint:** foi solicitado corrigir novamente `/api/ticket-content` sem tocar no restante.
20. **Não alterar funcionamento validado:** foi explicitada a regra de preservar integralmente o que já funcionava durante o hotfix.
21. **Paridade MCP/Actions:** foi perguntado se a nova ferramenta Actions já existia no MCP; o registro passou a tratar MCP e Actions como contratos relacionados, mas independentes.
22. **Comparação de poder:** foi perguntado se ambas eram igualmente poderosas; a conclusão foi que tinham capacidades próximas, com diferenças de transporte/schema.
23. **Leitura de projeto em Markdown:** foi apresentado `projeto_mcp_movidesk_avancado_atualizado.md` para avaliação sem alteração imediata.
24. **Divisão em fases:** foi solicitado separar o projeto em fases para execução incremental.
25. **Uma branch por fase:** foi adotado o modelo de branch dedicada por fase.
26. **Atualização da master e Phase 0:** foi solicitado pull/commit/push do necessário e criação da branch da Phase 0.
27. **Execução da Phase 0:** foi autorizada a implementação da Phase 0 com pedido para solicitar ajuda se necessário.
28. **Avanço para Phase 1:** foi solicitado iniciar a Phase 1 após a conclusão anterior.
29. **Avanço para a próxima fase:** foi solicitado continuar o fluxo para a fase seguinte.
30. **Testabilidade das fases:** foi perguntado como testar as fases; passou a ser exigida evidência por testes automatizados e smoke tests MCP.
31. **PRs das três fases:** foi solicitada recomendação sobre abrir/mesclar PRs das fases 0, 1 e 2 antes da publicação.
32. **Release como rollback:** foi confirmado que releases do GitHub poderiam servir como ponto de rollback.
33. **Fluxo de merge sequencial:** foi definido revisar e mesclar Phase 0, depois Phase 1, Phase 2, testar em `main` e publicar no Sites.
34. **Resync de branch Actions:** foi questionado se `codex/gpt-action-content-search` deveria ser mesclada após resync com `main`; a regra passou a exigir rebase/resync antes de merge quando houver divergência.
35. **Arquivamento:** foi solicitado arquivar o trabalho/branch quando não fosse mais necessário.
36. **Timeline — author:** foi solicitado corrigir `action.createdBy` para não retornar `[object Object]`.
37. **Timeline — primeira manifestação:** foi solicitado corrigir `firstClientManifestation` para reconhecer corretamente o cliente.
38. **Timeline — última resposta:** foi solicitado corrigir `lastTeamResponse` para reconhecer corretamente a equipe.
39. **Preservação da timeline:** foram explicitamente protegidos ordenação, `sourceIndex`, status, justification, type, origin, anexos, terminal status e ID/protocolo.
40. **Testes de timeline:** foram exigidos testes para sequência cliente/equipe, nota interna, origins, resolvido, fechado, ordem original, ID, protocolo longo e inexistente.
41. **Nome de summary:** foi sugerido renomear para `description` ou documentar que o texto integral permanece em `summary`.
42. **Sanitização S3:** foi apontada como melhoria opcional a remoção/sanitização de URLs S3 assinadas em transcripts.
43. **Publicação da correção de timeline:** foi solicitado publicar para permitir testes reais.
44. **Regressão residual de `lastTeamResponse`:** foi demonstrado que notas internas `type=1` ainda eram escolhidas indevidamente.
45. **Regressões reais 6273/6280/5836:** foram fornecidos tickets concretos para validar respostas públicas posteriores e ausência de falso `null`.
46. **Regra de resposta pública:** ficou estabelecido que `type=1` é nota interna e não pode representar `lastTeamResponse`; respostas públicas eram principalmente `type=2`.
47. **Testes obrigatórios de resposta:** foram definidos cinco cenários de regressão, incluindo somente notas internas após resposta pública e ausência completa de resposta pública.
48. **Merge e deploy da timeline:** foi solicitado integrar na `main` e publicar.
49. **Reteste parcial:** foi reportado que author, primeira manifestação, ordenação, sourceIndex, anexos, terminal status, identificadores e 404 estavam corrigidos, restando `lastTeamResponse`.
50. **Novo merge/deploy para testes:** foi solicitado repetir o fluxo após a correção residual.
51. **Conclusão da Phase 3:** foi declarado que a correção estava perfeita e autorizado iniciar a próxima fase.
52. **Merge/deploy com backup:** foi solicitado merge/deploy após criação de release de backup das fases 0, 1 e 2.
53. **Pergunta sobre implantação da timeline:** foi perguntado quando `movidesk_get_ticket_timeline` havia sido implantada; o histórico passou a registrar fases e commits, não apenas estado atual.
54. **Validação entre fases 35 e 36:** foi solicitada comparação das alterações da ferramenta timeline entre versões/fases.
55. **Lista de ferramentas novas:** foi solicitada listagem de ferramentas introduzidas desde a Phase 0.
56. **Schemas vazios nas três análises:** foi reportado que timeline, summarize e classify apareciam como `{}` apesar do runtime exigir `ticket_id` ou `protocol`.
57. **Correção somente do schema MCP:** foi solicitado expor os dois campos e manter XOR no runtime, sem alterar a lógica interna.
58. **Merge/deploy dos schemas:** foi solicitado publicar essa correção para teste.
59. **Refinamento semântico:** foi apresentado objetivo de refinar exclusivamente a semântica de timeline, resumo e classificação.
60. **Commit, merge e publicação semântica:** foi solicitado concluir e publicar a rodada sem expandir o escopo.
61. **Objetivo da Phase 3A:** foi apresentado documento para transformar a implementação em análise factual determinística.
62. **Implementação Phase 3A:** foi solicitado implementar, commitar e publicar.
63. **Reapresentação das fases:** foi solicitado listar novamente as fases do projeto.
64. **Confirmação de não regressão em content search:** foi solicitado validar especificamente `movidesk_search_ticket_content`.
65. **Teste por ticket 6246:** foi reportado que buscas individuais por `senha` retornavam zero apesar de ocorrências na timeline.
66. **Teste por ticket 6264:** foi reportado o mesmo defeito com `biometria` presente em múltiplas ações.
67. **Teste por ticket 6277:** foi reportado que `Apollus` também não era encontrado apesar de ocorrências repetidas.
68. **Correção da busca de conteúdo:** foi solicitado eliminar a regressão sem alterar outras ferramentas.
69. **Publicação da correção de conteúdo:** foi solicitado commit e publicação imediata para eliminar a regressão.
70. **Correção apenas de `matchedIn`:** foi solicitado preservar a lógica de busca e corrigir somente a origem real dos matches entre assunto, descrição e interações.
71. **Publicação de `matchedIn`:** foi solicitado commit e publicação da correção isolada.
72. **Resumo da Phase 3A:** foi solicitado um resumo do que havia sido implantado na fase.
73. **Catálogo semântico YAML 1.1:** foi fornecido novo arquivo YAML e contexto de evolução do catálogo.
74. **Prosseguimento do catálogo:** foi autorizado continuar a evolução da Phase 3A.
75. **PR, merge e deploy do catálogo:** foi solicitado abrir PR, mesclar e publicar para teste.
76. **Duas avaliações de hotfix 3A:** foi solicitado considerar avaliações independentes em um próximo hotfix.
77. **Correções do hotfix 3A:** foi autorizado prosseguir com PR, commit e publicação após incorporar as avaliações.
78. **Pergunta sobre versão do MCP:** foi solicitada a versão do MCP; a resposta diferenciou versão do servidor, versão do Site e versão do OAuth.
79. **Identificação do link OAuth:** foi observado que o link aberto era do OAuth, não necessariamente o endpoint de ferramentas.
80. **Revisão do diagnóstico:** foi solicitada nova validação do link e da arquitetura.
81. **Not Found na página:** foi reportado que a página raiz retornava `Not Found`; isso levou à documentação de que a raiz não é o endpoint MCP.
82. **Admissão sobre mesmo Sites:** foi solicitado reconhecer que MCP e OAuth foram publicados no mesmo Site; o dossiê registra essa arquitetura, distinguindo rotas.
83. **Questionamento sobre arquitetura original:** foi perguntado se o projeto originalmente era diferente; a resposta passou a separar histórico de intenção atual.
84. **Por que mesmo Site:** foi questionada a decisão de hospedar OAuth e MCP juntos; a decisão foi documentar o compartilhamento sem confundir endpoints.
85. **Próxima fase:** foi perguntado qual seria a próxima fase após o fechamento da 3A.
86. **Fechamento da Phase 3A:** foi perguntado como a fase havia sido encerrada; o dossiê passou a exigir critérios e estado verificável.
87. **Pendência deliberadamente mantida:** foi decidido não alterar um ponto pendente da 3A.
88. **Início da Phase 3B:** foi autorizado iniciar a fase de similaridade.
89. **Revisão do repositório antes da 3B:** foi solicitada visualização das alterações existentes antes de continuar.
90. **Merge de timeout de login:** foi perguntado se havia apenas esse merge ou outros impactos; a revisão passou a separar alterações de OAuth de alterações funcionais do MCP.
91. **Imagem de estado do Git:** foi fornecido screenshot com `-265` alterações na limpeza do plugin.
92. **Interpretação das exclusões:** foi perguntado a que se referiam os `-265`; a regra passou a exigir inspeção de diff antes de apagar arquivos.
93. **Exclusão de plugin:** foi perguntado se havia solicitação de exclusão; foi confirmado que a intenção era remover o plugin obsoleto.
94. **Commit da limpeza:** foi autorizado commitar as exclusões do plugin obsoleto.
95. **Verificação de pendências de commit:** foi perguntado se ainda havia algo a commitar; o estado do Git passou a ser parte obrigatória da entrega.
96. **Limpeza dos arquivos do GitHub:** foi levantada a necessidade de retirar sujeira e artefatos gerados; o dossiê registra preservar mudanças do usuário e não limpar destrutivamente.
97. **PR, merge, commit na main e Sites:** foi solicitado concluir o fluxo completo de limpeza/publicação.
98. **Nova beta:** foi perguntado se era possível iniciar a próxima fase beta.
99. **Estratégia da fase:** foi solicitado explicar como a fase seria atacada, incluindo divisão de trabalho e critérios.
100. **Execução do fluxo:** foi autorizado iniciar o fluxo de implementação, testes, PR e publicação.
101. **Primeiro teste de `find_similar_tickets`:** foi reportado HTTP 414 no modo `ticket_id`; o diagnóstico apontou query string longa e necessidade de referência textual interna.
102. **Busca por keyword funcionando:** foi confirmado que `senha`, frases normalizadas, inexistência, filtros e paginação funcionavam, com ambiguidade no campo `total`.
103. **Correção do caminho por ID:** foi solicitado corrigir somente `find_similar_tickets`, sem tocar no restante.
104. **Reteste com zero similares:** foi reportado que o ID era resolvido, mas o conteúdo de referência ainda não alimentava a similaridade.
105. **Extração da referência:** foram solicitadas verificações de assunto, descrição, texto vazio, protocolo versus conteúdo e exclusão do ticket de origem.
106. **Correção do cálculo por ID:** foi solicitado implementar e publicar a correção da referência textual.
107. **Busca por ID operacional:** foi confirmado que 5871 e 6069 passaram a retornar similares e que 414/404 estavam resolvidos.
108. **Qualidade do ranking:** foram apontados sinais fracos como `fechado`, anos, IDs, atendentes e dados institucionais.
109. **Calibração de ranking:** foi solicitado remover ruído, aumentar peso de assunto/descrição e reduzir peso de metadados.
110. **Teste ampliado por domínios:** foram validados `acesso`, `entrega`, `usuário`, `duplicada`, IDs diversos, filtros e paginação; `máquina` e `erro` revelaram inconsistências de tokenização.
111. **Token `object`:** foi identificado vazamento de `[object Object]`/`object` na tokenização de campos estruturados.
112. **Correção de normalização e ponderação:** foi solicitado remover `object`, revisar stopwords e moderar confiança.
113. **Direcionamento em arquivo externo:** foi solicitado implementar as orientações de `direcionamento-ajustes-tickets-similares.md` e publicar.
114. **Reteste de `impressora`, `máquina` e `erro`:** foram confirmados transporte e normalização, mas questionada a confiança alta sem evidência de campo.
115. **Explicabilidade de sinais:** foi solicitado incluir origem/campo dos termos e reduzir score fixo e confiança superestimada.
116. **Publicação da rodada:** foi autorizado fazer e publicar os ajustes de ranking.
117. **Actions técnicas contaminadas:** foi reportado que saudações, nomes, contatos e disclaimers ainda recebiam peso `actions.technical` alto.
118. **Classificação por classe:** foi solicitado separar `actions.technical`, `actions.noise` e `actions.operational` antes da ponderação.
119. **Questionamento sobre edição rápida:** foi perguntado se todo o MD e os últimos testes haviam sido cobertos; isso motivou revisão mais completa do escopo.
120. **Implementação mais completa:** foi solicitado aprofundar a limpeza semântica de ações, assinaturas e disclaimers.
121. **Reteste de sensor/reiniciando/Apollus/treinamento:** foi confirmada operação e retry de 502, mas ainda havia palavras genéricas em `actions.technical`.
122. **Correção final de ações genéricas:** foi autorizado fazer e publicar a separação semântica mais rigorosa.
123. **Levantamento dos últimos 100 tickets:** foi solicitado avaliar se a ferramenta precisava de refinamento adicional com amostra recente.
124. **Implementação de `detect_recurrent_issues`:** foi solicitado criar a ferramenta considerando todos os pontos pesquisados.
125. **Refino adicional com 100 tickets:** foi solicitado refinar e publicar após a análise da amostra.
126. **Listagem de fases restantes:** foi solicitada visão de roadmap remanescente.
127. **Centralização de regras de ações:** foi questionado se stopwords e semântica de ações deveriam ficar em arquivo atualizável.
128. **Reconhecimento do catálogo semântico:** foi observado que já existia catálogo YAML para parte dessas regras.
129. **Consolidação no YAML:** foi solicitado centralizar aliases, sinais, validação estrutural e fallback sem perder informação.
130. **Fallback de 10%:** foi definida a redução do fallback para 10% do catálogo, sem sujeira espalhada no código.
131. **Releitura do pedido:** foi solicitado validar se a resposta anterior havia entendido corretamente a consolidação.
132. **Suspeita de não publicação:** foi questionado se algo havia sido publicado; o dossiê passou a exigir distinguir intenção, commit, merge, versão e deploy.
133. **Consolidação reiterada:** foi repetido o pedido de consolidar o catálogo e separar grupos semânticos corretamente.
134. **Publicação com merge de PR:** foi solicitado publicar a consolidação no GitHub e Sites.
135. **Comparação antes/depois do PR 30:** foram relatadas mudanças de score, evidências e confiança em ferramentas analíticas.
136. **Recomendação de hotfix semântico:** foi recomendada reposição de stopwords, boilerplate contextual, separação de assinatura e confiança baseada em evidências independentes.
137. **Pergunta se só semântico bastava:** foi questionado se o ajuste poderia ser apenas no catálogo; a decisão foi avaliar consumidores antes de editar código.
138. **Duplicidade JSON/YAML:** foi perguntado por que existiam os dois formatos; o dossiê registra YAML como fonte e JSON como snapshot runtime.
139. **Retorno à recorrência:** foi solicitado voltar ao desenvolvimento de `movidesk_detect_recurrent_issues`.
140. **Timeout da recorrência:** foi reportado que três chamadas com `top=50` excederam o tempo limite sem JSON ou HTTP observável.
141. **Detalhamento do timeout:** foi solicitado produzir mensagem técnica para a IA que codava a ferramenta, sem mascarar o timeout como resultado vazio.
142. **Correção de timeout:** foi solicitado commitar e publicar a ferramenta após a correção.
143. **Próxima fase após timeout:** foi perguntado se o projeto poderia avançar após a ferramenta operar com limite/concurrency.
144. **Valor da fase:** foi solicitado explicar como recorrências agregariam valor ao MCP e às respostas.
145. **Implementação cuidadosa:** foi autorizado implementar a fase com avaliação completa e aviso ao terminar.
146. **Refinamento contínuo:** foi solicitado continuar refinando a fase considerando as conversas anteriores.
147. **Novo refinamento contínuo:** foi solicitado repetir a rodada de refinamento antes de PR/deploy.
148. **PR, merge e publicação de recorrências:** foi solicitado concluir o fluxo de integração e publicação.
149. **Revisão de documentação:** foi solicitado revisar instruções de uso de cada ferramenta e todo o README antes de republicar.
150. **Identificação da ferramenta 3C:** foi perguntado qual ferramenta correspondia à Phase 3C; foi identificado `movidesk_detect_recurrent_issues`.
151. **Manifesto MCP ausente no Chat:** foi reportado que o ChatGPT não encontrava a ferramenta mesmo após remover e adicionar novamente o MCP.
152. **Diagnóstico de manifesto/deploy:** foi verificado que o código e a versão publicada continham a ferramenta, levando à hipótese de URL raiz, outro plugin ou cache do conector.
153. **Correção de tendência e contrato:** foi solicitado alterar exclusivamente `movidesk_detect_recurrent_issues`, preservando paginação, candidatos, enriquecimento, campos dos grupos e demais ferramentas.
154. **Testes obrigatórios da recorrência:** foram exigidos cenários de tendência crescente, decrescente, estável, insuficiência, deltas, filtros, paginação, truncamento, falha parcial e ausência de grupos.
155. **Implementação da tendência:** a direção passou a ser derivada diretamente de `deltaPercentage`, com `insufficient_data` apenas para menos de dois meses.
156. **Enriquecimento parcial:** candidatos cujo detalhe falha deixaram de ser usados para inventar grupos; falhas passaram a ser contabilizadas.
157. **Truncamento explícito:** `meta` passou a informar que a análise limitada aos 100 candidatos não representa necessariamente todo o período.
158. **Testes finais:** foram adicionados testes de tendência, consistência numérica, paginação, `min_occurrences`, truncamento, falha parcial, zero candidatos e nenhum grupo; a suíte relevante alcançou 62 testes verdes.
159. **Commit e PR da recorrência:** foi solicitado commit, PR e deploy; o commit `5748c2f` foi enviado e a PR `#35` foi aberta.
160. **Falha de autenticação no merge:** o merge automático da PR não foi confirmado porque o CLI GitHub estava sem credencial válida; isso ficou registrado como pendência, sem declarar merge/deploy.
161. **Criação do `AGENTS.md`:** foi solicitado um arquivo obrigatório de instruções operacionais para impedir repetição de ambiguidades de escopo, publicação e validação.
162. **Criação do dossiê:** foi solicitado um segundo Markdown para manter contexto, decisões, fases, contratos, estado de publicação e pendências.
163. **Localização da raiz:** foi confirmada a raiz local `D:\Google Drive\Documents\ChatGPT\MCP Movidesk`.
164. **Pedido anterior de retroatividade:** foi solicitado ampliar extensamente este dossiê, retroativamente, com pelo menos uma linha para cada prompt da conversa; esta seção foi criada para atender essa exigência.
165. **Pedido atual de auditoria temporal:** foi solicitado detalhar dia, hora e commit gerador de cada alteração, além de avaliar novos campos de contexto; isso gerou o ledger Git completo, a auditoria por marco e as regras temporais no `AGENTS.md`.

### Limitação temporal dos prompts

O histórico exportado da conversa preserva a ordem dos prompts, mas não fornece timestamp confiável para cada mensagem individual. Por isso, as entradas 1–165 são cronológicas por ordem conversacional; horas exatas só foram adicionadas quando evidenciadas pelo Git, PR ou Sites. Nenhum horário de prompt foi inventado.

## Linha do tempo consolidada por eras

### Era A — Fundação e contrato de publicação

- O projeto começou como um proxy autorizado para Movidesk, com leitura de tickets e autenticação OAuth/PKCE.
- A primeira preocupação recorrente foi a diferença entre “código alterado”, “branch enviada”, “PR aberta”, “PR mesclada”, “versão salva” e “deploy ativo”.
- O histórico mostrou repetidamente que a conexão do ChatGPT pode conservar manifesto antigo; por isso o dossiê passou a exigir validação do manifesto e reconexão após deploy.
- A arquitetura final deliberada mantém OAuth e MCP no mesmo Site, mas com rotas distintas e contratos distintos.
- A raiz do domínio é uma página protegida/configuração; o endpoint de ferramentas é `/mcp/` com barra final.

### Era B — Caracterização e fases 0–2

- Phase 0 estabilizou o comportamento das ferramentas antigas antes de introduzir análises.
- Phase 1 criou uma camada de consulta limitada para evitar chamadas ilimitadas e tornar os resultados determinísticos.
- Phase 2 introduziu a timeline como uma transformação factual, sem substituir o ticket original.
- O fluxo de fases adotado foi branch por fase, PR por fase, merge controlado, teste em `main` e publicação posterior.
- Releases do GitHub foram tratados como pontos de rollback; nenhum release foi considerado prova de deploy do Site.

### Era C — Timeline, resumo e classificação

- A timeline foi corrigida iterativamente para autores aninhados, sequência de cliente/equipe, notas internas, respostas públicas, terminal status, anexos, ID interno e protocolo longo.
- Os tickets reais 6273, 6280 e 5836 foram usados como regressões para `lastTeamResponse`.
- O erro mais importante foi confundir `type=1` (nota interna) com resposta pública; a regra foi explicitamente fixada no código e nos testes.
- Schemas vazios `{}` para timeline, resumo e classificação foram tratados como defeito de publicação de contrato, não como defeito da lógica interna.
- O schema foi exposto com `ticket_id` e `protocol` opcionais, mantendo XOR no runtime.
- O resumo e a classificação foram mantidos factuais e conservadores, sem inferência de causa raiz ou substituição da categoria oficial.

### Era D — Conteúdo e GPT Actions

- `searchTicketContent` nasceu para localizar termos em assunto, descrição inicial e interações.
- O backend Movidesk exigia `$select`, mas o caller não deveria conhecer esse detalhe; a seleção passou a ser responsabilidade interna.
- O campo `description` foi corretamente associado ao objeto de ação/interação quando o payload real assim exigia.
- Os tickets 6246, 6264 e 6277 provaram que uma busca por conteúdo não podia considerar apenas o assunto.
- `matchedIn` foi separado em `subject`, `initialDescription` e `interactions`, preservando a lógica de busca já validada.
- MCP e GPT Actions foram tratados como superfícies complementares: capacidades semelhantes, schemas e publicação separados.

### Era E — Phase 3A e catálogo semântico

- A Phase 3A transformou análises livres em extrações determinísticas de fatos, ações, evidências, hipóteses e confiança.
- O catálogo YAML passou a ser fonte semântica editável; o JSON tornou-se snapshot runtime validado.
- Política de stopwords, padrões de ruído, classes de ação, pesos e padrões numéricos protegidos foi externalizada.
- O fallback foi reduzido para evitar listas duplicadas e sujeira semântica no código.
- A consolidação separou aliases/sinais, política semântica e validação estrutural para que uma ferramenta não usasse o grupo errado.
- Comparações antes/depois do PR 30 revelaram perda de evidência no resumo e aumento de confiança na classificação; isso gerou hotfix contextual, não uma reescrita ampla.
- Foi adotado o princípio de confiança alta exigir evidências fortes e independentes, não somente quantidade de tokens.

### Era F — Phase 3B e similaridade

- O modo `ticket_id` de `find_similar_tickets` primeiro falhou com HTTP 414 por enviar conteúdo extenso na query string.
- A correção passou a buscar o ticket por ID, extrair assunto/descrição/interações internamente e consultar candidatos sem transportar transcript integral.
- O fluxo validou 404 para ticket inexistente, exclusão do ticket de origem, filtros, paginação e normalização de acentos.
- Em seguida, o ranking foi refinado para reduzir termos institucionais, anos, IDs, nomes, assinaturas, disclaimers e metadados fracos.
- O token `object` revelou conversão indevida de objetos estruturados para string e passou a ser proibido por teste.
- `signalDetails` foi introduzido para mostrar termo, campo de origem e peso, evitando score sem evidência explicável.
- Ações foram classificadas antes da ponderação: técnicas podem pesar alto; operacionais e ruído devem pesar zero ou quase zero.
- Retry de 502 foi observado como recuperação transitória, sem ser confundido com defeito determinístico.

### Era G — Phase 3C e recorrências

- O objetivo foi identificar grupos recorrentes em uma janela temporal, não apenas retornar tickets parecidos.
- A primeira versão excedia o timeout com `top=50`; a solução combinou limite de candidatos e enriquecimento concorrente controlado.
- O limite de 100 candidatos tornou-se observável por `candidateCount`, `maxCandidates` e `truncated`.
- O enriquecimento passou a contar falhas e continuar com os tickets válidos.
- Grupos receberam tendência mensal, direção, confiança, evidências por campo, dimensões administrativas e exemplos.
- O defeito final identificado foi a direção ser calculada comparando metades do período, enquanto o delta usava primeiro e último mês; a direção agora deriva diretamente do delta publicado.
- Foram adicionados testes para `rising`, `falling`, `stable`, `insufficient_data`, deltas positivo/negativo/zero, paginação, `min_occurrences`, truncamento, falha parcial, zero candidatos e nenhum grupo.

## Matriz de ferramentas e invariantes

| Ferramenta | Papel | Invariantes principais | Risco de regressão |
|---|---|---|---|
| `get_ticket` | Consulta direta | ID, protocolo, envelope do ticket, leitura somente | Alto: é base de todas as análises |
| `search_tickets` | Busca filtrada | filtros, datas, paginação e envelope | Alto: consumidor compartilhado |
| `list_open_tickets` | Tickets abertos | resultado estruturado sem erro `record` | Alto: contrato MCP já teve regressão |
| `search_ticket_content` | Conteúdo textual | assunto/descrição/interações, `matchedIn`, `$select` interno | Alto: Actions e MCP dependem dela |
| `search_people` | Pessoas | filtros autorizados e envelope | Médio |
| `list_services` | Serviços | filtros, página e envelope | Médio |
| `get_ticket_timeline` | Histórico | ordenação, atribuição, notas internas, terminal status | Muito alto: usado por resumo e classificação |
| `summarize_ticket` | Síntese factual | evidências separadas de hipóteses e pendências | Alto: risco de inferência |
| `classify_ticket_issue` | Classificação | categoria oficial preservada e confiança conservadora | Alto: risco de falsa causalidade |
| `find_similar_tickets` | Similaridade | referência por ID/keyword, ranking explicável, ruído filtrado | Alto: ranking pode induzir resposta errada |
| `detect_recurrent_issues` | Recorrência | grupos, tendência coerente, amostra e falhas visíveis | Alto: risco de falsa tendência |

## Contratos de resposta considerados estáveis

- Ticket individual pode aceitar identificador interno ou protocolo conforme a ferramenta; quando ambos são aceitos, o runtime exige exatamente um.
- Coleções devem retornar envelopes previsíveis, mesmo vazias.
- Paginação deve devolver os campos solicitados pelo contrato, sem reinterpretar silenciosamente `top` ou `skip`.
- Erros upstream precisam conservar código HTTP quando disponível e indicar se a resposta é parcial, vazia ou falha técnica.
- A análise nunca deve transformar ausência de histórico em evidência de inexistência do problema.
- Campos de explicabilidade devem apontar a origem factual, não apenas repetir o token que elevou o score.

## Matriz de testes acumulada

### Testes de transporte e publicação

- descoberta OAuth/PKCE;
- proteção do endpoint MCP;
- schemas MCP não vazios;
- manifesto contendo ferramentas novas;
- distinção entre raiz do Site e `/mcp/`;
- página de instruções atualizada;
- build do Worker e rotas.

### Testes de consulta

- ticket por ID;
- ticket por protocolo longo;
- ticket inexistente;
- filtros de data e campo de data;
- paginação;
- resultado vazio;
- erro upstream estruturado;
- preservação de somente leitura.

### Testes de timeline/análise

- ações fora de ordem;
- cliente/equipe alternados;
- nota interna `type=1`;
- resposta pública `type=2`;
- origins 0, 2, 3 e 23;
- resolvido e fechado;
- autor criado por objeto aninhado;
- `firstClientManifestation` e `lastTeamResponse`;
- resumo sem hipóteses inventadas;
- classificação com categoria oficial preservada.

### Testes de conteúdo/similaridade/recorrência

- acentos e case insensitive;
- ações posteriores;
- `matchedIn` correto;
- keyword e ticket de referência;
- 414, 404, 502/503;
- exclusão do ticket de origem;
- sinais sem `object`;
- filtro de assinatura/disclaimer;
- ranking por problema em vez de metadados;
- recorrência crescente, decrescente, estável e insuficiente;
- falha parcial de enriquecimento;
- truncamento explícito;
- `min_occurrences` antes da paginação.

## Estados de entrega

Para cada mudança, registrar os estados separadamente:

1. **local:** código modificado e testes locais;
2. **commit:** SHA existente no Git;
3. **push:** SHA presente na branch remota;
4. **PR:** número, base, head e estado;
5. **merge:** confirmação do GitHub e SHA da `main`;
6. **build:** artefato gerado sem erro;
7. **version:** versão Sites salva com SHA correspondente;
8. **deployment:** estado `succeeded` e URL confirmada;
9. **manifest:** ferramentas observadas no conector real;
10. **rollback:** release/versão anterior conhecida.

Nunca colapsar esses estados em “publicado” sem evidência de todos os passos solicitados.

## Inventário de artefatos e locais

- `worker/mcp.ts`: transporte, autenticação do endpoint e registro do servidor MCP.
- `worker/mcp-tools.ts`: schemas, registro e envelopes públicos das ferramentas.
- `worker/movidesk-timeline.ts`: transformação cronológica e atribuição de atores.
- `worker/movidesk-insights.ts`: resumo e classificação factual.
- `worker/movidesk-similarity.ts`: similaridade, sinais, pesos e ruído.
- `worker/movidesk-recurrence.ts`: recorrência, agrupamento, tendência, amostra e metadados.
- `worker/semantic-catalog.ts`: carregamento/validação das regras semânticas.
- `config/movidesk_semantic_models.yaml`: fonte editável do catálogo.
- `config/movidesk_semantic_models.json`: snapshot runtime.
- `tests/mcp-tools.characterization.test.ts`: contratos MCP e regressões das ferramentas.
- `tests/movidesk-timeline.test.ts`: regressões da timeline.
- `tests/movidesk-insights.test.ts`: resumo, classificação e Phase 3A.
- `tests/semantic-catalog.test.ts`: validação e integridade do catálogo.
- `app/mcp-instructions-panel.tsx`: instruções exibidas para conectar o MCP.
- [README principal](../../README.md): documentação consolidada de uso e desenvolvimento, incluindo as instruções MCP antes mantidas neste componente (consolidação em 2026-12-01).
- `.openai/hosting.json`: identidade do Site e bindings; não substituir IDs.
- `AGENTS.md`: regras obrigatórias de execução.
- `DOSSIER.md`: contexto, linha do tempo e estado verificável.

## Lições operacionais registradas

- Um manifesto antigo pode coexistir com código correto; sempre validar a conexão real.
- Um site aberto no navegador não prova que o MCP está conectado.
- A URL raiz pode ser válida para OAuth e inválida para descoberta de ferramentas.
- Um teste de keyword não prova que a busca por ID funciona, e vice-versa.
- Uma busca vazia não pode ser usada como diagnóstico sem verificar a timeline do mesmo ticket.
- Um score alto não é evidência de relevância; é necessário mostrar sinais, campos e qualidade da evidência.
- Um retry bem-sucedido indica instabilidade transitória, não necessariamente correção definitiva.
- Uma PR aberta não deve ser descrita como mesclada; uma versão Sites anterior não deve ser descrita como contendo um commit posterior.
- Alterações pendentes no working tree pertencem ao usuário até prova em contrário.

## Linha do tempo de commits — horário de São Paulo

Os horários abaixo vêm do timestamp autoral do Git (`-03:00`) e são fatos do histórico local/remoto. A presença de um commit não significa, por si só, que ele foi mesclado na `main` ou publicado no Sites.

### 2026-08-13 — fundação OAuth e identidade do Site

- `0e19146015779d2b4b151cf88c60210f06131cd7` — 19:57:13 — `Initial PKCE OAuth proxy` — fundação do proxy OAuth.
- `212be99cd4de4d2b6d5b1feb6424cf7fa62aa323` — 20:33:48 — `Allow Codex PKCE loopback callbacks` — suporte a callbacks loopback.
- `d47b53728c398d6df4d2fe67c4183f39606d18c2` — 23:24:25 — `fix oauth discovery and add favicon` — discovery OAuth e identidade visual inicial.
- `104c96ff1668ea330d6b640a0931f5723c5dff21` — 23:57:40 — `Refresh Movidesk dark access experience` — tela de acesso.

### 2026-08-14 — administração, Actions e instruções MCP

- `df0a4f516a23d36839466620f40baf5e18341ba0` — 00:06:20 — `Redesign authorized users management` — administração de usuários.
- `cbfbaaf92a9d88a87c257290fe2e7ea952a9a923` — 00:08:52 — `Allow master to revoke active users` — revogação de usuários ativos.
- `b608bd85169c6ce4a6119cc927ba8c6eb7fe7b4d` — 00:46:01 — `Align OAuth metadata and harden user administration` — metadados e endurecimento administrativo.
- `f011d6268a859be2578f669b6b68ceb712515dad` — 00:59:38 — `Separate GPT Action and MCP OAuth clients` — separação dos clientes OAuth.
- `049c8774fdce985128fadef3cf275aceba222b3d` — 01:11:02 — `Add GPT Action setup instructions` — instruções da Action.
- `8588281b3f723395573957167ffcac5a2044af70` — 01:17:13 — `Add MCP setup instructions` — instruções do MCP.
- `08fa7ae164ede081ca77f1a654fa6aacbb236227` — 01:21:51 — `Use dedicated MCP setup route` — rota dedicada de configuração MCP.
- `4e0048168541d3060d3d1e87bcc19555058907ce` — 01:37:19 — `Add advanced ticket search to GPT Action` — filtros avançados da Action.
- `1c00e117b6c051e7967ccdb927ade8b3bd644143` — 01:44:18 — `Fix long instruction page layout` — layout de instruções.
- `03dab4b89a635dfc62490a5596662e053b75dbef` — 01:47:50 — `Prevent schema overflow on instruction pages` — proteção de schema na UI.
- `67190384688617ec5922b72675330c19e73479b0` — 01:50:41 — `Remove duplicate instruction page scrolling` — correção de rolagem.
- `f0d1723d0e4cb2a3ef5a41d58c32ee47aa1ce002` — 02:16:00 — `Update MCP setup documentation` — documentação MCP.
- `8d5f60aed6fb365c5d27088474cab9cfe65f50cb` — 02:16:53 — merge da origem Sites/Cloud no histórico local.
- `90b1d7db7805a67d2cf5491351c10d00215013aa` — 02:51:39 — `Document MCP tools and filters` — documentação inicial das ferramentas.

### 2026-08-15 — proxy, datas, identificadores e conteúdo

- `16010faefd7fd74fa91cd0a53ce50e5282dcdb6b` — 21:19:46 — `Merge Movidesk proxy fixes` — merge do proxy.
- `b510267d81d55e7da84463abae8f3f903a26f4d3` — 21:19:46 — `Fix Movidesk proxy queries and resources` — correção de consultas e recursos.
- `8c9865fc142607ea553d711ff013134fc800f7dd` — 23:33:30 — `Document MCP trailing slash requirement` — barra final obrigatória.
- `2a98fbf8747482eced934b565424c4a557c76298` — 23:36:17 — `Accept Brazilian date formats in ticket search` — datas brasileiras.
- `3e874d8eb154eacad8a19d3a5692e4a25dc98c1d` — 23:44:47 — `Require ticket select fields for list queries` — seleção OData.
- `7c1ba3cdebe143669df48f917d40b9c6d18d80f3` — 23:57:04 — `Update published connector URLs` — URLs publicadas.

### 2026-08-16 — OAuth final, ferramentas de conteúdo e fases 0–3A

- `f6258c6f70e5eef67876b809940634d6199bf7c5` — 00:04:26 — `Refresh OAuth authorization screen` — tela de autorização.
- `523c241eb5ae30552a7ca2391696b4eb2b0d56b8` — 00:14:43 — `Use Movidesk OData UTC date literals` — literais UTC.
- `e05bb184d3c82427f6d1d5302639b3f883464876` — 00:25:43 — `Use direct Movidesk identifiers for ticket lookup` — IDs diretos.
- `4af135373ddf6fea934d0cace1dc4dddba32534f` — 00:28:35 — `Use documented UTC literals for ticket date filters` — filtros UTC documentados.
- `e6f29683fe23a016329bcc94f6360647db679b6b` — 01:11:23 — `Run MCP inside OAuth proxy` — MCP integrado ao proxy.
- `bdaf499db3f05d8b7377b8b25783739e100f6d20` — 01:14:07 — `Support ChatGPT MCP discovery fallback` — fallback de discovery.
- `da9943af32c5a815d781f4f3047789e3a04af88a` — 03:06:07 — `Add ticket content search tool and normalize collection results` — ferramenta de conteúdo MCP.
- `cf0036b971c2fb51a56b558768f3cc561e84bbc7` — 03:42:54 — `Add GPT Action ticket content search` — ferramenta equivalente da Action.
- `c801dc8c736f634a8f01366f5ac3059b3dc04137` — 03:50:20 — `Add default select to ticket content search` — `$select` interno.
- `c8e13d8b454435d155cef11838cfe0684556afe9` — 03:58:25 — `Search ticket actions for content matches` — ações incluídas na busca.
- `41e15051f9b94b1284af732a522359e14ccb213a` — 04:11:55 — `Add characterization tests for stable Movidesk tools` — Phase 0.
- `15238110ea595be913090fba4fdf0a9fcca74082f` — 04:13:54 — `Add isolated analysis query session` — Phase 1.
- `3003855337215ffea6d343532080db9946ab3a65` — 04:18:42 — `Add ticket timeline analysis tool` — Phase 2.
- `a76352bf8c6c487da29e601c2c47fe6acf35c162` — 04:23:48 — merge PR #1 da Phase 0.
- `e2c35af3232d01adec75e273601fb644b06476ed` — 04:24:11 — merge PR #2 da Phase 1.
- `e20c985acced53428209208e27382c2173f631eb` — 04:24:35 — merge PR #3 da Phase 2.
- `b040ef4c30fd6d5d65daf42fe5bf55d407d79ea9` — 04:38:22 — `Fix ticket timeline author attribution` — author aninhado.
- `50d9cf7e877731bc8ade744289573354db167af6` — 04:42:04 — merge PR #4.
- `b788876b4cb244a3953b801adbaee97ab01518c5` — 04:50:45 — `Exclude internal notes from last team response` — nota interna fora de `lastTeamResponse`.
- `56f0a22de755c49fd014ede77f77a99e4bdbc70a` — 04:51:52 — merge PR #5.
- `9a02c29f33202cf6d129678892d4a85deb1fc385` — 05:00:42 — `Classify timeline actors from original metadata` — atores por metadados.
- `32bcb035f250a2a170f62be19921852d25dc26e7` — 05:01:44 — merge PR #6.
- `341bd4253701dfaa7b9faaa78869d2399dac10ec` — 05:22:48 — `Add ticket summary and issue classification tools` — resumo/classificação.
- `bab9c41f0303f78c210f278df80c34400dc2b734` — 05:27:50 — merge PR #7.
- `6fa6de8079c145ffd3bc857e5d112297035c40eb` — 05:43:04 — `Expose analysis tool input schemas` — schemas de análise.
- `9ec1c16060f8fcc7e520666d3a36175d4c65ed24` — 05:45:52 — merge PR #8.
- `a18ff77f2503dae71e2bb7b80bdf986ab04062f2` — 06:02:56 — `Refine Phase 3 semantic analysis` — refinamento semântico.
- `f2faecd3e9f25a9eaaf4b650f598b57361db4bab` — 06:03:43 — merge PR #9.
- `bb596bb09a7932ae4692fb0ab404136eab576184` — 06:34:57 — `Implement deterministic Phase 3A analysis` — análise factual determinística.
- `93b41632129f611041065ac44e75894f490e6d79` — 06:35:42 — merge PR #10.
- `38b47dba71c107a6437f18e8cea16b7ffb7725be` — 06:57:10 — `Fix content search for individual ticket responses` — busca por ticket individual.
- `ee0f36b251685fbab456b39f98db2402999d9f9e` — 06:57:50 — merge PR #11.
- `87f573e4354388882e2fb6a2325f126f9eda0898` — 07:02:10 — `Correct content match origins` — `matchedIn`.
- `5e98e46c1a12badd20bec84d48ebfd6f24c17aef` — 07:02:55 — merge PR #12 e tags de hotfix.
- `a6ee84b73fa8a2e832c1100d2e5e63585ee4a2ed` — 19:27:44 — `Externalize Phase 3A semantic catalog` — catálogo YAML/JSON.
- `a4103bd26a0681e98d2fedf92882d18025cc3b44` — 19:28:57 — merge PR #13.
- `4f136d8e934e76947bc45ed8de7b83d64063424b` — 19:52:49 — `Fix Phase 3A parser and contextual matching` — hotfix contextual.
- `fe9ea6d33d5293166de6e12e22307f8ac99e7cdf` — 19:54:02 — merge do hotfix Phase 3A.

### 2026-09-14 e 2026-09-15 — compatibilidade OAuth e limpeza

- `ae2b5827ecdc735ed27ec934d5c24bf45bfbd76a` — 2026-09-14 17:01:07 — `Fix ChatGPT MCP OAuth compatibility`.
- `0ea35522c481c1d80d94903da0b287a8bda80b30` — 17:13:41 — `Accept ChatGPT loopback OAuth callback`.
- `5a8fa929e2a4afdae0e4ef743206889c3a1f2352` — 2026-09-15 13:54:56 — `Extend OAuth access token validity to 30 days`.
- `d1ae0e77e5200e03c5ef094adf5bf1aabacec46d` — 14:20:02 — `Correct OAuth token route content`.
- `2773b03d935e5efc9be53eb8499deb7528df1447` — 14:34:51 — merge PR #15 do OAuth.
- `3f2c3d72125b4aab4115a76de3e9d69d5ae9faba` — 14:47:07 — `Extend OAuth access token validity to 30 days` na branch `sites/main`.
- `dae3d5f48c641fb2e4c835802ec3566c134f9701` — 19:45:34 — `Remove obsolete Movidesk plugin package`.
- `5cfd52cfe30a01816e9cacb3e7b5173703fc37a8` — 20:00:35 — merge de `origin/main` em limpeza.
- `9f5d045b4c69719ffe2228d4de85e3072fc016f7` — 20:03:30 — `Clean generated artifacts from repository`.
- `25103a91b666f82b103b16007eea8042085b80d5` — 20:04:48 — merge da limpeza.
- `51c0c7f0e95767dd2523223a0761e1301d675b3b` — 20:09:34 — `Ignore generated repository artifacts`.
- `012316659e5b23a95bd5d536c927686dea841a65` — 20:10:31 — merge das regras de ignore.

### 2026-09-15 — Phase 3B, similaridade e ranking

- `f7dd7484bfbe161d86be9e2b01fa81a13c1de48e` — 20:18:57 — `Implement Phase 3B similar ticket search`; base da Phase 3B.
- `b69d067a22187b917ddda0f6899f0065a6c87fde` — 20:20:56 — merge PR #18.
- `cc890a4d42553f5ef5fe23eeeb5755887d72ba7b` — 20:41:28 — `Fix similar ticket ID query and pagination metadata`.
- `2521b6e50fd2ce01c4141010b2fc544441b3b0cc` — 20:42:18 — merge PR #19.
- `a9f01193eabe2411c30a8165f4af6bbbc79fd05a` — 20:48:52 — `Fix ID-based similar ticket matching`.
- `08205e72170cac51c9bc087771901c5791d9fee0` — 20:49:40 — merge PR #20.
- `ab326392089e1b1cf96a1424e286c9da953849ef` — 20:56:53 — `Improve similar ticket relevance ranking`.
- `8beba206512681b926357de80120df219485f771` — 20:59:15 — merge PR #21.
- `776d7fa91c514704d10331ba709ecb7d862add40` — 21:08:07 — `Harden similarity tokenization and single-word search`.
- `d395eda8318c4becad0873bcab925fa1f70bd8fa` — 21:08:58 — merge PR #22.
- `eac2816b52a1bbb37bc7b30c170125076bfa98ad` — 21:22:18 — `Refine similar search errors and token filtering`.
- `69e37ada751a8e47022b670c627ba26379c6664d` — 21:23:04 — merge PR #23.
- `0d93577a475cfc64f8546f33727bc9dafe49f335` — 22:02:53 — `Add field provenance to similar ticket signals`.
- `e27d53dc6a6763b289aa2a387502941d74f801ee` — 22:03:40 — merge PR #24.
- `086f4f51fc61b7c479024a8ea53e59eb2901c745` — 22:16:54 — `Clean action noise and classify similarity signals`.
- `5ca2019e23da51974a980a73889c5edf4e5beaa1` — 22:17:42 — merge PR #25.
- `84cb7117e570a0ee626bde3db60e7b38947860e2` — 22:23:38 — `Classify and clean action noise in similarity`.
- `1b650d7ca519343ba64fc4062f9d48a82cb81c3f` — 22:24:25 — merge PR #26.
- `b58ce65e5ec60150e4d3ac9f36d5be1fa3467e7f` — 22:32:33 — `Implement complete similarity action classification`.
- `928133275f364b5640599cbc7029c8f9bd148b7e` — 22:33:20 — merge PR #27.

### 2026-09-16 — recorrência, catálogo, documentação e hotfix final

- `0013a2fe9b4d3ad93867f438cbf73e86b96dd4fe` — 00:31:20 — `Filter generic dialogue from technical action signals`.
- `4693f7bdeb252f30c49165ce5564f35c2609380b` — 00:32:07 — merge PR #28.
- `5008da69b44afe65dbbb7a6378c75e4105efa540` — 00:43:52 — `Implement recurrent issue detection`.
- `c7d3def7956bc203dbc5e474fc00716de0665e48` — 00:44:42 — merge PR #29.
- `c43fd955dfe5e50cf25d77cfa871737d10bb8de3` — 01:15:06 — `Centralize semantic catalog policy`.
- `834db9c6bccd5ad230d8c3c196804fb865ce6f6e` — 01:15:54 — merge PR #30.
- `871be7f5da7f6a597462828a183e17c7465e8663` — 01:27:44 — `Refine semantic noise and confidence rules`.
- `e624c645c691cde01936b31ce4a6dcb877949305` — 01:28:31 — merge PR #31.
- `5385d39345d8119dc56a9f63178da8fcaca5f372` — 01:34:24 — `Prevent recurrent issue detection timeouts`.
- `541cae5087b23db4f87dc56d852d91150910176e` — 01:35:12 — merge PR #32.
- `0b1c2058a1a1c9d492bae48dd5dc6115c9ff1199` — 01:50:50 — `Expand recurrent issue explainability`.
- `098f2bd1fb67566132f13f54e3c22bb815a3d2c6` — 01:51:38 — merge PR #33.
- `806c6cdf193139c28909df85b614e2b2aabedf96` — 01:55:51 — `Update MCP documentation and tool instructions`.
- `31adf336a53b6b505e2c12b86bf5f2a587890ad5` — 01:56:46 — merge PR #34 na `main`; base da publicação Sites versão 65.
- `5748c2f393564b6c51e01bf28e050f7a03d80d82` — 06:52:05 — `Fix recurrent issue trend consistency`; head atual da branch `codex/phase3b-similarity`, PR #35 aberta e merge não confirmado.

## Auditoria de estado por marco

| Marco | Evidência local/remota | Estado registrado |
|---|---|---|
| Código da ferramenta de recorrência | commits `5008da6`, `5385d39`, `0b1c205`, `5748c2f` | Confirmado |
| Catálogo semântico centralizado | commit `c43fd95`, merge #30 | Confirmado |
| Documentação MCP atualizada | commit `806c6cd`, merge #34 | Confirmado |
| Site versão 65 | commit `31adf33`, versão 65 | Confirmado para essa versão |
| Correção de tendência | commit `5748c2f` | Confirmada na branch; não confirmada na `main` |
| PR #35 | PR aberta com head `5748c2f` | Confirmado aberta; merge não confirmado |
| Deploy posterior a `5748c2f` | não há confirmação registrada | Não verificado |
| Manifesto real do conector após PR #35 | não há resposta `tools/list` registrada | Não verificado |

## Como interpretar este dossiê

- Horário de commit é horário autoral do Git, não necessariamente horário do teste manual ou do deploy.
- Mensagem de merge identifica integração no Git, mas não prova que o Sites recebeu aquela revisão.
- Versão Sites identifica o artefato publicado, mas não prova que o usuário reconectou o MCP ou recebeu manifesto novo.
- Avaliação do usuário é evidência de comportamento observado no cliente; não substitui teste unitário nem confirmação de código.
- Ausência de registro significa “não verificado”, nunca “não aconteceu”.

## Inventário retroativo das fontes fornecidas pelo usuário

Estas fontes foram mencionadas na conversa e devem ser tratadas como evidência contextual, não como arquivos automaticamente autorizados para alteração:

- `D:\Downloads\analise_movidesk_validacoes_correcoes.md` — diagnóstico inicial e validações/correções.
- `D:\Downloads\projeto_mcp_movidesk_avancado_atualizado.md` — proposta de arquitetura e fases.
- `C:\Users\mrg78\.codex\attachments\13b3c80b-a563-46dc-9624-67fbb1783677\pasted-text.txt` — correção de `description` em actions.
- `C:\Users\mrg78\.codex\attachments\d8a6290e-f622-4df0-a60f-042c2055826b\pasted-text.txt` — ajuste adicional do endpoint de ticket content.
- `C:\Users\mrg78\.codex\attachments\99212563-de75-4ea0-b837-fc1c13b86b0b\pasted-text.txt` — reteste parcial da timeline e `lastTeamResponse`.
- `C:\Users\mrg78\.codex\attachments\9129a2b6-81a0-493a-955f-bd5b0363a6ab\pasted-text.txt` — refinamento semântico de timeline, resumo e classificação.
- `C:\Users\mrg78\.codex\attachments\6922db3a-c8ce-484e-9d5e-d17f4f610dde\pasted-text.txt` — objetivo de transformação da Phase 3A.
- `C:\Users\mrg78\.codex\attachments\25c10194-563d-4e34-a1a3-7cbfdd7c67d2\pasted-text.txt` — evolução do catálogo semântico YAML.
- `C:\Users\mrg78\.codex\attachments\d9810112-4508-4454-a8a3-5a617ac3d41a\pasted-text.txt` — avaliações do hotfix 3A.
- `C:\Users\mrg78\.codex\attachments\e09f7bec-cc7f-4bb8-862d-29304db29f05\pasted-text.txt` — segunda rodada de correções da Phase 3A.
- `C:\Users\mrg78\.codex\attachments\391cf941-0055-4dad-96c7-7aebef6c0a7e\pasted-text.txt` — reteste ampliado de similaridade.
- `C:\Users\mrg78\Documents\Codex\2026-09-15\da-u\outputs\direcionamento-ajustes-tickets-similares.md` — direcionamento de ranking e ruído.
- `D:\Downloads\movidesk_semantic_models_1.1.yaml` — proposta de catálogo semântico revisado.
- `C:\Users\mrg78\AppData\Local\Temp\codex-clipboard-0f5d909d-93a3-445c-ac7d-a35a0ad0adbe.png` — screenshot de estado do Git e limpeza de plugin.

Regra: se uma dessas fontes não estiver disponível no workspace atual, seu conteúdo só pode ser usado na medida em que foi efetivamente fornecido na conversa; não presumir que o arquivo continua acessível.

## Ledger de versões do Sites

As versões abaixo foram registradas durante a conversa e vinculadas aos SHAs conhecidos:

- **Versão 61** — `834db9c6...` — merge da centralização do catálogo semântico (PR #30).
- **Versão 62** — `e624c645...` — merge do refinamento de ruído/confiança (PR #31).
- **Versão 63** — `541cae508...` — merge da correção de timeout de recorrências (PR #32).
- **Versão 64** — `098f2bd1...` — merge da explicabilidade de recorrências (PR #33).
- **Versão 65** — `31adf336...` — merge da documentação MCP (PR #34), última publicação confirmada anterior ao commit `5748c2f`.
- **Versão 86** — `3ef21ddf62111e262f92b010e5238539f8e55c07` — versão salva, não implantada; remoção dos cabeçalhos/rodapés em `/action`, `/mcp` e `/setup/mcp` foi incluída na v87 implantada.
- **Versão 87** — `10c70a5e9db9c4273194f9288a51e87c5dcbb839` — padronização dos cartões de informação em 1040px e publicação da remoção dos cabeçalhos/rodapés.
- **Versão 88** — `51c9a7ee18289ed06ac2ee91769b15e622f0dd13` — seção de permissões movida para o topo do painel administrativo.
- **Versão posterior ao commit `5748c2f`** — não confirmada; não declarar publicada até existir registro Sites com SHA correspondente.

## Ledger de PRs e integração

- PRs #1–#3 integraram as Phases 0, 1 e 2 em sequência.
- PR #4 corrigiu atribuição de autor na timeline.
- PR #5 excluiu notas internas de `lastTeamResponse`.
- PR #6 classificou atores por metadados originais.
- PR #7 introduziu resumo e classificação.
- PR #8 expôs schemas de entrada das ferramentas analíticas.
- PR #9 refinou semântica da Phase 3.
- PR #10 implementou análise factual determinística da Phase 3A.
- PR #11 corrigiu busca de conteúdo para ticket individual.
- PR #12 corrigiu a origem de `matchedIn`.
- PR #13 externalizou o catálogo semântico.
- Hotfix posterior corrigiu parser/contexto da Phase 3A.
- PR #15 estendeu validade do token OAuth; também houve commit correspondente em `sites/main`.
- PR #18 iniciou a Phase 3B de similaridade.
- PRs #19–#28 corrigiram, em incrementos, ID, paginação, ranking, tokenização, erros, proveniência e ruído de ações.
- PR #29 implementou recorrências.
- PR #30 centralizou a política semântica.
- PR #31 refinou ruído semântico e confiança.
- PR #32 corrigiu timeouts de recorrência.
- PR #33 ampliou explicabilidade de recorrências.
- PR #34 atualizou documentação e instruções MCP.
- PR #35 contém a correção final da tendência, mas seu merge ainda não foi confirmado neste registro.

## Snapshot do repositório na última auditoria

- Raiz: `D:\Google Drive\Documents\ChatGPT\MCP Movidesk`.
- Branch local: `codex/phase3b-similarity`.
- HEAD local/remoto da branch: `5748c2f393564b6c51e01bf28e050f7a03d80d82`.
- `origin/main`: `31adf336a53b6b505e2c12b86bf5f2a587890ad5`.
- `master` local aponta para uma revisão antiga (`a4103bd`) e está atrás de `origin/main`.
- `sites/main`: `3f2c3d72125b4aab4115a76de3e9d69d5ae9faba`.
- Mudanças pré-existentes não pertencentes ao hotfix: páginas de UI/OAuth, `pnpm-workspace.yaml`, `source-bundle`, `public/beta-logo.svg` e `app/integration-status.ts` quando presentes no working tree.
- `AGENTS.md` e `DOSSIER.md` foram criados/expandidos localmente e ainda precisam de commit próprio, caso o usuário autorize.

## Lacunas verificadas nesta revisão

1. Não há timestamp confiável de cada mensagem do usuário; só há ordem conversacional.
2. O merge de PR #35 não foi confirmado na API/CLI do GitHub.
3. Não há versão Sites confirmada para o commit `5748c2f`.
4. Não há resposta `tools/list` do conector real posterior à versão 65.
5. Não há evidência de que o ChatGPT tenha atualizado o manifesto depois de uma reconexão recente.
6. Os arquivos externos listados acima não foram automaticamente reprocessados nesta auditoria; os fatos foram reconstruídos do conteúdo disponível na conversa e do Git.
7. A presença de alterações de UI no working tree não foi atribuída a uma fase funcional sem evidência de commit/PR.

## Próximo pacote de evidências recomendado

Quando o usuário autorizar a próxima integração, coletar e registrar em uma única entrada:

- `git rev-parse HEAD` e `git rev-parse origin/main`;
- `git status --short` antes do commit;
- SHA completo do commit e do merge;
- URL/estado da PR;
- comando e saída resumida dos testes;
- comando e saída do build;
- validação do catálogo;
- versão Sites salva e SHA da fonte;
- deployment ID, estado terminal e URL;
- manifesto MCP obtido por `tools/list` ou equivalente;
- teste funcional pós-deploy de `movidesk_detect_recurrent_issues`;
- rollback disponível e revisão anterior.

## Cruzamento commit → decisões dos prompts

Esta seção expande cada commit do ledger anterior com a decisão do usuário que o motivou ou, quando não há correspondência textual segura, identifica explicitamente a ausência de decisão direta. `Direta` significa que o prompt pediu aquele resultado; `Contextual` significa que o commit implementa uma regra estabelecida em conjunto; `Sem decisão explícita` significa que o commit existe no Git, mas o prompt correspondente não foi localizado no histórico disponível.

### Fundação OAuth, Site e superfícies de integração

- `0e19146` — **Direta:** criar o proxy OAuth PKCE como base protegida do projeto.
- `212be99` — **Contextual:** permitir callbacks necessários ao fluxo de autenticação usado pelo Codex/ChatGPT.
- `d47b537` — **Contextual:** corrigir discovery OAuth e manter identificação visual coerente.
- `104c96f` — **Contextual:** melhorar a experiência visual sem alterar o contrato de autenticação.
- `df0a4f5` — **Contextual:** administrar usuários autorizados para limitar acesso ao Movidesk.
- `cbfbaaf` — **Contextual:** permitir revogação controlada por usuário mestre.
- `b608bd8` — **Contextual:** endurecer administração e alinhar metadados OAuth.
- `f011d62` — **Direta:** separar cliente OAuth de GPT Action e cliente OAuth de MCP, pois as superfícies não são equivalentes.
- `049c877` — **Direta:** documentar configuração da GPT Action e seus parâmetros.
- `8588281` — **Direta:** documentar configuração do MCP e seu fluxo PKCE.
- `08fa7ae` — **Direta:** usar rota dedicada para configuração do MCP, sem misturar a página da Action.
- `4e00481` — **Direta:** dar às GPT Actions novas formas de pesquisa equivalentes às capacidades desejadas no MCP.
- `1c00e11` — **Contextual:** manter a página de instruções utilizável apesar do conteúdo extenso.
- `03dab4b` — **Contextual:** impedir que schemas longos quebrem a interface de configuração.
- `6719038` — **Contextual:** remover rolagem duplicada sem alterar instruções ou contrato.
- `f0d1723` — **Direta:** atualizar documentação do MCP depois das mudanças de conexão.
- `8d5f60a` — **Sem decisão explícita:** merge técnico de origem Sites/Cloud; não foi localizado prompt específico para esse merge.
- `90b1d7d` — **Direta:** documentar ferramentas MCP, filtros e forma de utilização.

### Proxy, datas e consulta básica

- `16010fa` — **Contextual:** integrar correções do proxy sem mudar o escopo somente leitura.
- `b510267` — **Contextual:** corrigir consultas e recursos do proxy, preservando acesso autorizado.
- `8c9865f` — **Direta:** deixar claro que o endpoint MCP exige `/mcp/` com barra final.
- `2a98fbf` — **Direta:** aceitar formatos brasileiros de data porque os testes usavam datas locais.
- `3e874d8` — **Direta:** fornecer `$select` adequado para listagens OData.
- `7c1ba3c` — **Contextual:** atualizar URLs publicadas sem confundir raiz OAuth com endpoint MCP.
- `f6258c6` — **Contextual:** atualizar a tela de autorização mantendo PKCE e escopo de leitura.
- `523c241` — **Direta:** usar literais de data UTC compatíveis com Movidesk.
- `e05bb18` — **Direta:** consultar ticket por identificador direto, sem converter indevidamente para protocolo.
- `4af1353` — **Direta:** manter filtros de data usando literais UTC documentados.
- `e6f2968` — **Direta:** executar MCP dentro do proxy OAuth para evitar hop desnecessário.
- `bdaf499` — **Contextual:** suportar fallback de discovery necessário ao cliente ChatGPT.

### Conteúdo, Actions e fases iniciais

- `da9943a` — **Direta:** criar `movidesk_search_ticket_content` e normalizar resultados de coleção.
- `cf0036b` — **Direta:** criar a capacidade equivalente de busca de conteúdo na GPT Action.
- `c801dc8` — **Direta:** encapsular `$select` internamente porque o schema não expunha esse detalhe ao chamador.
- `c8e13d8` — **Direta:** pesquisar também ações/interações, não apenas assunto e descrição inicial.
- `41e1505` — **Direta:** iniciar Phase 0 com testes de caracterização para proteger ferramentas estáveis.
- `1523811` — **Direta:** iniciar Phase 1 com camada de análise limitada e determinística.
- `3003855` — **Direta:** iniciar Phase 2 com ferramenta de timeline, preservando o ticket original.
- `a76352b` — **Direta:** mesclar Phase 0 após revisão e testes.
- `e2c35af` — **Direta:** mesclar Phase 1 após revisão e testes.
- `e20c985` — **Direta:** mesclar Phase 2 após revisão e testes.

### Timeline, resumo e classificação

- `b040ef4` — **Direta:** corrigir `action.createdBy` para não retornar `[object Object]`.
- `50d9cf7` — **Direta:** mesclar a correção de atribuição de autor.
- `b788876` — **Direta:** excluir notas internas `type=1` de `lastTeamResponse`.
- `56f0a22` — **Direta:** mesclar a correção de resposta pública da equipe.
- `9a02c29` — **Direta:** classificar atores usando metadados originais, sem depender somente de `origin`.
- `32bcb03` — **Direta:** mesclar a classificação de atores.
- `341bd42` — **Direta:** criar resumo e classificação factuais como ferramentas adicionais.
- `bab9c41` — **Direta:** mesclar resumo e classificação.
- `6fa6de8` — **Direta:** expor `ticket_id` e `protocol` no schema MCP, mantendo XOR no runtime.
- `9ec1c16` — **Direta:** mesclar o ajuste dos schemas sem alterar a lógica interna.
- `a18ff77` — **Direta:** refinar semântica, evidências, hipóteses e confiança sem inferir causa raiz.
- `f2faecd` — **Direta:** mesclar o refinamento semântico.
- `bb596bb` — **Direta:** transformar Phase 3A em análise factual determinística.
- `93b4163` — **Direta:** mesclar a implementação factual da Phase 3A.

### Busca de conteúdo e `matchedIn`

- `38b47db` — **Direta:** corrigir busca de conteúdo em ticket individual, preservando outras ferramentas.
- `ee0f36b` — **Direta:** mesclar essa correção para teste.
- `87f573e` — **Direta:** fazer `matchedIn` refletir a origem real entre `subject`, `initialDescription` e `interactions`.
- `5e98e46` — **Direta:** mesclar e marcar o hotfix de origem de match.

### Catálogo semântico e hotfixes 3A

- `a6ee84b` — **Direta:** externalizar o catálogo semântico em YAML com snapshot JSON.
- `a4103bd` — **Direta:** mesclar a centralização do catálogo.
- `4f136d8` — **Direta:** corrigir parser/contexto da Phase 3A sem tocar no restante validado.
- `fe9ea6d` — **Direta:** mesclar o hotfix contextual.
- `ae2b582` — **Contextual:** corrigir compatibilidade OAuth observada no uso do MCP.
- `0ea3552` — **Contextual:** aceitar callback loopback do ChatGPT.
- `5a8fa92` — **Direta:** ampliar validade do token OAuth, sem confundir isso com publicação do MCP.
- `d1ae0e7` — **Contextual:** corrigir conteúdo da rota de token OAuth.
- `2773b03` — **Direta:** mesclar o ajuste OAuth.
- `3f2c3d7` — **Contextual:** refletir no Sites a alteração de validade do OAuth.
- `dae3d5f` — **Direta:** remover plugin Movidesk obsoleto conforme decisão explícita do usuário.
- `5cfd52c` — **Contextual:** ressincronizar limpeza com `origin/main`.
- `9f5d045` — **Direta:** limpar artefatos gerados do repositório sem remover trabalho válido.
- `25103a9` — **Direta:** mesclar a limpeza.
- `51c0c7f` — **Direta:** adicionar regras para ignorar artefatos gerados.
- `0123166` — **Direta:** mesclar as regras de ignore.

### Phase 3B — similaridade

- `f7dd748` — **Direta:** iniciar Phase 3B com `find_similar_tickets`.
- `b69d067` — **Direta:** mesclar a primeira versão da similaridade.
- `cc890a4` — **Direta:** corrigir query por ID e preservar metadados de paginação após o HTTP 414.
- `2521b6e` — **Direta:** mesclar a correção de ID/paginação.
- `a9f0119` — **Direta:** fazer o caminho `ticket_id` usar o conteúdo do ticket como referência real.
- `08205e7` — **Direta:** mesclar a correção do matching por ID.
- `ab32639` — **Direta:** melhorar ranking, removendo influência excessiva de termos institucionais.
- `8beba20` — **Direta:** mesclar a melhoria de relevância.
- `776d7fa` — **Direta:** corrigir tokenização e busca por palavra única como `máquina` e `erro`.
- `d395eda` — **Direta:** mesclar a correção de tokenização.
- `eac2816` — **Direta:** tratar erros upstream e filtrar tokens inválidos.
- `69e37ad` — **Direta:** mesclar o tratamento de erros e filtros.
- `0d93577` — **Direta:** incluir campo de origem dos sinais em `signalDetails`.
- `e27d53d` — **Direta:** mesclar a explicabilidade de sinais.
- `086f4f5` — **Direta:** limpar ruído de ações e classificar sinais antes de ponderar.
- `5ca2019` — **Direta:** mesclar a limpeza inicial de actions.
- `84cb711` — **Direta:** separar ações técnicas, operacionais e ruído.
- `1b650d7` — **Direta:** mesclar essa separação.
- `b58ce65` — **Direta:** completar a classificação semântica de ações, incluindo disclaimers, contatos e diálogo genérico.
- `9281332` — **Direta:** mesclar a classificação completa.
- `0013a2f` — **Direta:** filtrar pronomes, nomes e respostas genéricas de sinais técnicos.
- `4693f7b` — **Direta:** mesclar o filtro de diálogo genérico.

### Phase 3C — recorrências

- `5008da6` — **Direta:** implementar `movidesk_detect_recurrent_issues` após levantamento dos últimos 100 tickets.
- `c7d3def` — **Direta:** mesclar a primeira implementação de recorrências.
- `c43fd95` — **Direta:** centralizar política semântica em catálogo, sem listas espalhadas no código.
- `834db9c` — **Direta:** mesclar a centralização semântica.
- `871be7f` — **Direta:** refinar stopwords, boilerplate contextual e confiança baseada em evidências independentes.
- `e624c64` — **Direta:** mesclar o hotfix semântico.
- `5385d39` — **Direta:** corrigir timeout com limite de candidatos e concorrência controlada.
- `541cae5` — **Direta:** mesclar a correção de timeout.
- `0b1c205` — **Direta:** ampliar explicabilidade com tendência, distribuição, dimensões e qualidade de amostra.
- `098f2bd` — **Direta:** mesclar a explicabilidade.
- `806c6cd` — **Direta:** atualizar README e instruções de uso de todas as ferramentas.
- `31adf33` — **Direta:** mesclar documentação na `main`; publicação Sites versão 65 foi registrada depois.
- `5748c2f` — **Direta:** corrigir direção de tendência a partir de `deltaPercentage`, preservar contrato, excluir falhas de enriquecimento de grupos e adicionar testes completos; PR #35 foi aberta, mas merge/deploy não foi confirmado.

## Decisões que ainda não viraram commit

- **Direta:** criar e manter `AGENTS.md` como instrução obrigatória do repositório.
- **Direta:** criar e ampliar `DOSSIER.md` como dossiê histórico e operacional.
- **Direta:** registrar uma linha por prompt e agora relacionar cada commit às decisões.
- **Não publicado:** o pedido de commit/PR/deploy da documentação ainda não foi autorizado nesta rodada.
- **Não verificado:** o merge da PR #35 continua pendente no registro.

## Pacote de contexto externo para LLM

Esta seção é uma visão compacta e autossuficiente para uma LLM que não recebeu a conversa original. Ela não substitui as evidências detalhadas acima, mas reduz o risco de interpretar o projeto como um MCP genérico.

### O que este projeto é

Um MCP de leitura para Movidesk, hospedado em Sites, protegido por OAuth/PKCE, com ferramentas de consulta e análise de tickets. O projeto não é um sistema de edição de tickets, não é apenas um OAuth proxy e não é apenas uma GPT Action. O mesmo domínio pode servir várias superfícies, porém cada uma possui contrato próprio.

### O que este projeto não deve fazer

- não alterar tickets, comentários, status, responsáveis ou dados do Movidesk;
- não publicar uma ferramenta sem confirmar manifesto, endpoint e versão;
- não tratar a raiz OAuth como endpoint MCP;
- não afirmar que push, PR ou release equivalem a deploy;
- não introduzir listas semânticas locais quando a regra pertence ao catálogo;
- não considerar texto administrativo, nota interna ou metadado institucional como evidência do problema;
- não retornar amostras truncadas como se fossem o universo completo;
- não expor tokens, PII, URLs assinadas ou transcripts sensíveis.

### Estado operacional conhecido na última auditoria

| Item | Estado | Evidência/limitação |
|---|---|---|
| Código local | `codex/phase3b-similarity`, HEAD `5748c2f...` | snapshot registrado; confirmar antes de agir |
| `origin/main` | `31adf33...` | pode estar atrás da branch funcional |
| Site | versão 65 baseada em `31adf33` | nenhum deploy posterior confirmado |
| PR #35 | aberta para recorrência/tendência | merge e deploy não confirmados |
| MCP | endpoint `/mcp/` | manifesto/conexão devem ser revalidados após publicação |
| Documentação | `AGENTS.md` e `DOSSIER.md` locais | ainda não presumir commit/deploy |

### Grafo de dependências funcional

```text
Movidesk OData
   -> consulta/paginação/data/identificador
   -> timeline factual
      -> resumo e classificação
      -> busca de conteúdo
      -> similaridade
      -> recorrências
Catálogo YAML -> validação -> snapshot JSON -> filtros/aliases/sinais/políticas
OAuth/PKCE -> acesso de leitura -> MCP/REST -> manifesto/cliente -> smoke test
```

Uma alteração em uma seta não deve ser presumida como alteração em todas as outras. Por exemplo, mudar OAuth não atualiza automaticamente o manifesto; mudar o catálogo não autoriza mudar a semântica de todas as ferramentas sem testes.

### Mapa de decisão por ferramenta

| Ferramenta | Pergunta que responde | Evidência mínima | Falha que não pode reaparecer |
|---|---|---|---|
| `get_ticket` | qual é o ticket solicitado? | ID/protocolo e 404 estruturado | converter ID incorretamente ou tocar contrato estável |
| `search_tickets` | quais tickets atendem filtros? | datas, filtros e paginação | misturar data local/UTC ou perder filtros |
| `list_open_tickets` | quais tickets estão abertos? | envelope `results` válido | `structuredContent` incompatível |
| `search_ticket_content` | onde o termo aparece? | `matchedIn`, contexto e ações | exigir `$select` ao caller ou marcar ação como descrição |
| `get_ticket_timeline` | como a história ocorreu? | ordem, autor, origem e atribuição | nota interna virar resposta pública |
| `summarize_ticket` | o que é fato, ação, pendência e hipótese? | evidências e confiança | inferir causa raiz sem base |
| `classify_ticket_issue` | qual problema é mais compatível? | categoria oficial e evidências | confiança alta por metadado genérico |
| `find_similar_tickets` | quais tickets são semelhantes? | referência, ranking e sinais | 414, `object`, ruído ou ticket de origem |
| `detect_recurrent_issues` | quais padrões se repetem? | grupos, tendência e amostra | timeout, tendência contraditória ou grupo inventado |

### Máquina de estados de entrega

```text
pedido
  -> escopo validado
  -> reprodução/caracterização
  -> implementação em branch
  -> testes locais
  -> diff revisado
  -> commit
  -> push
  -> PR aberta
  -> merge na branch-alvo
  -> build/deploy Sites
  -> manifesto/conexão reconectados
  -> smoke test publicado
```

Cada seta exige evidência própria. Se o fluxo parar, o estado anterior continua válido e o próximo deve ser declarado `não verificado`, nunca inferido.

### Critérios para aceitar uma mudança

Uma mudança é aceitável somente quando: (a) a causa do defeito está caracterizada; (b) o diff está dentro do escopo; (c) os invariantes protegidos continuam passando; (d) novos casos de regressão estão cobertos; (e) a saída mantém o contrato; (f) erros técnicos continuam distinguíveis de resultado vazio; (g) a documentação informa limitações; e (h) publicação, se solicitada, foi confirmada por evidência direta.

### Checklist de encerramento de uma fase

- objetivo e decisão registrados;
- branch e baseline identificados;
- ferramentas impactadas e protegidas listadas;
- testes de sucesso, vazio, erro, paginação e limites executados;
- catálogo semântico validado quando aplicável;
- build concluído ou limitação explicada;
- PR, merge e deploy separados no ledger;
- manifesto e smoke test pós-publicação confirmados;
- rollback identificado;
- pendências preservadas no dossiê.

## Índice de manutenção do contexto

Atualizar o dossiê em três momentos distintos:

1. **Planejamento:** adicionar a decisão, escopo, risco e critério de aceite.
2. **Implementação:** adicionar commit, testes, arquivos alterados e arquivos protegidos.
3. **Entrega:** adicionar PR, merge, versão Sites, SHA publicado, manifesto, smoke test e limitações.

Se uma etapa não ocorreu, registrar explicitamente “não ocorreu” ou “não verificado”. Nunca apagar uma entrada antiga para fazer o histórico parecer linear; corrigir com uma nova entrada que a torna obsoleta ou atualiza seu estado.

## Catálogo detalhado de autotestes e execuções

### Princípio de evidência

Os testes deste repositório são predominantemente unitários, contratuais e de caracterização. Eles verificam funções, registro de ferramentas, schemas, envelopes e regras semânticas com fixtures controlados. Não substituem o smoke test no MCP publicado, a reconexão do plugin, a verificação do manifesto, a consulta autorizada ao Movidesk nem a confirmação do deployment no Sites.

### Inventário por arquivo

#### `tests/mcp-tools.characterization.test.ts`

Protege o registro das ferramentas e os contratos das consultas e análises. Inclui: recorrência (tendências, filtros, paginação, truncamento, enriquecimento parcial e vazio), similaridade por conteúdo/ID/keyword, ausência de transcript em query, erros estruturados, ranking, remoção de metadados institucionais, ausência de `object`, classificação de actions, timeline aditiva, busca de tickets, ticket individual, listagem aberta, busca de conteúdo e pessoas/serviços.

#### `tests/movidesk-analysis.test.ts`

Protege o limite de chamadas da sessão analítica: cache de consultas idênticas, janela de requisições sem paralelismo indevido e indicação de análise parcial quando a janela é limitada.

#### `tests/movidesk-timeline.test.ts`

Protege extração de `createdBy`, atribuição de cliente/equipe, nota interna `type=1`, última resposta pública, ausência de resposta pública, regressões de tickets reais, ordenação, `sourceIndex`, campos de ação, anexos, status fechado, ID interno, protocolo longo e 404 controlado.

#### `tests/movidesk-insights.test.ts`

Protege separação entre fatos, ações, pendências, evidências e hipóteses; classificação explicável sem substituir categoria oficial; baixa confiança para histórico vazio/incompleto; schema XOR de `ticket_id`/`protocol`; remoção de pergunta respondida; evidência técnica; Phase 3A com papéis de chat, markup escapado, bot, categorias contextuais e caso factual do ticket 6246.

#### `tests/semantic-catalog.test.ts`

Protege o carregamento do snapshot JSON como conjunto imutável e rejeita metadados obrigatórios ausentes. É a barreira entre catálogo semântico inválido e regras de runtime.

#### `tests/oauth-clients.test.ts`

Protege que GPT Action aceite Authorization Code sem PKCE, que MCP exija PKCE S256 e que clientes, scopes e redirects desconhecidos sejam rejeitados.

#### `tests/rendered-html.test.mjs`

Protege contratos textuais/estruturais das páginas e rotas: página protegida, metadados OAuth, REST read-only, filtros limitados, documentação de Action e MCP, identificadores diretos, datas UTC, execução MCP dentro do proxy e ausência de log de credenciais. Não é teste visual de navegador.

#### `source-bundle/tests/*`

São testes do pacote/source-bundle auxiliar (`auth`, cliente Movidesk e discovery). Não devem ser confundidos automaticamente com a suíte raiz; executá-los somente quando o source-bundle estiver no escopo ou quando o comando do pacote for explicitamente solicitado.

### Comandos históricos e futuros

Comando de análise/contrato usado historicamente:

```text
node_modules/.bin/tsx.cmd --test tests/semantic-catalog.test.ts tests/mcp-tools.characterization.test.ts tests/movidesk-analysis.test.ts tests/movidesk-timeline.test.ts tests/movidesk-insights.test.ts
```

Comandos adicionais para uma verificação completa:

```text
node_modules/.bin/tsx.cmd --test tests/oauth-clients.test.ts
node_modules/.bin/tsx.cmd --test tests/rendered-html.test.mjs
node_modules/.bin/vinext.cmd build
node scripts/validate-semantic-catalog.mjs
```

Comando recomendado antes de PR/merge:

```text
node_modules/.bin/tsx.cmd --test tests/semantic-catalog.test.ts tests/mcp-tools.characterization.test.ts tests/movidesk-analysis.test.ts tests/movidesk-timeline.test.ts tests/movidesk-insights.test.ts tests/oauth-clients.test.ts tests/rendered-html.test.mjs
node_modules/.bin/vinext.cmd build
node scripts/validate-semantic-catalog.mjs
```

O script `npm test` executa `npm run build` e apenas `tests/rendered-html.test.mjs`; portanto, por si só, não substitui a suíte MCP/semântica. O script `npm run validate:semantic-catalog` é o equivalente nomeado para a validação do catálogo. Registrar qual forma foi usada, porque “npm test verde” e “suíte completa verde” não significam a mesma coisa.

### Resultado local mais recente desta atualização documental

Foi executado o comando combinado com os sete arquivos de teste. Resultado: **65 testes, 64 passados, 1 falho**, duração aproximada de 2,1 segundos. O único erro foi `the proxy renders its branded access page`, porque a asserção procura `Acesso seguro|conector`, enquanto `app/page.tsx` atualmente contém a UI autenticada “Suas integrações. Em um só MCP.”. Os demais 64 testes passaram. Essa falha deve permanecer visível até o teste ser alinhado à decisão de UI ou a UI voltar ao contrato anterior; não deve ser mascarada.

### Execução futura por tipo de mudança

| Mudança | Testes mínimos | Testes adicionais |
|---|---|---|
| ferramenta MCP | caracterização + análise afetada | suíte completa, build |
| timeline | timeline + caracterização | insights, suíte completa |
| resumo/classificação | insights + análise | caracterização, catálogo |
| similaridade | caracterização | catálogo, análise, suíte completa |
| recorrência | caracterização | análise, catálogo, suíte completa |
| catálogo YAML/JSON | semantic-catalog | insights, similaridade/recorrência |
| OAuth | oauth-clients | rendered-html, build, smoke publicado |
| UI/README/instruções | rendered-html | build; smoke se endpoint/schema mudou |
| publicação/deploy | suíte relevante local | manifesto, reconexão, smoke MCP e versão Sites |

### Protocolo de smoke test publicado

Após o merge e o deploy, a sequência histórica e recomendada é: confirmar versão/SHA do Site; reconectar ou reautorizar o plugin; consultar o manifesto; conferir schema; executar uma leitura mínima; executar a ferramenta alterada com caso positivo; repetir com vazio/paginação/erro; executar ao menos uma ferramenta protegida. Registrar apenas dados sanitizados. Uma chamada pendente/timeout deve ser reportada com duração aproximada, ausência de resposta, parâmetros não sensíveis e camada em que parou.

### Limites conhecidos dos autotestes

- fixtures não provam cobertura de toda a base Movidesk;
- teste de keyword não prova o caminho por `ticket_id`;
- teste local não prova versão publicada;
- manifesto de uma conexão antiga não prova o código atual;
- retry que recupera 502 prova resiliência observada, não disponibilidade permanente;
- teste sem PII não prova que todos os logs externos estejam sanitizados;
- uma alteração documental pode revelar teste de UI obsoleto sem representar regressão de runtime.

## Revisão operacional — PR #38 e fidelidade do `source-bundle` (2026-10-19)

A PR #38 converteu o gitlink `source-bundle` em arquivos comuns do repositório. A comparação revelou que o gitlink do `main` apontava para o commit `5c789e553424d0938649e7433fcb94c11de78ae1`, enquanto a primeira cópia da PR correspondia ao commit anterior `67d07224d9d69934a2e9d9bfe1cbf08033fde61f`. Esses estados diferem em cinco arquivos: `server/index.ts`, `src/movidesk-client.ts`, `src/server.ts`, `src/tools/index.ts` e `tests/movidesk-client.test.ts`.

Para evitar substituir o estado referenciado pelo gitlink por uma revisão anterior, esses cinco arquivos foram atualizados na branch da PR #38 com o conteúdo exato do commit `5c789e5`. Os demais arquivos rastreados da PR foram preservados, incluindo `dist/server/index.js` na versão que pertence ao commit fixado. A alteração local não commitada existente nesse arquivo foi mantida no workspace e ficou fora da PR; dependências instaladas, diretórios de staging e arquivos locais não rastreados também não foram adicionados. A PR #38 foi mesclada em `main` no commit `46a4b69d4d526d151da6261f7dc758c9b6e79043`; os arquivos versionados correspondem ao commit do submódulo indicado acima.

A PR #39 adicionou `AGENTS.md` e este dossiê e foi mesclada primeiro na branch `codex/vendor-source-bundle` (merge commit `0437be815023ed17fabdaee578a31cf92c7d7ac4`). Em seguida, a PR #38 foi mesclada em `main` (merge commit `46a4b69d4d526d151da6261f7dc758c9b6e79043`), preservando a sequência e os commits.

A conversão do `source-bundle` não integra esse servidor ao runtime do Site: o Site consolidado continua implementando sua própria rota MCP no Worker. As PRs #39 e #38 foram mescladas conforme os commits registrados acima; não houve deploy Sites nesta revisão. A alteração local não commitada de `source-bundle/dist/server/index.js` permaneceu apenas no workspace.

## Verificação arquitetural — `source-bundle` e MCP do Site (2026-10-19)

### Conclusão

O `source-bundle` contém um servidor MCP independente e mais antigo. O Site Íris MCP consolidado implementa a rota MCP em seu próprio Worker e não importa o pacote `source-bundle`. Portanto, o pacote não é a implementação usada pelo código do Site consolidado. A evidência sustenta classificá-lo como legado/duplicado para esse Site, mas não prova que nenhum serviço externo ainda execute uma cópia dele.

### Evidências

- Na fonte do Site publicada na versão 70 (`e25f25d057de902e9ae79aa68a27b79e9d38b582`), `worker/index.ts` chama `handleMcp` para as requisições; `worker/mcp.ts` trata `POST /mcp`, cria o `McpServer` e registra as ferramentas do Site por `registerMovideskTools`; as definições estão em `worker/mcp-tools.ts`.
- O deployment Sites da versão 70 terminou com status `succeeded` em 2026-10-20. O metadado de deployment retornou `has_mcp: false`, ou seja, a plataforma Sites não declara um MCP nativo para esse projeto. Isso não remove a implementação personalizada presente no Worker.
- `source-bundle/server/index.ts` instancia outro servidor, versão `1.0.0`, e `source-bundle/src/tools/index.ts` registra o conjunto de ferramentas desse pacote. O código da aplicação e do Worker do Site não o referencia; o `package.json` raiz tem sua própria dependência do SDK MCP e seu próprio build Vinext.
- A versão publicada ainda tinha o gitlink do submódulo no checkout de origem. Isso registra a presença do pacote no repositório, mas não é uma importação pelo runtime consolidado.

### Limites e decisão pendente

- Não foi possível executar uma chamada HTTP direta de smoke test ao endpoint publicado nesta verificação. A confirmação é da implementação no código-fonte da versão publicada e do estado do deployment, não de uma sessão MCP ativa nem da lista de ferramentas entregue ao cliente.
- Não foi verificado se `source-bundle` está implantado como serviço autônomo fora do Site. Não remover nem desligar eventual serviço externo sem localizar o deployment correspondente.
- A conclusão sobre não ser dependência do Site consolidado não equivale, por si só, à autorização para apagar o diretório/submódulo do repositório. Uma remoção deve ser tratada como mudança Git separada e considerar consumidores externos.


## Listagem inicial de fontes Supabase (2026-10-20)

- **Pedido:** reconciliar a branch `feat/supabase-knowledge-read-scope`, abrir PR e mesclar com segurança.
- **Branch original:** `7b63eb62ee60a9828d1f11eec5a4b7cb35de504c`, 16 commits atrás e 16 à frente do `main`; preservada sem reescrita.
- **Integração:** a implementação foi portada para `codex/supabase-knowledge-read-scope`, baseada no `main` de `46e8a3ce07f8be0c1cd253e0f6df216e358a2379`. PR #42 foi mesclada em `e1ecb2c718c0169be8774ce2c97917b6ff8e0a76`.
- **Comportamento:** scope `knowledge:read` separado de `movidesk:read`; ferramenta somente leitura `knowledge_list_sources`, máximo de dez fontes, resposta limitada a ID/nome e verificação do token/expiração/conta ativa em cada chamada. O consentimento exibe as permissões por escopo.
- **Verificação local:** suíte relevante, 69 testes aprovados; `node_modules/.bin/vinext.cmd build` aprovado. O GitHub não reportou workflows/checks para a PR.
- **Limites:** a ferramenta apenas lista fontes; não busca conteúdo nem grava. A chave Supabase pode ignorar RLS. `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, privilégios no banco, escopo solicitado pela conexão ChatGPT e reautorização dos usuários não foram verificados no ambiente.
- **Publicação:** não realizada nesta operação. O Site permanece na versão 70 até novo deploy e smoke test.
- **PR #41:** foi criada a partir do `main` em `46e8a3c`, antes das PRs #42 e #43. A conciliação da branch preserva o comportamento/documentação Supabase e a UI de consentimento por escopo adicionados depois.

## Leitura mínima do catálogo Supabase (2026-10-20)

- **Mudança local:** `SupabaseKnowledgeReader` solicita agora somente as colunas `id,name` de `beta.source_system`, em vez de todas as colunas. A saída continua limitada a identificador e nome, sem alterar o contrato público da ferramenta.
- **Motivo:** reduzir exposição e transferência desnecessária no backend. A existência de `id` e `name` está registrada no teste SQL anterior feito pelo usuário; a confirmação contra o DDL integral segue pendente.
- **Verificação local:** `node_modules/.bin/tsx.cmd --test tests/knowledge-tools.test.ts tests/supabase-knowledge.test.ts` — 4 testes aprovados após a mudança.
- **Estado:** alteração ainda não commitada nem publicada. Não confirma acesso pelo MCP publicado, validade da chave Supabase ou equivalência integral do schema real.

## Catálogo Supabase recebido pelo SQL Editor (2026-10-20)

- **Estado observado:** schema `beta`; três tabelas (`source_system`, `source_record`, `record_chunk`); extensão `vector`; quatro índices, incluindo GIN em `record_chunk.search_vector`. O DDL mostra busca lexical por `tsvector` gerado.
- **Limites encontrados:** não há coluna vetorial nem índice vetorial, policies RLS, funções/RPCs ou triggers no resultado. Portanto `pgvector` está instalado, mas busca semântica e híbrida ainda não existem no banco.
- **Permissões:** RLS está habilitado sem policies. `service_role` tem `USAGE` no schema e privilégios DML completos nas tabelas. `anon` e `authenticated` também têm grants DML nas tabelas, mas não têm `USAGE` no schema `beta`; reduzir essas ACLs de tabela por least privilege. A consulta de catálogo não confirma a configuração separada de exposição da Data API.
- **Segredo:** em resposta de 2026-10-20, o usuário confirmou a rotação da chave exposta e a atualização de `SUPABASE_SECRET_KEY` no Sites. O valor permaneceu mascarado e não foi consultado. A validade efetiva da variável depende de teste via MCP.
- **Próximo passo:** após o teste end-to-end bem-sucedido da listagem, definir e revisar grants mínimos antes de qualquer alteração no Supabase. Não aplicar mudanças de produção apenas com base na inspeção.

## Primeiro teste MCP da consulta de fontes (2026-10-20)

- **Resultado informado pelo usuário:** `knowledge_list_sources` foi chamado, mas retornou a mensagem de que a autorização estava ausente, expirada ou insuficiente para `knowledge:read`; nenhuma fonte foi retornada.
- **Leitura técnica:** a ferramenta devolve essa mensagem quando `authorizeOAuthScope` não encontra token válido com `knowledge:read` e conta ainda ativa. Isso não indica, por si só, falha da chave Supabase nem consulta ao banco; o reader não segue para a chamada à Data API quando a autorização falha.
- **Código local:** `worker/mcp.ts` registra a ferramenta protegida por `knowledge:read`; `app/oauth/clients.ts` permite esse escopo ao cliente MCP; `app/oauth/authorize/route.ts` salva o escopo concedido no token. Verificação de fonte local, não confirmação do deployment.
- **Próxima ação:** desconectar/reconectar a conta MCP no ChatGPT para obter novo consentimento incluindo `knowledge:read`, conferir a conta exibida na autorização e repetir a consulta. Se persistir, verificar se o e-mail continua ativo em `oauth_users` no banco do Site e confirmar que o deployment contém o código com esse escopo. Não solicitar token ou segredo ao usuário.

## Reautorização e leitura MCP concluídas (2026-10-20)

- **Resultado informado pelo usuário:** após reconectar, a lista retornou três fontes: Movidesk, ClickUp e Documentos administrativos.
- **Conclusão:** a chamada `knowledge_list_sources` passou pela autorização `knowledge:read`, consultou o catálogo do Supabase via runtime Sites e retornou as fontes esperadas. Isso confirma conectividade e chave funcional para essa consulta de leitura no deployment ativo.
- **Limite:** não valida busca de trechos, ingestão, embeddings, controles de classificação, grants mínimos ou histórico de conversas. Nenhum registro documental/chamado foi consultado nesta ferramenta.
- **Próxima etapa:** revisar permissões/grants e versionar o schema antes de carregar dados reais; depois implementar e validar busca diagnóstica híbrida.

## Limpeza do servidor legado `source-bundle` (2026-10-19)

**Pedido:** preparar o projeto para o futuro removendo código e dependências consideradas legadas.

**Decisão e evidência:** remover da árvore do projeto os 19 arquivos rastreados de `source-bundle`, incluindo servidor, testes, manifestos e lockfile próprios. O Site consolidado registra seu MCP em `worker/` e não importa esse pacote; as dependências do Site são declaradas nos manifestos raiz. Esta alteração é apenas no repositório e não desliga deployments externos.

**Preservação:** a versão local modificada de `source-bundle/dist/server/index.js` e os diretórios locais não rastreados (dependências instaladas e pacotes de estágio) foram movidos para `work/legacy-preservation/`. O conteúdo local permanece recuperável, mas não faz parte do código ativo.

**Limites:** não foi identificado se algum serviço independente ainda executa uma cópia de `source-bundle`. Não foram removidas dependências dos manifestos raiz, nem alteradas as ferramentas, contratos, OAuth, Worker ou configuração do Site. Build do pacote final foi executado com sucesso após a reconciliação das fontes; testes não foram executados nesta limpeza.

**Estado:** limpeza publicada no Sites como versão 71, deployment `appgdep_6ad6d7cdb298819190fe5958612c9ac1`, a partir do commit `a895d3068c11abbab269955427611f5c642744a1`. No GitHub, o mesmo conteúdo está na PR #41, branch `codex/legacy-cleanup-20261020`, commit `d05206a2eb3f9ddb1722efafa4dc7434a2668f21`; a PR está aberta e mesclável.

## Remoção do exemplo D1 não utilizado (2026-10-19)

A pasta `examples/d1/` continha apenas uma rota de notas e um schema de exemplo. A rota ficava fora de `app/`, não era importada pelo runtime e não era copiada pelo plugin de build do Sites. Seu único helper, `db/index.ts`, também só era importado por essa rota. Os dois arquivos de exemplo e o helper foram removidos localmente após essa verificação.

O schema OAuth em `db/schema.ts`, a configuração Drizzle e as migrações em `drizzle/` foram preservados: o build do Sites copia as migrações, e o fluxo OAuth ativo usa as tabelas D1. Não foram removidos `drizzle-orm`, `drizzle-kit` nem as dependências relacionadas. Nenhum teste ou build foi executado; a verificação foi por referências/imports estáticos. A alteração está local, sem commit, push, merge ou deploy.

## Verificação do uso de migrações D1 pelo Sites (2026-10-19)

A referência oficial da skill Sites (`references/storage.md`, seção “Schema Changes”) diz que o Sites aplica as migrações hospedadas antes de enviar o Worker. No projeto, `.openai/hosting.json` declara o binding `DB`; `vite.config.ts` registra `sites()`; e `build/sites-vite-plugin.ts` copia `drizzle/` para `dist/.openai/drizzle`. A cópia local de build contém `0000_oauth.sql` e `_journal.json`. A conexão Sites também confirma o binding D1 `DB` e as tabelas OAuth existentes (`oauth_codes`, `oauth_tokens`, `oauth_users`), sem expor linhas de dados.

**Decisão:** manter `drizzle/`, `drizzle.config.ts`, `db/schema.ts`, `drizzle-kit` e `drizzle-orm`. Eles sustentam a geração e o empacotamento das migrações, necessários para preservar deployments novos e atualizações do Worker. `drizzle-orm`/`drizzle-kit` são tooling de schema, não a camada usada diretamente pelas rotas OAuth, que executam SQL pelo binding D1.

**Limite:** a interface consultada não expõe um histórico de aplicação por migration ID; portanto, não está confirmado se `0000_oauth.sql` foi a migração específica aplicada na versão 70. Isso não é evidência de que o arquivo seja dispensável: removê-lo poderia quebrar a inicialização/atualização de um banco em outro estado. O `db/index.ts`, que só servia ao exemplo D1 removido acima, não é necessário e permanece removido. Nenhum dado D1 foi lido, alterado ou apagado nesta checagem.

## Padronização do gerenciador de pacotes (2026-10-19)

O projeto tinha `package-lock.json` e `pnpm-lock.yaml`. O seletor oficial do fluxo Sites instalado (`scripts/package-manager.mjs`) detecta famílias de lockfile conflitantes e encerra com erro quando mais de uma está presente. Foi escolhido npm porque o README já documentava `npm install`, o starter Sites/Vinext usa `npm ci` e o `package-lock.json` é necessário para a instalação determinística do Site. Foram removidos `pnpm-lock.yaml` e `pnpm-workspace.yaml`, que só sustentava a configuração de aprovação de scripts do pnpm; o README agora orienta `npm ci`. Não foi adicionado `packageManager` porque a seleção oficial se resolve pelo lockfile único. A árvore npm foi ajustada para a remoção de `react-loading-skeleton` na mesma limpeza. O `package.json` também registra, com versões fixas, a autorização de scripts de instalação para `esbuild` (0.18.20, 0.25.12, 0.27.3 e 0.28.0), `sharp` (0.34.5) e `workerd` (1.20260515.1), exigidos pelo build no npm 11.

Dependências instaladas no checkout reconciliado; build final concluído com sucesso. Testes automatizados não foram executados.

## Arquivamento dos artefatos locais de publicação (2026-10-19)

Os pacotes de `_site-package-stage/`, o `dist/` local e os 35 arquivos `.tar.gz` da raiz foram consolidados em `legado/artefatos-publicacao-20261019.zip`. O ZIP contém 1.323 arquivos e preserva os caminhos relativos originais; os SHA-256 de todos os arquivos extraídos do ZIP foram conferidos contra as fontes antes de removê-las das localizações originais. Tamanho dos arquivos-fonte: 47.344.594 bytes; ZIP: 31.066.825 bytes.

Os originais `dist/`, `_site-package-stage/` e os 35 `.tar.gz` foram removidos da raiz somente após a verificação integral do arquivo. O README com descrição e restauração do ZIP foi removido da árvore ativa em 2026-12-13; sua versão anterior continua no histórico Git. O ZIP está excluído do Git pelo `.gitignore`, por ser backup local de artefatos, não fonte do Site. `work/legacy-preservation/` permanece separado e intacto; não foi incluído nesse lote. Nenhum build, teste, commit, push, merge ou deploy foi executado nessa preservação de 2026-10-19.

## Remoção da prévia Skeleton não referenciada (2026-10-19)

Foi feita busca de imports e referências em todas as páginas/rotas, no build, nos testes e nas instruções/templates locais do Sites. `SkeletonPreview` só era declarado em `app/_sites-preview/SkeletonPreview.tsx`; não havia importador. O diretório privado `_sites-preview` não cria uma rota App Router, e a skill/template oficial Sites instalados não documentam nem usam esse caminho como contrato de extensão. O teste de HTML também exige que o componente não apareça em `app/page.tsx`.

Com essa evidência, foram removidos `app/_sites-preview/SkeletonPreview.tsx`, seu CSS e a dependência sem outro uso `react-loading-skeleton` de `package.json`, `package-lock.json` e `pnpm-lock.yaml`. Nenhuma rota, integração, binding ou recurso publicado é referenciado por esses arquivos no código local. Build/teste não foram executados; portanto, o efeito foi verificado estaticamente, não em um deployment Sites. A mudança está local, sem commit, push, merge ou deploy.


## Estado histórico anterior à conciliação da PR #41 (2026-10-20)

> O bloco a seguir registra o estado observado antes da atualização da branch contra o `main` que já continha as PRs #42 e #43.

## Publicação da limpeza (2026-10-20)

- **Sites:** versão 71 publicada com sucesso em `https://movidesk-oauth-proxy-pkce.thngrns.chatgpt.site`; deployment `appgdep_6ad6d7cdb298819190fe5958612c9ac1`; fonte `a895d3068c11abbab269955427611f5c642744a1`.
- **GitHub:** estado histórico antes da conciliação: PR #41 aberta na branch `codex/legacy-cleanup-20261020`, head `d05206a2eb3f9ddb1722efafa4dc7434a2668f21`; naquele momento, a árvore correspondia à fonte publicada no Sites. O GitHub não reportou status checks para esse commit.
- **Verificação:** `npm ci` e `npm run build` passaram no checkout reconciliado. Testes automatizados não foram executados.
- O ZIP local `legado/artefatos-publicacao-20261019.zip` e `work/legacy-preservation/` continuam fora do GitHub e do pacote do Site; os backups locais foram mantidos.


## Conciliação da PR #41 com as PRs #42 e #43 (2026-10-20)

A branch original da PR #41 partia do commit `46e8a3c`, anterior às PRs #42 e #43. A conciliação aplica à árvore atual do `main` (`a2a40b280c7e3308837de9c059d774b7e1657fc6`) somente os arquivos efetivamente alterados pela #41 em relação à sua base original, mantendo o head antigo como pai para preservar histórico.

Foram mantidos os arquivos e comportamentos introduzidos pela PR #42: `worker/knowledge-tools.ts`, `worker/supabase-knowledge.ts`, `tests/knowledge-tools.test.ts`, `tests/supabase-knowledge.test.ts`, o registro no Worker, o texto de scopes no README e a tela OAuth que nomeia permissões por escopo. O README combina a instrução `npm ci` da limpeza com a documentação `knowledge:read` existente. O dossiê mantém o registro da PR #43 junto com o histórico integral da limpeza.

As exclusões da limpeza continuam limitadas ao servidor legado `source-bundle`, ao exemplo D1 sem uso, ao helper exclusivo, à prévia Skeleton sem importadores e às dependências/lockfiles removidos conforme a revisão. Nenhuma migração D1, ferramenta MCP do Worker, dado de usuário ou deployment externo é apagado por essa conciliação. Os arquivos locais de preservação não entram no Git.

A tela OAuth da PR #42 foi preservada integralmente; a alteração da #41 nesse arquivo era apenas normalização de finais de linha. Nenhuma mudança de comportamento da PR #41 foi descartada nesse ponto.

**Verificação:** o GitHub não reportou checks para os commits originais da #41. O build `npm run build` e a instalação `npm ci` foram reportados como aprovados no checkout reconciliado que originou a PR, mas não foram reexecutados nesta conciliação. Testes automatizados não foram executados nesta limpeza; o dossiê registra um teste de página já incompatível com o texto atual da home.

## Sincronização com o main e publicação da versão 73 (2026-10-20)

- **GitHub:** o `main` remoto foi confirmado no commit `e9ad25cebccf0c6a7d4d11e2526fff8b6da7574e`, com as PRs #41, #42 e #43 integradas.
- **Sites:** a origem do Site usa repositório Cloudflare Artifact separado do GitHub. O commit `5c26eac6ca78b2eb71093b246efc7b9afe0e0efb` contém o código dos arquivos de runtime/documentação do `main` e foi enviado à branch de origem `main` do Site. A versão 73 foi salva a partir desse commit e implantada com sucesso; deployment `appgdep_6ad73a9f28388191bb62480b2b452ec5`, URL `https://movidesk-oauth-proxy-pkce.thngrns.chatgpt.site`.
- **Smoke test HTTP:** metadados OAuth e do recurso protegido retornaram HTTP 200 e anunciaram `movidesk:read` e `knowledge:read`. POST sem autenticação em `/mcp/` retornou HTTP 401 com `WWW-Authenticate` apontando para o metadata protegido e os dois scopes. Isso confirma a rota protegida e os metadados; não confirma manifesto autenticado, chamada de ferramenta ou consulta ao Supabase. O Sites registrou `has_mcp: false` para a integração nativa; a rota customizada do Worker foi verificada separadamente.
- **Configuração Supabase naquele registro:** `SUPABASE_URL` estava configurada e `SUPABASE_SECRET_KEY` foi registrada como ausente; nenhum valor secreto foi lido ou incluído. A ferramenta `knowledge_list_sources` estava no código publicado, mas a leitura permaneceria indisponível sem a chave.
- **Reconciliação posterior no Sites (2026-10-20):** consulta atual do inventário de variáveis da versão publicada encontrou os nomes `SUPABASE_URL` e `SUPABASE_SECRET_KEY`; valores secretos são mascarados pelo serviço. Isso supersede a observação de ausência como estado atual do nome da variável, mas não confirma que o valor esteja definido, seja válido ou use uma chave rotacionada. Não declarar a consulta MCP funcional sem smoke test autenticado.
- **Verificação:** `npm ci` e `vinext build` concluídos; catálogo semântico válido. A suíte executou 72 testes: 71 passaram e 1 falhou (`the proxy renders its branded access page`) porque a asserção ainda espera o texto antigo da página. Nenhum teste foi enfraquecido. `git diff --check` passou após remover uma linha em branco excedente.
- **Checkout local:** os arquivos alterados pelas PRs #42/#43 e os documentos README/DOSSIER foram alinhados ao conteúdo do `main`. Cópias dos arquivos substituídos foram preservadas em `C:\Users\mrg78\AppData\Local\Temp\beta-mcp-sync-e9ad25\local-before-sync`. O ponteiro local ainda está na branch `codex/phase3b-similarity`, HEAD `392c2f8`; não foi possível fazer fast-forward via Git CLI porque este terminal não tem credencial GitHub. As alterações locais de limpeza e o diretório `legado/` foram preservados. Nenhum commit ou push adicional foi feito para o repositório GitHub.
## Remoção da referência local de branch redundante (2026-10-20)

A pedido do usuário, foi investigado o commit `dae3d5f48c641fb2e4c835802ec3566c134f9701` (`Remove obsolete Movidesk plugin package`), antes associado à branch local `agent/phase3a-hotfix-parser-context`. A checagem local confirmou que o commit é ancestral de `main` e da branch de trabalho; a comparação pelo GitHub confirmou que o `main` remoto também o contém (base `dae3d5f`, `main` 73 commits à frente, zero atrás). Portanto, o commit não estava órfão e não foi apagado da história compartilhada.

A referência local `agent/phase3a-hotfix-parser-context` foi removida (`git branch -D`), pois seu único commit específico já estava preservado por `main` e pela branch ativa. A tentativa não forçada `git branch -d` foi recusada por a referência upstream própria ainda não conter o commit; a verificação de ancestralidade no `main` remoto justificou a remoção somente da referência local. Nenhum branch remoto foi alterado. As alterações não commitadas da árvore de trabalho foram preservadas.

## Ingestão explícita de chamado para a base (2026-10-20)

- **Pedido:** implementar o fluxo para usar o chamado Movidesk `20260702000000016` como primeiro teste de gravação no Supabase.
- **Contrato implementado localmente:** ferramenta `knowledge_import_movidesk_ticket` requer `movidesk:read` e `knowledge:write`, aceita somente ID numérico e deve ser usada apenas após solicitação explícita de inclusão. Revalida token/expiração/scopes/conta ativa; o e-mail autenticado é a identidade de auditoria. Todos os analistas ativos `master`/`support` são elegíveis; GPT Action não recebe escopo de escrita.
- **Transformação:** usa assunto, descrição, interações e campos técnicos allowlisted; remove e-mails, CPF/CNPJ, telefone rotulado e URLs com padrões determinísticos; exclui dados estruturados de autor/solicitante/cliente; fixa classificação interna, limita tamanho e divide em trechos. Isso não equivale a anonimização completa, portanto o conteúdo permanece interno.
- **Persistência:** RPC transacional `beta.upsert_movidesk_knowledge_record` faz upsert por fonte+ID, substitui trechos atomicamente e registra e-mail autenticado, hash, contagem e data na auditoria. DML direto não é concedido ao `service_role`; apenas execução da RPC. Rollback desativa a RPC sem apagar dados/auditoria.
- **Estado inicial:** implementação e testes foram preparados na branch `codex/knowledge-ticket-ingestion`. O usuário aplicou a migration `20261020140000` após dry-run listar somente esse arquivo.
- **GitHub:** commit `c695d1e` foi enviado à branch `codex/knowledge-ticket-ingestion` no repositório `gmtth/beta-all`; não foi aberta PR nem mesclada.
- **Publicação:** versão 74 salva e implantada no Site em 2026-10-20. Commit da origem Sites: `f8955ac8c286a47f1b8e42b757365eb12cf948ef`; deployment `appgdep_6ad7b935b2e08191b2b8ab60f55d51df`; URL `https://movidesk-oauth-proxy-pkce.thngrns.chatgpt.site`. `has_mcp: false` descreve a integração nativa do Sites; o endpoint customizado `/mcp/` continua implementado no Worker.
- **Verificação:** build executado no checkout da origem Sites; deployment retornou `succeeded`. GET aos metadados OAuth publicados confirmou `movidesk:read knowledge:read knowledge:write`. Não houve chamada autenticada da ferramenta, reautorização de token nem importação do ticket `20260702000000016`.
- **Próximo passo:** cada analista precisa reconectar/reautorizar o MCP com os scopes necessários; então verificar a ferramenta e importar o ticket piloto por solicitação explícita. Não declarar sucesso da ingestão antes da confirmação do retorno e da persistência.
- **Referências:** arquitetura em `docs/architecture/knowledge-base.md`; migration/rollback em `infra/supabase/`.

## Ajustes do painel de controle (2026-10-21)

A interface do painel foi refinada após os comentários recebidos: o gráfico diário de erros exibe o valor de cada barra; a descrição visível das métricas não menciona a persistência em D1 (essa informação técnica permanece documentada neste dossier); o total de tokens e a expiração aparecem sem repetir o papel já mostrado pela badge; e o botão Remover agora usa texto, borda e estado hover vermelhos para distinguir a ação destrutiva. As permissões continuam sendo a primeira seção do painel.

**Verificação e publicação:** `npm run build` passou no checkout sincronizado do Sites. Suíte automatizada não executada. A versão 89 foi salva e implantada com sucesso em 2026-10-21; deployment `appgdep_6ad8e592fa2081919db7cbb21e77fdbc`, URL `https://movidesk-oauth-proxy-pkce.thngrns.chatgpt.site`.

## Ajuda contextual dos escopos OAuth (2026-10-21)

Cada escopo mostrado nas contas autorizadas agora exibe uma dica explicativa ao passar o mouse ou receber foco pelo teclado: `movidesk:read` descreve consultas ao Movidesk; `knowledge:read`, consultas à base compartilhada; `knowledge:write`, importações explicitamente solicitadas; e `offline_access`, renovação da sessão. O foco tem rótulo acessível para leitores de tela. Escopos futuros não reconhecidos recebem uma explicação genérica sem falhar na tela.

**Verificação e publicação:** `npm run build` passou no checkout Sites. A versão 90 foi salva e implantada com sucesso em 2026-10-21; commit `81b307f46cba8ec764a769ae401b47a9260f90a6`, deployment `appgdep_6ad8e6a55ddc8191945d37ec3a58f363`, URL `https://movidesk-oauth-proxy-pkce.thngrns.chatgpt.site`. A compilação incluiu o componente React com rótulos de escopos; não foi executada a suíte automatizada.

## Revisão do aviso de privacidade (2026-10-21)

A rota `/privacy` foi reescrita para descrever o que o runtime confirma: identidade usada no login; metadados OAuth com códigos e tokens guardados por hash; consultas Movidesk com credencial compartilhada; importação apenas sob solicitação explícita, campos/trechos guardados e limites da limpeza de PII; auditoria da ingestão; telemetria sem argumentos/resultados/identidade; provedores e retenções implementadas. O texto corrige a validade fixa incorreta de 30 dias, explica que a configuração é variável e que chamados importados não expiram automaticamente. Também distingue o aviso da Íris do tratamento de conversas pelo ChatGPT e inclui um link à política da OpenAI.

**Lacuna a resolver:** o projeto ainda não registra em fonte confirmada o nome do controlador legal, canal específico para pedidos de privacidade, base legal, local/região aplicável de armazenamento e transferência, nem processo completo de retenção/exclusão da base. A página atual informa como contatar o administrador responsável e explicita que a retenção automática da base não está definida; isso não equivale a uma política jurídica completa. O item está em `## Próximos passos`.

**Verificação e publicação:** `npm run build` passou no checkout sincronizado do Sites. A versão 92 foi salva e implantada com sucesso em 2026-10-21; commit `787ca9155a33020a32c5da0c044567e9fad2de37`, deployment `appgdep_6ad8e9793dfc819198c7902bc804bd0d`, URL `https://movidesk-oauth-proxy-pkce.thngrns.chatgpt.site`. A rota `/privacy?version=92` foi aberta no navegador; o parágrafo introdutório foi removido e o cabeçalho apresenta espaçamento superior reduzido. Suíte automatizada não executada.

## Navegador administrativo Supabase — APIs da etapa 2 (2026-10-21)

Na worktree `codex/supabase-database-browser`, foram adicionadas as rotas master-only `/api/admin/database/schema` e `/api/admin/database/preview`, com acesso por duas RPCs Supabase de allowlist fechada. A página `/admin/database` apresenta catálogo, permissões por camada e prévias paginadas; a home oferece um link visível somente para masters. A prévia aceita apenas `source_system`, `source_record` e `knowledge_ingest_audit`, campos definidos no contrato e até 25 linhas por página; `record_chunk` é estrutural, sem linhas. Respostas e erros são validados e sanitizados.

**Verificação registrada à época:** build lista a página e as duas rotas. Seis testes focados passaram. No teste adicional de renderização, 15 passaram e uma asserção falhou porque espera texto antigo na home, falha já registrada no estado anterior e fora das mudanças desta etapa. Naquele registro a migration `20261021160000_admin_database_browser.sql` ainda não havia sido confirmada remotamente.

## Busca lexical no Supabase — migration aplicada (2026-10-22)

A migration `20261022100000_add_knowledge_search.sql` foi aplicada no projeto Supabase depois de uma prévia do CLI mostrar três migrations pendentes: `20261020150000_admin_knowledge_overview.sql`, `20261021160000_admin_database_browser.sql` e `20261022100000_add_knowledge_search.sql`. O `db push` concluiu sem erro. Uma consulta posterior de `supabase migration list` confirmou as versões `20261020150000`, `20261021160000` e `20261022100000` presentes tanto em Local quanto em Remote.

O catálogo consultado pelo usuário antes da aplicação confirmou que `get_admin_database_schema()` e `get_admin_database_page(text,integer,bigint)` já existiam, enquanto `get_knowledge_admin_overview()` e `search_knowledge(text,integer)` ainda não existiam. A migration de navegação foi reaplicada com `CREATE OR REPLACE` e permissões declarativas; não removeu dados. **Verificação do MCP em 2026-10-22:** foram adicionados testes focados para a ferramenta, autorização, sanitização, contrato RPC e escopo serializado; 28 testes focados passaram. `npm run build` passou. Uma consulta SQL read-only à RPC, retornando apenas metadados, encontrou o ticket piloto `5835`. O lint direcionado reportou 10 violações `no-explicit-any` em trechos preexistentes dos quatro arquivos verificados; nenhum dos testes novos adicionou `any`. Ainda falta integrar/publicar este runtime, reautorizar tokens com `knowledge:read` se necessário e testar `knowledge_search` em chamada real pelo MCP.
**Verificação registrada na branch de carregamento (2026-10-22):** build lista a página e as duas rotas. Seis testes focados passaram. No teste adicional de renderização, 15 passaram e uma asserção falhou porque espera texto antigo na home, falha já registrada no estado anterior e fora das mudanças daquela etapa. Naquele momento, a migration `20261021160000_admin_database_browser.sql` ainda não estava confirmada no remoto; o estado posterior está documentado nas seções de busca lexical e publicação abaixo.

## Estados de carregamento e diretrizes visuais do Site (2026-10-22)

Foi adicionado `app/loading-spinner.tsx` como indicador compartilhado, com rótulo acessível e variante compacta. A interface mostra o indicador durante carregamentos de estrutura e prévias do navegador Supabase, leitura inicial de contas, métricas do painel, atualização de conexão, cadastro/remoção/logout de contas e salvamento da validade do token. O CSS mantém o acento laranja do Site, informa `aria-busy` nos dados consultados e deixa o spinner estático quando `prefers-reduced-motion` está ativo. Cópia de texto e páginas SSR não receberam animação artificial.

O `AGENTS.md` do componente ganhou diretrizes detalhadas para recuperar a linguagem visual implementada: tokens e cores semânticas, cartão pequeno/intermediário/grande, superfícies, tipografia, ritmo de espaçamento, botões/formulários, tabelas/gráficos, carregamento, responsividade e acessibilidade.

**Verificação registrada na branch de carregamento (2026-10-22):** `git diff --check` passou. `npm run build` passou após uma primeira execução no sandbox ser impedida por `EPERM` ao resolver arquivos locais de `node_modules`; a repetição autorizada fora do sandbox compilou todas as rotas. A suíte automatizada não foi executada. Naquele momento, as mudanças permaneciam na branch `feat/site-loading-spinners`; estado posterior de integração e publicação está registrado em entradas subsequentes.

## Simplificação do cabeçalho do navegador Supabase (2026-10-22)

Após feedback visual, removido o hero redundante da rota `/admin/database` (kicker “SUPABASE · SCHEMA BETA”, título “Banco de dados” e descrição). O botão “Atualizar estrutura” foi movido ao canto direito do cartão de controle de acesso, ao lado do título “Site e Supabase”; em telas estreitas fica à direita abaixo do título. O título é agora o H1 visível da rota. **Estado registrado à época:** ainda não publicado e sem build específico desta alteração; publicação e validação visual posteriores estão registradas na branch de carregamento.

## Insights adicionais de uso e falhas no painel (2026-10-22)

Na branch `feat/admin-telemetry-insights`, a API administrativa agrega os eventos existentes no D1 e o painel passa a mostrar: comparação entre os últimos 30 dias e os 30 dias anteriores para volume, erros e taxa de erro; série diária de chamadas separada entre sucesso e falha; categorias seguras de erro com comparação de período; até cinco contas com mais falhas autenticadas; e até oito ferramentas de maior latência com P50, P95 e tamanho da amostra. Mantém os gráficos de códigos HTTP, chamadas por ferramenta e erros recentes. Os períodos usam dias de calendário UTC, coerentes com a série diária existente.

Não houve migration nem mudança na coleta de eventos. A identidade é usada apenas para a agregação de erros por conta permitida no painel master; sucessos, argumentos, resultados e mensagens brutas continuam fora dessa métrica. P50/P95 usam nearest-rank sobre as durações já registradas e mostram quantas execuções compõem a amostra.

**Verificação local:** `git diff --check`, `npm run build` e `node scripts/validate-semantic-catalog.mjs` passaram. O primeiro build dentro do sandbox falhou ao resolver arquivos locais de `node_modules` (`EPERM`); a execução autorizada fora do sandbox passou. Suítes automatizadas e consulta das novas agregações contra D1 não foram executadas. As alterações estão somente na branch local; não houve commit, push, PR, merge ou publicação.

## Protocolo do chamado na busca indexada — runtime e migration publicados (2026-10-22)

A PR #17 foi integrada em `main` e publicada, expondo `protocol` em `movidesk_get_ticket`; a consulta live confirmou `external_id = 5835` → protocolo `20260702000000016`. A correção de ingestão e retorno do metadado foi publicada no Site Íris MCP versão 104. O usuário confirmou que a reimportação gravou `attributes.protocol = 20260702000000016` no registro `external_id = 5835`, com 14 trechos.

A migration `20261022120000_add_movidesk_protocol_search.sql` foi aplicada no Supabase `ywqoanfqcbcdecmkguze`; a CLI confirmou `20261022120000` em Local e Remote. Ela habilita a busca exata pelo protocolo e o inclui no retorno de `search_knowledge`. A PR #18 (`Persist and search Movidesk ticket protocols`) foi mesclada por squash no repositório `gmtth/beta-all` em 2026-10-22, commit `48554551ba00b72c9d6a82a70fa621aeb043ca3c`; ela acrescenta o código, testes, migration e documentação ao monorepo. A versão de produção 104 foi publicada a partir do fluxo do Sites.

**Verificação conhecida:** testes focados (28) e build passaram na revisão anterior; `git diff --check` passou. A suíte geral `npm test` teve 9 aprovações e 1 falha preexistente de texto antigo na página inicial. O ESLint específico apontou um `no-explicit-any` preexistente em `worker/knowledge-tools.ts:46`. O estado de CI da PR não apresenta workflows/checks associados. A confirmação da linha no Supabase comprova persistência; o usuário confirmou a validação live ponta a ponta: a busca pelo protocolo encontrou `5835`, devolveu `20260702000000016` e a Interação 1 sobre a próxima retirada em 21/08; a busca contextual encontrou o mesmo chamado e a Interação 3, com 5 unidades, 10 dias por unidade, 50 dias e 21/08/2026. Não houve nova leitura direta do Supabase nesta etapa.

## Paginação das importações recentes do painel (2026-10-22)

O cartão “Importações recentes” do painel master foi ajustado para exibir três importações por página, paginar em ordem da mais nova para a mais antiga e limitar o feed aos 30 registros mais recentes. A UI informa faixa e número da página; ações anterior/próxima ficam desabilitadas nos limites. A API também descarta qualquer excedente acima de 30. A migration `20261022130000_expand_recent_imports.sql` aumentou de 10 para 30 o limite de leitura de auditorias da RPC `beta.get_knowledge_admin_overview()`; o rollback em `infra/supabase/rollback/20261022130000_restore_recent_import_limit.sql` restaura o limite anterior. **Supabase:** aplicada no projeto `ywqoanfqcbcdecmkguze`; prévia e lista de migrations confirmaram que somente essa versão estava pendente e que `20261022130000` consta em Local e Remote. **Código:** build Vinext passou. PR #19 foi integrada à `main` por squash merge no commit `a8c623d`. **Sites:** fonte sincronizada e publicada como versão 105; deployment `appgdep_6ad9b78c05f481918fe249a6cec7d2af` concluiu com sucesso em `https://movidesk-oauth-proxy-pkce.thngrns.chatgpt.site`. Smoke test em `/admin/users` confirmou a página inicial (1–3 de 30) e a navegação para a página 2 (4–6 de 30).

## Refinamento visual do painel de feedback (2026-10-22)

Na branch `codex/feedback-page-style`, a rota `/admin/feedback` ganhou cabeçalho compacto, sem kicker/descrição redundantes, e os rótulos decorativos repetidos foram removidos das seções. O rodapé foi retirado a pedido do usuário (incluindo o link para o painel de controle). A visualização de dados, expansão de grupos, leitura de eventos, correção de contexto, revisão, confirmação/remoção de agrupamentos, exclusões com confirmação e carregamento incremental permanecem. O spinner compartilhado agora identifica o carregamento inicial, atualização, busca dos detalhes dos grupos, carregamento de grupos adicionais e ações em andamento; os estados recebem `aria-busy` onde há espera. **Verificação:** `npm test` passou: build Vinext e 10 testes de HTML/renderização. PR #24 foi mesclada em `main` (merge commit `91de48874808cd09fb53a21e82f1ce5bbcd2ac24`). O código-fonte integrado foi sincronizado ao repositório do Sites no commit `349c5e4078baee94aae6423fcbd3919c9c69d7ae`, e a versão 108 foi publicada com sucesso no deployment `appgdep_6ad9c4f27c8c81919903abc6f1616b28`; a URL pública foi preservada. O smoke visual autenticado de `/admin/feedback` confirmou o cabeçalho compacto, os dados e ações preservados, o spinner durante o carregamento inicial e a ausência do rodapé.

## Permissões OAuth de escopo por conta no painel (2026-10-22)

O pedido é permitir que uma conta master ative ou desative individualmente, no painel de controle, cada scope OAuth suportado para cada master/analista. Os scopes `feedback:write`, `knowledge:read` e `offline_access` devem começar ativos para ambos os papéis. `movidesk:read` permanece ativo como permissão base já usada pelo conector. `knowledge:write` não é concedido por padrão a novas contas, pois permite escrever/importar na base compartilhada; na inicialização, concessões legadas só são preservadas quando aparecem em access tokens ainda válidos ou refresh tokens ainda válidos, não consumidos e não revogados.

A implementação local adiciona `oauth_user_scopes` ao schema D1 inicializado pelo runtime e uma rota `PUT /api/admin/users` somente para master. A interface separa scopes habilitados pela administração dos scopes presentes nos tokens ativos e apresenta descrição junto a cada controle. O backend verifica a permissão atual ao autorizar cada ferramenta, ao aceitar/emitir código OAuth e ao girar refresh tokens. Desativar um scope bloqueia seu uso em tokens já emitidos; desligar `offline_access` impede novas renovações, sem remover outros scopes ainda permitidos. Reativar scope ausente do token só o libera para novos consentimentos; o painel informa que a conta precisa reconectar. Reativar scope que ainda consta em token ativo permite seu uso novamente enquanto esse token não expirar/revogar.

**Revisão e correção:** a revisão identificou que tokens expirados e refresh tokens consumidos/revogados não devem reativar `knowledge:write` durante a inicialização. A consulta de access tokens agora filtra `expires_at > now`; a consulta de refresh tokens também exige `expires_at > now`, `consumed_at IS NULL` e `revoked_at IS NULL`. Foram adicionados casos de regressão para tokens expirados, consumidos, revogados e válidos.

**Verificação e publicação:** após a correção, os testes de scopes, clientes, refresh, desafios OAuth e validade passaram (29/29). `npm test` passou com build Vinext e 10 testes de renderização; `git diff --check` passou. A correção foi integrada à `main` pela PR #26, commit squash `d6a88e2f43c4d4fd88b92716a102bb53d39144d8`. A fonte correspondente foi sincronizada ao repositório do Sites no commit `17128764c601a9e001563dbea9b28c6c83a4638d` e publicada como versão 109; deployment `appgdep_6ad9f27fca3881919240886973ad4e44` concluiu com sucesso em `https://movidesk-oauth-proxy-pkce.thngrns.chatgpt.site`. O D1 recebe a tabela no `ensureSchema()` do Worker, sem migration Supabase ou mudança nos demais projetos.

**Ajuste visual dos escopos (2026-10-22):** os controles individuais de permissão foram condensados em etiquetas cinza compactas, preservando checkbox, salvamento, indicador de carregamento e descrições no hover/foco. A implementação foi feita na branch de trabalho `codex/compact-user-scopes`.

**Integração e publicação do ajuste visual (2026-10-22):** a PR #29 foi integrada à `main` pelo commit `d6b62bf03bebbe9aeb0e8e1a4e41470ffc8f946e`. O build Vinext e os 10 testes de renderização passaram. Após sincronizar a fonte integrada, o commit do repositório de origem do Sites foi `393722973374b29c87d5543fe7cb957711aaf13f`; a versão 110 foi implantada com status `succeeded` no deployment `appgdep_6ad9f71a5c808191b90bea3f505aafbe`, preservando a audiência pública e a URL `https://movidesk-oauth-proxy-pkce.thngrns.chatgpt.site`. No Windows, o comando de build embutido no wrapper do workflow falhou por resolução/aspas de `npm`; o build direto com `npm.cmd run build` passou antes do empacotamento e publicação pelo helper oficial.

## Seções recolhíveis do painel de controle (2026-10-22)

Os cartões principais Equipe Íris, Supabase, Uso e erros e Expiração do access token foram convertidos em seções recolhíveis com botões `+`/`−`. Cada seção começa fechada, carrega apenas seu endpoint ao abrir, cancela a consulta em andamento e limpa os dados locais ao fechar. Falhas de carregamento exibem estado de erro e opção para tentar novamente. Os controles preservam rótulos acessíveis e estado `aria-busy`. **Verificação:** build Vinext passou; testes não foram executados; o ESLint direcionado apontou somente `jsx-a11y/no-noninteractive-tabindex` no tooltip focável que já existia no arquivo antes desta mudança. **Integração/publicação:** PR #32 mesclada por squash em `8558e26b26594dd9d08e7a3a067732f04bf8fbce`. O checkout de origem do Sites recebeu a fonte integrada no commit `27dd0b1b2a8f0838e713b0edf003b1700ee7ae88`; versão Sites 111 e deployment `appgdep_6ada1455f0ac81918f5a72ce4ba04a96` concluíram com status `succeeded`, preservando a URL pública existente. O wrapper Windows falhou ao localizar `npm-prefix.js` e `tar.exe`; o build foi executado diretamente e o empacotador oficial `package-site.mjs` concluiu com `C:\Windows\System32` no `PATH`. A inspeção visual autenticada permanece pendente.

## Remoção de informação redundante na lista de contas (2026-10-22)

Na branch `codex/remove-redundant-token-scope-list`, a linha com os scopes presentes no token foi removida de cada conta do painel, pois repetia a área de controles de permissão abaixo. O texto `Sem autorização ativa`, exibido quando não havia scopes no token, também foi removido: o contador/expiração já informa a ausência de token ativo. Permanecem o contador de tokens e a configuração individual de permissões. **Verificação:** build Vinext e `git diff --check` passaram; testes não foram executados. **Integração/publicação:** PR #34 integrada por squash no commit `ec09154d9c5ab25b37f7abb2216525afc8a6f407`; a fonte Sites foi sincronizada no commit `b3914d074793e0d13e8fab00c851debbe167dbd7`; versão 112 e deployment `appgdep_6ada1a55b3448191b8ded7030c05209e` concluíram com `succeeded`, preservando a URL pública.

## Diagnóstico do workflow Sites no Windows (2026-10-22)

Falhas repetidas foram reproduzidas e localizadas em duas camadas do wrapper. Primeiro, o helper instalado do Sites monta `cmd.exe /d /s /c` com cada argumento do `npm run build` entre aspas; nessa forma, o Windows procurou `npm-prefix.js` e `npm-cli.js` dentro do `node_modules` do checkout do Site e encerrou o build. A chamada compatível é `cmd.exe /d /s /c "npm.cmd run build"`, usada pelo wrapper do `npm ci`. Segundo, o wrapper convertia `archivePath` para `/c/...`, mas executa o empacotador com Node nativo; no Windows, esse caminho resolve para um diretório `c` na unidade atual, não para o caminho de arquivo original. O pacote oficial funcionou com o caminho Windows original e `C:\Windows\System32` priorizado no `PATH`, que contém o `tar.exe` nativo.

**Correção local:** branch `codex/fix-sites-publish-windows`; substitui a chamada de build no Windows pela forma compatível, remove a conversão MSYS do caminho do arquivo, prioriza o `tar.exe` nativo e remove do processo filho variáveis de lifecycle npm herdadas do `npm run` externo, preservando configurações gerais do npm. O helper instalado não foi editado. **Verificação local (2026-10-22):** `node --check scripts/run-sites-workflow.mjs` e `git diff --check` passaram; `cmd.exe /d /s /c npm.cmd run build` concluiu o build Vinext no checkout Sites preservado; `package-site.mjs` gerou e validou um arquivo de 744.068 bytes usando caminho Windows absoluto e `C:\Windows\System32\tar.exe`. O arquivo diagnóstico foi criado fora do checkout. **Pendente:** integrar a branch e fazer um publish real pelo wrapper corrigido; não houve push nem publicação desta correção.

## Alinhamento do carregamento de contas (2026-10-22)

O estado "Carregando contas…" agora usa padding horizontal e altura mínima iguais aos itens da lista, alinhando o spinner/texto com o conteúdo das contas; no mobile aplica o mesmo recuo compacto das linhas. **Verificação:** build Vinext e git diff --check passaram. Mudança local, sem publicação.

## Escopos da conta como fonte de autorização OAuth (2026-10-22)

**Comportamento esperado definido pelo usuário:** o acesso começa pelo cadastro do e-mail ativo no painel; scopes marcados para esse e-mail determinam os recursos disponíveis. A página OAuth apenas informa essas permissões e coleta o aceite dos Termos/Aviso; o `scope` recebido do cliente não é um pedido do usuário nem deve exigir correspondência exata com os checkboxes do painel.

**Correção nesta branch:** GET e POST de `/oauth/authorize` calculam o grant a partir de `oauth_user_scopes` para o e-mail autenticado, limitado aos scopes suportados pelo cliente. Scopes habilitados são concedidos mesmo se o cliente pedir uma combinação diferente; scopes desativados são omitidos e não bloqueiam os demais. Quando o grant difere do pedido, o callback declara `scope`; o authorization code e a resposta do token usam o grant efetivo. Contas sem scopes habilitados para o cliente recebem uma mensagem clara. A validação de cada ferramenta, troca do código e refresh continua conferindo o scope específico e a permissão atual, então não há ampliação de acesso além dos controles do painel.

**Verificação local (2026-10-22):** testes focados de OAuth e contrato/renderização passaram (38/38); `npm test` passou com build Vinext e 11/11 testes de renderização; `git diff --check` passou. Os testes confirmam que um scope desativado é omitido dos grants sem bloquear os demais e que rota GET/POST usa as permissões cadastradas. Ainda não é teste end-to-end no ChatGPT. Após merge/publicação, testar `service25` no cliente: autorizar sem `knowledge:write`, confirmar Movidesk e `knowledge:read`, e verificar que importação continua negada. Nenhuma permissão ou token de produção foi alterado nesta implementação local.

**Adendo de smoke aprofundado (2026-10-22):** foram acrescentados cenários para escopos desconhecidos enviados pelo cliente, desativação independente de `offline_access`, mensagens de escopo legíveis no conteúdo MCP e segurança ASCII das descrições em `WWW-Authenticate` para `invalid_token`, `insufficient_scope` e aceite de termos pendente. O conteúdo MCP mantém português acentuado; apenas o valor do cabeçalho HTTP usa texto ASCII equivalente, evitando falhas de codificação em clientes Fetch/Workers.

**Verificação atualizada:** a suíte completa do MCP passou com 136/136 testes (`tsx --test tests/*.test.ts tests/*.test.mjs`); `npm test` passou (build Vinext e 11/11 testes de renderização); `npm run validate:semantic-catalog` passou (13 categorias). O ESLint direcionado passou nos cinco arquivos de autorização e testes afetados. Smokes HTTP locais em `localhost:3106` confirmaram metadados OAuth (200), rejeição de pedido OAuth inválido (400), pedido sem PKCE (400), scope não suportado (400), pedido válido redirecionado ao gate de login (302) e `/mcp/` sem token (401) com `WWW-Authenticate` ASCII e `resource_metadata`. O servidor local foi encerrado sem warning de caractere não ASCII no cabeçalho. `npm run lint` global ainda falha com 42 erros/6 avisos distribuídos pelo componente, principalmente regras de navegação, effects React e `no-explicit-any`; esses problemas estão fora dos arquivos desta correção e não foram alterados. Não houve teste autenticado no ChatGPT, push, merge nem publicação; comportamento live permanece não verificado.

## Revisão e compactação da página GPT Action (2026-10-22)

A rota `/action` foi reorganizada para seguir o padrão compacto das páginas administrativas: título H1 contextual, blocos com menor espaçamento, schema fechado por padrão com opção de visualizar, valores copiáveis que podem ser selecionados integralmente e feedback acessível quando a cópia falha. O retorno à home usa navegação interna Next. A tela informa de forma dinâmica se `OAUTH_GPT_ACTION_CLIENT_SECRET` está configurado, sem enviar nem renderizar seu valor; quando ausente, orienta a configurar o segredo nos segredos do Sites e repetir o mesmo valor no editor.

A revisão do fluxo confirmou: OpenAPI 3.1 parseável, servidor e rotas do Site corretos, operações GET somente leitura em `/api/tickets` e `/api/ticket-content`, scope `movidesk:read`, authorization/token URLs corretas, Authorization Code sem PKCE para `movidesk-gpt-action`, e endpoint de token que lê credenciais do corpo `application/x-www-form-urlencoded`. A página agora orienta esse método de envio e distingue a configuração da GPT Action do MCP. O callback é gerado pelo editor do GPT e deve ser usado no cadastro OAuth, conforme aceitação do cliente no servidor.

A documentação oficial atual de GPT Actions informa que a configuração OAuth pede Client ID, Client Secret, URLs de autorização/token, scope e método de troca do token; também orienta validar a Action no Preview ([OpenAI Help Center](https://help.openai.com/en/articles/9442513-configuring-actions-in-gpts)). O runtime conserva a compatibilidade existente: exige o secret configurado quando presente; esta revisão não alterou credenciais, OAuth, schema publicado ou Site. **Validação local:** `npm test` passou com build Vinext e 13 testes de renderização/contrato, incluindo parse real do YAML e alinhamento entre editor, scope, endpoints e comportamento sem PKCE. A validação autenticada no editor do GPT e uma chamada no Preview ainda não foram possíveis nesta alteração local; nenhuma publicação foi feita.

## Revisão da página de configuração MCP (2026-10-22)

A rota `/mcp` está ativa e renderiza as instruções após a autenticação; o endpoint de ferramentas é atendido separadamente por `POST /mcp`. A revisão encontrou orientações desatualizadas: a página dizia que a barra final era obrigatória embora o Worker normalize `/mcp` e `/mcp/`; a lista omitia `knowledge_search`; e os scopes visíveis não incluíam `feedback:write` e `offline_access`, embora o bloco de referência já listasse feedback. Corrigido o conteúdo, com `knowledge:write` identificado como opcional segundo as permissões da conta.

A página foi compactada no padrão da GPT Action, com a lista extensa de ferramentas e os parâmetros técnicos recolhidos por padrão. A lista foi comparada aos registros do servidor (15 ferramentas). A cópia agora apresenta estado de sucesso/erro acessível, e o bloco técnico informa que serve apenas como referência, não como arquivo importável no ChatGPT. As operações MCP mantêm Authorization Code com PKCE S256; o metadata servido em `/.well-known/oauth-authorization-server` anuncia refresh e `offline_access`.

A referência de configuração do ChatGPT foi conferida no [OpenAI Help Center](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt), que orienta adicionar o servidor MCP remoto, configurar OAuth e aguardar a descoberta das ferramentas. **Validação local:** ESLint direcionado passou; `npm test` passou (build e 13/13 testes de renderização/contrato); suíte completa passou com 138/138 testes. A conexão no editor do ChatGPT e a publicação do Site permanecem sem validação nesta alteração local.

## Navegador de banco: índice de expressão (2026-10-22)

A falha `invalid_response` exibida no catálogo foi rastreada ao formato legítimo de metadados do índice `source_record_movidesk_protocol_idx`, criado pela migration `20261022120000_add_movidesk_protocol_search.sql`. A consulta da RPC agrega colunas de índices via join em `pg_attribute`; índices cujas chaves são expressões não têm coluna associada, então `jsonb_agg` produz `null`. O parser aceitava apenas arrays e por isso descartava a resposta inteira. O parser agora trata esse `null` específico como lista vazia, que a interface já apresenta como “Expressão/colunas especiais”.

Na mesma revisão, removidos os dois painéis internos de acesso e o link “Painel de controle →” no cabeçalho de `/admin/database`; o texto explicativo e o retorno ao acesso permanecem. **Estado:** correção e teste de regressão locais; publicação e confirmação live ainda não realizadas.

## Navegação de retorno do painel de feedback (2026-10-22)

O link “Voltar ao acesso” em `/admin/feedback` usa agora uma navegação HTML completa (`<a href="/">`) em vez da navegação client-side do Next. Isso força a passagem pelo roteamento do Sites para a página inicial protegida por autenticação do ChatGPT; o link apenas com client navigation era suspeito de não reaplicar o contexto de identidade fornecido pela plataforma. Teste de contrato verifica que o link permanece apontando para `/` e usa navegação completa. Alteração local; comportamento hospedado depende de publicação e validação no browser.

## Padrão do controle de expansão do feedback (2026-10-22)

Os grupos de eventos agora mostram o estado recolhido/expandido no mesmo botão quadrado “+ / −” usado nos cartões do painel de controle. O botão externo da linha continua acionando a expansão e mantém `aria-expanded`/`aria-controls`; detalhes e carregamento sob demanda permanecem intactos. Contrato de renderização cobre os sinais e atributos. Alteração local, sem publicação.

O cabeçalho isolado “Feedback da Íris” foi removido da tela; a navegação de retorno e os títulos das seções seguem presentes. O teste de renderização confirma sua ausência.

Revisão visual adicional: as seções agora usam os rótulos curtos em caixa alta do painel administrativo; os quatro resumos deixaram de ser cartões aninhados; grupos e eventos seguem listas com divisórias discretas, mantendo as ações e os detalhes expansíveis. Sem alterações nos contratos das APIs ou nos fluxos de moderação. Testes de renderização/build locais; publicação não realizada.

O link “Voltar ao acesso” em `/terms` também foi trocado de navegação client-side para `<a href="/">`, para recarregar a página inicial pelo Sites com o contexto de autenticação. Teste de renderização cobre esse retorno; produção permanece sem confirmação até publicar.

**Diretriz visual para nomes de ferramentas:** painéis administrativos exibem primeiro o título amigável da ferramenta e, ao lado, o identificador MCP completo em cinza discreto. A lista de erros recentes, uso e latência segue esse padrão, com mapeamento para todas as ferramentas registradas. A regra normativa está em `mcp/movidesk/AGENTS.md`.

O gráfico “Uso por ferramenta” foi reorganizado em duas linhas por ferramenta: nome amigável/técnico e contagem com `calls` acima; abaixo, sucesso e latência alinhados à esquerda, barra central e total de erros à direita. Em telas estreitas os erros permanecem visíveis e a grade comprime os espaços de forma responsiva.

O gráfico “Ferramentas com maior latência” segue a mesma hierarquia: nome amigável/técnico e quantidade de medições acima; P95/P50 alinhados à esquerda e faixa comparativa à direita. A grade mantém a faixa legível em telas estreitas. Verificação da atualização: teste de renderização e build Vinext; alteração local, sem publicação.

## Consolidação da documentação em `/docs` (2026-11-27)

As instruções da GPT Action, configuração MCP, Termos de Uso e Aviso de Privacidade foram reunidas na rota `/docs`, com âncoras `#action`, `#mcp`, `#terms` e `#privacy`. A página inicial e o consentimento OAuth agora apontam para a documentação consolidada. Para preservar o contrato anterior, termos e privacidade continuam acessíveis sem sessão; instruções Action/MCP exigem identidade autenticada pelo ChatGPT. `BETA_TERMS_VERSION` e o texto legal foram mantidos. As antigas páginas viraram aliases com redirect para a âncora correspondente; `GET /mcp` redireciona para as instruções e `POST /mcp` continua sendo o endpoint MCP do Worker, sem alteração no protocolo.

**Validação local:** build Vinext e testes de renderização/contrato cobrem seções, links, proteção e aliases; suíte completa, ESLint direcionado e `git diff --check` foram executados nesta worktree. A implementação está isolada na branch `codex/docs-route-consolidation-20261127`, baseada em `e9e3a92`; não houve commit, push, merge ou publicação no Sites. Revisar o resultado antes de integrar/publicar.

## Ambientes Sites para homologação e produção (2026-11-27)

Decisão vigente solicitada pelo usuário: Homologação e Produção devem executar a mesma fonte funcional. A Homologação recebe primeiro alterações solicitadas após as verificações; somente o Revisor, após revisão e pedido explícito de merge, pode mesclar a PR e publicar em Produção o SHA integrado confirmado em `main`. Push sem merge não atualiza Produção.

Produção é o Site `Íris MCP`, project ID `appgprj_6a7e4b46e0488191bf0e58066ab738d6`, URL canônica atual `https://beta-mcp.thngrns.chatgpt.site`, manifesto `.openai/hosting.json`; após a PR #61 integrar-se à `main` no SHA `fad117a3cbf27498969759f0a40e5c93bd2f2136`, foi publicada a versão 117 em 2026-11-27. Deployment `appgdep_6b09a4c13cd48191b29203bf8814519c` (`succeeded`), fonte Sites `efea0ca16bffee552526c87c1eef497dccf5b3b8`; a audiência permaneceu pública. Sites confirmou a URL canônica atual em `get_site`; smokes no novo host: `/`, discovery OAuth e protected-resource retornaram 200, e `POST /mcp/` sem bearer retornou 401. Os metadados usam o issuer e resource do novo host. Isso valida roteamento e desafio OAuth, não chamada autenticada de ferramenta. Homologação é `Íris MCP — Homologação`, project ID `appgprj_6b0979d5f1e081918325fab3e8b962c6`, URL `https://beta-mcp-homolog.thngrns.chatgpt.site`, manifesto `mcp/movidesk-environments/homolog/.openai/hosting.json`. v2 publicada em 2026-11-27 com fonte `d7ebd79bf043b3ea02d7ae553c8e72c34cf165d2`, deployment `appgdep_6b0981067b6881919b7efa493d88e7d3` (`succeeded`). O projeto está público e separado de Produção.

**Atualização do endpoint canônico (2026-11-27):** a URL do projeto Sites de Produção foi atualizada para `https://beta-mcp.thngrns.chatgpt.site/`. Referências ativas nas instruções MCP/GPT Action, configuração do plugin e skills foram alinhadas; versões de metadata do plugin e skills e o pacote `iris-web.zip` foram atualizados. Nenhuma lógica de OAuth foi modificada: issuer e resource continuam derivados da origem recebida pelo runtime. O smoke na URL canônica confirmou raiz e metadados OAuth com HTTP 200 e desafio `POST /mcp/` sem bearer com HTTP 401. `npm test` passou (build e 19/19 testes de renderização/contrato); validadores Íris passaram (21 skills e 26 casos de roteamento). Tokens da origem antiga não migram e precisam de reconexão. Esta atualização ainda aguarda PR/revisão antes de qualquer publicação em Produção.

**Homologação do domínio canônico (2026-11-27):** versão 3 publicada no Site público `appgprj_6b0979d5f1e081918325fab3e8b962c6`; deployment `appgdep_6b09ca08bfac8191b64e3b6c514d81b8` (`succeeded`), commit de fonte Sites `a62dd4f083d1e0c376d0b94593c53839f5251c7c`. Build Vinext concluiu; `iris-web.zip` e referências de conexão usam o novo domínio de Produção. Smokes dos dois hosts confirmaram raiz, discovery OAuth e protected-resource em 200, e `/mcp/` sem bearer em 401 com challenge do host correspondente. Não houve chamada autenticada de ferramenta. A atualização em Produção continua aguardando revisão da PR pelo agente Revisor e publicação do SHA integrado em `main`.

Os dois Sites têm OAuth, tokens, permissões e D1 independentes. Segredos de runtime não são copiados: Homologação ainda precisa de seus próprios `MOVIDESK_TOKEN`, `SUPABASE_URL` e `SUPABASE_SECRET_KEY` para smokes completos; `OAUTH_MASTER_EMAILS=matheusgregoviski@gmail.com` está configurado para inicializar a conta master daquele D1. Smokes live de Homologação v2: `/` 200, `/docs` 200, discovery OAuth 200, protected-resource 200, `POST /mcp/` sem bearer 401 com challenge correto. Isso valida deployment e roteamento, não operações autenticadas com Movidesk/Supabase.

Durante o bootstrap foi corrigido `scripts/run-sites-workflow.mjs`: no Windows, `process.env` expõe PATH como `Path`, e acessar apenas `environment.PATH` descartava o caminho do Git para o subprocesso. `scripts/windows-env.mjs` agora atualiza a chave de PATH sem depender de caixa. Os testes de ambiente e sincronizador Sites passaram (6/6); suíte MCP 150/150; `npm test` concluiu build e 19/19 testes de renderização. A origem gerenciada de Homologação foi criada com fonte `4c31865aa972d6bf1dc5fd25d7ce1bc3e61a11e9`. Produção não foi alterada nem publicada nesta tarefa.

### Governança de merge e publicação em Produção (2026-11-27)

Atualização da decisão de ambientes: somente o agente Revisor pode mesclar PRs e publicar o Site MCP de Produção. Antes do merge, deve concluir revisão independente e verificar checks/conflitos; imediatamente antes do deploy, revisar/revalidar que o SHA integrado na `main` é exatamente o conteúdo aprovado e confirmar manifesto, projeto e audiência; depois executar smoke. Implementadores validam e publicam em Homologação e entregam PR/evidências ao Revisor. Push sozinho não autoriza merge ou Produção. Ver [`AGENTS.md` raiz](../../AGENTS.md), [`AGENTS.md` do Revisor](../../revisor/AGENTS.md) e [`docs/components/sites.md`](../../docs/components/sites.md). Nenhuma PR foi mesclada nem Produção publicada por esta atualização documental.

### Correção do advisory crítico de React Server Components (2026-12-01)

Na PR #69, `react-server-dom-webpack` foi atualizado de `19.2.6` para `19.2.9`, versão corrigida para o RCE crítico em React Server Components e o DoS em Server Functions. Como a versão `19.2.9` declara `react` e `react-dom` `^19.2.9` como peer dependencies, ambos também foram alinhados de `19.2.6` para `19.2.9`; nenhum outro pacote foi atualizado. `npm audit` no pacote MCP confirmou zero advisories críticos; permanecem 31 grupos de severidade alta, moderada ou baixa no grafo completo de desenvolvimento, fora do escopo desta correção. Após a atualização, `npm test` passou com build Vinext e 19/19 testes de renderização; a suíte MCP passou 152/152; `npm run validate:semantic-catalog` passou (13 categorias); `git diff --check` passou. Merge e publicação não ocorreram.

### Sincronização segura e URLs específicas por ambiente (2026-12-01)

A PR #67 (`feat(sites): tornar homologação o alvo explícito`) adicionou comandos de destino fixo e proteções no sincronizador. Durante a revisão, foi identificado que o código dos painéis MCP/GPT Action mantém URLs explícitas de Produção: sincronizar o runtime sem adaptação faria o Site de Homologação exibir links de Produção. A branch registra os hosts por ambiente em `scripts/sites-environments.mjs`, reescreve a origem apenas nos arquivos da aplicação (`app/`) ao sincronizar Homologação e informa destino/URL no workflow. O wrapper bloqueia caminhos de pacote já ocupados por symlink, inclusive quebrado; restringe o helper ao cache versionado do plugin Sites e exige os helpers de build/empacotamento ao lado; valida que um `build-site.mjs` enviado em `commands` é exatamente o helper dessa instalação; e remove variáveis de lifecycle npm antes de `npm ci` e do helper. O contrato oficial permite verificações e builds adicionais como listas argv fornecidas pelo chamador; elas não são sandbox, e as demais variáveis de ambiente continuam herdadas. O caminho do helper é vinculado à instalação local, mas não tem hash fixado. O manifesto Sites guarda `project_id`, não o domínio; se Sites mudar um domínio, a tabela precisa ser atualizada e os painéis precisam ser smoke-checked. A PR #67 foi integrada por squash em `main` no commit `117c1d0a39c3d3d3f9f03a92a33f88cb46288584` e o estado integrado foi publicado em Produção. A falha de importação de `realpathSync` no sincronizador foi corrigida antes do merge; a suíte de scripts passou 6/6. O build Vinext concluiu, e o Site público `https://beta-mcp.thngrns.chatgpt.site` recebeu a versão 118 no deployment `appgdep_6b0f1299741c819185feb74b31e2c855` (`succeeded`), a partir do commit-fonte Sites `8aaa88473f853848496a2e321d306b3c74a12e8a`. Smokes pós-deploy: raiz, metadados OAuth/OpenID e protected-resource retornaram 200; `/mcp/` sem bearer retornou 401 com challenge para o protected-resource desse host. A auditoria do grafo instalado ainda reportou advisories transitivos, documentados no dossier do Revisor; não houve mudança de dependências nesta PR.

Verificação direta de Sites em 2026-12-01: Produção continuava ativa e pública na versão 118, deployment `appgdep_6b0f1299741c819185feb74b31e2c855` (`succeeded`), com revisão de ambiente 15. O inventário de nomes incluía `MOVIDESK_TOKEN`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `OAUTH_MASTER_EMAILS`, `FEEDBACK_CAPTURE_ENABLED` e `MCP_V2_SPIKE_ENABLED`; os valores dos segredos não foram consultados nem registrados. Homologação continuava ativa e pública na versão 3, deployment `appgdep_6b09ca08bfac8191b64e3b6c514d81b8` (`succeeded`), revisão de ambiente 1; o único nome listado era `OAUTH_MASTER_EMAILS`. Portanto, Homologação não tinha os nomes `MOVIDESK_TOKEN`, `SUPABASE_URL` e `SUPABASE_SECRET_KEY` no inventário consultado e não estava pronta para smokes dessas integrações. A consulta verificou configuração declarada, não a validade de credenciais. Nenhuma variável ou publicação foi alterada nesta verificação.


## Painel de usuários: expansão inicial e fundo ao rolar (2026-12-01)

A seção “Equipe Íris” abre automaticamente em `/admin/users` e carrega a lista ao montar a tela. As demais seções continuam recolhidas e carregadas sob demanda; fechar/reabrir a equipe cancela/limpa a consulta e dispara nova carga, sem chamada duplicada no clique. O layout do shell administrativo da rota foi ajustado para fluxo vertical, overflow visível e fundo fixo, evitando o recorte do gradiente ao rolar páginas longas. A mudança visual não altera contratos de API, permissões, OAuth ou dados.

**Verificação e Homologação:** build Vinext no checkout oficial Sites passou em 2026-12-01. A sincronização fixa de Homologação confirmou 94 arquivos copiados, nenhuma remoção e 10 URLs adaptadas para `https://beta-mcp-homolog.thngrns.chatgpt.site`. Versão 6, fonte Sites `7c17c6acc951d3b6045a9ce68ceae8e7b5de160e`, deployment `appgdep_6b0f573df05481919d4fc68fddfd6de5` concluído com `succeeded`; audiência pública e URL de Homologação preservadas. Suíte de testes não executada; a inspeção visual em browser ainda não foi feita. Produção não foi alterada; alteração aguarda PR/revisão do agente Revisor.


## Consolidação de Banco de dados e Feedback no painel (2026-12-01)

As telas administrativas Banco de dados e Feedback e autodiagnóstico foram incorporadas a /admin/users como acordeões, inicialmente recolhidos e com carregamento sob demanda. Ao fechar cada seção, seus componentes desmontam; requisições de leitura são canceladas quando possível. O painel de controle continua sendo a superfície administrativa única na navegação inicial. Os caminhos antigos /admin/database e /admin/feedback permanecem como aliases de compatibilidade e redirecionam, respectivamente, para /admin/users#database e /admin/users#feedback; as APIs administrativas existentes e suas proteções não foram removidas.

**Verificação e Homologação:** build Vinext passou; a lista de rotas de página contém apenas /admin/users para as telas administrativas, mantendo /api/admin/database/preview, /api/admin/database/schema e /api/admin/feedback. As respostas HTTP ao vivo dos caminhos antigos foram 307 para os acordeões correspondentes. Home e /admin/users redirecionaram a /signin-with-chatgpt sem sessão, conforme esperado. A versão 7 foi publicada no Site público de Homologação https://beta-mcp-homolog.thngrns.chatgpt.site, deployment appgdep_6b0f5cca14c8819191f362ba23b09e66 (succeeded), fonte Sites 6a6aaf6cef7d4af75206d97c4f4d981cf1c1f864. Testes automatizados não foram executados nesta tarefa. A PR #72 permanece aberta, pendente da revisão do agente Revisor; Produção não foi alterada.


## Continuidade do gradiente no painel administrativo (2026-12-01)

A tela longa de /admin/users revelava a cor sólida do body após o shell terminar, interrompendo visualmente o fundo. O gradiente agora pertence ao body com attachment fixed, e o shell administrativo fica transparente; as demais telas mantêm seus próprios fundos. Build Vinext e git diff --check passaram. Inspeção visual autenticada na Homologação confirmou body com camadas radiais fixas, shell transparente e conteúdo mais curto que o documento sem faixa sólida entre ambos. A correção foi publicada na Homologação v8, deployment appgdep_6b0f60a649c481918870c15936ad58ba (succeeded), fonte Sites fd4f3d381452f6d5738a7e07f026eda0686b65ce. Testes automatizados não foram executados. Produção permanece inalterada; a PR #72 segue para revisão do agente Revisor.

### Aditivo da revisão e correções da PR #72 (2026-12-01)

A revisão do head original `2a533d908591a5b43823a744ee9cff2e513f12c2` reproduziu um erro de tipo em `loadingSections`: o estado declarava `Record<AdminSectionKey, boolean>`, mas não inicializava as seções `database` e `feedback`. A correção acrescenta ambas as chaves. Também foram ajustados os efeitos de carregamento que o ESLint apontou nos três componentes administrativos, adiando a chamada inicial com `queueMicrotask` e cancelando tarefas/requisições no cleanup; ao selecionar `record_chunk`, o navegador de banco limpa diagnóstico e estado de carregamento sem emitir consulta de página. A mudança preserva expansão inicial da equipe, carregamento sob demanda dos acordeões, cancelamento ao desmontar e contratos de API.

**Verificações locais:** `npm test` passou com build Vinext e 19/19 testes de HTML renderizado; ESLint passou nos três arquivos alterados; `git diff --check` passou. O `tsc --noEmit --incremental false` completo ainda retorna diagnósticos preexistentes reproduzidos também no baseline atual de `main`; o erro TS2345 específico das duas chaves ausentes deixou de ocorrer. A suíte completa de lint continua contendo erros preexistentes fora dos três arquivos alterados. Isso não equivale a typecheck ou lint integral aprovados.

**Homologação:** o build do checkout-fonte oficial Sites passou e o pacote contém `dist/server/index.js` e `.openai/hosting.json`. O commit-fonte Sites `d379261bce41e5f806d1ff7d45e52e692184f92f` foi salvo como versão 9 e publicado no deployment `appgdep_6b0f73f5f9888191b943ce3427bf9ff5`; status `succeeded`, URL `https://beta-mcp-homolog.thngrns.chatgpt.site`, audiência pública preservada. Smokes sem sessão: `/admin/database` e `/admin/feedback` retornaram 307 para seus respectivos fragmentos de `/admin/users`; `/admin/users` redirecionou para login; `/api/admin/database/schema` retornou 401; `/mcp/` retornou 308 para `/mcp`. Não foi feita sessão visual autenticada nem smoke autenticado de ferramentas; o inventário anterior de Homolog não incluía as credenciais Movidesk/Supabase.

Neste registro, o commit de código e a PR #72 ainda precisam ser confirmados no GitHub, assim como merge, verificação do SHA integrado e publicação em Produção. A publicação de Homologação não implica disponibilidade dessas integrações nem alteração de Produção.

### Conclusão de integração e publicação da PR #72 (2026-12-01)

A PR [#72](https://github.com/gmtth/beta-all/pull/72) foi integrada por squash em `main` no commit `3b9485273b3468c5c299cf031234cb82eb81f645`. Antes do merge, `loadingSections` recebeu `database: false` e `feedback: false`; os efeitos de carregamento nos três componentes administrativos foram ajustados para cancelar tarefas e requisições no cleanup; selecionar `record_chunk` limpa diagnóstico/carregamento sem enviar consulta de página. O diff remoto preservou as 11 superfícies originais da PR, sem regravação integral por normalização de linhas.

Produção (`appgprj_6a7e4b46e0488191bf0e58066ab738d6`) recebeu a versão 120 (`appgprj_6a7e4b46e0488191bf0e58066ab738d6~appgver_57388148f3688191a91f4e31426c3520`) no deployment `appgdep_6b0f7749bb18819182b7bb9f27bb4366`, status `succeeded`, revisão de ambiente 15 e audiência pública preservada. O commit-fonte Sites `7dd0f1d164b957de570572ba65df24fd2f4718ea` foi sincronizado do SHA GitHub integrado. O build Vinext listou `/admin/users` e as APIs administrativas; os dois caminhos antigos deixaram de ser páginas e seguem como redirects.

Smokes sem sessão: discovery OAuth, OpenID e protected-resource retornaram 200; a raiz e `/admin/users` redirecionaram para login; `/api/admin/database/schema` e `POST /mcp/` retornaram 401, com challenge MCP apontando para os metadados de Produção. `/admin/feedback` redirecionou para `/admin/users#feedback`. A primeira requisição a `/admin/database` redirecionou para login; leituras repetidas, com e sem query de cache, retornaram 307 para `/admin/users#database`, também confirmado em Homologação. A variante com barra final canonizou para o caminho sem barra. Não foi feita inspeção visual autenticada nem chamada autenticada a ferramentas. O typecheck e o lint completos continuam com diagnósticos preexistentes fora dos arquivos ajustados, conforme o aditivo de revisão acima.

## Auditoria inicial da Fase 7–8 do Projeto Íris (2026-12-02)

O inventário do Worker MCP identificou duas operações persistentes: `knowledge_import_movidesk_ticket` grava na base interna uma representação sanitizada do chamado explicitamente solicitado; `iris_record_feedback` grava um evento de feedback/autodiagnóstico sanitizado. Ambas usam OAuth com scopes próprios e não alteram tickets no Movidesk. As ferramentas de leitura do Movidesk permanecem sem mutação; as operações de checklist e QA do ClickUp estão fora deste Worker e precisam ser avaliadas na superfície do conector/plataforma correspondente. A escrita direta no Movidesk segue proibida pelo contrato normativo; este trabalho não amplia permissões nem realiza gravação real.

Foi adicionada regressão direta para `iris_record_feedback` em `tests/feedback-tools.test.ts`: scope e identidade OAuth; sanitização de PII; rejeição de origem não permitida ou inferência sem confirmação antes de autorizar/gravar; challenge `insufficient_scope`; duplicidade idempotente; falha segura de persistência. A suíte combinada de feedback, importação de conhecimento, elicitação, ferramentas Movidesk, OAuth, catálogo semântico e contrato/renderização passou com **114/114 testes**, zero falhas, cancelamentos ou skips, em 23,05 s; ESLint direcionado ao novo arquivo e `git diff --check` também passaram. Nenhum cliente remoto, banco real, ticket ou ambiente de produção foi usado. O plano canônico recebeu o inventário e os limites de enforcement em `docs/plans/iris-evolution.md`, seção 4.1.

## Fase 7–8 — confirmação das gravações internas (2026-12-02)

**Decisão do usuário:** `knowledge_import_movidesk_ticket` e `iris_record_feedback` devem operar automaticamente, sem elicitação ou interação direta adicional. A decisão não amplia escopos nem remove os critérios já existentes: importação apenas para o chamado pedido explicitamente; feedback apenas com sinal explícito do usuário ou autodiagnóstico baseado em resultado observado; autorização OAuth, sanitização e a feature flag do feedback permanecem. `user_confirmed` no schema de feedback valida inferência do sinal e não representa confirmação da própria gravação. A elicitação vinculada ao payload segue reservada às alterações diretas futuras no Movidesk, conforme a decisão anterior sobre essa superfície.

**Auditoria do fluxo:** as duas ferramentas validam o payload antes de gravar e revalidam autorização OAuth no backend; importação requer `movidesk:read` + `knowledge:write`; feedback requer `feedback:write`, identidade OAuth válida e `FEEDBACK_CAPTURE_ENABLED=true`. Os tool descriptions orientam o uso; não há prova backend da intenção linguística do usuário na chamada. Isso é uma limitação de enforcement da origem/intenção, mas não será resolvida com elicitação para esses dois caminhos por decisão expressa acima. A captura de feedback continua fechada quando a flag está ausente/desligada; o novo teste verifica que nesse estado o store não é chamado. A elicitação não é requisito de aceite para estas gravações internas.

**Verificação desta continuação:** os quatro arquivos focados (`feedback-tools`, `knowledge-tools` e os dois testes de elicitação) passaram com **33/33 testes**. A suíte combinada de feedback, conhecimento, elicitação, ferramentas Movidesk, OAuth, catálogo semântico e contrato/renderização passou com **115/115 testes**, zero falhas/cancelamentos/skips em 22,57 s. ESLint direcionado e `git diff --check` passaram. Testes usam stores/clientes simulados; nenhum cliente remoto, banco real, ticket ou Produção foi usado. Esta decisão e a distinção de escopo estão no plano canônico, seção 4.1.

## Fase 7–8 — limite da superfície ClickUp (2026-12-02)

Foi feita somente inspeção do catálogo de ferramentas do conector ClickUp conectado nesta sessão: existem operações dedicadas de criação/atualização de tarefas e comentários, além de `clickup_execute_operator`. `clickup_get_operators` listou 52 grupos/modelos habilitados, incluindo `task.create_many` e `task.update_many`; não foi localizado operador com nome específico de checklist. As descrições de criar/atualizar tarefa e comentário não especificam prévia/aceite transacional; a exigência de escolher uma lista ao criar tarefa é somente resolução do destino. Confirmação nativa eventualmente aplicada pelo host não é observável no catálogo. Isso comprova caminhos genéricos de escrita, mas não comprova permissões por objeto, entitlements do workspace ou comportamento em outras sessões/clientes. Nenhuma tarefa, comentário, checklist, workspace ou usuário foi lido ou alterado. O Worker MCP não consegue impor controles nesses caminhos; resta decidir se as escritas devem ser roteadas por superfície controlada ou se o conector direto permanece disponível com esta limitação documentada. O plano canônico registra esse limite na seção 4.3.

## Correção dos comandos canônicos de teste (2026-12-02)

A revisão da PR #75 identificou que `tests/feedback-tools.test.ts` não aparecia nos comandos canônicos, embora já houvesse regressões diretas para `iris_record_feedback`. O arquivo foi incluído na verificação mínima, no comando de caracterização/combinado de `mcp/movidesk/AGENTS.md` e na lista do README raiz.

**Revalidação local:** a suíte documentada no README (incluindo `feedback-tools.test.ts`) passou com 117/117 testes; `vinext build` e `validate-semantic-catalog.mjs` passaram. Os testes usam doubles/fixtures; não houve chamadas a cliente remoto, banco real ou Produção. A PR não reporta checks de CI configurados.


## Identidade visual do portal MCP (2026-12-02)

O favicon do portal usa `public/iris-wireframe.svg`, wrapper quadrado 156×156 com o PNG Wireframe original embutido sem edição (156×144), centralizado por 6 px transparentes acima e abaixo. O PNG-fonte também fica em `public/iris-wireframe.png`; o manifesto de metadata aponta para o SVG. Os testes estruturais verificam a referência, o wrapper SVG quadrado, o conteúdo PNG Wireframe embutido sem alteração e a igualdade dos wrappers do plugin e MCP. O teste Node do portal não iniciou por ausência de `js-yaml`; `vinext` também não está instalado para o build completo, e nenhuma dependência foi instalada. A renderização real em navegador/cliente e o contraste em tema claro/escuro não foram homologados; nenhuma publicação ou atualização de Site foi executada.

## Produção após a PR #83 — 2026-12-03

A PR [#83](https://github.com/gmtth/beta-all/pull/83) foi integrada por squash no SHA `03bd77202494c75fb32000c11ad94f4d68b4edfb`. O runtime MCP foi sincronizado ao Site de Produção, que recebeu a versão 121, fonte Sites `682cd7a783296b3dbed9968ad915d8cb6b1d9f63`, deployment `appgdep_6b113e6acbec81918df541443a04b284` (`succeeded`), URL pública canônica preservada e revisão de ambiente 15. O pacote inclui o Wireframe SVG com fundo de marca e o PNG original intacto. Smokes sem sessão: metadados OAuth/OpenID/protected-resource 200; `/iris-wireframe.svg` 200; `/` e `/admin/users` redirecionam para autenticação (307); `POST /mcp/` sem bearer 401 com challenge apontando ao protected-resource de Produção. Não houve chamada autenticada a ferramenta, validação visual no cliente, sincronização do marketplace/plugin nem confirmação de instalação OAuth. A integração MCP nativa do Sites permanece `has_mcp: false`; as rotas customizadas Worker responderam nos smokes.

## Wireframe sem fundo — 2026-12-03

Por solicitação do usuário, o favicon do portal MCP e os ícones `composerIcon`/`logo` do plugin usam agora a imagem anexada `Wireframe.png` (170×159), copiada sem alterar pixels para `public/iris-wireframe.png` e `plugins/iris/assets/iris-brand/iris-wireframe.png`. Os wrappers SVG têm canvas transparente quadrado de 170×170, incorporam a imagem em tamanho natural e não adicionam retângulo/fundo colorido. O campo obrigatório `interface.brandColor` do plugin fica branco (`#FFFFFF`); os ícones coloridos das skills permanecem independentes. Testes estruturais foram ajustados para verificar tamanho, ausência de fundo SVG, PNG embutido idêntico à fonte e igualdade entre plugin e MCP. Build Vinext e empacotamento concluíram; a versão 122 foi publicada em Produção (deployment `appgdep_6b11caf0760c8191bcdf0147fea305c8`, fonte Sites `973ecb1b9518e2f4fdffd36f658db6cabd1f2922`), preservando audiência pública e revisão de ambiente 15. Smokes em produção: `/iris-wireframe.svg` 200, SVG transparente com PNG embutido; metadados OAuth/OpenID/protected-resource 200; `POST /mcp/` sem bearer 401 com challenge para o protected-resource canônico. Não houve chamada autenticada a ferramenta nem inspeção visual autenticada do portal.

## Normalização de texto visível — 2026-12-05

A mensagem de erro `supabase_rpc_unavailable`, exibida quando a API não encontra a função de importação, deixou de citar o nome interno do schema e passou a dizer “schema configurado”. O contrato técnico continua usando o schema Supabase atual; esta alteração é apenas de apresentação. Foi adicionada asserção para a mensagem, e as URLs sintéticas dos testes passaram de `beta.example` para `iris.example` em seis arquivos, sem tocar no endpoint real. Os comandos canônicos em `mcp/movidesk/AGENTS.md` agora incluem `tests/supabase-knowledge.test.ts`. Os testes MCP não foram executados porque `node_modules`/`tsx` não estão instalados nesta worktree; nenhuma dependência foi instalada nem publicação feita.

## Rótulo do alvo no painel de feedback — 2026-12-05

O painel administrativo agora apresenta o valor interno `beta` como “Íris” tanto na lista de termos identificados quanto nos detalhes do evento. Os valores persistidos, o enum `beta` e o contrato das ferramentas permanecem inalterados. Foi adicionada regressão estrutural em `tests/rendered-html.test.mjs` cobrindo os dois pontos de apresentação e a preservação do enum. A suíte e o build MCP não foram executados nesta worktree porque `node_modules` não está instalado; nenhuma dependência foi instalada e nenhuma publicação foi feita.

## Processos de trabalho — primeira fatia local (2026-12-03)

**Estado:** implementação na branch `codex/process-workflows-schema`, PR draft #85, agora sincronizada com `main`. As migrations `20261203130000` e `20261203140000` foram aplicadas ao Supabase de Produção em 2026-12-03 por pedido explícito. O runtime MCP desta feature ainda não foi publicado; a skill/plugin seguem sem merge nem sincronização do marketplace.

- O Worker registra `work_process_search` (`knowledge:read`) e `work_process_submit_proposal` (`knowledge:write`). A identidade do autor vem do principal OAuth validado e a escrita exige `userId`; o payload inclui idempotency key, mudanças estruturadas e revisão-base. A submissão não pede consentimento MCP adicional; o conteúdo permanece pendente até aprovação humana.
- A camada Supabase chama RPCs estreitas com `service_role`: busca lexical com escopo de cliente exato/fail-closed, submissão idempotente, listagem, ajuste de classificação/escopo e decisão. RLS fica habilitado e grants diretos são revogados. O Worker e as rotas validam OAuth ou papel master antes de acessar a chave de serviço.
- O painel dedicado `Processos de trabalho` está dentro do painel master. Lista propostas pendentes; permite corrigir `internal`/`shareable` e escopo de cliente e aprovar/recusar. O papel administrativo permanece master conforme o código atual.
- `knowledge:write` agora é descrito como permitindo importação solicitada de chamados e envio de propostas de processos. Os Termos/Privacidade locais foram atualizados e `BETA_TERMS_VERSION` mudou para `2026-12-03-v3`; essa versão exigirá novo aceite quando publicada.
- Verificação: `npm ci` instalou 531 pacotes na pasta MCP e reportou 31 advisories (14 altas, 16 moderadas, 1 baixa); nenhum `audit fix` foi executado. `npm run build` passou e incluiu `/api/admin/work-processes`. A suíte de testes não foi executada.
- Verificação Supabase: o CLI confirmou ambas as migrations em Local/Remote. Consulta remota somente leitura confirmou as sete tabelas com RLS e sem policies; as quatro RPCs públicas do backend executáveis apenas por `service_role`; a função interna de aplicação sem execução por `service_role`; e a fonte `work_processes` ativa. Nenhum registro/processo foi criado e não houve teste autenticado ponta a ponta.
- Limites: o diff scan do Codex Security não inicializou; o host rejeitou `C:\Users\mrg78\.codex\state` como diretório de saída substituível por outro usuário. A revisão manual foi limitada; não há resultado formal de scan nem validação integrada de autorização/fluxo.
- Revisão independente estática em 2026-12-03: build e `git diff --check` passaram. Foram encontrados quatro bloqueios/limites antes de publicar o Worker: a RPC checa `target_process_id` antes de preenchê-lo, impedindo mudanças em processos existentes; título de processo sem classificação/escopo pode atravessar o filtro de cliente aplicado aos itens; o painel não mostra conteúdo anterior em revisão/aposentadoria nem título da relação; e limites da ferramenta (até 30 × 4.000 caracteres) excedem o limite de 24.000 bytes da RPC, resultando em falha genérica. Detalhes e recomendações em [`infra/supabase/DOSSIER.md`](../../infra/supabase/DOSSIER.md#revisão-independente-da-primeira-fatia--2026-12-03). Nenhum desses pontos foi corrigido nesta revisão.
- A skill `iris-anl-processostrabalho` e o roteamento da Beta estão incluídos na branch/PR; cobrem consulta de itens aprovados e envio de propostas pendentes a partir de ensinamentos dos analistas. A skill ainda não foi sincronizada ao marketplace nem validada ponta a ponta. Critérios sintéticos estão em `plugins/beta/tests/processos-trabalho-acceptance.md`.
- Próximo: aplicar a migration `20261204100000_harden_work_process_proposals.sql` antes do runtime, validar build e regressões, e testar o ciclo autenticado em ambiente apropriado. Manter a PR em rascunho até a revisão do backend e do fluxo integrado.

## Remediação dos achados da PR #85 — 2026-12-04

As quatro correções estão no candidato da PR #85. A migration aditiva `20261204100000_harden_work_process_proposals.sql` carrega `target_process_id` antes da validação das operações, remove título de processo da busca lexical e do retorno (usa rótulo genérico), e entrega ao painel conteúdo da revisão-base e título do processo relacionado. Seu rollback `rollback/20261204100000_restore_work_process_proposal_rpcs.sql` restaura as funções anteriores e precisa ser coordenado com a versão anterior do runtime. O Worker limita propostas a 16.000 bytes UTF-8 antes de chamar a RPC de 24.000 bytes e apresenta erro explícito sem tentar gravar payload excedente. A skill agora orienta enviar a proposta ao painel assim que o esclarecimento produzir proposta coerente, sem pedir confirmação de escrita; sua descrição de ativação foi revisada e não exige ajuste. Revisões: skill `1`→`2`; pacote `1.0.39`→`1.0.40`.

**Limites do estado:** migration ainda não aplicada; build, testes de regressão, validação autenticada e revisão independente destas correções ainda não executados nesta etapa. A PR permanece draft; não publicar runtime nem marketplace antes de aplicar a migration e concluir validações. O bloqueio de leitura de títulos foi resolvido de forma conservadora: a busca não usa nem revela títulos de processo até existir classificação/escopo próprio para esses metadados.

## Estado da PR #85 após sincronização — 2026-12-05

A branch `codex/process-workflows-schema` foi atualizada com a `main` até `a933656ab7b7da23b80a2f5dcc573d7f105277df`; a sincronização preservou os quatro arquivos novos da `main` sem conflitos e `git diff --check` passou. A PR #85 saiu do rascunho e está aberta para revisão oficial; GitHub reportava `mergeable_state: clean`, sem checks de CI nem reviews registrados. A PR #89 é responsável pela reconciliação do caminho do plugin para `plugins/iris/`; este branch não duplica essa alteração. O merge de #85 aguarda esse trabalho e revisão oficial. O merge é reservado ao Revisor.

## Validação adicional da PR #85 — 2026-12-06

Foram adicionados 12 testes focados em `work_process_search`, `work_process_submit_proposal` e `SupabaseWorkProcessStore`, cobrindo escopos OAuth, normalização/filtro de cliente, autoria autenticada, propostas de atualização a processo existente, erro de payload excessivo, ocultação de erros brutos e mapeamento de `base_revision_content`/`related_process_title`. A suíte MCP combinada passou **99/99**; `npm test` concluiu build Vinext e **19/19** testes de renderização. ESLint dos três arquivos MCP alterados passou. Validadores do plugin passaram: **35/35** testes Python, 22 skills validadas e 30 cenários de roteamento; validação do catálogo semântico também passou. A migration `20261204100000_harden_work_process_proposals.sql` foi aplicada em Produção em 2026-12-06; `migration list` confirmou `20261204100000` em Local e Remote.

**Limites:** não houve chamada autenticada via MCP/Sites, avaliação conversacional no cliente nem publicação do runtime. A PR #89 fará a reconciliação do caminho `plugins/iris/`; a PR #85 não deve duplicá-la. O head atual da PR ainda precisa receber os testes e registros locais desta seção antes da revisão oficial. O Revisor mantém autoridade exclusiva de merge e publicação do Site MCP em Produção.

## Correção de colisões na chave de escopo por cliente — 2026-12-07

A PR #85 passa a codificar de forma reversível os rótulos de cliente em chaves compatíveis com o formato já aceito pelo banco (`[a-z0-9]+(-[a-z0-9]+)*`, até 120 caracteres). Espaços, pontuação e caracteres Unicode recebem tokens distintos, evitando que rótulos diferentes como `Cliente A/B`, `Cliente A B` e `Cliente A-B` acabem no mesmo escopo. Valores que excedem o limite são recusados sem truncamento; o painel mantém chaves legadas inalteradas quando o rótulo não foi editado. A rota administrativa valida a chave canônica recebida e os fluxos de busca/proposta usam o mesmo codificador. Foram removidos ainda um import não utilizado, um `any` e uma atualização de estado síncrona no efeito de carregamento.

**Verificação local em 2026-12-07:** build Vinext e **19/19** testes de renderização passaram; suíte MCP completa passou **171/171**; ESLint dos sete arquivos alterados passou; `git diff --check` passou. Os testes exercitam separação entre pontuação/separadores/acentos, decodificação legível, compatibilidade de formato e rejeição de chaves longas. Nenhuma migration foi criada ou aplicada para esta correção. A compatibilidade com registros legados reais, a verificação SQL remota e o fluxo autenticado no Supabase permanecem **não verificados** até a conexão planejada do Supabase CLI. Não publicar nem mesclar com base apenas nesses testes locais; repetir a checagem dos registros existentes e validação de integração quando o CLI estiver disponível.

**Evidência remota posterior, 2026-12-07:** depois de conectar a CLI v3.5.0 ao projeto Beta de Produção, `migration list --remote --workdir infra` confirmou 16/16 migrations alinhadas. A consulta SQL em transação somente leitura encontrou zero revisões e zero mudanças de propostas com `client_scope_key` não nula; nenhum valor de cliente foi retornado. Assim, não existem chaves legadas armazenadas que colidam com a nova codificação no estado atual. Isso remove o bloqueio de compatibilidade com dados existentes, mas não substitui a validação autenticada ponta a ponta após publicar o runtime.

## Fechamento da revisão da PR #85 e publicação pendente — 2026-12-07

A decisão do usuário em 2026-12-07 é integrar e publicar a PR #85 antes de tratar a PR #89. Essa decisão substitui o plano anterior de esperar pela reconciliação do caminho `plugins/iris/`; o histórico acima permanece registrado como contexto da época. Antes da integração, foram concluídos build Vinext, 19/19 testes de renderização, 171/171 testes MCP, ESLint dos sete arquivos de código alterados, validadores do plugin (35/35 testes Python, 22 skills, 30 cenários de roteamento e catálogo semântico válido) e `git diff --check`. A migration continua aplicada e não há migration nova nesta PR. O `main` ainda não contém esta funcionalidade até a confirmação do merge. Depois da integração, publicar o runtime MCP preservando a audiência pública e validar os endpoints públicos; a autenticação MCP de ponta a ponta, a execução conversacional no cliente e o sync do marketplace/plugin permanecem verificações separadas e ainda pendentes.

## Reconciliação local de Processos de trabalho — 2026-12-07

A atualização de `origin/main` trouxe para a branch da PR #89 a capacidade aprovada na PR #85: `work_process_search` (`knowledge:read`), `work_process_submit_proposal` (`knowledge:write`), store/RPCs Supabase, rota e fila master de revisão, documentação legal e os testes correspondentes. A integração preserva o envio automático de propostas sem confirmação MCP adicional; propostas permanecem pendentes até aprovação/rejeição humana e a busca consulta somente conteúdo aprovado com escopo de cliente exato. `record_feedback` é o único nome ativo da ferramenta e usa `feedback:write`. `iris_record_feedback` não faz parte dos nomes ativos suportados.

O aceite OAuth usa agora o símbolo `IRIS_TERMS_VERSION` com o valor vigente `2026-12-03-v3`, alinhado ao texto de termos/privacidade da PR #85. O host MCP, scopes e esquema/perfis/dados Supabase `beta` foram preservados. As migrations recebidas são versões já presentes no histórico de `main`; nenhuma migration foi criada/aplicada durante esta reconciliação. Build, testes MCP, homologação, merge em `main` e publicação não foram executados nesta etapa.


## Dossier MCP — linhas anteriores substituídas — snapshot de 2026-12-07

O bloco abaixo preserva, sem reinterpretação, as linhas anteriores que a reconciliação desta branch substituiu ou removeu. Use o estado atual acima para decisões vigentes.

````markdown
- **Verificação do runtime — 2026-11-18:** Sites confirmou `Beta MCP`, versão 113, deployment `appgdep_6adaa8703b6881918a33d8220e18b5a3` (`succeeded`) e revisão de ambiente 14. O inventário contém `SUPABASE_URL` e `SUPABASE_SECRET_KEY`; o valor da chave secreta permanece oculto. Uma chamada autenticada e somente leitura a `knowledge_list_sources` retornou Movidesk, ClickUp e Documentos administrativos. Isso confirma a operação de listagem via MCP/Sites/Supabase, não a busca de conteúdo ou escrita. O metadado `has_mcp: false` refere-se ao vínculo MCP nativo do Sites; não invalida por si só a rota customizada `/mcp/` do Worker.
| Alta — bloqueador | Fechar autorização por conta, operação e ticket, e a identidade de autoria enviada ao Movidesk. | Definir quem concede cada permissão, quais tickets cada analista pode alterar e como mapear com segurança a identidade OAuth Beta para um `createdBy` permitido no Movidesk. A credencial de serviço compartilhada, isoladamente, não prova autorização por ticket nem autoria individual. |
**Decisão funcional registrada (2026-11-26):** usar elicitação MCP durante a chamada da operação. Depois de ler o estado atual, a Beta apresenta uma proposta contendo ticket, tipo de operação, campos/ação e conteúdo exatos. O servidor pede confirmação estruturada diretamente ao cliente MCP. Somente `accept` explícito autoriza prosseguir; `decline`, `cancel`, timeout, resposta malformada ou incapacidade do cliente de elicitar encerram a operação sem mutação. Após o aceite, o backend revalida identidade, scopes e permissão por operação, relê o ticket, aborta se o estado relevante mudou, executa uma única vez e consulta novamente para verificar persistência. Alteração da proposta exige nova chamada e nova elicitação. Confirmações nativas do host são proteção complementar; a Beta não usa página externa de aprovação neste desenho.
**Teste em produção autorizado pelo usuário (2026-11-27):** o usuário esclareceu que não quer criar homologação nem outro ambiente e autorizou testar a compatibilidade usando a produção já existente. Publicação verificada: Site público em `https://movidesk-oauth-proxy-pkce.thngrns.chatgpt.site`, versão 115, deployment `appgdep_6b095f532a1c8191a0ffd3261e44ece4`, revisão de ambiente 15; a rota experimental `/mcp-v2-spike` está habilitada por `MCP_V2_SPIKE_ENABLED=true`, mantendo `/mcp/` existente. O smoke com cliente real do SDK v2 listou 12 ferramentas (11 ferramentas somente de leitura e `mcp_v2_elicitation_probe`). A chamada do probe com token inválido foi recusada pela autorização; `/mcp/` sem autenticação continuou respondendo 401 com desafio Bearer. Em seguida, o usuário autorizou conexão experimental no ChatGPT. A lista de plugins passou a exibir o plugin de teste e OAuth foi concluído. A solicitação OAuth indicou o recurso MCP canônico `/mcp/`, embora a URL do plugin estivesse configurada como `/mcp-v2-spike`. A primeira chamada automática pelo conector retornou `INVALID_ARGUMENT` e “Teste recusado. Nenhum chamado foi alterado.”; depois, o usuário executou manualmente o teste no plugin e reportou status `UNAVAILABLE` com o erro literal `McpServerError: Cannot request input 'confirm' (elicitation/create): the request's client capabilities do not declare the required capability`. Segundo o resultado reportado, a confirmação não apareceu, nenhum ticket foi consultado, nenhum chamado foi alterado, nenhuma outra ferramenta Beta foi executada e nenhuma confirmação foi simulada. A resposta do cliente aponta que ele não anunciou a capacidade necessária, mas não demonstra sozinha se isso decorre de negociação, endpoint selecionado ou suporte do host; não atribuir causa raiz ao Worker sem inspeção. `codex mcp list` confirmou que o Codex está configurado somente com `movidesk` em `/mcp/`; o teste experimental no Codex segue pendente e será executado manualmente pelo usuário. A conexão e o probe não autorizam implementação/ativação de escrita ou testes de mutação em produção.
**Reexecução solicitada pelo usuário via conector Beta MCP (2026-11-27):** uma chamada de `mcp_v2_elicitation_probe` por esta conversa retornou `structuredContent.error_code = INVALID_ARGUMENT` e o texto `Teste recusado. Nenhum chamado foi alterado.`. A confirmação não apareceu; o conector não expôs a exceção interna, as capacidades ou o código JSON-RPC original. Nenhum ticket foi consultado ou alterado. Este resultado reproduz o retorno externo previamente relatado para a chamada automática via conector, mas não confirma nem refuta a origem no guard do SDK identificada estaticamente. Não foi feita nova chamada após esta resposta.
O `source-bundle` contém um servidor MCP independente e mais antigo. O Site Beta MCP consolidado implementa a rota MCP em seu próprio Worker e não importa o pacote `source-bundle`. Portanto, o pacote não é a implementação usada pelo código do Site consolidado. A evidência sustenta classificá-lo como legado/duplicado para esse Site, mas não prova que nenhum serviço externo ainda execute uma cópia dele.
A rota `/privacy` foi reescrita para descrever o que o runtime confirma: identidade usada no login; metadados OAuth com códigos e tokens guardados por hash; consultas Movidesk com credencial compartilhada; importação apenas sob solicitação explícita, campos/trechos guardados e limites da limpeza de PII; auditoria da ingestão; telemetria sem argumentos/resultados/identidade; provedores e retenções implementadas. O texto corrige a validade fixa incorreta de 30 dias, explica que a configuração é variável e que chamados importados não expiram automaticamente. Também distingue o aviso da Beta do tratamento de conversas pelo ChatGPT e inclui um link à política da OpenAI.
A PR #17 foi integrada em `main` e publicada, expondo `protocol` em `movidesk_get_ticket`; a consulta live confirmou `external_id = 5835` → protocolo `20260702000000016`. A correção de ingestão e retorno do metadado foi publicada no Site Beta MCP versão 104. O usuário confirmou que a reimportação gravou `attributes.protocol = 20260702000000016` no registro `external_id = 5835`, com 14 trechos.
Os cartões principais Equipe Beta, Supabase, Uso e erros e Expiração do access token foram convertidos em seções recolhíveis com botões `+`/`−`. Cada seção começa fechada, carrega apenas seu endpoint ao abrir, cancela a consulta em andamento e limpa os dados locais ao fechar. Falhas de carregamento exibem estado de erro e opção para tentar novamente. Os controles preservam rótulos acessíveis e estado `aria-busy`. **Verificação:** build Vinext passou; testes não foram executados; o ESLint direcionado apontou somente `jsx-a11y/no-noninteractive-tabindex` no tooltip focável que já existia no arquivo antes desta mudança. **Integração/publicação:** PR #32 mesclada por squash em `8558e26b26594dd9d08e7a3a067732f04bf8fbce`. O checkout de origem do Sites recebeu a fonte integrada no commit `27dd0b1b2a8f0838e713b0edf003b1700ee7ae88`; versão Sites 111 e deployment `appgdep_6ada1455f0ac81918f5a72ce4ba04a96` concluíram com status `succeeded`, preservando a URL pública existente. O wrapper Windows falhou ao localizar `npm-prefix.js` e `tar.exe`; o build foi executado diretamente e o empacotador oficial `package-site.mjs` concluiu com `C:\Windows\System32` no `PATH`. A inspeção visual autenticada permanece pendente.
O cabeçalho isolado “Feedback da Beta” foi removido da tela; a navegação de retorno e os títulos das seções seguem presentes. O teste de renderização confirma sua ausência.
Produção é o Site `Beta MCP`, project ID `appgprj_6a7e4b46e0488191bf0e58066ab738d6`, URL canônica atual `https://beta-mcp.thngrns.chatgpt.site`, manifesto `.openai/hosting.json`; após a PR #61 integrar-se à `main` no SHA `fad117a3cbf27498969759f0a40e5c93bd2f2136`, foi publicada a versão 117 em 2026-11-27. Deployment `appgdep_6b09a4c13cd48191b29203bf8814519c` (`succeeded`), fonte Sites `efea0ca16bffee552526c87c1eef497dccf5b3b8`; a audiência permaneceu pública. Sites confirmou a URL canônica atual em `get_site`; smokes no novo host: `/`, discovery OAuth e protected-resource retornaram 200, e `POST /mcp/` sem bearer retornou 401. Os metadados usam o issuer e resource do novo host. Isso valida roteamento e desafio OAuth, não chamada autenticada de ferramenta. Homologação é `Beta MCP — Homologação`, project ID `appgprj_6b0979d5f1e081918325fab3e8b962c6`, URL `https://beta-mcp-homolog.thngrns.chatgpt.site`, manifesto `mcp/movidesk-environments/homolog/.openai/hosting.json`. v2 publicada em 2026-11-27 com fonte `d7ebd79bf043b3ea02d7ae553c8e72c34cf165d2`, deployment `appgdep_6b0981067b6881919b7efa493d88e7d3` (`succeeded`). O projeto está público e separado de Produção.
**Atualização do endpoint canônico (2026-11-27):** a URL do projeto Sites de Produção foi atualizada para `https://beta-mcp.thngrns.chatgpt.site/`. Referências ativas nas instruções MCP/GPT Action, configuração do plugin e skills foram alinhadas; versões de metadata do plugin e skills e o pacote `Beta-Web.zip` foram atualizados. Nenhuma lógica de OAuth foi modificada: issuer e resource continuam derivados da origem recebida pelo runtime. O smoke na URL canônica confirmou raiz e metadados OAuth com HTTP 200 e desafio `POST /mcp/` sem bearer com HTTP 401. `npm test` passou (build e 19/19 testes de renderização/contrato); validadores Beta passaram (21 skills e 26 casos de roteamento). Tokens da origem antiga não migram e precisam de reconexão. Esta atualização ainda aguarda PR/revisão antes de qualquer publicação em Produção.
**Homologação do domínio canônico (2026-11-27):** versão 3 publicada no Site público `appgprj_6b0979d5f1e081918325fab3e8b962c6`; deployment `appgdep_6b09ca08bfac8191b64e3b6c514d81b8` (`succeeded`), commit de fonte Sites `a62dd4f083d1e0c376d0b94593c53839f5251c7c`. Build Vinext concluiu; `Beta-Web.zip` e referências de conexão usam o novo domínio de Produção. Smokes dos dois hosts confirmaram raiz, discovery OAuth e protected-resource em 200, e `/mcp/` sem bearer em 401 com challenge do host correspondente. Não houve chamada autenticada de ferramenta. A atualização em Produção continua aguardando revisão da PR pelo agente Revisor e publicação do SHA integrado em `main`.
A seção “Equipe Beta” abre automaticamente em `/admin/users` e carrega a lista ao montar a tela. As demais seções continuam recolhidas e carregadas sob demanda; fechar/reabrir a equipe cancela/limpa a consulta e dispara nova carga, sem chamada duplicada no clique. O layout do shell administrativo da rota foi ajustado para fluxo vertical, overflow visível e fundo fixo, evitando o recorte do gradiente ao rolar páginas longas. A mudança visual não altera contratos de API, permissões, OAuth ou dados.
O inventário do Worker MCP identificou duas operações persistentes: `knowledge_import_movidesk_ticket` grava na base interna uma representação sanitizada do chamado explicitamente solicitado; `beta_record_feedback` grava um evento de feedback/autodiagnóstico sanitizado. Ambas usam OAuth com scopes próprios e não alteram tickets no Movidesk. As ferramentas de leitura do Movidesk permanecem sem mutação; as operações de checklist e QA do ClickUp estão fora deste Worker e precisam ser avaliadas na superfície do conector/plataforma correspondente. A escrita direta no Movidesk segue proibida pelo contrato normativo; este trabalho não amplia permissões nem realiza gravação real.
Foi adicionada regressão direta para `beta_record_feedback` em `tests/feedback-tools.test.ts`: scope e identidade OAuth; sanitização de PII; rejeição de origem não permitida ou inferência sem confirmação antes de autorizar/gravar; challenge `insufficient_scope`; duplicidade idempotente; falha segura de persistência. A suíte combinada de feedback, importação de conhecimento, elicitação, ferramentas Movidesk, OAuth, catálogo semântico e contrato/renderização passou com **114/114 testes**, zero falhas, cancelamentos ou skips, em 23,05 s; ESLint direcionado ao novo arquivo e `git diff --check` também passaram. Nenhum cliente remoto, banco real, ticket ou ambiente de produção foi usado. O plano canônico recebeu o inventário e os limites de enforcement em `docs/plans/iris-evolution.md`, seção 4.1.
**Decisão do usuário:** `knowledge_import_movidesk_ticket` e `beta_record_feedback` devem operar automaticamente, sem elicitação ou interação direta adicional. A decisão não amplia escopos nem remove os critérios já existentes: importação apenas para o chamado pedido explicitamente; feedback apenas com sinal explícito do usuário ou autodiagnóstico baseado em resultado observado; autorização OAuth, sanitização e a feature flag do feedback permanecem. `user_confirmed` no schema de feedback valida inferência do sinal e não representa confirmação da própria gravação. A elicitação vinculada ao payload segue reservada às alterações diretas futuras no Movidesk, conforme a decisão anterior sobre essa superfície.
A revisão da PR #75 identificou que `tests/feedback-tools.test.ts` não aparecia nos comandos canônicos, embora já houvesse regressões diretas para `beta_record_feedback`. O arquivo foi incluído na verificação mínima, no comando de caracterização/combinado de `mcp/movidesk/AGENTS.md` e na lista do README raiz.

## Wireframe sem fundo — 2026-12-03

Por solicitação do usuário, o favicon do portal MCP e os ícones `composerIcon`/`logo` do plugin usam agora a imagem anexada `Wireframe.png` (170×159), copiada sem alterar pixels para `public/iris-wireframe.png` e `plugins/beta/assets/iris-brand/iris-wireframe.png`. Os wrappers SVG têm canvas transparente quadrado de 170×170, incorporam a imagem em tamanho natural e não adicionam retângulo/fundo colorido. O campo obrigatório `interface.brandColor` do plugin fica branco (`#FFFFFF`); os ícones coloridos das skills permanecem independentes. Testes estruturais foram ajustados para verificar tamanho, ausência de fundo SVG, PNG embutido idêntico à fonte e igualdade entre plugin e MCP. Build Vinext e empacotamento concluíram; a versão 122 foi publicada em Produção (deployment `appgdep_6b11caf0760c8191bcdf0147fea305c8`, fonte Sites `973ecb1b9518e2f4fdffd36f658db6cabd1f2922`), preservando audiência pública e revisão de ambiente 15. Smokes em produção: `/iris-wireframe.svg` 200, SVG transparente com PNG embutido; metadados OAuth/OpenID/protected-resource 200; `POST /mcp/` sem bearer 401 com challenge para o protected-resource canônico. Não houve chamada autenticada a ferramenta nem inspeção visual autenticada do portal.

## Painel administrativo — Acesso ao MCP — 2026-12-07

O acordeão “Equipe Íris” foi renomeado para “Acesso ao MCP”. “Expiração do access token” agora aparece ao final dessa seção, abaixo das contas autorizadas. O acordeão de expiração conserva sua chave de estado própria, carga sob demanda, controles de salvar e estados de erro/repetição; a alteração foi somente de organização visual. O build Vinext passou no runtime canônico e novamente no checkout de Homologação. Testes não foram executados. A verificação visual autenticada em Homologação confirmou a seção Acesso ao MCP aberta por padrão, a lista de contas carregada e a configuração de expiração carregando ao expandir e exibindo o valor e o botão de salvar. Homologação recebeu a versão 10, fonte Sites `9985a3fb24b0acf40f0f1a8363ce0ef750bbd92d`, deployment `appgdep_6b175c78787881918444c755f2039fcb` (`succeeded`), URL `https://beta-mcp-homolog.thngrns.chatgpt.site`; Produção permaneceu sem alteração. Smokes HTTP diretos de GET retornaram 403 tanto em Homologação quanto em Produção nesta máquina, então não serviram para verificar esses caminhos; POST anônimo em `/mcp/` retornou 401 com desafio Bearer nos dois hosts. A verificação autenticada do painel foi feita no navegador. PR [#95](https://github.com/gmtth/beta-all/pull/95) aberta para revisão, branch `codex/oauth-callback-ui-20261207`; merge e publicação em Produção pendentes do agente Revisor.

Na mesma PR, o bloco explicativo “Site e Supabase” foi removido de `/admin/database`; permanece o botão “Atualizar estrutura”, que conserva a chamada a `loadSchema`, e o catálogo abaixo segue intacto. O build passou no runtime canônico e no checkout de Homologação; testes não foram executados. Homologação recebeu a versão 11, fonte Sites `b2be2c81a5d6396fc397d945b1eb54b8f6fc7fe5`, deployment `appgdep_6b175eb4d474819182a35f39af2b9922` (`succeeded`). A inspeção autenticada confirmou a ausência do cartão/textos e a presença do botão e da seção de catálogo. O catálogo mostrou o aviso esperado de variáveis do Supabase ausentes neste ambiente, registrado no baseline; não foi possível validar dados reais do catálogo. Produção não foi alterada.

Em seguida, “Banco de dados” foi movido para dentro do acordeão Supabase, depois do painel de conexão e conhecimento. O acordeão do catálogo mantém chave de estado e abertura independentes, e `DatabaseBrowser` só monta/carrega quando ele é expandido. O atalho legado `/admin/database` (hash `#database`) agora abre Supabase e Banco de dados e rola até a seção; os controles de atualização e a lógica de carga existentes foram preservados. Build Vinext passou no runtime canônico e no checkout de Homologação; testes não foram executados. A inspeção autenticada em Homologação confirmou a hierarquia aninhada e o atalho `#database` abrindo ambas as seções. Homologação recebeu a versão 12, fonte Sites `cb6947c0b2c52fbee92af2b1b9c39b642ce2d509`, deployment `appgdep_6b176078662c819192a6d631e75a3752` (`succeeded`). O catálogo continua mostrando a falta de variáveis Supabase deste ambiente, então dados reais não foram verificados. Produção permaneceu inalterada; PR #95 segue aberta para revisão.

Na seção Feedback e autodiagnóstico, os grupos agora abrem junto com o painel: os detalhes de eventos são carregados automaticamente para cada grupo da página e cada grupo pode continuar sendo recolhido ou reaberto pelo controle +/−. Paginação, botões de revisão/edição/exclusão e lista de termos permanecem disponíveis. Build Vinext passou no runtime canônico e no checkout sincronizado; testes não foram executados. A Homologação recebeu a versão 13 em `https://beta-mcp-homolog.thngrns.chatgpt.site`, deployment `appgdep_6b1762af73cc81919b96a58cec9011f1` (`succeeded`), fonte Sites `34a3dcb37ba657aa17faf5181db12133c2fedf33`. A aba de Homologação foi aberta; não houve inspeção autenticada dos detalhes do painel nem validação de dados reais do Supabase, que segue sem variáveis neste ambiente. Produção não foi alterada.

Na revisão da apresentação dos grupos, o nome amigável da categoria passou a ser o título quando o rótulo original repetia a chave técnica; a chave continua visível na linha secundária. Homologação foi atualizada para a versão 14 após build Vinext aprovado, deployment `appgdep_6b176376854c8191b74edf2582f0c202` (`succeeded`), fonte Sites `b8364c3ffcd0e53f8e2232424b12cfc28b64e735`. Produção permaneceu inalterada.

O botão “Atualizar” da fila de propostas foi movido para o cabeçalho principal de “Processos de trabalho”, ao lado do controle +/−. A ação atualiza a mesma fila e mantém o estado de carregamento; quando a seção está fechada, o botão a abre para carregar as propostas. Build Vinext passou no runtime canônico e no checkout de Homologação; testes não foram executados. Homologação recebeu a versão 15, deployment `appgdep_6b1764e588448191860f0a50dca471e9` (`succeeded`), fonte Sites `cf9353144b2c21e3c4d592b6a10f27e8b0f5acc4`. Produção permaneceu inalterada.

“Uso e erros” foi movido para a segunda posição da listagem, logo após “Acesso ao MCP”. O componente, estado do acordeão e carga sob demanda das métricas foram mantidos. Build Vinext passou no runtime canônico e no checkout de Homologação; testes não foram executados. Homologação recebeu a versão 16, deployment `appgdep_6b1765ddbbe48191a075bfe08fe9fd42` (`succeeded`), fonte Sites `c9ec784d2eadb555c87f44787cc11ccd1755c180`. Produção permaneceu inalterada.

“Feedback e autodiagnóstico” foi movido para o fim da lista, depois de “Processos de trabalho”. O ID `feedback`, abertura via hash, acordeão e carga sob demanda foram preservados; a mudança é somente de ordem visual. Build Vinext passou no runtime canônico e no checkout de Homologação; testes não foram executados. Homologação recebeu a versão 17, deployment `appgdep_6b1766ca606881919acf548619fe5d33` (`succeeded`), fonte Sites `933063e927f3652fc1954405c1d27d39c37cd7a0`. Produção permaneceu inalterada.

````

“Expiração do access token” agora é apresentada diretamente dentro do acordeão “Acesso ao MCP”, abaixo das contas autorizadas, sem um segundo acordeão. A carga da configuração acompanha a abertura da seção principal; campo, limites, salvar e tentativa novamente permanecem disponíveis. Build Vinext passou no runtime canônico e no checkout Sites de Homologação. Inspeção visual autenticada em Homologação confirmou o campo preenchido e o botão de salvar no lugar esperado; não foi enviada alteração de configuração. Testes automatizados não foram executados. Homologação recebeu a versão 18, fonte Sites 125a4caf152efdb7438548d63781c3290ea8e6a4, deployment appgdep_6b176913d61081919a920c6dac5de70e (succeeded), URL https://beta-mcp-homolog.thngrns.chatgpt.site. O Site segue sem variáveis de runtime Supabase/Movidesk suficientes para validar dados reais. Produção permaneceu inalterada; PR #95 segue aberta para revisão pelo Revisor.

O cabeçalho do Painel de controle e o da Documentação da Íris agora usam o mesmo componente visual: retorno ao acesso, identificação da área, título e descrição curta. O painel ganhou título geral; a documentação manteve seus atalhos de GPT Action, Conector MCP, Termos de Uso e Privacidade logo abaixo. Nenhuma rota, seção ou ação foi removida. Build Vinext passou no runtime canônico e no checkout Sites isolado. A inspeção visual autenticada confirmou o padrão nas duas páginas de Homologação. Testes automatizados não foram executados. Homologação recebeu a versão 19, fonte Sites a36541711ef7553d340c41e88156a73e949e03c7, deployment appgdep_6b176af58d308191a513a941b39523d9 (succeeded), URL https://beta-mcp-homolog.thngrns.chatgpt.site. Produção permaneceu inalterada; PR #95 segue aberta para revisão.

Após o pedido para não haver acordeões aninhados, “Banco de dados” deixou de ter controle de expansão próprio e passou a renderizar o catálogo diretamente dentro de “Supabase”. A carga do `DatabaseBrowser` acontece junto com a abertura de Supabase; “Atualizar estrutura”, a âncora `#database` e o alias legado foram preservados. Build Vinext passou no runtime canônico e no checkout Sites isolado. Inspeção autenticada confirmou que não há segundo controle +/− e que o catálogo aparece sob Supabase; a consulta real continua indisponível porque este Site não tem as variáveis Supabase necessárias. Testes automatizados não foram executados. Homologação recebeu a versão 20, fonte Sites `f1d55b0a96ebfd541b07d29b4faac4b4c7016139`, deployment `appgdep_6b176d9ce2a08191af52908481b599cb` (`succeeded`), URL `https://beta-mcp-homolog.thngrns.chatgpt.site`. Produção permaneceu inalterada; PR #95 segue aberta para revisão pelo Revisor.

O botão independente “Atualizar estrutura” foi removido. “Atualizar painel” agora recarrega em conjunto os indicadores Supabase e o catálogo, mostra estado de carregamento compartilhado e fica desativado enquanto qualquer uma das consultas estiver em andamento. “Tentar novamente” permanece no aviso de erro do catálogo. Build Vinext, typecheck e os 22 testes de `rendered-html.test.mjs` passaram. Inspeção autenticada confirmou o controle unificado e o desaparecimento do botão independente; o aviso de catálogo indisponível permanece porque faltam variáveis Supabase em Homologação. Homologação recebeu a versão 21, fonte Sites `513957183b8ab5bf2293ed34bd4c20b8eee19407`, deployment `appgdep_6b176f8c6d708191a1c315a1373fe730` (`succeeded`), URL `https://beta-mcp-homolog.thngrns.chatgpt.site`. Produção permaneceu inalterada; PR #95 segue aberta para revisão pelo Revisor.

### Homologação, versão 22 — atualizar Feedback no cabeçalho — 2026-12-07

O botão “Atualizar” de “Feedback e autodiagnóstico” foi movido do cartão “Último mês” para o cabeçalho do acordeão, ao lado do controle de recolher. Ele só aparece quando a seção está expandida; o mesmo carregamento do painel e seu indicador de progresso foram preservados. Build Vinext e typecheck passaram no runtime canônico; o build oficial passou no checkout de Homologação. Testes automatizados não foram executados. A inspeção autenticada pós-publicação confirmou o botão no cabeçalho quando aberto e sua ausência quando recolhido. O painel exibiu a mensagem de Supabase indisponível/sem RPCs, já esperada neste ambiente sem configuração suficiente; o funcionamento dos dados não foi validado. Homologação recebeu a versão 22, fonte Sites `aabce9dc80d00b83b0475e4b2eed7a1240491a6f`, deployment `appgdep_6b1771dd0f2081919b25661d100b7f50` (`succeeded`), URL `https://beta-mcp-homolog.thngrns.chatgpt.site`. Produção permaneceu inalterada; PR #95 segue aguardando revisão do Revisor.

### Homologação, versão 23 — paleta da Íris — 2026-12-08

A paleta do Site foi aproximada do logo da Íris: superfícies escuras mais neutras e frias, brilho ambiental violeta discreto e acentos violeta/lilás em ações, links, seleções e gráficos. Contraste do texto foi preservado; verde e vermelho continuam reservados aos estados semânticos de sucesso e erro. A página de autorização OAuth usa os mesmos acentos. Build Vinext e typecheck passaram no runtime canônico; o build oficial passou no checkout isolado de Homologação. Testes automatizados não foram executados. Inspeção visual autenticada em Homologação confirmou a nova paleta no painel, incluindo controles e chips de permissões. Homologação recebeu a versão 23, fonte Sites `eb5ee67144e5f0fa77809b0b6da8399ca7cf1d2e`, deployment `appgdep_6b177463ad2c8191b7e4355318b2dd6a` (`succeeded`), URL `https://beta-mcp-homolog.thngrns.chatgpt.site`. Durante a instalação no checkout oficial, `npm ci` reportou 31 alertas de dependências; nenhuma atualização de dependências fez parte desta alteração. Produção permaneceu inalterada; PR #95 segue aguardando revisão do Revisor.

### Homologação, versão 24 — logo da Íris em pontos de identidade — 2026-12-08

O cabeçalho compartilhado do Painel de controle e da Documentação substitui a etiqueta textual “ÍRIS MCP” pelo símbolo da Íris. A página inicial exibe o mesmo símbolo ao lado dos indicadores de conexão; a tela OAuth de autorização também recebeu uma assinatura visual compacta. Foi reutilizado /iris-wireframe.svg, já usado como favicon; não foram adicionados ou duplicados assets. Build Vinext e typecheck passaram no runtime canônico e o build oficial passou no checkout isolado. Testes automatizados não foram executados. Inspeção visual autenticada confirmou o logo no painel, página inicial e documentação; o cabeçalho da autorização OAuth foi compilado, mas não foi validado em fluxo OAuth iniciado pelo ChatGPT. Homologação recebeu a versão 24, fonte Sites 2fc18de8602b06300dac5afd4748a14b56deaa8c, deployment appgdep_6b1776e669b081918e6b3b6339de91ef (succeeded), URL https://beta-mcp-homolog.thngrns.chatgpt.site. Produção permaneceu inalterada; PR #95 segue aberta para revisão do Revisor.

### Homologação, versão 25 — título da Íris — 2026-12-08

O título das páginas do Site e da autorização OAuth agora é simplesmente “Íris”. Build Vinext e typecheck passaram no runtime canônico; build oficial passou no checkout isolado. Testes automatizados não foram executados. O título publicado foi confirmado no navegador em `/admin/users`. Versão 25, fonte Sites `2ba823fd094182cd54783d2b3b3f8ad31e576fc9`, deployment `appgdep_6b177a6a9c488191b97e80a52c4425b9` (`succeeded`), URL https://beta-mcp-homolog.thngrns.chatgpt.site. Produção não foi alterada.
### Registro de implementação não publicada — botão do painel de processos — 2026-12-08

O botão “Atualizar” de “Processos de trabalho” agora só é renderizado enquanto o acordeão está expandido; ação, estado de carregamento e posição no cabeçalho foram preservados. Build Vinext e typecheck passaram; testes automatizados não foram executados. Conforme decisão do usuário, esta alteração não foi sincronizada nem publicada em Homologação; o Site permanece na versão 25 até novo pedido explícito de publicação. Commit e PR registram o código e as instruções atualizadas.

### Registro de implementação não publicada — destaque violeta nos hovers — 2026-12-08

Os estados hover/foco do link de retorno, dos controles do acordeão administrativo e dos botões de navegação do catálogo agora usam o violeta da Íris (`#8f34cb`), removendo o laranja residual. As cores semânticas das ações destrutivas foram preservadas. Build Vinext e typecheck passaram; testes automatizados não foram executados. A mudança não foi publicada em Homologação conforme a política vigente; o Site permanece na versão 25 até pedido explícito.
### Registro de implementação não publicada — novo destaque da página inicial — 2026-12-08

A chamada principal da página inicial foi trocada por “Enxergue além do chamado. Encontre o próximo passo.” para aproximar o texto da marca Íris e da proposta de análise contextual. Build Vinext e typecheck passaram; testes automatizados não foram executados. Não houve publicação em Homologação; a versão do Site permanece 25 até pedido explícito do usuário.
### Registro de implementação não publicada — acrônimo e capacidades da Íris na página inicial — 2026-12-08

O texto de apresentação passou a explicar que Íris significa “Inteligência, Rastreabilidade, Investigação e Síntese” e resume suas capacidades: analisar chamados, investigar ocorrências e consultar a base de conhecimento para reunir evidências e indicar próximos passos. A informação sobre acesso individual e permissões foi mantida. A definição do acrônimo foi conferida em `docs/plans/iris-evolution-requirements.md`, §3. Build Vinext e typecheck passaram; testes automatizados não foram executados. Não houve publicação em Homologação; a versão do Site permanece 25 até pedido explícito.

### Registro de implementação não publicada — espaço final da documentação — 2026-12-08

A rota `/docs` agora remove o padding inferior do contêiner e a margem inferior da carta, eliminando o espaço vazio adicional após o conteúdo. O ajuste é restrito à documentação; espaçamento superior, conteúdo, navegação e outras páginas permanecem inalterados. Build Vinext e typecheck passaram; testes automatizados não foram executados. Não houve publicação em Homologação; o Site permanece na versão 25 até pedido explícito do usuário.
## Mesclar e separar grupos de autodiagnóstico (preparação local, 2026-12-14/15)

O painel master-only agora prepara operações para consolidar grupos compatíveis e separar uma ocorrência associada incorretamente. A origem do merge pode estar `suggested` ou `confirmed`, mas o destino deve ser `confirmed`; a interface só oferece grupos aprovados e a RPC aplica a mesma regra no servidor. A separação mantém evento/contexto/termos e remove apenas `cluster_id`; a auditoria preserva a identidade do master e o grupo de origem, sem conteúdo da conversa. A separação é restrita a detalhes ainda retidos; após 90 dias, os agregados não permitem identificar uma ocorrência para desfazer o vínculo. A interface avisa que a ação não altera a chave canônica e não oferece desfazer. Por decisão do usuário em 2026-12-15, a chave canônica mantém o slug snake_case curto, validação existente e orientação da skill para evitar clientes, pessoas, tickets, IDs e termos ofensivos; não será adicionada uma camada heurística extra de sanitização. As migrations `20261214120000`–`20261214160000` foram aplicadas ao Supabase de Produção; a CLI confirmou 23/23 versões e as consultas read-only verificaram RPCs/ACLs. Testes pgTAP, store, Playwright, smoke autenticado e validação no cliente seguem para a rodada conjunta. A captura não é alterada pelas migrations; sua flag de Sites não foi revalidada nesta operação.

## Fase 1 / Onda 1.1 — Busca identificável de processos (2026-12-15, em andamento)

A implementação local evolui `work_process_search` por RPC v2 aditiva: pesquisa lexical em título, resumo e conteúdo aprovado, paginação com cursor vinculado à consulta/cliente, ordenação determinística e indicadores de completude. Decisão do usuário: títulos e resumos são genéricos e visíveis à equipe; detalhes de clientes devem ficar nos itens com escopo. A busca continua filtrando conteúdo por cliente; o painel de revisão e a descrição da ferramenta de proposta orientam a regra. O Resource MCP segue sem expor metadados. Migration e rollback estão locais e não foram aplicados. Typecheck, testes focados (78/78, um opcional pulado), Playwright (21/21), build Vinext e `git diff --check` passaram. O pgTAP não pôde rodar localmente porque Supabase CLI e Docker não estão instalados; o CI SQL isolado e homologação continuam pendentes. Sem migration aplicada, merge ou publicação nesta etapa.

**CI da PR #174:** a execução no banco descartável confirmou aplicação de todas as migrations; o linter falhou na qualificação `pg_catalog.greatest` da expressão `GREATEST`. A migration local foi corrigida. Como o lint abortou antes do pgTAP, a suíte SQL ainda não rodou; Produção não foi alterada. Aguardar novo CI.

**CI da PR #174, rodada 2:** lint passou e integração MCP/Supabase em instância descartável passou. pgTAP falhou somente no teste 26; ele usava termo exclusivo de item client-scoped para afirmar metadado genérico. Fixture ajustada para evidência geral com client scope e teste de isolamento de conteúdo reforçado (sem escopo/outro cliente). Nova rodada pendente; sem migration remota.

**Fase 1/Onda 1.1 — CI final da PR #174:** todos os 11 checks passaram no commit `94fd517`; lint/migration/pgTAP (105 asserts no conjunto, 33 nesta suíte) e integração MCP/Supabase descartável passaram. Continua aguardando revisão independente e homologação em Codex Windows e ChatGPT Web. A migration não foi aplicada remotamente e não houve publicação.

### Fase 1 / Onda 1.2 — Leitura integral e listagem (2026-12-15, local)

`work_process_get` e `work_process_list` foram registrados com scope `knowledge:read`, descrição orientada ao agente, annotations read-only e output schemas explícitos. O store valida/mapa as RPCs tipadas. O get pagina itens atuais ativos por UUID, inclui direção e metadados das relações ativas, e mantém conteúdo client-scoped fora do escopo exato; metadados genéricos continuam compartilhados. A listagem filtra `active`/`retired`/`all` e ordena por título/UUID. Testes locais do contrato, autorização, store e runtime passaram 88/88. O pgTAP aguarda CI Supabase efêmero; nenhuma mudança remota, publicação ou smoke autenticado em cliente.

**CI run #397, pgTAP da Onda 1.2:** integração MCP/Supabase segue pendente; typecheck/build, suíte Node, regressão do navegador e outras etapas completaram sem falha. O job SQL aplicou a migration e passou lint, mas pgTAP sinalizou plano inválido porque assertions chamadas de dentro de `DO` não aparecem como casos TAP. O arquivo foi convertido em `SELECT extensions.ok(...)` no nível superior; nova execução pendente.

**CI run #398 — Onda 1.2 aprovada (8/8):** testes Node, typecheck/build, catálogo, testes de navegador, integração MCP/Supabase e migrations/SQL lint passaram. pgTAP passou 115/115 no conjunto; a nova suíte contribuiu dez casos. Migration não aplicada remotamente. Revisão e homologação nos clientes seguem pendentes.

**Atualização 2026-12-15 — Fase 3/Onda 3.2:** no teste autenticado ao conector Hml, um ID sintético inexistente produziu 404 do Movidesk. A versão v9 converteu esse lookup em erro genérico orientado a tentar novamente. A PR #174 foi corrigida para retornar `ticket_not_found`, sem retry e sem iniciar download; teste sintético de regressão valida essa sequência. Testes locais: 342 passaram, 1 opcional pulado; typecheck/build passaram. Lint global reportou 31 erros em arquivos/regras preexistentes, sem erro novo apontado ao diff desta correção. CI e revisão independente atualizados pendentes. A versão v9 permanece publicada e ainda contém o comportamento anterior; publicar nova versão de Homologação somente depois da validação da PR. Produção não foi tocada.

**Resultado final da validação da Onda 3.2 — 2026-12-15:** o commit `849ca5221e71d826d27cce7b8cb23da38457aa11` passou todos os checks na PR #174; revisão independente aprovou sem achados funcionais. Homologação v10 publicada (`appgdep_6b21a5fda4f48191adee8fb8e63f5ceb`, fonte Sites `a8d163648b7c4c0503758f4f7fa7e9c404c69116`), audiência pública preservada. O smoke autenticado retornou `iris_health_check` saudável e, para ticket sintético inexistente, `ticket_not_found`/404 sem retry nem download. Não houve consulta/baixa de arquivo real. Continua pendente conferir apresentação de arquivo binário no Codex Windows e ChatGPT Web; a automação de interface desta sessão não inicializou. Produção não alterada.

**Reconciliação da interface — 2026-12-15 (em validação na PR #174):** análise dos commits publicados confirma que a Homologação v10 difere da v9 somente em `worker/mcp-tools.ts`; portanto, as mudanças visuais foram introduzidas antes, na Onda 1.3 acumulada na PR, e não pela correção do download. A fila de propostas havia sido duplicada: continuava dentro de `/admin/users` para masters e ganhou `/work-processes` com link na página inicial para permitir o acesso de support sem expor administração. Para preservar o local original sem ampliar privilégios, removi a rota separada e passei a atender support em `/admin/users` com somente a fila de revisão; masters continuam com o painel completo. O atalho aponta para `#work-processes`. Não foram encontrados outros movimentos de seções na aplicação: as demais diferenças de UI são a observação opcional de decisão, orientação de privacidade para títulos/resumos, rótulos de novas ferramentas e instruções MCP expandidas. Renderização 46/46, typecheck e build passaram; CI ainda pendente. Homologação v10 segue no ar até a versão reconciliada ser validada. Produção inalterada.

**Reconciliação publicada — 2026-12-15:** a tela de propostas foi consolidada no contexto do Painel de Controle em Homologação v11. Fonte Sites `a1956bcbed977c39e4329b9145fad49aeab5fee6`; deployment `appgdep_6b21a959f1b48191a4f2a2568c458744` (`succeeded`), público. Masters mantêm o painel existente; support entra na mesma área e vê somente propostas, sem gestão de contas. CI passou integralmente e revisão independente não encontrou achados. Smoke anônimo: `/` e `/admin/users` redirecionam para login, rota removida `/work-processes` dá 404 e API dá 401. Sessão autenticada não foi inspecionada em browser. Produção não tocada.

### Fase 4 / Onda 4.1a — Catálogo de metadados Movidesk (2026-12-15, implementação local)

Adicionada `movidesk_list_metadata` com scope mínimo `movidesk:read`, páginas de 1–100 serviços e `skip` até 10.000. A ferramenta consulta o endpoint documentado `/public/v1/services`, seleciona somente ID, nome, pai, estado ativo, categorias configuradas, categoria padrão e urgência padrão. Também retorna os valores fixos de `baseStatus` documentados pela API de tickets. A resposta sinaliza `truncated`/`complete` por página e descreve os limites: o endpoint não fornece a lista completa de status customizados nem o catálogo de todas as urgências; `categories` pode estar vazio quando o serviço permite todas as categorias. A descrição alerta sobre o limite publicado de 10 requisições por minuto.

O proxy de serviços só permite consulta sem filtros quando recebe `catalog=true` na rota usada pelo catálogo; pesquisas normais continuam exigindo critério seletivo. Toda consulta permanece limitada a `$top` ≤ 100 e `$skip` ≤ 10.000. O retorno não inclui descrição nem macro do serviço. Painel administrativo e instruções de conexão agora listam a nova ferramenta. Testes focados MCP/catálogo 56/56, suíte TypeScript integral 344 aprovados/1 teste opcional pulado/0 falhas, renderização 24/24, build, typecheck e `git diff --check` passaram. Um teste de integração direto de `_movidesk.ts` via `tsx` foi descartado porque o loader não suporta o esquema `cloudflare:`; a rota está coberta por verificação estrutural, ainda sem execução do Worker Cloudflare em integração local. A primeira CI reprovou porque a expectativa da ordem do catálogo no teste do wrapper OAuth não incluía a ferramenta nova; corrigi o inventário e validei a suíte TypeScript integral local. A CI #49648895161 passou integralmente no commit `77779e5`. A revisão independente encontrou um P2 — faltavam descrições nos campos publicados pelo `outputSchema` — e confirmou a correção após descrever todos os campos e ampliar a asserção do catálogo wire. O run #49649616874 falhou por disputa de porta `54324` no runner, antes de executar os testes da integração descartável. A CI #49650197582 passou integralmente no commit `55ecbbd` (build/typecheck, suíte Node, integração MCP/Supabase descartável, pgTAP, navegador, catálogo e análises). Smoke autenticado no Codex Windows/ChatGPT Web pendente. Sem publicação ou merge; Homologação/Produção não foram alteradas.

### Fase 4 / Onda 4.1b — Backlog aberto atual e histórico (2026-12-15, implementação local)

Adicionada `movidesk_get_backlog` com `movidesk:read`. Ela faz uma consulta a `/public/v1/tickets` e outra a `/public/v1/tickets/past`, sem restrição de data de criação e excluindo `Resolved`, `Closed` e `Canceled`. Como a API fornece atuais e históricos por endpoints separados, o contrato mantém `current` e `historical` e pagina cada fonte com offset independente; `complete` só é verdadeiro quando ambas as páginas terminam. Não há ordenação global nem snapshot transacional entre as fontes. A descrição orienta deduplicar por ID caso o consumidor consolide páginas. Falha ou resposta malformada em qualquer endpoint não permite apresentar resultados parciais como completos.

O contrato de `movidesk_list_open_tickets` não foi alterado. Catálogo, instruções, rótulo do painel, testes de autorização e inventário wire agora refletem 27 ferramentas. Testes focados de ferramenta, catálogo, OAuth e wrapper passaram 89/89; a suíte TypeScript integral passou com 374 aprovados, 1 teste opcional ignorado e 0 falhas; build/render passou 24/24; typecheck, validador semântico e `git diff --check` passaram. ESLint direcionado reporta apenas problemas preexistentes: cinco usos de `any` em trechos antigos de `mcp-tools.ts`, dois no helper de fixture, e o aviso de efeito em `user-admin-panel.tsx:251`. CI workflow #424 (`49653519161`) passou integralmente no SHA `dc88a56`. Revisão independente e smokes autenticados no Codex Windows e ChatGPT Web seguem pendentes. Fixtures sintéticas; nenhum ticket real, Homologação ou Produção foi acessado ou alterado.

### Fase 4 / Onda 4.1c — Métricas básicas Movidesk (2026-12-15, implementação local)

Adicionada `movidesk_get_ticket_metrics` com scope `movidesk:read`. A API não documenta operações agregadas; oferece listagem por `$top`/`$skip`, filtros OData e limite de 10 requisições por minuto. `/tickets` contém tickets atuais/atualizados recentemente; `/tickets/past` contém históricos com base em `lastUpdate`. A ferramenta consulta ambas em cada chamada e agrega somente a página de cada endpoint, sem ocultar amostra parcial.

O argumento `metric` separa populações: `created` usa `createdDate`; `resolved` usa `resolvedIn` (última indicação de resolução, não o histórico completo de transições); `closed` usa `closedIn`; `pending` consulta o retrato atual de estados base não terminais, sem período. Períodos são dias UTC inclusivos, convertidos em filtro OData com início inclusivo e início do dia seguinte exclusivo. Uma métrica por chamada evita misturar eventos que podem se sobrepor. Agrupamentos: responsável, equipe, cliente, categoria, serviço e urgência. As dimensões representam os atributos atuais do ticket; um registro com vários clientes entra em cada grupo correspondente.

O retorno agrega somente os tickets das páginas lidas, deduplica IDs, informa `complete`, offsets independentes e truncamento. O teto de `skip=10000` é explícito; quando ele impede avançar, `*_limit_reached` não sugere continuação impossível. Cada chamada consome duas requisições upstream. Responsável/cliente retornam apenas ID/nome, sem e-mail ou telefone. Verificações locais: suíte TypeScript 380 aprovados, 1 teste opcional ignorado, 0 falhas; build/render 24/24; typecheck, validador semântico e `git diff --check` passaram; ESLint dos novos arquivos de métrica passou. CI da implementação, revisão e smokes Codex Windows/ChatGPT Web ainda pendentes. Foram usadas somente fixtures sintéticas; nenhum Movidesk remoto, Homologação ou Produção foi acessado.

### 2026-12-16 — Validação aprofundada HML

O conector HML respondeu ao health profundo, às consultas paginadas de conhecimento/processos/propostas, à ausência e aos cursores inválidos. A descoberta HTTP expôs 28 ferramentas; o fluxo legado de inicialização respondeu. Anexos PDF, PNG e MP4 foram entregues como recursos MCP, sem comprovação de interpretação visual. O UAT autenticado do ChatGPT Web segue pendente.

Nas métricas, agrupamentos por analista e cliente retornaram HTTP 400 upstream com parâmetros válidos. A projeção aninhada em $select é incompatível na sondagem; selecionar os objetos e projetar via $expand respondeu. Na coleta de 60 dias, uma fonte terminou antes da outra e a página final histórica foi repetida com 65 registros. A deduplicação atual é por chamada e a conclusão não assegura soma global correta. Correção P1 pendente para projeção e estado de paginação por fonte, com testes de sobreposição entre páginas e sem prometer snapshot. Detalhes e cobertura no [plano](../../docs/plans/iris-mcp-restoration-plan.md).

CI #49777620394 passou 8/8 no head de código validado. Não houve escrita em HML/Produção, deploy ou migração nesta rodada.

### 2026-12-16 — Fase 2/5, correção de métricas

A projeção de owner/clients usa os objetos em $select e os campos em $expand. Uma sondagem somente leitura em HML confirmou a projeção e a ordenação por ID. A paginação agora combina as fontes por ID descendente, preserva a fronteira para deduplicação entre páginas e retorna next com offsets e indicadores de conclusão por fonte. O consumidor deve reutilizar todos os campos de next. A garantia depende de fontes estáveis, pois a API não oferece snapshot transacional. Os testes cobrem sobreposição, conclusão desigual, ordenação inválida e conjuntos variados. O catálogo MCP foi atualizado de forma aditiva. O smoke do runtime corrigido em HML permanece pendente de publicação explícita. Sem migrações ou deploy nesta onda. Ver [plano](../../docs/plans/iris-mcp-restoration-plan.md).

Validação local da correção — 383 testes TypeScript aprovados, 1 opcional ignorado, typecheck, build/render 25/25, catálogo semântico, ESLint direcionado e diff-check passaram. O teste do fingerprint detectou a alteração esperada do contrato e a baseline foi atualizada após revisar os campos adicionados.

### Homologação v16 — métricas validadas em 2026-12-16

Deployment `appgdep_6b2307c76e548191a0d119ecbf7062d2`, fonte Sites `5248a3433081a12fc0809d7efa8451699727d8a2`, código PR #177 `9c6c0b8`. O conector HML retornou health healthy, autenticação válida e Movidesk/Supabase online. Métricas agrupadas por analista e cliente responderam sem HTTP 400. A continuação retornou offsets e preservou a fonte histórica marcada como concluída. Smoke somente leitura; a cobertura integral de paginação foi demonstrada por testes sintéticos. Produção permaneceu inalterada.

### 2026-12-16 — Run ampla via conector HML v16

As 25 ferramentas de leitura foram exercitadas. Health profundo saudável; o básico retorna degraded com módulos não sondados. As métricas por analista/cliente responderam. Em 15/12, a soma de quatro páginas top=3 foi 11, igual à consulta única completa. Métricas de 30/60/90 dias sinalizaram cobertura parcial. Foram verificadas consultas de processos, propostas e conhecimento, erros de entrada e ausência, tickets, recorrência, anexos e backlog. As três ferramentas de escrita não foram chamadas na base compartilhada.

Falhas reais em pessoas e serviços — respostas com corporateName ou parentServiceId nulos foram rejeitadas pela validação do output. Projeções id,businessName e id,name contornaram a falha. Serviço por id ou active=false retornou HTTP 400, enquanto filtro OData explícito com ID/booleano tipados funcionou. O filtro numérico de pessoa também retornou 400, mas o parâmetro id com projeção funcionou. Revisar nulabilidade e serialização de filtros por campo. Ver [plano](../../docs/plans/iris-mcp-restoration-plan.md) para evidências e limites. Runtime e banco inalterados.

### 2026-12-16 — Fase 2/3, contrato e observabilidade de métricas

O catálogo e o runtime já aceitavam current_done e historical_done como booleanos com padrão false. A descrição orienta reutilizar os quatro campos de next. Testes de catálogo moderno e legado verificam a exposição. As respostas de métricas agora incluem traceId e diagnóstico por fonte, com estado, tentativas HTTP, status, latência e cabeçalhos numéricos de rate limit permitidos. Valores indisponíveis ficam null. O traceId é correlacionado ao evento de auditoria. Corrigida a propagação de Headers nas respostas JSON e a ausência de Retry-After.

Validação local: 387 testes TypeScript aprovados, 1 opcional ignorado, 0 falhas; build e 25 testes de renderização aprovados; typecheck e catálogo semântico aprovados. Lint global apresentou 37 erros e 2 avisos preexistentes. Não houve deploy ou migração. A descoberta no ChatGPT Web ainda precisa de validação após publicação em homologação.

### 2026-12-16 — Homologação v17, métricas

A versão 17 foi publicada com o código integrado a644ff0. O catálogo HTTP público retornou 28 ferramentas e confirmou current_skip, historical_skip, current_done e historical_done, descrição de continuação, defaults booleanos false e schemas de traceId e diagnostics. OAuth e Protected Resource responderam 200. Detalhes de deployment no [guia Sites](../../docs/components/sites.md). O conector Codex confirmou health healthy em homologation 1.1.0 e métricas reais com status HTTP 200, traceId e diagnósticos. Com ambas as fontes concluídas, não houve requisições upstream. A descoberta no ChatGPT Web ainda precisa ser verificada. Produção inalterada.

### 2026-12-16 — Divergência do catálogo do app Íris MCP Hml

O relato do ChatGPT Web em [chat autenticado](https://chatgpt.com/c/6b2316dc-ca00-83e8-befe-2d40e8abf8ff) indica ausência de current_done e historical_done no schema de entrada de movidesk_get_ticket_metrics. O health retornou healthy/homologation, traceId 4cca782c-02c0-42e4-bc8d-f30a74649307, conforme evidência fornecida pelo usuário.

A HML permanece na versão 17 do Site appgprj_6b1d6e73142c8191b258adbbe464b01e. A leitura HTTP do tools/list moderno 2026-07-28 e legado 2025-11-25 mostrou os quatro campos, os dois booleanos com default=false e a descrição atualizada. Essa leitura do catálogo foi pública, sem token OAuth. O código usa o mesmo manifesto para descoberta autenticada e pública. O registro da ferramenta Íris MCP Hml disponível nesta sessão Codex ainda descreve a versão anterior, sem os dois booleanos e sem diagnostics. O relato Web concorda com essa divergência. A chamada autenticada anterior à atualização do registro retornou ambos os estados skipped_done, requestCount=0, complete=true e traceId 7ddb4d39-844d-4c37-a351-885f318dd3b1. Nesta investigação chamadas posteriores pelo conector retornaram Unknown tool; não foi possível repetir o teste autenticado.

O primeiro ponto divergente observado é o registro de ferramentas do app, após o catálogo do servidor. Não foi possível inspecionar o mecanismo interno de atualização do registro nem comprovar a causa de sua defasagem. A documentação da OpenAI orienta atualizar os metadados do app após mudanças de schema. [Procedimento de atualização](https://developers.openai.com/plugins/deploy/connect-chatgpt#refresh-metadata).

Pendência de homologação — o responsável com permissão de gerenciar o app deve abrir Plugins, selecionar Íris MCP Hml e executar Refresh/atualizar ferramentas, revisar as mudanças e manter a conexão e os escopos atuais. Em workspace gerenciado, o administrador pode usar as configurações de apps e Tool control. Abrir um chat novo, selecionar o app exato e confirmar no schema de entrada os dois booleanos. Executar movidesk_get_ticket_metrics com metric=pending e ambos true. Exigir complete=true, next=null, traceId e diagnostics das duas fontes com state=skipped_done e requestCount=0. Registrar evidência antes de encerrar.

Nenhuma alteração no runtime, no banco, no OAuth ou na Produção foi necessária para corrigir o catálogo já publicado. Não foi feito novo deployment. A atualização do registro externo e o teste Web continuam pendentes.


### 2026-12-17 — Fase de correção de contratos, onda pessoas e serviços

A descoberta no Codex disponibiliza current_done e historical_done no schema de entrada de movidesk_get_ticket_metrics. A chamada autenticada em HML v17 com ambas true retornou complete=true, next=null, skipped_done e requestCount=0 para as duas fontes, traceId 3b3234bb-099f-4e66-9147-a469268027a2. A validação Web informada por Matheus também concluiu após Refresh, traceId 965c3e80-bf53-45cc-9d07-e7e00266bcd0, [chat](https://chatgpt.com/c/6b239f7f-c680-83e8-a33c-a0949576a8a4). O item de descoberta Web está encerrado, sem nova publicação.

Na HML v17, filtros diretos de serviço por ID sintético e active=false falharam com HTTP 400. Um filtro OData tipado equivalente retornou lista vazia com sucesso. A correção local serializa ID numérico e isActive booleano sem aspas para serviços. Os schemas de saída agora aceitam corporateName e parentServiceId nulos. O catálogo do Codex foi inspecionado separadamente e expõe as ferramentas de pessoas e serviços. A saída atual de HML ainda exige a correção proposta para os campos nulos e filtros diretos.

Os testes sintéticos verificam valores nulos no MCP, schema wire, serialização OData e consulta pelo caminho OAuth/MCP/proxy com lista vazia. Suíte MCP local com 390 aprovados e 1 opcional ignorado, sem falhas. Typecheck, catálogo semântico, build e 25 testes de renderização passaram. Fingerprint atualizado para a alteração aditiva dos dois campos de saída. Sem alterações de banco, OAuth ou Produção, sem escrita no Movidesk, merge ou deploy. A validação funcional da correção em HML dependerá de publicação autorizada posterior.


### 2026-12-17 — Revisão da PR #179, complemento de pessoas

O Revisor identificou que a serialização tipada de atividade cobria somente serviços. Em HML, a consulta somente leitura com ID sintético e active=false retornou HTTP 400. O filtro equivalente com ID textual entre aspas e isActive false sem aspas retornou lista vazia com sucesso. A [documentação de pessoas do Movidesk](https://atendimento.movidesk.com/kb/pt-br/article/189/movidesk-person-api) define o ID como string alfanumérica.

O ajuste preserva IDs de pessoas como strings e serializa isActive como booleano para pessoas e serviços. Testes sintéticos cobrem o caminho OAuth/MCP/proxy até a requisição HTTP simulada, corporateName nulo, lista vazia e erro HTTP distinto de ausência. A regressão de serviços permanece coberta. Nenhuma mudança de OAuth, banco ou Produção, sem escrita no Movidesk, merge ou deploy. A publicação em HML e a validação da versão corrigida continuam pendentes da coordenação de revisão.

Validação local desta revisão — typecheck aprovado, suíte MCP com 392 aprovados, 1 opcional ignorado e nenhuma falha. O teste de integração sintético verifica o filtro enviado e diferencia sucesso vazio de HTTP 400.

### 2026-12-17 — Investigação do HTTP 520 Movidesk

Produção v138, fonte Sites b60d9e2fe405d30c70282fa8001326ccb67cd20e, revisão de ambiente 19. HML v18, fonte Sites 037da20e872f5f6f5d4d780b0e1c88761d8d9140, revisão 11. O usuário relatou HTTP 520 nos dois ambientes em 17/12 entre 21h02 e 21h04 BRT. Os logs consultados no Sites não localizaram os traces b69b8e49-a765-41c4-8c95-adb574152800 e d8e041fe-177e-42b9-9e7f-5a6d8ea15da5. Não houve acesso direto à credencial Movidesk para comparar a API oficial com a mesma conta. A origem do 520 e do rótulo externo INVALID_ARGUMENT permanece inconclusiva.

Na nova leitura seletiva de serviços, Produção e HML retornaram vazio válido. Em HML, métricas para 17/12 retornaram 200 em /tickets (1630 ms) e timeout 504 no proxy de /tickets/past (15861 ms), trace e0d9cdab-da77-4bae-818e-bb770cf7f175. Não há evidência de recuperação integral nem identificador do provedor disponível. Não foram repetidas consultas em sequência.

O teste sintético do caminho MCP classificou 520 como UPSTREAM_UNAVAILABLE com status e trace, inclusive quando a resposta upstream era HTML. O rótulo INVALID_ARGUMENT relatado não foi reproduzido nesse caminho. Corrigida a perda de status quando uma resposta de erro do proxy chega sem JSON. Respostas de sucesso malformadas continuam sendo erros. Métricas com falha de uma fonte não retornam totais, conforme o contrato vigente. Testes cobrem 200 vazio, 400, 429, 520, fontes concluídas e paginação. Typecheck, catálogo semântico e suíte TypeScript passaram, com 396 aprovados e 1 opcional ignorado. Sem merge, publicação ou escrita no Movidesk.

### Integração Cencihub em rascunho

A proposta adiciona sete consultas MCP de leitura para estoque, máquina, estoque da máquina, avarias, último ressuprimento, dashboard e produtos. A autorização usa o novo escopo `cencihub:read`, com concessão administrativa para analistas e padrão existente de contas master. Para receber o novo escopo, o analista precisa ter a permissão habilitada e reconectar o cliente. A renovação preserva os escopos do token anterior.

Configuração do servidor em ambiente autorizado de homologação

- `CENCI_API_BASE_URL` deve conter a URL HTTPS do tenant até `/api/v1`.
- `CENCI_API_EMAIL` e `CENCI_API_PASSWORD` devem ser segredos do servidor, fornecidos por uma conta de serviço somente leitura.

O cliente autentica em `/auth/login`, mantém o token temporariamente em memória e tenta renovar uma vez após 401. Não segue redirecionamentos e limita tamanho, tempo e campos retornados. Identidade do operador, IP e porta da máquina são omitidos. A listagem de produtos e estoque informa truncamento quando a origem declara páginas adicionais. O OpenAPI não documenta parâmetros de página nesses endpoints.

Os testes usam respostas sintéticas. O endpoint real e as credenciais do tenant ainda precisam ser confirmados em homologação. A PR permanece em rascunho, sem merge ou publicação.

Validação local da proposta em rascunho — typecheck, catálogo semântico, build, testes de renderização e regressões MCP aprovados. Testes sintéticos cobrem as sete rotas, autorização, login/renovação, erros, projeção de campos e transporte MCP. Nenhuma chamada à API real ou publicação foi feita.


### Consulta de bases Cencihub em rascunho

A ferramenta `cenci_listar_bases` consulta exclusivamente `https://cencihubhomologacao.com.br/sistema/company`, com paginação de 50 registros e escopo `cencihub:read`. Retorna ID, nome e domínio validado, além da paginação. Domínios ausentes ou inválidos são retornados como nulos. Campos de conexão do banco e dados de sessão são descartados.

A autenticação experimental usa a conta de serviço HML configurada em `CENCI_HML_API_EMAIL` e `CENCI_HML_API_PASSWORD`, obtendo bearer em `/api/v1/auth/login` no mesmo host. A aceitação desse bearer pela rota da interface web ainda precisa ser confirmada em homologação. Se a rota exigir cookie de sessão, a ferramenta falhará com autorização negada e será necessária uma integração suportada pela Cencihub. Não são reutilizados cookies ou tokens fornecidos em capturas.

Testes locais sintéticos verificam isolamento do host, paginação, filtragem de campos e erro de autorização. Não houve acesso à API real, merge ou deploy.


### Cencihub — publicação experimental em homologação, 2026-12-18

A PR [#182](https://github.com/gmtth/beta-all/pull/182) permanece em rascunho, sem merge. O Site HML `appgprj_6b1d6e73142c8191b258adbbe464b01e` recebeu a versão 19, fonte Sites `8121c483e35ce101f933d2b5404ddb7bb0469167`, deployment `appgdep_6b247fdebc848191a3e4d315f005f94d` (`succeeded`). A audiência pública existente foi preservada. O código veio da árvore da PR `39378e0461152cb06dd1643df3dc7b025f0197e9`. Produção não foi publicada.

A descoberta HTTP em HML retornou 36 ferramentas, incluindo `cenci_listar_bases`. O health básico autenticado informou `homologation`, versão de aplicação `1.1.0`, estado `degraded`, traceId `86403acf-e247-4391-abd8-30797eb57918`. Essa chamada não valida a Cencihub. Não foram configurados segredos nesta operação nem executadas consultas reais à Cencihub. Para o teste funcional, configurar os secrets próprios da conta de serviço HML e confirmar que a rota web aceita o bearer da API. A consulta de bases permanece fixa em `https://cencihubhomologacao.com.br`.


### Cencihub HML — revisão de secrets 15, 2026-12-18

A versão 19 foi republicada somente em HML com revisão de ambiente 15, deployment `appgdep_6b2481a745e881919b7b9e8fea157f24` (`succeeded`), fonte `8121c483e35ce101f933d2b5404ddb7bb0469167`. Os dois secrets Cencihub HML estão presentes no inventário, com valores redigidos.

A descoberta HTTP confirmou `cenci_listar_bases`, parâmetro `page` e escopo `cencihub:read`. A chamada sem autenticação foi rejeitada. O health autenticado retornou ambiente homologation, status degraded, traceId `6c966175-c672-42ef-af68-0aa0db6ec3c3`; a sessão não possui `cencihub:read`. O teste funcional da Cencihub permanece pendente de reconexão com esse escopo. Produção e merge não foram alterados.


### Consentimento OAuth — diagnóstico de escopos, 2026-12-18

O discovery HML anuncia cinco escopos de recurso, incluindo `cencihub:read`, e `offline_access` no servidor de autorização. A sessão do conector HML observada tinha quatro escopos, traceId `d48e1add-8d5d-46d7-9569-617422020af3`. A captura de tela mostra os mesmos quatro, com a query OAuth truncada. A causa exata da ausência na solicitação ou na concessão por conta ainda exige os parâmetros `scope` da tentativa e a configuração da conta.

A proposta da PR separa no consentimento os escopos concedidos nesta conexão, os habilitados ainda não solicitados e os solicitados não habilitados. A emissão do token continua limitada à interseção original. Typecheck, 404 testes MCP com um opcional ignorado, build e 25 testes de apresentação passaram. A alteração de apresentação ainda não foi publicada em HML. Não houve mudança de permissões, merge ou publicação em Produção.


### Evidência complementar do pedido OAuth HML

O parâmetro `scope` fornecido na tentativa contém `knowledge:read feedback:write knowledge:write cencihub:read movidesk:read`. A conta da captura é master ativa e a leitura do D1 HML confirmou os seis escopos habilitados, incluindo Cencihub e offline. O teste local da função de concessão com esse pedido retorna os cinco escopos solicitados. `offline_access` não foi solicitado nessa tentativa. A tela anterior omitiu Cencihub, mas a origem da diferença entre as tentativas permanece sem evidência conclusiva. Não foram acessados tokens nem alteradas permissões.


### 2026-12-22 — Retomada da PR #182

A consulta de bases foi removida do catálogo e do adaptador. A rota de interface web não consta no contrato da API e rejeitou o bearer em teste anterior. Permanecem sete consultas de leitura documentadas.

O adaptador original usa credenciais de serviço e permanece experimental. A decisão de usar contas individuais exige substituir esse mecanismo antes de qualquer publicação. O encapsulamento do bearer em sessão OAuth criptografada ainda não foi validado.

O OAuth atual emite tokens opacos, armazena hashes no D1 e valida renovação e revogação por registros no banco. A sessão Cencihub precisaria sobreviver à renovação sem persistir o bearer no D1. Avaliar vínculo com identidade, expiração, revogação, tamanho dos tokens e suporte efetivo de ChatGPT Web e Codex.

### 2026-12-31 — prioridades de infraestrutura e validação

A consulta somente leitura pelo e-mail completo fornecido pelo usuário retornou um cadastro na Íris PRD, sem erro e sem truncamento. O endereço consultado e os dados pessoais não são reproduzidos aqui. Isso valida a busca positiva no ambiente acessado; o SHA implantado não foi verificado pela chamada.

Para #149 e #150, a implementação local limita gravações de falhas por classe e categoria, limita tarefas por conta e globalmente e acrescenta limpeza agendada. Os testes novos usam D1 isolado. O build gera o cron de cinco minutos, mas a ativação efetiva do agendamento no Sites precisa ser confirmada após publicação autorizada. Não houve publicação nesta etapa.

Para #151, a substituição do acesso a estruturas internas do SDK está em avaliação local. O teste existente de esquemas de segurança ainda usa a assinatura antiga e precisa de autorização específica para adaptação, preservando suas verificações. A aceitação interativa da confirmação nativa depende do cliente real e deve ser distinguida dos testes locais.

## Próximos passos

- Confirmar o agendamento de limpeza no Sites após publicação autorizada e verificar os limites de #149/#150 no ambiente implantado.
- Concluir #151 após autorização para adaptar o teste existente de esquemas de segurança, executar a suíte e revisar o contrato do catálogo.


- Prototipar e revisar o fluxo de login individual e a sessão criptografada em homologação, sem credenciais em argumentos MCP ou logs.
- Validar renovação, desconexão, expiração e isolamento entre analistas nos clientes reais.
- Manter a PR em rascunho, sem merge ou publicação até a validação.


### 2026-12-22 — Ampliação das consultas Cencihub

A PR em rascunho acrescenta cenci_listar_cadastros, cenci_consultar_cadastro e cenci_listar_operacao. Os seletores usam exclusivamente caminhos do inventário de API previamente verificado. Cobrem cadastros operacionais, detalhes por ID, máquinas, estoques e entradas. Rotas de escrita, inclusive GET de vínculo de produto, e a rota web de bases permanecem fora do escopo.

O adaptador reconhece o envelope de paginação em array unitário observado em depósitos e medidas. Os resultados mantêm a projeção de campos permitidos e indicam truncamento. As listagens ainda não oferecem navegação por página; os parâmetros de paginação precisam ser confirmados no OpenAPI antes de expor novos argumentos.

O login individual e o encapsulamento de sessão continuam pendentes. O adaptador experimental ainda usa configuração de serviço e não está aprovado para publicação. Nenhuma credencial foi adicionada. Testes locais cobrem os caminhos fixos, projeção, autorização e catálogo MCP.


O OpenAPI 3.1 fornecido em 22/12/2026 foi comparado nas versões JSON e YAML, com conteúdo equivalente. Foram acrescentadas a pesquisa paginada de máquinas com os parâmetros documentados, a consulta de produtos da máquina e a listagem/detalhe de fornecedores com projeção limitada a campos comerciais. A consulta de estoque aceita filtros opcionais conforme o contrato. A paginação de outras listagens permanece limitada aos parâmetros explicitamente documentados. O relatório de consumo via POST e operações de vínculo seguem fora do escopo de leitura implementado.


### 2026-12-22 — Login individual Cencihub em rascunho

A PR #184 substitui a conta de serviço pelo login individual no consentimento OAuth da Íris. O formulário exige e-mail e senha Cencihub quando o escopo é concedido. O ambiente é fixo em homologação. O backend autentica na API, descarta a senha e encapsula o bearer com AES-256-GCM em credenciais OAuth de uso único ou rotativas. D1 recebe somente hashes dos códigos e tokens OAuth e metadados já previstos no fluxo.

O envelope vincula usuário Íris, cliente e recurso, separa os usos de código, acesso e renovação e expira no menor prazo entre a validade informada pela Cencihub e 15 minutos. O cliente precisa reconectar após expiração. A autorização D1 existente continua verificando a concessão e a revogação. A chave de 32 bytes em base64 deve ser configurada como secret exclusivo de HML em CENCI_SESSION_KEY. A rotação invalida as sessões existentes. Nenhum valor foi configurado ou publicado nesta etapa.

Testes sintéticos cobrem autenticação, origem, isolamento, adulteração, expiração, emissão, renovação, reutilização e ausência de bearer nos registros D1 simulados. A compatibilidade com os limites de tamanho de token e os fluxos reais do ChatGPT Web e Codex permanece pendente de homologação. A PR continua em rascunho.

### 2026-12-22 — Fronteira de reconexão OAuth

O erro relatado no botão de reconexão ocorreu em `auth.openai.com/api/accounts/authorize`. O cliente da captura coincide com o cliente de login gerenciado cadastrado no Site. Em testes sintéticos sem sessão, o mesmo endpoint respondeu `400 invalid_authorize_request` quando recebeu `resource` não vazio, tanto com /mcp quanto com /mcp/. Sem esse parâmetro, a resposta mudou para redirecionamento; isso não comprova autorização concluída. A descoberta pública de Produção anunciou o emissor da Íris.

A autorização MCP e o login do Site permanecem separados. O teste do handler verifica o retorno relativo e rejeita cliente ou escopos misturados. O smoke verifica o redirecionamento inicial do login gerenciado sem seguir a URL. Os manifestos continuam sem capability nativa `mcp`; a CI confere o contrato e a revisão via GitHub CLI.

A PR #183 foi redirecionada para prevenir essa regressão. A tolerância à barra proposta inicialmente não explica o erro no endpoint da OpenAI e foi retirada. A configuração interna do botão do ChatGPT continua fora do repositório. A reconexão interativa e a leitura autenticada precisam ser confirmadas no cliente afetado.

### 2026-12-23 — Consultas permanentes de catálogos

Foram adicionadas `movidesk_list_statuses`, `movidesk_list_urgencies` e `movidesk_list_categories`, com `movidesk:read`, páginas limitadas e atributos reconhecidos retornados pela API. O retorno declara cobertura de página e solicita ordenação por ID apenas quando indicada. A rota aceita somente os três caminhos fixos, sanitiza dados e mantém a credencial no servidor. O diagnóstico temporário de HML ganhou top, skip, ordenação opcional e a hipótese de caminho `justifications`. A existência desse caminho ainda precisa de confirmação autenticada.

A documentação oficial de [serviços](https://atendimento.movidesk.com/kb/pt-br/article/7440/api-servicos) descreve categorias e urgência padrão por serviço. A [API de tickets](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api) descreve compatibilidade de status com tipo e de justificativa com status. Esses vínculos não são garantidos apenas pela presença nos catálogos. A [documentação de justificativas](https://atendimento.movidesk.com/kb/en/article/134/criando-justificativas-para-os-status-dos-tickets) descreve a configuração administrativa. A [orientação de paginação](https://atendimento.movidesk.com/kb/pt-br/article/560756/resolucao-de-problemas-de-gerenciamento-configuracoes-e-acessos) recomenda ordenação estável por ID. A eficácia dos parâmetros em cada rota ainda depende de teste real.

Testes sintéticos cobrem projeção, limites, páginas vazias, caminhos fixos e escopos. O catálogo de transporte preserva o fingerprint das ferramentas anteriores. Nenhuma escrita no Movidesk foi solicitada ou executada nesta implementação.

### Homologação v27 — catálogo publicado em 2026-12-23

Fonte Sites `fc2eee3c15fb975674cd55d9c611016d996bc053`, deployment `appgdep_6b2c186d4c208191bdfab63406edc503` concluído, revisão de ambiente 20 preservada. Código da PR #189 em `3023b9ebaf3a464a444486f59835c1303202c258`. A consulta HTTP pública de tools/list retornou 35 ferramentas e incluiu as três novas e o diagnóstico. Raiz e metadados OAuth responderam 200. Essa descoberta não comprova execução autenticada dos novos catálogos. Produção não foi publicada.

Typecheck, suíte TypeScript, build e 25 testes de renderização passaram. O teste de transporte com fonte sintética verificou as três rotas, parâmetros de página, retorno vazio, erro 429 e remoção de dados não permitidos. A verificação de escopo sem permissão foi ampliada para as novas ferramentas. O Site preservou alterações de homologação já existentes. A paginação real e os vínculos continuam pendentes do teste autenticado indicado em Próximos passos.

### 2026-12-23 — Falha relatada na consulta de status em HML

O usuário forneceu dois relatórios de chamadas a `movidesk_list_statuses` com top=2, skip=0 e order_by_id=true. Ambos receberam UPSTREAM_UNAVAILABLE sem código HTTP da origem. As demais consultas foram interrompidas. O relatório é evidência fornecida pelo usuário, sem corpo bruto ou logs da origem. A descoberta pública da v27 e os testes sintéticos anteriores não comprovam o funcionamento autenticado.

A rota agrupava falhas de conexão, resposta inválida e limite de tamanho em respostas 502 pouco distinguíveis. O diagnóstico das três ferramentas passa a indicar a etapa segura de falha e o HTTP da origem quando disponível, sem expor corpo, token ou URL. Timeout e tamanho recebem códigos próprios. A causa do incidente permanece não confirmada até a nova observação autenticada. A consulta de ordenação é uma diferença frente à sondagem anterior e ainda precisa ser verificada. Nenhuma escrita foi executada.

### Homologação v28 — diagnóstico ampliado

Fonte Sites 1d1cb844551e0ce99827043943a25885c9fb3020, deployment appgdep_6b2c1d696e008191b50aba949683cf95 concluído, revisão 20 preservada. Build e typecheck passaram. A causa raiz da falha autenticada permanece não confirmada. A próxima chamada deve informar HTTP ou etapa segura, sem corpo ou credenciais.

### 2026-12-23 — Correção da paginação após retorno de HML

O usuário informou que a sondagem de status com top=2 retornou HTTP 200, array e returnedCount=5, com e sem ordenação. A consulta permanente retornou invalid_catalog_response (proxy HTTP 502). O código rejeitava arrays maiores que top. A evidência é compatível com essa rejeição, reproduzida com cinco registros sintéticos. O relatório não fornece a resposta bruta da origem.

A consulta permanente agora lê a coleção limitada a 128 KiB, valida IDs únicos e divide os registros na Íris. Quando solicitada, a ordenação por ID ocorre localmente. sourceCount informa a quantidade recebida nessa chamada, sem garantir que a API expôs todo o cadastro. A origem pode impor um limite próprio e os dados podem mudar entre páginas. A consulta falha de forma explícita se exceder o limite ou se os registros forem inválidos. Testes sintéticos cobrem cinco registros em três páginas, duplicatas, autorização, erros e transporte MCP. A validação autenticada em HML permanece pendente.

### Homologação v29 — paginação local

Deployment appgdep_6b2c217b9578819183e7a59b32837d72 concluído, fonte Sites f906a835ddcaa82bf2d38819b8862363ed36eb7a, revisão 20 preservada. Build e typecheck passaram. A API pode devolver mais itens que o top solicitado. A Íris agora ordena e divide localmente a coleção recebida e informa sourceCount. A completude da origem continua desconhecida. Falta validar as páginas com o conector autenticado HML.
### 2026-12-23 — Diagnóstico compartilhado das ferramentas Movidesk

A pedido do usuário, as consultas de tickets, pessoas, serviços e catálogos passam pelo mesmo mapeamento de falhas da Íris. O erro estruturado preserva categoria, origem, identificador de rastreamento, possibilidade de nova tentativa e, quando disponível, `details.stage`, `upstreamHttpStatus` e `proxyHttpStatus`. A mensagem curta também apresenta a etapa e o HTTP da origem quando disponíveis. Falhas de conexão, tempo limite, JSON inválido, formato inválido, configuração e tamanho excessivo são distinguíveis. O corpo bruto da resposta e credenciais não são retornados. Resultados vazios continuam sendo tratados conforme o contrato de cada ferramenta.

A sondagem diagnóstica mantém seu contrato próprio. Ferramentas de conhecimento e processos mantêm seus contratos. Testes sintéticos cobrem classificação, sanitização, transporte e regressão de anexos. Typecheck, build e suíte TypeScript passaram localmente; o relatório de testes está no log da execução local. A primeira execução identificou uma regressão na mensagem de ticket ausente, corrigida antes da suíte aprovada. Nenhuma consulta autenticada ou escrita no Movidesk foi executada nesta alteração. A validação autenticada em HML permanece pendente.
### Homologação v30 — diagnóstico compartilhado

Publicação concluída no Site Íris Hml, fonte Sites `c5a089f9da192254e736b2a0d9e060bfbcc8f025`, deployment `appgdep_6b2c25f1dfd0819190445accc43a5587`, revisão de ambiente 20 preservada. Código do monorepositório `ad77e5cefd1896d7720d1e65fc71e88d82b85794`. Typecheck do checkout HML passou. Raiz, metadados OAuth e descoberta pública MCP responderam 200; `tools/list` apresentou 35 ferramentas. O smoke público não executou consultas autenticadas. Produção não foi publicada. A validação funcional autenticada e a paginação real continuam pendentes.
A CI da primeira tentativa encontrou uma verificação textual da rota de tickets ainda vinculada à implementação antiga. A verificação foi atualizada para conferir o mapeamento e a chamada ao diagnóstico compartilhado. A suíte JavaScript local passou com 28/28; os testes de execução continuam cobrindo 401 e 429.

### 2026-12-23 — Paginação de status validada pelo usuário em HML

O relatório fornecido registra duas sequências de três chamadas de `movidesk_list_statuses` com top=2, skip=0/2/4 e order_by_id=true. A primeira identifica a v29; a segunda não informa explicitamente a versão. Em ambas, as páginas retornaram 2, 2 e 1 registros, com IDs 305449 a 305453 em ordem crescente, sem repetição. sourceCount permaneceu 5; nextSkip foi 2, 4 e null; mayHaveMore foi true, true e false. coverage=page_only. O relatório informa respeito ao intervalo mínimo de 65 segundos e ausência de erros.

A evidência confirma o percurso da coleção recebida nessas chamadas. A completude do cadastro na origem permanece desconhecida. O usuário informou uso exclusivo da Íris HML, somente leitura de status, sem consulta de chamados ou alteração no Movidesk. A evidência é o relatório fornecido pelo usuário, sem acesso independente aos retornos brutos. Não houve teste de urgências, categorias ou vínculos nesta rodada.

### 2026-12-23 — Preparação interna da edição de chamados

Iniciado o núcleo interno de preparação em [movidesk-ticket-edit-plan.ts](worker/movidesk-ticket-edit-plan.ts). Aceita título, categoria, urgência, status, justificativa, tipo e ID do serviço em formato limitado. Gera apenas diferenças e uma prévia dos valores anteriores e novos. Para campos configuráveis, exige validação confiável fornecida pelo servidor; o adaptador de catálogos ainda não existe. A mudança de status exige justificativa e o envio do status acompanha a alteração da justificativa. A checagem de estado compara os campos relevantes com uma nova leitura e detecta divergência. Não oferece bloqueio atômico na API externa.

A [documentação oficial de tickets](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api) descreve PATCH parcial e substituição de listas. A tabela principal marca owner e ownerTeam como somente leitura. Listas, vínculos adicionais e outros campos de semântica incerta continuam fora deste preparador até validação específica. Nenhum endpoint de escrita, ferramenta pública, permissão ou confirmação foi ativado. Nenhum chamado real foi consultado ou alterado. Typecheck e três testes unitários sintéticos passaram. Próxima etapa é conectar a validação dos campos aos dados confiáveis e concluir o mecanismo de confirmação e auditoria antes de habilitar escrita.

### Homologação v31 — fonte da preparação interna

Site Íris Hml publicado com fonte `93868a4e5a3b1854f4808bc044be28f258b5d41d`, deployment `appgdep_6b2c2b42a4d48191a9d02d2724c0fff9`, revisão de ambiente 20 preservada. Commit do código `e50223ef325bf5028e00252b1e4b8bf790e459fa`. Build e typecheck passaram; raiz, metadados OAuth e descoberta pública retornaram 200, com 35 ferramentas. O preparador permanece interno e sem chamada pública. O teste público não executou edição ou consulta autenticada. Produção não foi publicada.
### 2026-12-23 — Campos de edição na consulta individual

O relatório HML fornecido pelo usuário para o chamado autorizado mostrou que a busca por protocolo retornou categoria, justificativa, tipo e ID de serviço nulo, enquanto a consulta individual omitiu esses quatro campos. O código de `movidesk_get_ticket` descartava esses campos na projeção de saída, independentemente da resposta da origem. Essa causa explica a diferença observada quando os campos chegam à Íris; a resposta bruta da API não foi fornecida.

A consulta individual agora preserva categoria, justificativa, tipo e ID do serviço quando retornados, incluindo null nos campos de edição. Campos ausentes continuam ausentes. O contrato de saída declara os novos campos opcionais. Os demais campos mantêm o tratamento anterior de null. Teste sintético reproduz a diferença e verifica que dados não selecionados não são expostos. A preparação de edição continua bloqueando propostas sem valor atual conhecido. Nenhuma escrita ou nova consulta autenticada foi executada.
### Homologação v32 — campos da consulta individual

Fonte Sites `45234f4bd7f26040a767f0b7bfb13c7d5757915f`, deployment `appgdep_6b2c50d6ad34819188dba6e4201acafa` concluído, revisão de ambiente 20 preservada. Código `3dfc77ae8446108df90622f58b1a790db7bb73a9`. Typecheck, testes focados (69/69), build e descoberta pública passaram. A descoberta continua com 35 ferramentas e os escopos existentes. A validação autenticada da projeção corrigida permanece pendente; não houve alteração no Movidesk nem publicação em Produção.
### 2026-12-23 — Projeção de campos da v32 confirmada pelo usuário

O usuário confirmou em chamada somente leitura a `movidesk_get_ticket` da Íris HML, para o mesmo ticket de teste autorizado. A resposta trouxe `subject`, `category`, `urgency`, `status`, `justification` e `type`; `serviceFirstLevelId` veio explicitamente nulo. Nenhum dos sete campos estava ausente e não houve erro. O usuário informou que nenhum outro ticket foi consultado e nenhuma alteração foi feita. A correção de projeção do `movidesk_get_ticket` está confirmada para essa leitura autenticada. A ferramenta de escrita ainda não foi implementada ou ativada.
### 2026-12-23 — Base para confirmação MCP da edição

Foi adicionada a base de confirmação multi-round-trip para a futura edição. A solicitação exibe os valores atuais e propostos, assina o estado com o codec HMAC do SDK, liga a assinatura ao método e ao token OAuth da chamada, expira em dez minutos e valida que ticket e resumo da proposta continuam iguais no retorno. Só `accept` combinado à escolha `confirm` resulta em estado aceito. Recusa, cancelamento, estado inválido, mudança da proposta ou segredo ausente não liberam confirmação. O runtime moderno conecta o verificador assinado; nenhuma ferramenta pública de edição invoca o helper ainda.

Essa base protege a integridade e vincula a proposta à confirmação, mas ainda não torna a confirmação de uso único. A próxima integração precisa consumir `approvalId` numa gravação de auditoria durável e transacional e revalidar OAuth e ticket antes de qualquer PATCH. Reutilização concorrente e política de retenção continuam abertas no backlog. O scope `movidesk:write` permanece desativado; nenhuma escrita foi realizada. Typecheck passou. Não foram adicionados ou executados testes nesta alteração.

### 2026-12-23 — Auditoria de contratos e plano de padronização

Relatório HML fornecido pelo usuário descreve 35 ferramentas e valida paginação de status 2/2/1, com cinco registros recebidos. A interface relatou 2/35 saídas tipadas, sem captura de `tools/list` bruto. Na base `76a559dc5e9ed3307e926fd0eee270dfb3da94ad`, uma inspeção local do handler moderno, com Cloudflare simulado e paginação do catálogo, observou 31/31 schemas de saída objeto e 31/31 conjuntos de anotações booleanas. Não foi verificada conformidade de cada resposta nem o consumo pelo cliente HML. No momento desta auditoria, a PR #189 estava aberta e não mesclada, com quatro ferramentas de catálogo adicionais; a comparação foi feita contra a base 76a559d, anterior às alterações atuais de main. A reconciliação desta branch registra ambos os conjuntos sem substituir o snapshot da auditoria.

O [plano de padronização](../../docs/plans/iris-mcp-contract-standardization.md) organiza 12 frentes em P0, P1 e P2, com critérios por ferramenta, segurança, compatibilidade e evidências por camada. Esta rodada altera apenas documentação. Não houve chamadas autenticadas ao Movidesk, publicação, alteração de testes ou escrita em dados.

### 2026-12-23 — Padrão obrigatório de criação e revisão de ferramentas

O usuário pediu regras explícitas no AGENTS do MCP antes de alterações nas ferramentas. A revisão do relatório fornecido, dos contratos e registros em worker/mcp-tools.ts, knowledge-tools.ts, work-process-tools.ts, feedback-tools.ts e health-tools.ts, do transporte em worker/mcp.ts e do histórico deste dossier fundamentou a seção [Padrão obrigatório para criar e revisar ferramentas](./AGENTS.md#padrão-obrigatório-para-criar-e-revisar-ferramentas). Ela reúne critérios de necessidade, semântica, orientação ao modelo, schemas, autorização, efeitos, erros, paginação e testes no transporte. Os contratos existentes continuam preservados.

Esta entrega é normativa e documental. Não altera ferramentas, testes, publicação ou dados. A conformidade de cada ferramenta existente com todos os critérios ainda precisa ser avaliada no plano de padronização. A evidência do relatório de cliente e a inspeção do catálogo local permanecem distintas, conforme o registro anterior.
### 2026-12-24 — Reconciliação da PR #189 com a main

A branch da PR #189, originalmente no SHA `23c72c0e40efcca65862dc38b164284eddbfefdf`, foi comparada e reconciliada com a main `0d363182898ef31ec706cfc20d49f9ae8cf86e19`; a base comum era `76a559dc5e9ed3307e926fd0eee270dfb3da94ad`. O único conflito foi no fim deste dossier. Foram preservados os registros de catálogos, diagnósticos, paginação, preparação de edição e projeção da v32 da PR #189, junto com o plano e a auditoria documental que chegaram pela main. O registro da auditoria de 31 ferramentas fica identificado como snapshot da base examinada, separado das 35 ferramentas vistas no catálogo da HML v27-v32 da PR #189.

A reconciliação não remove nem substitui ferramentas, scopes, handlers, testes, instruções ou arquivos da PR #189; a alteração funcional original continua aditiva: três consultas de catálogo sob `movidesk:read`, diagnóstico temporário, diagnóstico compartilhado e campos adicionais de leitura de ticket. A PR #193 permanece separada e não foi mesclada; as duas PRs ainda compartilham o helper interno de confirmação e exigem revisão de compatibilidade antes de qualquer merge em sequência. Nesta worktree local não havia `node_modules`; por isso testes/build locais não foram executados. A CI posterior do head reconciliado consta abaixo. Nenhuma chamada ou escrita real no Movidesk, publicação ou merge foi feita.

A CI Quality #51488912033 (run 587) passou em 9/9 jobs no head reconciliado dba991161de5cabb7929f55c7c108ceb97faae2f: lint do workflow, integração MCP/Supabase, scripts multiplataforma, Node/build/typecheck, MCP v2, plugin/catálogo, fronteira OAuth/GitHub CLI, browser admin e migrations/pgTAP isolado. Isso valida o código e os testes executados pela CI neste SHA; não substitui o teste autenticado de paginação de urgências/categorias nem prova disponibilidade ao cliente. Produção permaneceu inalterada.

### 2026-12-24 — Linha de base do P0 de schemas de saída

No snapshot da main após a PR #192 e antes da integração da PR #189, examinei o catálogo moderno construído pelos registradores e retornado pelo handler MCP tools/list. A amostra usa stores sintéticos e não acessa Movidesk nem Supabase. O catálogo contém 31 ferramentas. Todas expõem título, descrição, esquemas de entrada e saída do tipo objeto, as quatro anotações booleanas e os escopos configurados. O inventário de nomes e escopos da regressão de catálogo confirma as 31 entradas esperadas nesta base.

A inspeção recursiva dos schemas serializados contou 1.172 propriedades em entradas e saídas, inclusive itens de listas, objetos aninhados e alternativas. As 187 propriedades de entrada têm descrição. 285 propriedades de saída, distribuídas em 14 ferramentas, não têm descrição própria. Isso é uma lacuna de explicação no schema, não prova isolada de erro no comportamento: parte do significado pode estar explicada na descrição geral da ferramenta. A distribuição foi movidesk_get_ticket_timeline (1), movidesk_classify_ticket_issue (5), movidesk_find_similar_tickets (3), movidesk_detect_recurrent_issues (50), knowledge_list_sources (20), knowledge_get_record (31), knowledge_search (13), knowledge_import_movidesk_ticket (9), work_process_get (36), work_process_list (21), work_process_get_proposal (37), work_process_list_proposals (40), work_process_search (11) e record_feedback (8). As outras 17 ferramentas não apresentaram propriedades sem descrição na árvore inspecionada.

Os testes existentes de contrato, caracterização e smoke local passaram: 92/92. Eles verificam a descrição recursiva de todas as entradas e saídas de um subconjunto de ferramentas; a árvore de saídas das demais ferramentas não é totalmente coberta por essa asserção. O teste de fingerprint protege o catálogo inteiro contra mudanças não revisadas. Esta auditoria não alterou testes, código de ferramenta ou dados. Nenhum catálogo da HML foi capturado nesta etapa. Esse snapshot não incluía os quatro nomes adicionados pela branch #189 (três consultas permanentes e a sondagem restrita à HML). A branch candidata passa a 35 ferramentas, mas os schemas dessas quatro ainda precisam entrar na triagem P0. A CI Quality #51483034055 passou nos nove jobs no commit dced73ebeaad29bcbd106c97676d488a9ad7c1b2.

**Próximo passo do P0:** avaliar as 285 propriedades no contexto das descrições gerais e dos handlers, marcar somente as que precisam de explicação própria e preparar uma alteração documental de schema com comparação do wire. Qualquer atualização do fingerprint ou das asserções existentes precisa de autorização explícita; a evidência da HML e do cliente permanece uma etapa distinta.

### 2026-12-24 — Reconciliação após a integração da PR #194

A PR #194 foi integrada por squash na main em `bac9fd0d6da867415f3e182dbbf8eb7bc59c4704`. A branch #189, então no head `634433610726b0f8668c725afa5d33a83569b500`, foi atualizada contra esse SHA. O único conflito voltou a ocorrer no dossier MCP. A resolução conserva os registros operacionais e de validação da #189 e a auditoria P0 da #194, rotulando 31 ferramentas como fotografia da main antes da #189 e anotando separadamente os 35 nomes na branch candidata. O item de backlog P0 foi combinado com os smokes de paginação/vínculos ainda pendentes, sem descartar nenhum critério.

Essa atualização de base não alterou runtime ou testes da #189. A worktree não dispõe de `node_modules`; aguardo a CI no novo head para verificar o conjunto integrado. Não houve chamada ou escrita no Movidesk, merge da #189 ou publicação.

### 2026-12-24 — P0, inventário e descrições da base integrada

O comando `npm run inventory:mcp-contracts` consulta os catálogos locais dos transportes moderno e legado, sem executar ferramentas ou acessar fontes externas. Aceita `--schemas` para incluir os esquemas e `--output caminho` para gravar o inventário. `npm run check:mcp-contracts` verifica paridade de metadados, esquemas de objeto, autorização declarada, anotações e descrições de propriedades percorridas.

Na base integrada em `03b98686cf9f2f3794bfe0443ed56e51d03cd21d`, a descoberta local retornou 34 ferramentas em ambos os transportes. A primeira medição encontrou 285 propriedades de saída sem descrição própria em 14 ferramentas. Foram acrescentadas descrições nos esquemas compartilhados e nas saídas específicas. O inventário posterior não encontrou propriedades sem descrição nos caminhos percorridos e não encontrou diferenças de metadados entre os transportes.

A comparação do catálogo serializado antes e depois, removendo apenas chaves `description`, encontrou estrutura idêntica nas 34 ferramentas. Essa comparação não executa handlers nem comprova resultados reais, consumo pelo cliente ou publicação. Nenhuma consulta ao Movidesk ou ao Supabase foi executada. O comando de inventário passou e `git diff --check` não apontou erros.

As descrições alteram os dois hashes fixados em `tests/tool-security-schemes.test.ts`. Os hashes originais foram reproduzidos na base anterior. Os novos valores calculados são `f043d7a98fda1c754e169e173d617b465003a6aa20f25cb17fb081680c8ea1a3` e `f7709b7b19ead6ca7f7dc10c0cf65a26f4120ff5648d8a752ae6b8fb64603bec`. O teste existente permanece intacto até autorização explícita para atualizar os valores, conforme o AGENTS e o plano. A suíte de testes não foi executada nesta rodada.

O restante do P0 segue aberto. A próxima rodada deve comparar erros por domínio, revisar os indicadores de continuidade e conferir as restrições condicionais nos esquemas e nos handlers. A validação autenticada em Homologação e o consumo pelo cliente permanecem etapas independentes.

### 2026-12-24 — P0, erros, continuidade e condições de entrada

Com autorização do usuário, os dois valores de referência em `tests/tool-security-schemes.test.ts` foram atualizados. As asserções foram preservadas. Os valores finais, calculados sobre o catálogo legado serializado com a ordenação do teste, são `df9a9a3fa9a5320e2c56b6a301e00b1c5af1f243fd382f4cffcd958c0ff48de4` e `55dc82eeb861cd972e81328128446af4f0f05c90deec0a36f1556f2587c294eb`.

O envelope compartilhado de erro reúne código, mensagem, origem, status opcional, repetição, espera, identificador, detalhes e indicadores de efeito. Movidesk, conhecimento, processos e feedback preservam seus códigos e mapeamentos específicos. A falha ao registrar proposta de processo sinaliza efeito possível quando a resposta da base é incerta e orienta conferir o painel antes de repetir com a mesma chave. Desafios OAuth continuam no protocolo. Um identificador retornado permite correlação quando a chamada é registrada na telemetria, mas sua presença isolada não comprova um evento persistido. Saúde continua expressando indisponibilidade por estado de dependência.

Backlog e métricas agora retornam `page_coverage` por fonte com quantidade desta página, total global desconhecido, estado e próximo offset. O backlog aceita os indicadores de fonte concluída e devolve `next` para continuar sem reler a fonte. Os campos anteriores foram preservados. O fim observado depende da página e das indicações fornecidas pelo cliente, sem garantia de snapshot entre chamadas.

Os esquemas publicados passaram a expressar exclusividade de identificadores, critérios seletivos, condições de datas das métricas e condições de proposta de processo nos casos cobertos. Os validadores dos handlers continuam ativos. Ordenação de datas, validade do calendário e regras que dependem de valores ou do estado da fonte permanecem no servidor. A busca textual também rejeita identificadores simultâneos antes de consultar a origem.

O inventário local encontrou 34 ferramentas com metadados equivalentes nos transportes moderno e legado. `npm run check:mcp-contracts`, `npm run typecheck` e `git diff --check` passaram. A suíte de testes não foi executada nesta rodada. Ainda falta a matriz sintética de erros e respostas, a revisão de cobertura das demais coleções e a validação de entradas nos dois transportes. Nenhum serviço externo foi consultado ou publicado.

### 2026-12-24 — P0, validação sintética e correção de descrições

Na PR #196, a execução inicial de 198 testes encontrou uma falha no catálogo publicado: campos repetidos em condições JSON Schema não tinham descrição própria. A geração das condições passou a reutilizar as descrições do campo raiz, sem mudar a condição. Com autorização anterior para os dois valores de referência do teste de segurança, os hashes foram recalculados sobre o catálogo serializado e atualizados sem alterar as asserções.

O novo teste `tests/mcp-p0-contracts.test.ts` verifica a classificação de erros Movidesk, erros de leitura Knowledge e Processos, efeito incerto de gravação de processo, páginas vazias, falhas, duplicatas e limite do backlog, além de condições de entrada e uma resposta de backlog contra o schema publicado. Os testes de métricas, feedback, processos, conhecimento, catálogo e runtime OAuth local também foram executados com dados sintéticos. O inventário local confirmou 34 ferramentas com metadados equivalentes nos dois transportes. Typecheck e verificação do inventário passaram.

A validação usa leitores e respostas locais simulados. Ainda não cobre todas as respostas de todos os handlers contra os schemas nem comprova consumo pelo cliente ou publicação. Nenhum chamado foi consultado e nenhum serviço externo foi alterado.

### 2026-12-24 — Inventário de continuidade do P0

A leitura dos esquemas locais e dos handlers identificou as seguintes formas de cobertura. Os nomes abaixo são ferramentas publicadas no catálogo local da PR #196.

| Ferramentas | Continuidade e limite |
| --- | --- |
| `movidesk_get_backlog`, `movidesk_get_ticket_metrics` | Duas fontes independentes, offsets e indicadores de fonte concluída. Cobertura por página, sem total global ou garantia de retrato estável. |
| `movidesk_list_ticket_attachments` | Cursor sobre anexos reconhecidos no chamado. `hasMore` indica continuação e `complete` também considera metadados ausentes. |
| `movidesk_list_statuses`, `movidesk_list_urgencies`, `movidesk_list_categories` | Offset e `nextSkip`; `mayHaveMore` sinaliza possibilidade. Uma página cheia não comprova a quantidade global. |
| `movidesk_search_tickets`, `movidesk_list_open_tickets`, `movidesk_search_people`, `movidesk_list_services`, `movidesk_list_metadata` | Offset com indicador de truncamento. Pessoas e serviços exigem critério seletivo. A cobertura depende dos filtros e do limite da origem. |
| `movidesk_search_ticket_content`, `movidesk_find_similar_tickets`, `movidesk_detect_recurrent_issues` | A análise usa páginas de candidatos. Resultados e grupos de uma página não demonstram cobertura global. Recorrência também pode ter falhas de enriquecimento. |
| `knowledge_list_sources`, `knowledge_get_record`, `knowledge_search`, `work_process_get`, `work_process_list`, `work_process_list_proposals`, `work_process_search` | Cursor e indicadores de continuidade. Cursor vinculado à consulta quando aplicável. A conclusão se refere ao conjunto consultado e às permissões vigentes. |
| `movidesk_get_ticket_timeline` | Contador esperado quando fornecido pela origem; `complete` pode ser nulo. Não oferece continuação de páginas de ações. |

As ferramentas de leitura pontual, saúde e gravação restantes não oferecem paginação de coleção ao cliente. A classificação foi feita por inspeção local. Ainda é necessário comparar saídas sintéticas de cada handler com os esquemas publicados e verificar casos de limite, alteração da origem e respostas parciais onde ainda não houver teste dedicado. A existência dos indicadores não comprova estabilidade dos dados entre chamadas.
### 2026-12-24 — P0, validação de resultados publicados

Na PR #196, `tests/mcp-wire-results.test.ts` registra uma entrada e uma resposta sintética por ferramenta, comparando os resultados com os esquemas JSON obtidos do catálogo publicado localmente. O inventário compara os metadados dos transportes moderno e legado, incluindo esquemas. Foram usados dados fictícios, inclusive registros preenchidos para conhecimento e processos. Falhas simuladas das fontes também foram verificadas nas ferramentas que as consultam. Erros sem conteúdo estruturado continuam identificados por `isError`. Saúde representa dependências indisponíveis em seu próprio estado.

Foi encontrada uma incompatibilidade entre erros estruturados e esquemas que exigiam campos exclusivos de sucesso. A publicação passou a aceitar os campos obrigatórios de sucesso ou o objeto de erro validado. As definições dos campos permanecem no objeto raiz. O catálogo de consulta de chamado também exige o registro em caso de sucesso. Os dois hashes de referência autorizados foram recalculados sem alterar as asserções do teste existente.

`tests/mcp-pagination-boundaries.test.ts` verifica a rejeição de cursor de anexo após mudança dos dados ou do limite e mostra que a inserção de registros entre páginas de catálogo pode repetir um ID. A cobertura continua restrita à página observada. O recorte de 246 testes passou, incluindo runtime OAuth local, testes de saúde e domínios. Typecheck e inventário passaram. A validação foi local com fontes simuladas, sem chamadas a chamados reais, alteração de serviços externos ou publicação. A validação autenticada no cliente e a observação dos limites reais da origem permanecem pendentes.

### 2026-12-24 — Correção após a verificação completa da PR #196

O [CI #51520935177](https://github.com/gmtth/beta-all/actions/runs/51520935177), no SHA `41cabeb4afddfeb7e105ba6e1b2d381547c3d38d`, registrou falha no smoke de erro de envio de proposta. O teste existente esperava a mensagem iniciada por “Não foi possível registrar a proposta”, enquanto o novo texto usava outra formulação. A mensagem foi ajustada para preservar essa indicação e esclarecer que o resultado não foi confirmado, orientando conferir o painel antes de repetir com a mesma chave. O teste existente permaneceu intacto.

A suíte TypeScript completa executada localmente passou com 462 aprovados, zero falhas e um teste opcional ignorado de integração PostgREST local. A integração com banco isolado é verificada separadamente no CI. A verificação do novo SHA e a revisão independente permanecem pendentes. Não houve merge ou publicação.

### 2026-12-24 — Validação autenticada limitada na Íris HML

Após a integração da PR #196 (`d37a7905`) e a publicação de Produção v143, o conector IRIS HML respondeu a uma verificação básica de saúde. A identidade foi validada, o ambiente informado foi `homologation` e Movidesk e Supabase estavam online. O modo básico verificou conexão, sem validar as operações profundas de conhecimento e processos.

Uma consulta de linha do tempo com o único chamado de teste autorizado e identificadores simultâneos retornou `INVALID_ARGUMENT`, sem efeito colateral informado. A listagem de status com tamanho 2 e ordenação por ID retornou páginas nos offsets 0, 2 e 4, com 2, 2 e 1 registros distintos. A última página informou `nextSkip=null` e `mayHaveMore=false`. Houve intervalo mínimo de 65 segundos entre consultas ao catálogo. A cobertura informada permaneceu `page_only`; a quantidade observada não comprova o total cadastrado na origem.

O Sites da HML registrou publicação bem-sucedida da v33, fonte `869cfe01e4535e65e010db0bb2f6689c11d178c6`, deployment `appgdep_6b2cb41061688191a056ffe80db406a7`. A versão de aplicação informada pelo conector foi `1.1.0`, sem SHA de runtime. Não há evidência de que a HML esteja executando o código integrado na PR #196. Não houve publicação ou escrita nesta validação.

### 2026-12-24 — Publicação da PR #196 em Homologação v34

Com autorização do usuário, o código integrado em `d37a7905a86e1372ca31a2b5d3585b4a4934159d` foi sincronizado exclusivamente para o Site de Homologação. A simulação indicou 124 arquivos, quatro arquivos rastreados obsoletos e quatro substituições de origem. O build Vinext e o empacotamento passaram. Fonte Sites `96f8644fccbea7f23dc6319b44149c259eb0791c`, versão 34, deployment `appgdep_6b2cb9119910819190f148c9a5fe1024` com estado `succeeded`, revisão de ambiente 20 e audiência pública preservada. Produção não foi publicada nesta etapa.

O conector autenticado IRIS HML informou ambiente `homologation`, identidade autenticada e dependências D1, Movidesk e Supabase disponíveis. A saúde geral retornou `degraded` com verificação básica e módulos com `dependency_available`, sem verificações profundas. Uma consulta de status com `top=2` retornou dois registros, `nextSkip=2`, `mayHaveMore=true` e cobertura `page_only`, após intervalo de 65 segundos. A consulta não comprova a completude do catálogo. Não houve escrita em chamados. As requisições HTTP diretas aos metadados receberam 403 e ao MCP 406 neste cliente, portanto não validaram a descoberta pública.

### 2026-12-24 — P1, proteção da retomada de tarefas

Na execução de recorrências como Task, uma execução antiga podia renovar a concessão ou gravar o resultado depois que outra execução retomava uma concessão expirada. A renovação e a conclusão agora exigem o prazo de concessão atual, ainda válido, além de tarefa, usuário, recurso e estado `working`. A perda da concessão interrompe a execução local. A limpeza do controlador preserva uma eventual execução mais recente.

O novo teste `tests/mcp-task-lease.test.ts` usa D1 local isolado e verifica renovação, prazo expirado, concessão substituída, usuário diferente e conclusão pelo responsável atual. Os três testes de tarefas, typecheck e inventário de 34 contratos passaram. A suíte TypeScript completa passou com 463 aprovados, zero falhas e um teste ignorado. Não houve alteração do protocolo, testes existentes, banco remoto ou publicação. A prova cobre as operações de armazenamento e não comprova retomada em um cliente MCP real.

A revisão das anotações identificou um ponto para decisão posterior. A importação de conhecimento pode substituir trechos existentes na base quando o conteúdo muda, enquanto anuncia `destructiveHint=false`. Corrigir essa indicação altera o contrato publicado e as expectativas existentes do teste de catálogo. A alteração desses testes requer autorização explícita conforme o AGENTS. A revisão de capacidades de Tasks no cliente, elicitação e saúde por ferramenta continua pendente.

### 2026-12-24 — Reconciliação da confirmação de edição

A confirmação de edição passou a consumir o identificador assinado antes do PATCH. Uma inserção única no D1 impede que duas retomadas da mesma confirmação enviem duas escritas. A tabela guarda somente o identificador e a expiração por até dez minutos após o consumo, com limpeza na próxima tentativa. Falha no armazenamento bloqueia a escrita. O registro não substitui o histórico nativo do Movidesk e não elimina a janela de alteração externa entre a leitura e o PATCH.

O teste sintético com D1 local verificou oito tentativas simultâneas e uma única aquisição. O transporte também verifica a repetição após resultado incerto, sem segundo PATCH. Typecheck e os testes focados passaram. Não houve escrita no Movidesk nem publicação.

### 2026-12-24 — Escopos na conexão e reconexão

O desafio OAuth passou a anunciar o conjunto completo do recurso em falhas de token e de escopo, sem depender das permissões habilitadas na conta. Cencihub HML mantém seu recurso separado. Os contratos de autorização das ferramentas continuam mínimos.

O formulário preserva o pedido original separadamente do conjunto apresentado para concessão. O POST verifica novamente as permissões e informa o escopo concedido quando há diferença. A tela mantém as seções de permissões concedíveis, solicitadas não habilitadas e habilitadas não solicitadas.

Novos testes sintéticos cobrem desafios iguais, consentimento parcial e mudança de permissão entre a página e o aceite. O smoke público de HML passou nas rotas de recurso e no retorno do login, mas o metadata do emissor publicado divergiu do esperado quanto a cencihub:read. A publicação e a reconexão interativa no cliente permanecem sem validação nesta alteração.

### 2026-12-24 — Escopos nos desafios OAuth

O desafio de token inválido aponta para a descoberta completa do recurso, sem incluir escopo restritivo. O desafio de permissão insuficiente informa os escopos da operação, preservando a separação Cencihub. O consentimento continua mostrando permissões concedíveis, solicitadas não habilitadas e habilitadas não solicitadas. A escolha enviada pelo cliente e a interface de reconexão requerem validação interativa em cada cliente.

### 2026-12-24 — Publicação OAuth da PR #200

A PR #200 foi integrada em `76a21e9e` e publicada em Produção v144. CI, build e smoke público OAuth passaram. A descoberta aponta para os metadados do recurso e o desafio de permissão insuficiente informa os escopos da operação. O consentimento preserva os três grupos de permissões. A reconexão interativa no ChatGPT/Codex permanece pendente. Evidência de deployment em [Sites](../../docs/components/sites.md).

### 2026-12-24 — Cobertura de escrita no diagnóstico OAuth

O health check omitia `movidesk:write` da lista de scopes verificados. Assim, `permissionCheck=complete` podia induzir à conclusão incorreta de que a escrita não estava autorizada. O diagnóstico agora verifica todos os scopes funcionais do recurso principal, preservando Cencihub em recurso separado. A ferramenta de edição continua exigindo leitura e escrita no token e na conta. Testes sintéticos cobrem concessão, ausência, revogação e falha de verificação. A permissão efetiva de uma conexão publicada precisa ser confirmada após publicação. Nenhuma escrita no Movidesk foi executada.

### 2026-12-24 — Revisão dos contratos de leitura Movidesk

Os 22 instrumentos de leitura anunciam somente `movidesk:read`. A edição mantém a exigência de leitura e escrita e a confirmação nativa com proteção contra repetição. O proxy de tickets, pessoas, serviços e catálogos passa a distinguir escopo insuficiente de token inválido. O MCP preserva essa distinção na resposta. Os filtros booleanos agora aceitam os booleanos JSON publicados e rejeitam strings, que antes podiam converter `"false"` em `true`. Os schemas publicados permanecem iguais aos contratos revisados.

Validação local sintética com 485 testes TypeScript aprovados, um ignorado, 29 testes JavaScript aprovados, typecheck, build e inventário de 35 contratos compatíveis entre transportes. Não houve escrita no Movidesk. A confirmação da conexão publicada e das permissões efetivas permanece dependente de publicação e autorização no cliente.


### 2026-12-24 — Reconciliação de rejeição parcial na edição

A evidência fornecida pelo usuário para o chamado de teste 7539 mostrou HTTP 400 após alteração de tipo no chamado e na ação. A restauração posterior confirmou os campos expostos, com mudança de lastUpdate. A sequência não foi exposta e sua restauração não foi comprovada.

O fluxo passa a reler o chamado após rejeição HTTP, conferir a autorização e sinalizar resultado incerto quando houver diferenças observáveis ou a leitura falhar. Uma rejeição sem diferenças observadas informa o limite da verificação. Nenhum PATCH é repetido automaticamente. Valores novos ausentes do catálogo consultado bloqueiam antes da confirmação. Datas UTC equivalentes são comparadas com a mesma representação, preservando precisão fracionária.

Os testes sintéticos cobrem alteração parcial com HTTP 400, leitura indisponível, rejeição sem diferença observável, catálogo não validado e datas equivalentes. Não houve escrita real no Movidesk, merge ou publicação nesta correção. A leitura pode omitir campos e efeitos do provedor, e não há transação atômica demonstrada para o PATCH.

### Evidência adicional de clientes e HTTP 400

No chamado de teste autorizado, o envio isolado de `clients: []` reproduziu HTTP 400; a releitura dos campos expostos e de `lastUpdate` não mostrou alteração. O envio do vínculo original retornou unchanged. Isso identifica um gatilho suficiente para 400 nessa amostra, sem provar exclusividade no lote. A [documentação do Movidesk](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api) descreve a estrutura de clientes e seus identificadores obrigatórios. A edição bloqueia uma lista vazia antes do PATCH. Respostas 4xx exigem releitura porque outro lote apresentou alteração parcial apesar do erro. Campos omitidos na leitura permanecem sem comprovação.

### Status, justificativa e motivo do provedor

No chamado autorizado, o par isolado de status e justificativa recebeu HTTP 400 e a releitura não mostrou alteração dos campos expostos ou de lastUpdate. A amostra não demonstra qual vínculo é válido nem qual falha ocorreu primeiro no lote. O preflight verifica a relação quando o catálogo a informa e registra a limitação quando ausente. O motivo retornado ao cliente é limitado a uma área reconhecida em uma resposta JSON pequena, sem texto livre do provedor. Essa indicação identifica uma menção, sem afirmar causalidade. A releitura após 4xx continua necessária.

### 2026-12-28 — P1, auditoria local das anotações MCP

O comando `node scripts/audit-mcp-annotations.mjs`, executado em `mcp/movidesk`, reutiliza o inventário do catálogo serializado e compara as quatro indicações com uma classificação revisada dos efeitos. Ferramentas novas, ausentes ou duplicadas exigem revisão. O comando retorna código 1 se encontrar divergência e permanece diagnóstico opcional, sem alterar o CI ou os contratos publicados.

Na base `b7ede8a0`, a auditoria dos 35 registros encontrou uma divergência em `knowledge_import_movidesk_ticket`: `destructiveHint=false`, embora a [rotina de importação](../../infra/supabase/migrations/20261215160000_report_controlled_knowledge_import.sql) substitua trechos armazenados quando o conteúdo muda. A indicação esperada pela auditoria é `true`. A correção do contrato e das expectativas do teste existente de catálogo depende de autorização explícita para modificar esse teste. A auditoria não executa ferramentas nem consulta serviços externos.

Os dois testes novos da auditoria passaram. O inventário existente e o typecheck passaram. A auditoria terminou com código 1 pela divergência descrita, que continua aberta. Nenhum teste existente foi alterado e não houve publicação.

A revisão da PR #208 identificou que grupos de classificação duplicados poderiam sobrescrever uma indicação. A construção do mapa agora rejeita nomes repetidos e um terceiro teste novo cobre esse caso.

### 2026-12-25 — cobertura do health check

O status legado degraded em basic indicava ausência de probes RPC, inclusive quando a conectividade passava. O campo estruturado assessment distingue checks_passed, failed e inconclusive, informa depth e motivos estáveis. O status resume os probes executados; consumidores devem consultar assessment para cobertura para distinguir cobertura de falha. Basic não executa RPCs; deep verifica as RPCs declaradas. Feedback e escritas continuam sem prova funcional. Nenhuma escrita externa foi executada.

### 2026-12-28 — P1, declaração de formulário inválida

O detector de elicitação aceitava a presença de `form` mesmo quando o valor era nulo, primitivo ou lista. A verificação agora exige um objeto para o formulário explícito e preserva a declaração legada vazia. Isso evita iniciar uma confirmação com uma declaração malformada. A verificação é local e não comprova suporte de um cliente real.

O novo teste `tests/mcp-elicitation-malformed.test.ts` reproduziu a falha antes da correção e passou depois. Os testes existentes de capacidade e transporte também passaram, assim como typecheck e inventário dos 35 contratos. A suíte TypeScript teve 494 aprovados, um ignorado e zero falhas. Nenhum teste existente foi alterado. Não houve publicação ou escrita externa.

A revisão da PR #207 identificou ainda `applyDefaults` com tipo inválido dentro de um formulário válido. O detector agora aceita somente booleano ou ausência desse campo, conforme o SDK instalado. Um novo teste cobre valores inválidos e booleanos. A revalidação da PR é necessária após esta correção.

### 2026-12-28 — P1, indicação de substituição na importação

Com autorização do usuário para ajustar as expectativas específicas do teste existente, `knowledge_import_movidesk_ticket` passou a declarar `destructiveHint=true`. A importação pode substituir trechos da cópia de conhecimento quando o conteúdo muda. O chamado original permanece intacto e os escopos de autorização não mudaram.

O teste de catálogo teve somente a expectativa dessa indicação e os dois hashes de referência recalculados. A comparação dos inventários serializados com schemas antes e depois encontrou uma única diferença entre 35 ferramentas, nesse campo. A auditoria local passou sem divergências. Testes focados de catálogo e auditoria, typecheck e inventário passaram. Não houve importação real, escrita externa ou publicação.

A suíte completa encontrou uma segunda expectativa antiga em `tests/knowledge-tools.test.ts`, que também exige `destructiveHint=false`. Foram 494 testes aprovados, um ignorado e um com falha nessa asserção. A alteração desse teste existente ainda requer autorização específica. A entrega aguarda esse ajuste e a repetição da suíte.

### 2026-12-28 — Consultas com prazo de 60 segundos e conclusão da indicação de importação

O usuário autorizou ajustar a expectativa específica de importação e limitar a proposta da PR #205 às consultas. A versão desta conversa mantém os prazos anteriores das escritas e dos diagnósticos de saúde. Consultas de Movidesk, Cencihub, conhecimento, processos e feedback usam 60 segundos por requisição à origem. O limite de uma operação composta pode ser diferente. O teste de importação agora confirma a indicação de possível substituição dos trechos da cópia.

O teste novo `tests/query-timeout.test.ts` verifica os prazos de consultas, saúde e escritas com respostas sintéticas, além do cancelamento do proxy Movidesk. A suíte TypeScript passou com 497 aprovados, um ignorado e zero falhas. Os testes focados adicionais, a verificação de tipos, o inventário dos 35 contratos e a auditoria das indicações passaram. Nenhum serviço externo foi chamado nesses testes.

A PR #205 pertence a outra conversa. A proposta corrigida é entregue na branch exclusiva desta conversa para preservar o isolamento. O estado de integração e publicação deverá ser confirmado separadamente. Os testes interativos com o usuário ficam para o aceite final.

### 2026-12-28 — Verificação local do horário de SLA

A [documentação do Movidesk](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api) exige UTC para `slaSolutionDate` e mostra exemplos de leitura sem sufixo de fuso. A inspeção do plano e do envio PATCH confirmou que a data proposta é serializada sem ajuste adicional. A comparação interpreta a data sem fuso como UTC e preserva a precisão fracionária.

O novo teste sintético `tests/movidesk-sla-timestamp.test.ts` confirma equivalência entre representações do mesmo instante e mantém uma diferença de três horas como divergência. Os testes focados passaram (10/10), assim como a verificação de tipos. Nenhuma chamada externa ou escrita foi realizada. O relato anterior não inclui os valores brutos do envio e da leitura, portanto a origem da diferença permanece não verificada.

Próxima verificação do SLA: obter, em teste autorizado e com dados sanitizados, o valor exato enviado e o valor bruto devolvido pela API antes de qualquer formatação. Não aplicar compensação fixa de fuso sem essa evidência.

### 2026-12-28 — Campos de SLA na leitura do chamado

A consulta fornecida pelo usuário na Íris PRD confirmou a ausência dos três campos de SLA na resposta de `movidesk_get_ticket`. A inspeção do código identificou que a lista de campos permitidos da ferramenta os omitia. Isso explica a ausência na resposta MCP, sem demonstrar se o Movidesk os retornou no chamado real.

A correção local inclui `slaSolutionDate`, `slaSolutionDateIsPaused` e `slaSolutionChangedByUser` na leitura, preservando valores originais, `null` e a distinção de ausência. Não altera o PATCH, a confirmação ou os demais campos. Novos testes sintéticos cobrem horário sem conversão, booleanos, nulos e ausência. Os 68 testes focados, a verificação de tipos e o inventário dos 35 contratos passaram. Nenhuma escrita externa foi executada.

Após integração e publicação, repetir a leitura do chamado autorizado para verificar se a origem fornece o prazo. A diferença de três horas permanece sem causa confirmada até obter o valor original.
### 2026-12-28 — Aceite funcional informado na Íris Produção

O relatório fornecido pelo usuário informa diagnóstico profundo `healthy` / `checks_passed` na aplicação 1.1.0, com autenticação e permissões completas. Movidesk, Supabase, conhecimento e processos responderam às verificações disponíveis. O trace do diagnóstico foi `7c3a273a-def4-4229-9410-7702170a0e40`. A gravação de feedback não foi testada. A publicação v149 e os smokes estão registrados no [dossier do Revisor](../../revisor/DOSSIER.md).

O relatório informa consulta bem-sucedida do protocolo `20261127000000454` (ID interno `7539`), disponibilidade das ferramentas e seus escopos. Informa também recusa e aprovação da confirmação interativa, gravação e persistência de uma alteração de título, restauração confirmada por nova consulta e sincronização do conhecimento após a restauração. A importação retornou `updated` sem aumento observado na quantidade de trechos. Não houve consulta ou alteração de outro chamado, conforme o relato.

A evidência funcional provém do relatório do cliente fornecido pelo usuário. As operações de edição e importação não retornaram identificadores de rastreamento e não houve inspeção direta dos trechos no banco. A data de atualização do chamado mudou em decorrência das gravações. A confirmação, edição de título e restauração ficam aceitas nesse escopo. Os demais campos de edição e a gravação de feedback não foram comprovados por esta rodada. Não foram executadas novas chamadas externas para registrar o aceite.

### 2026-12-28 — Lote de regressão e rastreabilidade do aceite

O teste novo `tests/movidesk-ticket-edit-fields-regression.test.ts` percorre o transporte MCP com fontes simuladas para título, categoria, urgência, status e justificativa, tipo, serviço, responsável e equipe, clientes, tags, sequência e SLA. Verifica proposta, recusa sem escrita, aceitação e releitura; cobre valores inválidos, campos ausentes, listas repetidas e limpeza de tags. Isso comprova a lógica local com respostas simuladas. A aceitação real de cada campo pelo Movidesk depende da configuração e dos dados da conta.

O transporte agora inclui um identificador de rastreamento no texto e nos metadados dos resultados de edição e importação, usando o mesmo identificador enviado à telemetria operacional. O conteúdo estruturado mantém seu contrato. Respostas que ainda pedem confirmação permanecem intactas. `tests/mcp-tool-trace.test.ts` cobre a preservação de conteúdo e metadados.

A tentativa de leitura somente do chamado autorizado `7539` para verificar os campos de SLA da #210 encontrou `-32001: Unknown tool` no conector disponível nesta sessão. A chamada não forneceu dados do chamado. A presença e o valor de `slaSolutionDate`, `slaSolutionDateIsPaused` e `slaSolutionChangedByUser` na origem continuam sem comprovação nesta rodada. Não houve tentativa de escrita nem consulta a outro chamado.

Na revisão do [plano de padronização](../../docs/plans/iris-mcp-contract-standardization.md), a identificação de falhas já usa a telemetria do D1, a retomada de Tasks tem testes de concessão e a confirmação tem testes de transporte e aceite informado. A saúde cobre dependências e RPCs selecionadas; não comprova execução de cada ferramenta ou capacidade do cliente. As anotações dos 35 contratos continuam cobertas pela auditoria local. Os limites de cobertura por página permanecem explícitos.

As frentes condicionadas de catálogos completos, novos formatos públicos e busca semântica exigem evidência de fonte, consumidores ou avaliação de relevância antes de ampliar contratos. Não foram criados endpoints hipotéticos, migrações ou serviços nesta rodada. A gravação de feedback continua sem teste funcional em Produção.

Typecheck, build, inventário dos 35 contratos e auditoria de anotações passaram. A suíte TypeScript terminou com 529 aprovados, um ignorado e zero falhas. Os 25 testes novos de campos e rastreamento passaram no recorte focado. Os testes usam fontes simuladas; a mudança de rastreamento ainda depende de integração e publicação para estar disponível no cliente.

### 2026-12-28 — Correção após revisão do rastreamento

O Revisor identificou que falhas OAuth sem conteúdo estruturado não recebiam o identificador de rastreamento. A correção cria o identificador antes da autorização e o inclui nas respostas de erro das duas operações rastreadas, preservando o desafio OAuth. Respostas de confirmação pendente permanecem intactas.

Os novos testes de respostas verificam o desafio, erros estruturados e confirmação pendente. A suíte local passou com 531 aprovados, um ignorado e zero falhas. Verificação de tipos, inventário dos 35 contratos e auditoria de anotações passaram.

Após reconexão informada pelo usuário, novas tentativas de diagnóstico, listagem de fontes e leitura do único chamado autorizado nos conectores HML e PRD retornaram `-32001 Unknown tool`. Nenhum dado foi retornado e nenhuma escrita foi tentada. A reconexão não comprovou funcionamento das ferramentas no cliente desta sessão.

### 2026-12-28 — Regressão da confirmação nativa e revisão do histórico

O usuário esclareceu que a elicitação nativa do ChatGPT funcionava após a PR #206 e deve continuar com os botões nativos de confirmação e cancelamento. A mudança de formulário da #206 não pode, isoladamente, explicar a falha posterior. Não foi restaurado o formulário de decisão anterior.

A comparação de código entre a fonte integrada da v149 e a v150 mostra que a #210 alterou a projeção de leitura de SLA, sem alterar o fluxo de confirmação. O lote ainda aberto na #212 adiciona rastreamento e testes locais. A evidência de aceite da v149 é o relato fornecido pelo usuário; não há captura bruta da falha posterior que permita determinar a causa no cliente.

O novo teste `tests/movidesk-confirmation-contract-regression.test.ts` exercita o transporte MCP com fontes sintéticas. Verifica o formulário nativo atual, falta de capacidade, estado adulterado, cancelamento, resposta malformada, proposta alterada e reutilização da confirmação. Os testes não substituem a compatibilidade interativa com o ChatGPT. Nenhum chamado real foi alterado nesta rodada.

A revisão também identificou cobertura limitada aos primeiros 50 registros na validação de catálogos de edição e divergência entre o ZIP Web e a fonte do plugin. Esses pontos permanecem para tratamento separado, sem alteração de contratos ou distribuição nesta rodada.

### 2026-12-28 — Homologação v36 após a PR #212

A PR #212 foi integrada em `fd7ec1ad071de7bbc6b8f72686a462b4bec1b41a`. A sincronização de Homologação usou esse SHA, preservou o manifesto próprio do Site e ajustou as quatro referências à origem de Produção. O build passou. O Site de Homologação salvou a v36 da fonte `3f91d664b99d6ef8aa34fe51171a7f2b06b827a4` e confirmou deployment `appgdep_6b327df227888191b038b4a76fa2d5ec` com estado `succeeded`, audiência pública e revisão de ambiente 20 preservadas em https://beta-mcp-homolog.thngrns.chatgpt.site.

Os seis smokes de descoberta OAuth passaram e `server/discover` respondeu HTTP 200. Essas verificações são públicas e não comprovam a confirmação interativa ou a execução autenticada de uma ferramenta. Nenhum chamado foi consultado ou alterado nesta publicação. A publicação de Produção é registrada separadamente pelo [Revisor](../../revisor/DOSSIER.md).

### 2026-12-28 — Diagnóstico da confirmação nativa após bloqueio na v151

O relatório fornecido pelo usuário registra leitura bem-sucedida do chamado autorizado e bloqueio da edição antes da confirmação, com trace `e0687ba8-ccea-4937-a9ce-23b0dc7a9b59`. A releitura informada preservou título e data de atualização. Não houve escrita ou restauração.

A mensagem anterior agrupava três condições diferentes. A implementação agora distingue indisponibilidade da assinatura no servidor, ausência de contexto da requisição e ausência de suporte a formulário declarado pelo cliente. Os códigos seguros seguem para a telemetria operacional. O segredo de assinatura usa a ligação do Worker e, se ausente, a variável já configurada no ambiente do servidor. Nenhum segredo é registrado.

Os testes locais cobrem os bloqueios e a seleção da configuração, além do contrato nativo existente. O código continua exigindo suporte declarado e confirmação assinada antes de qualquer escrita. O relatório recebido não contém as capacidades brutas do cliente nem a configuração efetiva do Worker nessa chamada. Portanto, a causa específica e a exibição da confirmação no ChatGPT permanecem sem comprovação. A validação interativa deve ocorrer depois da publicação autorizada, sem repetir escritas automaticamente.

### 2026-12-28 — Investigação da confirmação nativa em Produção v152

A v152 corresponde à integração da PR #214, SHA `a6f85ca609f6e340bc2af5b41a4edd20ac1f572f`. No teste relatado de aprovação, a edição retornou `client_form_unavailable` com trace `378756b7-01d0-4ff1-ab4d-1cf094d3c65b`, antes de consultar o chamado dentro da ferramenta de edição ou iniciar PATCH. O teste de cancelamento anterior registrou uma recusa do cliente, sem identificar se pertencia à confirmação da chamada ou à elicitação da proposta. A telemetria retém categorias e identificadores, sem o envelope de capacidades. O trace não foi localizado nas páginas acessíveis e os logs do Site não retornaram eventos para a consulta.

A comparação desde a fonte GitHub da v149 confirmou que o detector de capacidade e a dependência MCP instalada permaneceram iguais. A PR #214 separou os diagnósticos de configuração, contexto e capacidade. O SDK 2026-07-28 valida a declaração de formulário da própria chamada antes de retornar `input_required`. A remoção da checagem local não habilita o formulário ausente no SDK. A comparação e a mensagem disponível não distinguem capacidade ausente, outro modo de elicitação ou declaração inválida na chamada relatada.

Os 45 testes focados passaram, incluindo assinatura, cancelamento, aceite, proteção contra repetição e transporte OAuth com fontes isoladas. Uma busca sintética vazia via `work_process_search` no conector Íris PRD desta sessão retornou zero resultados sem pedido de entrada. Essa ferramenta usa a mesma capacidade para perguntar por detalhes; a observação é de uma chamada separada e não revela os metadados da edição. Nenhum chamado foi acessado ou alterado nesta investigação.

Evidência para suporte da plataforma: conector customizado Íris PRD, MCP `2026-07-28`, ferramenta `movidesk_update_ticket`, diagnóstico e trace acima. Verificar se o cliente anuncia `elicitation.form` nos metadados de cada chamada autorizada e se devolve a resposta nativa em `inputResponses`. A aprovação de ação do ChatGPT e o aceite do formulário solicitado pela Íris são eventos distintos. Referências: [OpenAI — anotações e elicitação](https://developers.openai.com/plugins/build/mcp-server) e [SDK MCP — protocolo 2026-07-28](https://ts.sdk.modelcontextprotocol.io/v2/migration/support-2026-07-28).

### 2026-12-28 — Escolha do formato único de confirmação de edição

A pedido do usuário, fica escolhido o formato da PR #206: a Íris apresenta a proposta por elicitação MCP, com os botões de aceitar e cancelar do ChatGPT e sem campo adicional de decisão. É o único formato que a ferramenta emite. O formulário antigo com campo `decision` está desativado na apresentação e é recuperável no histórico da #206. A leitura do formato anterior de resposta permanece por compatibilidade e continua exigindo o estado assinado da proposta.

A aprovação da chamada oferecida pelo próprio ChatGPT pode aparecer antes da execução da ferramenta. A Íris exige o retorno de aceite do seu formulário, vinculado à alteração exata e de uso único. Os sete testes focados passaram. A escolha preserva o comportamento publicado e o diagnóstico `client_form_unavailable` continua em aberto para a plataforma.

### 2026-12-28 — Edição com confirmação exclusivamente nativa

A resposta legada com campo `decision` foi removida. O fluxo emite a proposta com os botões nativos e aceita `action: "accept"` com conteúdo vazio ou omitido. Recusa, cancelamento e resposta inválida não disparam escrita. A primeira chamada exige suporte declarado a formulário. A retomada com a resposta nativa pode chegar sem repetir essa declaração e continua sujeita à assinatura, identidade, proposta exata, revalidação e consumo único.

Os testes existentes de transporte e reconciliação foram atualizados com autorização do usuário. A regressão nova cobre declaração explícita e legada de suporte, ausência de capacidade na primeira chamada, retomada sem repetir capacidade, rejeição do campo anterior, cancelamento, recusa, estado adulterado e repetição. A compatibilidade com a janela em uma sessão real permanece para validação após publicação.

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

### 2027-01-02 — Revisão de capacidade e estado HML

A PR #268 propõe uso físico e a #271 acrescenta amostras lógicas e quota configurável. Estão abertas e ainda não fazem parte do runtime publicado. A consulta final chama somente a v2, que depende da v1. O gate de sessão master ocorre antes da consulta. A quota depende de confirmação operacional de organização com projeto único e não mede disco livre. Ver [checklist de integração](../../docs/plans/supabase-capacity-integration-checklist.md).

O Site HML informa v44, fonte `90653aeb22182acf36126f34bb8b8524cf291d9e`, deployment `appgdep_6b3914c8cfc0819197783f161dbc5b72` succeeded. Essa publicação não comprova o painel das PRs abertas. O estado de Produção deve ser conferido no ledger do Revisor. Nenhum deploy ou escrita remota ocorreu nesta revisão.

Após a integração coordenada e instalação autorizada das duas funções, validar o painel com sessão master real em HML, erros e acesso negado. Registrar evidência do cliente separadamente da CI simulada.

### Reconciliação histórica de PRs — 2027-01-02

A consulta ao GitHub confirmou os merges abaixo. Os registros de validação de pessoa e chamado permanecem nos [planos de HML](../../docs/plans/iris-person-ticket-hml-validation.md) e [segurança](../../docs/plans/iris-security-hardening.md). As versões Sites estão no [histórico operacional](../../docs/components/sites.md). O estado de um deploy não comprova aceite de todas as ferramentas.

| PR | Merge | CI da PR |
|---|---|---|
| [#261](https://github.com/gmtth/beta-all/pull/261) | `bcf93b44` | [53288080574](https://github.com/gmtth/beta-all/actions/runs/53288080574) |
| [#262](https://github.com/gmtth/beta-all/pull/262) | `50a8f5f8` | [53290763149](https://github.com/gmtth/beta-all/actions/runs/53290763149) |
| [#263](https://github.com/gmtth/beta-all/pull/263) | `c18cb2cd` | [53291623420](https://github.com/gmtth/beta-all/actions/runs/53291623420) |
| [#264](https://github.com/gmtth/beta-all/pull/264) | `ce3a9ce3` | [53297005107](https://github.com/gmtth/beta-all/actions/runs/53297005107) |
| [#265](https://github.com/gmtth/beta-all/pull/265) | `86ffd030` | [53308590418](https://github.com/gmtth/beta-all/actions/runs/53308590418) |
| [#266](https://github.com/gmtth/beta-all/pull/266) | `c8b38f06` | [53311628869](https://github.com/gmtth/beta-all/actions/runs/53311628869) |
| [#269](https://github.com/gmtth/beta-all/pull/269) | `08d1da08` | [53314946285](https://github.com/gmtth/beta-all/actions/runs/53314946285) |

As CI pós-merge foram verificadas separadamente. A #269 exige cliente explícito na criação de chamado. O teste HML documentado não estabelece uma causa única para a rejeição HTTP 400 anterior. Não houve novo teste de escrita em dados reais nesta auditoria.


## Second Brain — investigação HML pós-#267, 2027-01-02

O health profundo da HML v44 passou, mas a consulta lexical 1 retornou
HTTP 500 com `service_error`, trace `c46d2fb6-1b13-4bbf-820b-bb3423e5d6b1`.
Os logs disponíveis não correlacionaram o trace. O adaptador agrupa 5xx e
descarta o corpo, impedindo identificar a causa. Nenhuma escrita foi realizada.
Ver [evidência](../../docs/plans/iris-second-brain-aceite-e-lexical-hml-2027-01-02.md).
### 2027-01-02 — Uso de armazenamento no painel Supabase

O painel existente passa a exibir a medição física do banco e dos grupos de relações dedicadas, com indicação explícita de quota e atribuição por fonte indisponíveis. A rota administrativa exige master e usa somente a credencial de servidor. A atualização do painel Supabase também atualiza a medição.

A RPC proposta permanece sem aplicação remota. Sem ela, a interface informa indisponibilidade. A validação local passou em typecheck, build e testes TypeScript e Playwright com API simulada. A revisão independente não encontrou bloqueios de código. Falta validar a RPC em banco efêmero e o fluxo autenticado real em HML após integração coordenada. Nenhum ambiente foi publicado nesta etapa. Ver [proposta](../../docs/plans/admin-database-usage.md).

### Complemento de capacidade Supabase — 2027-01-02

A proposta complementar apresenta amostras limitadas de texto lógico de Movidesk e ClickUp, separadas do uso físico de Processos. A quota estimada depende de configuração confirmada no servidor para organização com projeto único. A RPC v2 depende da v1 e não foi instalada no banco compartilhado. O aceite autenticado em HML permanece pendente. Ver docs/plans/supabase-capacity-followup-implementation.md.


## Aceite funcional HML v45–v46 — 02/01/2027

No v45, o Divinho confirmou diagnóstico distinto de anexo ausente e ticket ausente, bloqueio de equipes para cliente e superior inexistente, sem alteração dos 31 campos comparados. Traces de anexo 297c6159-cbdd-406d-8d16-5fde4a6525d3 e ticket b0abc199-1902-44e3-9e22-b534bd439c4c. A matriz [por ferramenta](../../docs/plans/iris-tool-coverage-2027-01-02.md) distingue validação real, simulação e lacunas. O teste controlado anterior utilizou apenas o cadastro próprio e o chamado 7886, com confirmação nativa. Não repetir criação.

No v46, health básico b00617f5-4e90-4bf2-9072-ca67a1e415e7 e profundo aae386b9-bb3c-499b-8c3e-05a919c609ce passaram. A validação independente completa pelo cliente permanece separada dos testes sintéticos.


## Busca HML v46 e limite de observabilidade

O trace 604054e0-47dd-4975-8cc1-299c816140d2 indicou service_error na busca filtrada. Um reteste passou. Os logs do Supabase registraram um 500 na RPC search_knowledge_v2 às 16:32:16Z e um 200 às 16:33:19Z, sem identificador compartilhado com o trace MCP. O log do Worker registra erros HTTP e não identifica cada erro estruturado de ferramenta. A causa da intermitência ainda não foi comprovada.


## Correlação SQL de busca — 02/01/2027

Logs sanitizados da janela da falha HML registraram 57014 com statement timeout na RPC search_knowledge_v2. A associação ao trace 604054e0 é temporal, sem ID compartilhado. A #276 expõe apenas SQLSTATE permitido em falhas 5xx; não resolve o timeout. O reteste isolado passou, sem demonstrar estabilidade.


## HML v47 — instrumentação de busca

A #276 foi integrada em `d160602c` e publicada somente em HML. O health autenticado confirmou v47, basic `73320dcd-6c42-4b8f-a1fb-b15e008a39fb` e deep `180ad549-1a18-4542-8954-21d487a16edb`. A consulta filtrada problemática falhou uma vez sem diagnóstico capturado nesta rodada e passou em um único reteste. A instrumentação SQLSTATE não foi comprovada em uma falha real v47. A causa do custo e a estabilidade continuam abertas. Não houve escrita real ou publicação PRD.


## Evidência independente v47 — 02/01/2027

A busca filtrada `relatório integração`, fonte 1 e limite 2 retornou HTTP 500, `UPSTREAM_UNAVAILABLE`, `upstreamSqlState=57014`, trace `2da6424a-ae0e-4336-8562-e67ec595a806`. A resposta indicou ausência de efeitos e possibilidade de retentativa. O diagnóstico confirma cancelamento de consulta, sem estabelecer sua causa específica. A #276 tornou o código observável e não mudou o plano SQL. O chamado 7869 não foi localizado por ID, protocolo ou histórico em HML. Nenhuma escrita ou nova tentativa foi realizada.


## Vínculo HML v47 — validação independente

Com autorização específica, o cliente criou uma única vez o chamado de teste 7887. A criação retornou `verified` com ID. A releitura confirmou tipo interno, estado Aguardando/Teste, uma ação e nenhum anexo. A relação 7886 → 7887 retornou `verified` e leituras independentes confirmaram filho e pai. O vínculo pode permanecer. A autorização não cobre outros chamados. O download positivo depende de arquivo de teste autorizado e ainda não foi comprovado.


## Anexo HML v47 — aceite positivo

No chamado autorizado 7886, a listagem retornou um anexo e a leitura retornou `image/jpeg`, 5.797.092 bytes e `contentUntrusted=true`. O cliente renderizou a imagem. O 7887 não apresentou anexos. A leitura negativa anterior também foi validada. Nenhum conteúdo ou hash foi registrado.


## Proposta lexical #280

A proposta SQL foi integrada em `2405d837` sem aplicação. O benchmark isolado verificou paridade nos casos cobertos e melhora da consulta alvo. O 57014 real permanece sem resolução comprovada. A aplicação compartilhada e o reteste HML exigem autorização específica.
