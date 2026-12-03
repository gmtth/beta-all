# Processos de trabalho ensinados à Íris

**Estado:** decisões de produto e arquitetura para o MVP, atualizadas em 2026-12-03. Ainda não implementado; permanecem pendentes a política de perguntas de esclarecimento e a forma de comunicar a proveniência de conhecimento aprovado.
**Escopo:** fonte de conhecimento `Processos de trabalho` no Supabase e comportamento da Íris, das skills, do MCP e do painel de controle para construir e consultar essa fonte.

Este documento formaliza as decisões mais recentes e prevalece sobre propostas anteriores de estrutura para processos que incluam arquivos, extração de documentos, pgvector no MVP ou publicação automática. A migration criada a partir daquela proposta foi retirada do escopo e nunca foi aplicada. A busca lexical é a escolha inicial para **toda a base compartilhada da Beta**; pgvector, embeddings e busca semântica/híbrida ficam para um futuro distante, quando houver recursos para isso.

## Objetivo

Permitir que os quatro analistas ensinem à Íris, de forma natural e gradual, como o trabalho é feito. A Íris deve transformar esse aprendizado em propostas pequenas e estruturadas, relacioná-las ao conhecimento já existente, solicitar esclarecimentos quando necessário e, após aprovação humana, consultá-las em conversas futuras.

A base existe para que a própria Íris acumule e consulte o conhecimento operacional da equipe. Não se pretende exigir dos analistas documentos extensos nem exportar o conteúdo como parte do MVP. O escopo desta fonte é o aprendizado dos processos ensinados pelos analistas. O histórico das conversas com a Íris e as métricas sobre sua ajuda permanecem em um domínio separado; esta fonte não deve virar um arquivo de transcrições.

## Fontes distintas

| Fonte | O que contém | Como é abastecida |
|---|---|---|
| **Processos de trabalho** | Regras práticas, etapas, critérios, exceções, decisões e contexto operacional ensinados pelos analistas em conversa com a Íris | Propostas estruturadas preparadas pela Íris a partir do que os analistas ensinam ou corrigem; aprovação humana antes de ativar |
| **Documentos administrativos** | Documentos-fonte, como PDFs, DOCX, modelos, políticas e materiais administrativos | Analistas enviam documentos para essa fonte, que os mantém e indexa conforme sua arquitetura própria |
| **Movidesk e ClickUp** | Registros históricos de chamados e cards, com os fatos e evidências registrados nos sistemas de origem | Cópias indexadas e sincronizadas conforme o fluxo dessas fontes |

Essas fontes não são intercambiáveis. Um processo conversacional não é um documento administrativo; um arquivo documental não passa a ser um processo apenas por existir na base. A Íris pode relacionar conhecimento entre fontes quando houver motivo e referência, sem fundir seus ciclos de autoria e governança.

### Arquivos enviados durante o ensino de um processo

Processos de trabalho não armazenam PDFs, DOCX, imagens ou outros binários. Se um analista fornecer um arquivo como insumo para explicar um processo, a Íris poderá ler e transformar o conteúdo pertinente em texto estruturado de processo. O Supabase guarda somente a proposta textual processada, seus itens e metadados; não guarda o arquivo original. Se a intenção for manter e consultar o documento original, ele deve ser enviado a **Documentos administrativos**.

## Comportamento da Íris

### Aprendizado proposto automaticamente

Durante conversas de trabalho, a Íris deve reconhecer quando um analista está ensinando uma regra reutilizável, explicando uma etapa, corrigindo um processo existente ou informando uma exceção duradoura. Ela deve iniciar automaticamente a preparação de uma proposta — sem exigir um comando literal como “salve isso”. Quando o conteúdo estiver claro o bastante, deve enviar a proposta pendente ao painel sem pedir permissão para salvá-la e sem exigir um formulário. Nem toda frase da conversa é conhecimento duradouro: dúvidas pontuais, hipóteses e dados transitórios não devem ser promovidos a processo.

Antes de propor:

1. Consultar a fonte `Processos de trabalho` por meio do MCP para localizar processos e itens possivelmente relacionados.
2. Comparar o novo ensinamento com o que já existe para distinguir criação, revisão, complemento, exceção ou possível conflito.
3. Relacionar a proposta aos processos e itens existentes quando essa relação for útil e sustentada pelo contexto.
4. Preparar a proposta fiel ao que foi ensinado, sem acrescentar regras inferidas como se fossem fatos. Se existir ambiguidade que mude materialmente o conteúdo, a proposta não deve inventar uma resposta.
5. Enviar automaticamente ao painel a proposta pendente quando o conteúdo estiver suficientemente claro.

