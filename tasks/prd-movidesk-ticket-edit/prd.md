# Documento de Requisitos do Produto (PRD)

Siga as regras de documentação e autoridade descritas no [`AGENTS.md`](../../AGENTS.md). O template da skill referencia uma âncora `living-documentation` que não existe na versão atual desse arquivo.

## Controle do documento

- **Estado:** Rascunho
- **Revisão:** 0.3
- **Atualizado em:** 2026-12-24
- **Origem:** pedido do usuário para continuar o MVP `movidesk:write`, complementado pelas decisões e evidências registradas no [dossier MCP Movidesk](../../mcp/movidesk/DOSSIER.md#inventário-da-edição-de-chamados--pesquisa-de-2026-12-23)
- **Task ClickUp principal:** Não vinculada — o usuário não indicou task ClickUp para esta iniciativa.

## Histórico de alterações

| Revisão | Data | Alteração breve | Origem/decisão e IDs afetados |
|---|---|---|---|
| 0.1 | 2026-12-24 | Criação inicial do PRD em rascunho | Decisões de escopo e fluxo no dossier MCP; RF-01 a RF-08 e CA-01 a CA-09 |
| 0.2 | 2026-12-24 | Registra respostas do usuário sobre elegibilidade de tickets, auditoria e valores manuais | Q-01, Q-03 e Q-04 respondidas; Q-02 segue aberta |
| 0.3 | 2026-12-24 | Move a descoberta da autoria no Movidesk para a validação prática após a ferramenta ficar pronta | Decisão do usuário: Q-02 não bloqueia a aprovação do PRD nem o desenvolvimento |

## Visão geral

A edição de tickets permitirá que analistas autorizados peçam à Íris para alterar dados de qualquer chamado existente que consigam consultar no Movidesk. O MVP deve usar uma única ferramenta para título, categoria e demais campos de ticket que a API permita editar, com validação, apresentação dos valores atuais e propostos, confirmação explícita e verificação do resultado. Quando não houver catálogo completo consultável, o analista poderá informar o valor manualmente, sujeito à validação de formato e das dependências que a API e os dados disponíveis permitirem.

A ferramenta não criará chamados nem criará ou editará ações/interações. O usuário confirma a proposta uma vez por elicitação MCP; a confirmação deve corresponder à proposta exata. Nenhuma gravação real deve ocorrer antes de a ferramenta ser implementada e aprovada no fluxo do projeto. A autoria apresentada pelo Movidesk será observada na prática depois que a ferramenta estiver pronta; essa descoberta não bloqueia o desenvolvimento.

## Fatos confirmados

- O usuário decidiu que o MVP terá uma única ferramenta de escrita para tickets existentes, incluindo título, categoria e todos os campos editáveis que a API suportar, exceto criação de chamados e criação/edição de ações ou interações. Fonte: [dossier MCP, inventário da edição](../../mcp/movidesk/DOSSIER.md#inventário-da-edição-de-chamados--pesquisa-de-2026-12-23).
- O usuário aprovou o fluxo: consultar o ticket e cadastros necessários, validar, mostrar valores atuais e novos, pedir confirmação, revalidar autorização e dados, gravar e reler para informar o resultado. Recusa, cancelamento, falha ou cliente sem suporte à elicitação impedem a gravação. Fonte: [fluxo de edição aprovado](../../mcp/movidesk/DOSSIER.md#fluxo-de-edição-aprovado-pelo-usuário--2026-12-23).
- O escopo OAuth `movidesk:write` é separado e desativado por padrão; a permissão precisa ser concedida explicitamente por conta. Fonte: [fundação de `movidesk:write`](../../mcp/movidesk/DOSSIER.md#inventário-da-edição-de-chamados--pesquisa-de-2026-12-23) e registro da integração da PR #186 no dossier.
- A documentação oficial descreve `PATCH /tickets` como atualização parcial e informa que listas de objetos filhos substituem o conteúdo completo enviado. Assim, uma mudança em listas deve apresentar inclusões e remoções antes da confirmação. Fonte: [API de Tickets do Movidesk](https://atendimento.movidesk.com/kb/pt-br/article/256/movidesk-ticket-api), seção “Atualizando dados”.
- O usuário informou que, na leitura do ticket de teste autorizado `20261127000000454` (ID interno `7539`), o Movidesk retornou `subject="teste"`, `category="6 - Dúvida/Sugestão"`, `urgency="5 - Baixa"`, `status="Aguardando"`, `justification="Teste"`, `type=2` e `serviceFirstLevelId=null`. Essa evidência cobre uma resposta de leitura e não comprova catálogos completos nem autoriza escrita. Fonte: [registro no dossier MCP](../../mcp/movidesk/DOSSIER.md#evidência-de-leitura-para-a-edição--resultado-enviado-pelo-usuário-em-2026-12-23).
- Nenhuma ferramenta pública de edição está implementada. O scope OAuth existente não significa que o runtime já faça alterações no Movidesk.
- O usuário decidiu que a permissão por conta `movidesk:write` se aplica a qualquer chamado que o analista consiga consultar; não será criado um limite adicional por ticket neste MVP.
- O usuário decidiu não criar registros próprios de auditoria de edição no D1 nem no Supabase. O histórico/listagem nativa do Movidesk é a referência escolhida para consultar alterações. A autoria que o Movidesk exibe para atualizações via API será observada depois que a ferramenta estiver pronta; não é bloqueador do MVP.
- O analista pode fornecer manualmente um valor quando a Íris não dispuser de catálogo completo. A entrada manual não elimina validação de formato, elegibilidade do campo ou dependências conhecidas; não autoriza tentativa de escrita exploratória.

## Objetivos

| ID | Objetivo/resultado | Medida observável | Prioridade | Estado/fonte |
|---|---|---|---|---|
| OBJ-01 | Permitir que um analista autorizado solicite uma alteração clara e limitada de qualquer ticket que possa consultar. | Uma única operação atende os campos editáveis aprovados e informa quais valores serão alterados. | P0 | Escopo de acesso a qualquer ticket consultável decidido; matriz de campos segue em detalhamento. |
| OBJ-02 | Evitar alterações não autorizadas, diferentes da proposta confirmada ou sem resultado verificável. | Ausência de gravação nos caminhos negados, recusados, cancelados, inválidos ou com estado divergente; resultado posterior consultado. | P0 | Fluxo aprovado; autoria nativa será observada após a ferramenta ficar pronta e não bloqueia o MVP. |

## Histórias de usuário

- **US-01:** Como analista com permissão explícita, quero pedir uma mudança em um ticket existente, revisar os valores atuais e propostos e confirmar uma vez, para que a Íris faça somente a alteração que aprovei.
- **US-02:** Como analista, quero saber se a alteração foi gravada, recusada ou ficou com resultado incerto, para decidir o próximo passo sem repetir uma operação às cegas.
- **US-03:** Como administrador responsável pelas permissões, quero que contas sem `movidesk:write` não consigam editar tickets, para controlar quem pode iniciar essa operação.

## Atores, roles e permissões

| Ator/perfil (role) | Recurso/escopo | Ação | Condição de acesso | Resultado permitido ou negado | RF/CA associado | Fonte/estado |
|---|---|---|---|---|---|---|
| Analista com conta OAuth ativa | Qualquer ticket que possa consultar | Solicitar edição | A conta tem concessão explícita de `movidesk:write` | Pode iniciar a proposta; sem grant, a operação é negada antes de qualquer gravação | RF-01, RF-05; CA-01, CA-10 | Decisão do usuário em 2026-12-24; Q-01 respondida |
| Administrador que gerencia permissões | Contas e `movidesk:write` | Conceder ou revogar o scope | Ação administrativa permitida no painel | A concessão habilita o escopo da conta; revogação impede novas edições | RF-05; CA-01 | Scope separado, configurável por conta e desligado por padrão; fonte: PR #186/dossier MCP |
| Íris | Proposta e ticket | Validar, pedir confirmação e informar resultado | A solicitação do analista passou pelas regras de acesso aprovadas | Executa somente a proposta aceita e autorizada; demais caminhos terminam sem gravar | RF-02 a RF-08; CA-02 a CA-08 | Fluxo aprovado; atribuição nativa será observada após a ferramenta ficar pronta |

## Escopo e fronteira

- **Incluído:** uma ferramenta para editar campos de qualquer ticket que o analista possa consultar, desde que a API e as regras da conta permitam. Assunto/título e categoria fazem parte do MVP. O analista pode informar manualmente valores quando faltar um catálogo completo; a ferramenta ainda valida formato, elegibilidade e dependências conhecidas e explica limitações.
- **Fora do escopo:** criação de ticket; criação ou edição de ação, interação, apontamento, despesa ou anexo de ação; ferramentas públicas separadas por campo; tentativa de escrita para descobrir o comportamento da API.
- **Dependências:** OAuth com `movidesk:write`; leitura do estado atual do ticket; consultas de configuração disponíveis para validar os campos; elicitação MCP suportada pelo cliente; esclarecer qual pessoa o Movidesk atribui às atualizações via API. A política decidida não inclui trilha própria de edição em D1/Supabase.

## Principais funcionalidades

| ID | Requisito funcional | Prioridade | Resultado observável | História/objetivo associado | Origem/estado |
|---|---|---|---|---|---|
| RF-01 | A Íris deve oferecer uma única operação para editar campos permitidos de um ticket existente, incluindo título e categoria. | P0 | Uma solicitação pode alterar um ou mais campos permitidos do mesmo ticket; a operação não cria tickets nem edita ações/interações. | US-01, OBJ-01 | Decisão explícita do usuário; lista final depende de Q-04. |
| RF-02 | A Íris deve validar os valores e as combinações entre campos antes de solicitar confirmação. | P0 | Valores incompatíveis, não suportados ou não validáveis não são enviados para gravação; o motivo é explicado ao analista. | US-01, OBJ-02 | Escopo confirmado; regras por campo e catálogos finais em Q-04. |
| RF-03 | Antes da gravação, a Íris deve mostrar o ticket e cada campo que mudará, com valor atual e valor proposto. | P0 | A proposta identifica todos os campos alterados; listas mostram claramente os itens incluídos e removidos. | US-01, OBJ-01 | Decisão explícita do usuário; listas de API podem ser substituídas por inteiro. |
| RF-04 | A Íris deve solicitar uma única confirmação explícita pela elicitação MCP para a proposta mostrada. | P0 | Somente a aceitação da proposta exata permite avançar; recusa, cancelamento, resposta inválida, falha ou ausência de suporte encerram sem gravação. | US-01, OBJ-02 | Decisão explícita do usuário; resultado manual de compatibilidade de clientes continua pendente. |
| RF-05 | A Íris deve aplicar as regras de acesso aprovadas para a conta antes de ler dados para edição e novamente antes de gravar. | P0 | Conta sem `movidesk:write` ou conta inativa recebe negação sem alteração; qualquer ticket consultável está elegível a esta regra. | US-01, US-03, OBJ-02 | Scope por conta e elegibilidade a qualquer ticket consultável decididos. |
| RF-06 | Após a confirmação, a Íris deve conferir se a autorização e o estado relevante do ticket continuam válidos. | P0 | Se os dados relevantes mudaram, não grava a proposta antiga; apresenta a proposta atualizada e pede nova confirmação. | US-01, OBJ-02 | Fluxo aprovado pelo usuário. |
| RF-07 | Depois de enviar uma edição, a Íris deve consultar o ticket e informar quais valores foram efetivamente gravados. | P0 | O analista recebe o resultado verificado; resultado incerto é identificado como tal e não provoca repetição automática da escrita. | US-02, OBJ-02 | Fluxo aprovado pelo usuário; efeitos de replicação e erros serão detalhados na TechSpec. |
| RF-08 | A Íris não deve criar registros próprios de auditoria de edição no D1 nem no Supabase; a consulta de histórico deve usar a listagem nativa do Movidesk. | P0 | A solução não grava payloads, propostas, decisões ou resultados de edição nesses bancos; a confirmação e a releitura continuam acontecendo no fluxo MCP. | US-02, OBJ-02 | Decisão explícita do usuário em 2026-12-24. |

## Ciclos de vida: estados e transições

Os estados abaixo descrevem o resultado que o analista observa durante uma solicitação; não definem armazenamento interno.

### Estados

| Entidade | Estado | Significado observável | Inicial/final (se aplicável) | RF/CA associado |
|---|---|---|---|---|
| Solicitação de edição | Proposta apresentada | Valores atuais e propostos aguardam a decisão do analista | Inicial após validação | RF-03/RF-04; CA-02/CA-03 |
| Solicitação de edição | Recusada ou cancelada | O analista não aceitou a proposta; nada foi gravado | Final | RF-04; CA-04 |
| Solicitação de edição | Proposta desatualizada | O estado mudou antes de gravar; a proposta anterior não pode ser aplicada | Intermediário; exige nova proposta | RF-06; CA-05 |
| Solicitação de edição | Verificada | A releitura confirmou os valores enviados | Final | RF-07; CA-06 |
| Solicitação de edição | Resultado incerto | A fonte não confirmou se a alteração persistiu | Final até ação posterior segura | RF-07; CA-07 |

### Transições

| Entidade | Estado de origem | Evento/ação | Condição | Estado de destino | Resultado observável | RF/CA associado |
|---|---|---|---|---|---|---|
| Solicitação de edição | Proposta apresentada | Analista aceita | Resposta válida e autorizada; estado atual ainda corresponde à proposta | Verificada ou resultado incerto | A Íris grava uma vez e consulta o resultado | RF-04 a RF-07; CA-03, CA-05 a CA-07 |
| Solicitação de edição | Proposta apresentada | Analista recusa/cancela ou elicitação falha | Qualquer resposta diferente de aceitação válida | Recusada ou cancelada | Nenhuma gravação é enviada | RF-04; CA-04 |
| Solicitação de edição | Proposta apresentada | O estado relevante mudou | Releitura não corresponde à proposta aprovada | Proposta desatualizada | A Íris não grava e apresenta nova proposta para confirmação | RF-06; CA-05 |

## Critérios de aceitação

| ID | Critério observável | RF/US associado | Evidência de aceite |
|---|---|---|---|
| CA-01 | Dada uma conta sem grant ativo `movidesk:write`, quando tentar editar um ticket, então recebe negação e nenhuma gravação é realizada. | RF-05/US-03 | Resposta MCP e evidência de que a operação de escrita não foi chamada. |
| CA-02 | Dada uma solicitação para alterar um ou mais campos elegíveis de ticket existente, quando os valores e dependências forem válidos, então a Íris prepara uma proposta com todos os campos pedidos. | RF-01/RF-02/US-01 | Proposta e saída estruturada; cobertura de campos vinculada à matriz aprovada em TechSpec. |
| CA-03 | Dada uma proposta pronta, quando a Íris solicitar confirmação, então mostra o ticket e os valores atuais e propostos de cada campo; para listas, identifica a substituição completa e as inclusões/remoções. | RF-03/RF-04/US-01 | Conteúdo visível da elicitação para cada tipo de campo aprovado. |
| CA-04 | Dada uma proposta, quando houver recusa, cancelamento, resposta inválida, falha ou falta de suporte do cliente, então a operação termina sem enviar a atualização. | RF-04/US-01 | Resposta MCP e prova de ausência de chamada de gravação. |
| CA-05 | Dada uma proposta aceita, quando uma releitura detectar mudança relevante no ticket ou na autorização, então a proposta antiga não é gravada; mudança de valores exige nova confirmação. | RF-05/RF-06/US-01 | Cenários com estado alterado e permissão revogada antes da gravação. |
| CA-06 | Dada uma atualização enviada com sucesso, quando a Íris consultar novamente o ticket, então informa o que a fonte retornou como persistido. | RF-07/US-02 | Comparação da proposta com a resposta de releitura. |
| CA-07 | Dado um timeout ou retorno que não permita saber se a alteração persistiu, então a Íris informa resultado incerto e não repete a escrita automaticamente. | RF-07/US-02 | Cenário de resultado incerto sem segunda requisição de gravação. |
| CA-08 | Dada qualquer solicitação no MVP, quando envolver criação de ticket ou criação/edição de ação/interação, então a ferramenta de edição de campos não executa essa operação. | RF-01/US-01 | Contrato e prova de que caminhos fora do escopo não enviam payload de escrita. |
| CA-09 | Dada uma solicitação para alterar apenas parte dos campos, quando a atualização for concluída, então os demais campos não solicitados permanecem inalterados. | RF-01/US-01 | Comparação do ticket antes e depois em cenário sintético com vários campos. |
| CA-10 | Dado um ticket que o analista consegue consultar e uma conta ativa com `movidesk:write`, quando os demais critérios forem atendidos, então não há bloqueio extra por ID ou propriedade do ticket. | RF-01/RF-05/US-01 | Cenários sintéticos de tickets distintos; sem consultar outros tickets reais. |
| CA-11 | Dado um campo sem catálogo completo acessível, quando o analista informar o valor manualmente, então a Íris valida o formato e as dependências conhecidas e apresenta limitações antes de pedir confirmação. | RF-01/RF-02/US-01 | Cenários sintéticos de valores válidos, inválidos e sem evidência suficiente; nunca usar escrita exploratória. |

## Experiência do usuário

O analista informa o ticket e os campos desejados. A Íris lê os dados, consulta cadastros disponíveis, valida a combinação e apresenta uma única proposta com os valores atuais e novos. O analista aceita ou recusa pela elicitação MCP. Após a aceitação, a Íris revalida acesso e estado, faz a edição uma vez e relê o ticket. Se os dados mudaram antes da gravação, uma nova proposta exige nova elicitação. Recusa, cancelamento, erro e cliente incompatível terminam sem gravação.

| Fluxo | Ator/perfil | Objetivo | Decisões e caminhos alternativos relevantes | RF/CA associado |
|---|---|---|---|---|
| Editar campos de ticket existente | Analista com `movidesk:write` | Alterar campos permitidos em qualquer ticket consultável e confirmar o resultado | Sem permissão: negar; catálogo indisponível: permitir entrada manual com validação; inválido: explicar sem propor gravação; recusa/cancelamento/falha: encerrar sem escrita; estado alterado: refazer proposta; sucesso: reler e informar; resultado ambíguo: não repetir automaticamente | RF-01 a RF-07; CA-01 a CA-11 |

## Premissas

Nenhuma registrada. Regras ainda não decididas permanecem em Questões abertas.

## Questões abertas

| ID | Pergunta específica | Impacto/artefatos afetados | Responsável/origem | Estado |
|---|---|---|---|---|
| Q-01 | A concessão por conta de `movidesk:write` basta para qualquer ticket que o analista possa consultar ou haverá regras adicionais por ticket? | Atores, RF-05, CA-01, CA-05 e escopo de acesso | Produto/usuário | Respondida em 2026-12-24: qualquer ticket que o analista consiga consultar; sem regra adicional por ticket neste MVP. |
| Q-02 | Qual pessoa o Movidesk registra como autora quando uma atualização é enviada com a credencial da integração? | Observação do histórico nativo depois da ferramenta estar pronta | Produto/usuário/API Movidesk | Adiada por decisão do usuário em 2026-12-24; descobrir na prática após a ferramenta ficar pronta. Não bloqueia aprovação do PRD nem desenvolvimento; não pressupõe seleção ou simulação de um autor. |
| Q-03 | Quais registros próprios de auditoria devem ser guardados em D1/Supabase? | RF-08, privacidade e persistência | Produto/usuário | Respondida em 2026-12-24: nenhum registro próprio de edição; usar a listagem/histórico nativo do Movidesk. |
| Q-04 | Como proceder quando faltar catálogo completo para um campo editável? | RF-01/RF-02, escopo e casos de aceite | Produto/usuário | Respondida em 2026-12-24: permitir que o analista informe o valor manualmente, mantendo validações de formato, elegibilidade e dependências conhecidas. |

## Restrições técnicas de alto nível

- A operação deve usar o Movidesk e respeitar os contratos oficiais da API; não usar escrita exploratória para descobrir suporte.
- O scope `movidesk:write` é independente de `movidesk:read`, concedido por conta e desligado por padrão.
- Credenciais de integração permanecem no servidor e não podem aparecer em mensagens, logs ou documentos.
- Homologação MCP não comprova isolamento do Movidesk; a credencial desse ambiente pode apontar para a mesma conta de Produção.
- O único ticket designado para testes funcionais é `20261127000000454`. A designação não autoriza mutação; qualquer teste de escrita nele exige autorização específica e confirmação da origem dos dados.
- Nenhum teste de escrita no Movidesk está autorizado por este PRD. A designação de um ticket para teste não limita o uso funcional futuro, que foi decidido como qualquer ticket consultável.

## Referências a artefatos derivados

| Artefato | Caminho/link | IDs relacionados | Estado da referência |
|---|---|---|---|
| TechSpec | Não criado | RF-01 a RF-08, CA-01 a CA-11 | Não criado |
| Tasks e histórico canônico | [tasks/index.md](../index.md) | RF-01 a RF-08, CA-01 a CA-11 | Índice criado; tasks.md não criado |
| QA/review/provas | PR [#193](https://github.com/gmtth/beta-all/pull/193) | CA-03 a CA-07 | Typecheck registrado na PR; QA não executado |

Antes do corte: **Nenhuma entrega consolidada; corte ainda não realizado.**

## Gate de completude

- **Resultado:** Rascunho com questões abertas
- [x] Problema, público e valor estão claros ou a lacuna está identificada.
- [x] Objetivos e sucesso são observáveis ou estão explicitamente em aberto.
- [x] Escopo, fronteira e exclusões estão claros ou estão explicitamente em aberto.
- [x] Atores, roles e resultados de autorização estão registrados ou marcados como não aplicáveis/em aberto.
- [x] RFs têm IDs, prioridades e resultados observáveis.
- [x] CAs têm IDs, são verificáveis e rastreiam RFs/USs.
- [x] Estados/transições relevantes estão registrados ou marcados como não aplicáveis/em aberto; transições materiais têm RF/CA.
- [x] Fluxos relevantes cobrem decisões/caminhos alternativos; diagramas são usados apenas quando ajudam e não substituem os RFs/CAs.
- [x] Premissas e questões abertas estão separadas de decisões.
- [x] Não há solução técnica detalhada nem requisito inventado.
- **Bloqueios/questões que impedem aprovação:** a matriz final de campos/editabilidade ainda precisa ser detalhada. Q-01, Q-03 e Q-04 foram decididas. Q-02 foi adiada por decisão do usuário e não bloqueia aprovação nem desenvolvimento. O PRD continua em rascunho e não autoriza implementação comportamental.
