# Validação controlada de pessoa e chamado em Homologação

## Limites

Somente o cadastro próprio novo e autorizado. Não alterar o cadastro corporativo, terceiros, perfil de agente ou vínculo organizacional. Cada escrita real exige proposta e confirmação nativa individual. Antes de cada alteração, obter o valor original completo e comprovar que o schema aceita restaurá-lo exatamente. Ausência e null são estados distintos. Sem rollback demonstrável, executar apenas fixture. Ao final, restaurar em lote somente os campos efetivamente alterados e confirmar por releitura. Nenhuma escrita deve ser repetida após resultado incerto.

## Matriz proposta

Os valores entre sinais de menor e maior são marcadores, não dados prontos para envio. Cada linha usa `operation: update`, `person_id: <ID próprio confirmado>`, `fields: {<campo>: <valor>}`. O retorno esperado em teste reversível é verified após releitura e restauração confirmada. Sem baseline integral, não executar a linha em HML.

| Campo | Payload de teste / restrição | Execução proposta |
|---|---|---|
| businessName | `"Nome sintético"`; identidade | Fixture; real só com nome explicitamente autorizado e restauração exata |
| corporateName | `"Empresa sintética"`; pessoa física pode não ter valor | Fixture; não preencher campo ausente ou null |
| isActive | `false` | Fixture; não desativar o próprio acesso |
| personType | `2` ou `4` apenas em fixture; 1 pessoa | Fixture; preservar 1 no cadastro real |
| profileType | somente 2; 1/3 bloqueados | Fixture negativa para promoção; preservar cliente |
| accessProfile | `"Perfil sintético"`; agente existente | Fixture; bloqueado para cliente |
| userName | `"login-sintetico"` | Fixture com rollback; real exige autorização e garantia de acesso |
| role | `"Cargo sintético"` | Só valor original conhecido e restaurável |
| bossId | `"<ID sintético>"` | Fixture; não vincular terceiros |
| classification | `"Classificação sintética"` | Só valor original conhecido e restaurável |
| cultureId | `"pt-BR"` | Só valor original conhecido e restaurável |
| timeZoneId | `"America/Sao_Paulo"` | Só valor original conhecido e restaurável |
| observations | `"Cadastro utilizado na validação da Íris MCP."`; baseline observado null | Fixture; schema não permite restaurar null, bloquear real |
| emails | `[{email:"<email próprio>",emailType:"Pessoal",isDefault:true}]` somente com lista original completa | Fixture; real preserva e-mail próprio, exige lista original e rollback |
| teams | `["Equipe sintética"]` | Fixture; alteração só em agente existente, bloqueada para cliente |
| relationships | vínculos com flags explícitas | Somente criação; update bloqueado, testar em fixture |

A diferença de `forceChildrenToHaveSomeAgreement` na releitura permanece materialmente não esclarecida. A documentação descreve efeito sobre a hierarquia de SLA. Não repetir a criação nem alterar o vínculo para tentar obter outro valor. `null` nas flags de propagação não comprova `false`.

## Chamado interno

O teste HML de tipo 1 retornou HTTP 400 e a busca posterior não encontrou o título. O payload usa `createdBy.id` da identidade exata e `actions: [{type: 1, description: ...}]`. A documentação exige tipo e criador, mas a evidência disponível não confirma restrição de agente para chamado interno. Não converter o cadastro em agente. Se for necessário testar tipo 2, obter autorização explícita para a visibilidade pública antes de propor a chamada. Não repetir o tipo 1 sem diagnóstico do provedor.