**Decisão pendente:** em conversa anterior, o usuário pediu que a skill fizesse perguntas para esclarecer ambiguidades; agora informou que “não usaremos qualquer forma de elicitação”. Está definido que a Íris não pede autorização para enviar a proposta nem usa formulário. Ainda é necessário esclarecer se perguntas curtas de esclarecimento continuam permitidas quando sem elas a proposta ficaria ambígua.

Uma proposta automaticamente criada é sempre **pendente**. A Íris não a ativa por conta própria no MVP.

### Consulta e construção de contexto

Quando o analista perguntar como executar um processo, a Íris consulta o índice de `Processos de trabalho` e traz somente os itens pertinentes. Deve explicar o processo em linguagem funcional, indicar exceções e limitações relevantes e relacionar itens quando isso ajudar a resposta. O uso desta fonte não inclui, no MVP, buscar ou analisar tarefas do ClickUp.

### Evolução futura separada: análise do fluxo de desenvolvimento no ClickUp

Fora deste MVP, uma skill de análise de tarefas poderá combinar os dados da tarefa atual e seus comentários no ClickUp com processos aprovados e outros contextos pertinentes. O objetivo futuro é ajudar a Íris a reconhecer quando o fluxo de desenvolvimento se desviou do processo acordado e indicar a próxima ação funcionalmente adequada. Isso é diferente de converter tarefas em processos: os cards continuam sendo evidências/contexto consultados pela skill, enquanto `Processos de trabalho` guarda o conhecimento ensinado pelos analistas.

Exemplo que motivou essa direção, sem virar regra fixa: uma correção de relatório mensal importante para a Librelato aguardava resolução, mas a execução teria sido desviada para uma melhoria não solicitada sem alinhamento com análise. No futuro, a skill deve usar o fluxo aprendido e as evidências da tarefa para avaliar o desvio e recomendar a próxima ação, sem presumir que toda tarefa ou inovação não solicitada está errada.

## Skill e responsabilidades do sistema

| Componente | Responsabilidade |
|---|---|
| Skill orquestradora (`beta`) | Reconhecer a intenção e encaminhar aprendizado/consulta à skill especializada; preservar o fluxo normal da conversa |
| Nova skill especializada de processos | Detectar ensinamentos duradouros, consultar itens existentes, relacionar informações, estruturar e enviar propostas pendentes automaticamente, tratar ambiguidades segundo a decisão ainda pendente, consultar processos aprovados e explicar respostas ao analista |
| MCP/backend | Expor ferramentas estreitas de busca, proposta e revisão; autenticar o usuário; validar scopes e papel do painel; validar entradas, executar operações no Supabase e auditar ações |
| Supabase | Armazenar processos, propostas/revisões, itens de conhecimento, relações, classificações, timestamps e eventos de auditoria; executar a busca textual |
| Painel de controle | Exibir propostas pendentes e permitir aprovação ou recusa por usuários autorizados no painel, seguindo o padrão de interação do fluxo de feedback |

A skill não acessa o banco diretamente nem recebe credenciais. Ela usa as ferramentas MCP autorizadas. A autorização e as validações permanecem no backend, mesmo que a skill oriente o comportamento esperado.

## Acesso e aprovação

- Os quatro analistas terão acesso à mesma base compartilhada e poderão consultar os processos aprovados.
- Quem possuir o scope OAuth `knowledge:write` poderá criar propostas de aprendizado; a identidade do autor virá do token validado pelo backend, nunca de texto fornecido ao modelo.
- Leitura exige `knowledge:read`. Escrita não é concedida por possuir apenas leitura.
- Usuários autorizados a acessar o painel de controle podem aprovar ou recusar propostas. O autor pode aprovar a própria proposta.
- O sistema registra autor, revisor/decisor, decisão e timestamps. A aprovação humana é obrigatória para tornar uma proposta ativa no MVP.
- O fluxo pode reutilizar o padrão de fila e revisão visual usado para feedback, mas os processos têm armazenamento, estados e APIs próprios. Uma proposta de processo não deve ser gravada como evento de feedback.
- **Objetivo futuro definido, fora do MVP:** a própria Íris deverá aprovar ou recusar propostas. Essa etapa exigirá critérios, limites, possibilidade de auditoria e controles explícitos; até ser implementada, toda proposta depende de decisão humana.

