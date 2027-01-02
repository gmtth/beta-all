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