Referências [Pessoas](https://atendimento.movidesk.com/kb/pt-br/article/189/movidesk-person-api) e [Tickets](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api).

## Evidência HML v43 — 2027-01-02

Na revisão `c8b38f06` (#266), o cliente autenticado confirmou alterações individuais de fuso, idioma e nome no cadastro próprio autorizado. A restauração conjunta retornou verified; uma releitura independente comparou 16 campos e coincidiu com a linha de base. Traces das operações `afb1cb13-b4b5-45fd-aafe-7829d39945d4`, `b9da0942-bb99-4c93-bbab-9c1c35bf09f9`, `74ae5037-0756-410c-a610-a13e6c742228` e `ea3ddc21-343c-478f-aa4b-4e786833f418`. Isso comprova a pré-consulta apenas para os campos exercitados.

| Campo | Evidência e condição de teste |
|---|---|
| businessName, cultureId, timeZoneId | Edição e restauração verificadas em HML. |
| observations, role, classification, userName, bossId | A linha de base é null. O contrato atual não aceita null. A documentação mostra alguns valores null na leitura, sem garantir limpeza por PATCH. Não alterar até comprovar restauração; cargo e classificação novos podem criar itens globais. |
| corporateName, personType | Avaliar aplicabilidade ao cadastro físico e reversibilidade antes de qualquer teste real. Usar fixtures para tipos não aplicáveis. |
| isActive, profileType, accessProfile, teams | Preservar atividade e perfil Cliente. Não promover a agente; perfil de acesso e equipes não se aplicam ao cliente. |
| emails | A lista é substituída integralmente. Preservar endereço próprio, tipo Pessoal e indicador padrão; não inventar tipos ou alterar identidade. O exemplo oficial documenta remoção da lista com [], o que não é apropriado para este cadastro. |
| relationships | Somente na criação. A releitura divergiu no sinal de propagação de SLA. A documentação associa esse sinal ao contrato de SLA dos descendentes. O efeito permanece sem confirmação; não modificar o vínculo para forçar outro retorno. |

O HTTP 400 da criação interna do chamado continua sem causa comprovada. O código envia `createdBy.id` da identidade exata, tipo 1 e uma ação inicial com o mesmo tipo. O contrato público define os tipos, mas não demonstra que um cliente possa criar chamados internos neste tenant. Não alterar perfil ou visibilidade para testar. A classificação sanitizada distingue a ausência e os limites do corpo de erro; ela não identifica por si só a causa do 400.

## Criação confirmada em HML v43 — 2027-01-02

A tentativa autorizada com `clients` explícito, contendo somente o cliente autenticado, retornou accepted_pending sem ID, trace `1eaff433-9b4f-4de8-9fc3-9838d69753e5`. A busca posterior pelo título e pelo cliente encontrou um único chamado interno; leitura confirmou a ação inicial e, após edição autorizada, Aguardando/Teste. Não repetir a criação. O vínculo foi comprovado por filtro, pois a leitura simples omitiu clients e createdBy.

O layout oficial marca clients como obrigatório. O schema passa a exigir uma lista explícita não vazia; o servidor não escolhe clientes pelo usuário. A tentativa anterior omitiu esse campo, e a posterior com o campo funcionou. A resposta HTTP 400 anterior não prova que essa era a única causa possível. A releitura solicita a expansão de clients e createdBy, mas o provedor pode omitir dados mesmo assim; nesse caso o resultado permanece pendente. O parser aceita ID escalar ou objeto com id e nunca inventa um ID ausente.

## Continuação da matriz HML

O reteste autorizado confirmou observações em branco, texto e limpeza para string vazia, com releitura. A linha de base null não foi restaurada como null. Cargo existente e tipo de e-mail existente foram verificados pelo cliente, preservando identidade e perfil. Matheus autorizou prosseguir com a limitação de limpeza registrada. A classificação deve usar somente valor existente e autorizado, sem criar classificação global. Campos de identidade, atividade e vínculos continuam fora de alterações reais sem reversão comprovada.

A referência de cliente e criador foi confirmada também pela busca do chamado com filtro de cliente. A leitura por ID pode omitir esses campos; a expansão é solicitada somente na releitura de criação. A resposta aceita sem ID exige busca antes de qualquer repetição. O novo diagnóstico não registra corpos do provedor.

## Matriz concluída em HML — 2027-01-02

No cadastro próprio de teste, foram verificados por releitura nome, nome corporativo, atividade, tipo de pessoa, login, cargo, superior, classificação autorizada, idioma, fuso, observações e e-mails. O perfil permaneceu Cliente. Perfil de acesso e equipes foram bloqueados para cliente; vínculos são aceitos somente na criação. A classificação usou um valor existente com autorização explícita. A limpeza de alguns valores originalmente nulos não foi comprovada e os resíduos autorizados foram mantidos. Não houve promoção a agente.

O vínculo permaneceu com acesso global explicitamente autorizado na organização de teste. A releitura apresentou diferença em SLA e no sinal de propagação sem PATCH de vínculos nessa rodada. Não há evidência para atribuir a diferença a um campo específico. Não alterar o vínculo para forçar correspondência.

A criação com cliente explícito produziu um único chamado interno, localizado por título e cliente após retorno sem ID. O status e a justificativa foram confirmados por leitura. A nova validação exige cliente explícito e não o infere. O teste de anexo ausente e os testes de equipes e superior são sintéticos. Uma leitura de anexo deve verificar a associação ao próprio chamado antes de baixar qualquer arquivo.