### Significado de aprovação — requer confirmação

A aprovação pode significar que a equipe aceita o conteúdo como orientação interna atual, sem que isso constitua verificação independente por documento, sistema externo ou evidência técnica. Em outras palavras, o aprovador confirma que a equipe quer usar aquela orientação; não certifica que uma fonte externa a comprovou. A origem continuará sendo o que um analista ensinou à Íris, e o sistema deve preservar essa proveniência. Falta confirmar como isso aparece nas respostas: (a) a Íris usa normalmente o processo aprovado e só informa a origem quando ela for relevante para a decisão; ou (b) a Íris sempre avisa que se trata de conhecimento ensinado por analista e não verificado externamente. A opção (a) mantém a conversa mais natural, desde que a Íris nunca apresente a aprovação como validação externa.

## Modelo conceitual de dados

O modelo físico deve ser mínimo e migrável; não se exige uma tabela para cada estágio de extração. Ele precisa representar, sem perda de histórico:

1. **Identidade estável do processo:** tópico/nome, breve propósito, estado atual e timestamps úteis.
2. **Itens atômicos e suas versões:** afirmações ou instruções curtas e pesquisáveis, com classificação e escopo de cliente por item. Guardar versões somente dos itens adicionados, alterados ou retirados; não duplicar o processo inteiro a cada mudança.
3. **Propostas de mudança:** autor, resumo estruturado do que será adicionado/alterado/retirado, vínculos ao processo e aos itens afetados, estado (`pending`, `approved`, `rejected` ou equivalente), decisão e timestamps. Depois da decisão, preservar a proposta e a decisão na trilha histórica.
4. **Relações/proveniência:** ligações entre processos e itens. Referências externas ficam fora do MVP de processos; se futuramente forem associadas, representam contexto/proveniência e não transformam o chamado/card em fonte do processo ensinado.
5. **Auditoria:** ator, ação, alvo, decisão e data, sem transcrição completa da conversa nem chain-of-thought.

Cada aprovação guarda apenas o delta dos itens afetados e os metadados da mudança; a consulta atual usa a versão vigente de cada item e o histórico permite reconstruir versões anteriores. Essa abordagem reduz a repetição de texto comparada a snapshots integrais, mantendo a trilha permanente. Há mais lógica para montar o estado vigente, mas não requer armazenar cópias completas de processos sem alteração. A escolha entre tabelas normalizadas e payload estruturado será feita no desenho da migration; não criar entidades de armazenamento de arquivo, extração ou OCR para esta fonte.

### Classificação por item

- `internal`: orientação de uso interno dos analistas; a Íris não deve repassá-la como conteúdo para cliente.
- `shareable`: conteúdo geral que pode ser compartilhado com qualquer cliente, mantendo contexto e evitando prometer mais do que o processo aprovado diz.

A classificação é atribuída a cada item porque um mesmo processo pode conter instruções internas e explicações gerais compartilháveis. A Íris pode sugerir a classificação e o aprovador pode confirmá-la ou alterá-la. `internal` inclui informações específicas de um cliente e não pode ser reaproveitada para outros clientes. Quando um analista informa o cliente a que uma regra se aplica, registrar esse escopo por cliente e só recuperar a informação nesse contexto; nunca generalizar uma exceção específica para a base geral. Se o cliente da conversa não estiver identificado, não usar conteúdo de escopo específico como se fosse universal. Os quatro analistas continuam compartilhando o acesso interno; a classificação não cria pastas privadas entre eles.

Exemplo de escopo, para ilustrar a modelagem e não criar regra fixa: no processo de incompany, a Librelato recebe um relatório manual de consumos mensais separado por centro de custo. Esse item deve ser marcado como `internal` e vinculado à Librelato; não deve ser aplicado a outros clientes.

Essa convenção também deve chegar a itens/conteúdo derivados de **Documentos administrativos**, como próximo passo separado e fora do MVP atual. A migration de processos não deve alterar registros, fontes nem classificações existentes de documentos administrativos.

## Ciclo de vida e preservação

```text
conversa/ensinamento → busca de contexto existente → esclarecimento, se necessário
                     → proposta pendente → aprovação ou recusa humana no painel
                     → versão aprovada pesquisável → revisão futura ou aposentadoria
```

- Processos não têm data fixa de validade. Guardar `created_at`, `updated_at`, `approved_at` e `last_confirmed_at`; este último só muda quando um analista confirmar explicitamente o conteúdo, não quando a Íris apenas o consultar. Essas datas ajudam a ordenar relevância e identificar conteúdo que merece reconfirmação.
- Timestamps são sinais de relevância, não expiração. Nenhum processo ou versão deve ser apagado automaticamente.
- Corrigir, substituir ou retirar conteúdo cria versões somente para os itens afetados e registra o delta da mudança; itens não alterados não são copiados. A versão vigente de cada item forma o processo consultável, enquanto o histórico permanente permite reconstruir versões anteriores sem snapshots completos repetidos.
- Uma recusa conserva permanentemente o conteúdo submetido e a decisão na trilha de revisão, sem torná-lo recuperável como orientação aprovada.
- Não armazenar transcript integral, raciocínio privado, arquivos originais ou dados que não sejam necessários para explicar o item e sua proveniência.

## Busca no MVP

Usar busca textual do PostgreSQL/Supabase sobre itens atômicos e metadados, com filtros por estado aprovado e classificação. A busca precisa priorizar processos e itens ativos, retornar relações/contexto suficiente à skill e limitar resultados para não despejar a base inteira no prompt.

**pgvector, geração de embeddings e busca semântica/híbrida não fazem parte do MVP de nenhuma fonte da Beta.** Ficam para um futuro distante, condicionado a recursos disponíveis e necessidade demonstrada. A extensão `vector` já instalada no Supabase pode permanecer sem uso; não é necessário removê-la. A primeira versão usa busca lexical PostgreSQL, sem contratar provedor nem criar chave de embeddings.

## Limites expressos do MVP

- Sem arquivos binários, buckets de Storage, tabela de anexos de processo, pipeline de extração/OCR ou exportação. Exportação só poderá ser considerada depois, se o usuário pedir backup.
- Sem aprovação automática pela Íris no MVP; o objetivo futuro definido é delegar à Íris a decisão de aprovar ou recusar, com controles próprios.
- Sem pgvector ou embeddings em qualquer fonte da Beta no MVP; busca semântica/híbrida fica para o futuro distante.
- Sem transformar automaticamente chamados, cards ou documentos em processos. O aprendizado de `Processos de trabalho` vem do ensinamento dos analistas.
- Sem consultar ou avaliar tarefas do ClickUp como parte deste MVP. Uma skill separada futura poderá usar o fluxo e os processos aprendidos para reconhecer desvios no fluxo de desenvolvimento e indicar a próxima ação.
- Sem exclusão automática ou expiração de processo.
- Sem alterar a fonte `Documentos administrativos` ou seus arquivos dentro da implementação dessa fonte.

## Plano de implementação após aprovação deste desenho

1. Substituir a proposta anterior de schema por uma migration mínima de processos, revisões, itens e relações/auditoria necessárias, com RLS/grants e RPCs restritas ao backend.
2. Implementar ferramentas MCP para buscar processos aprovados, criar propostas e listar/decidir propostas no fluxo administrativo, todas com scopes, identidade validada e limites explícitos.
3. Criar a skill especializada de processos e atualizar a orquestradora para rotear ensino, revisão, esclarecimento e consulta.
4. Adaptar o painel de controle para a fila de propostas, reaproveitando o padrão de revisão de feedback sem misturar tabelas/eventos.
5. Aplicar migration após revisão, publicar os componentes conforme o fluxo oficial e validar ponta a ponta: quatro analistas, `knowledge:write`, consulta, envio automático sem pedido de autorização/formulário, proposta pendente, autoaprovação humana, recusa, revisão versionada por delta, classificação e escopo por cliente, relações, busca e preservação histórica. Incluir perguntas de esclarecimento no teste somente se a decisão pendente confirmar que são permitidas.
6. Manter como próximo passo separado, fora do MVP, a classificação `internal`/`shareable` em Documentos administrativos.
7. Em uma iniciativa futura independente, aprimorar a skill de análise do fluxo de desenvolvimento no ClickUp para combinar os dados da tarefa, comentários e processos aprovados, identificar desvios e orientar a próxima ação. O exemplo da exportação mensal da Librelato é contexto de origem, não regra específica.

## Diretriz de evolução

O acúmulo orgânico de conhecimento deve reduzir a necessidade de reexplicar rotinas. A aprovação autônoma pela Íris é um objetivo futuro definido, não parte do MVP; até sua implementação, a equipe mantém a decisão final sobre cada proposta.
