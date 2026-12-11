# Processos de trabalho ensinados à Íris

**Estado:** decisões de produto e arquitetura do MVP. A implementação da skill, ferramentas MCP, painel e migrations iniciais foi integrada pelas PRs #85 e #89. A PR #91 corrigiu a aprovação de processos novos; CI/pgTAP passou em banco isolado e o dossier do Revisor registra a migration corretiva aplicada em Produção. Validação autenticada ponta a ponta e avaliação conversacional permanecem pendentes. O schema técnico Supabase continua `beta`.
**Escopo:** fonte de conhecimento `Processos de trabalho` no Supabase e comportamento da Íris, das skills, do MCP e do painel de controle para construir e consultar essa fonte.

Este documento formaliza as decisões mais recentes e prevalece sobre propostas anteriores de estrutura para processos que incluam arquivos, extração de documentos, pgvector no MVP ou publicação automática. A migration criada a partir daquela proposta foi retirada do escopo e nunca foi aplicada. A busca lexical é a escolha inicial para **toda a base compartilhada da Íris**; pgvector, embeddings e busca semântica/híbrida ficam para um futuro distante, quando houver recursos para isso.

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

**Esclarecimento confirmado:** a Íris deve fazer perguntas conversacionais para esclarecer processos, considerando tanto as novas informações quanto o conhecimento já guardado. Essas perguntas servem para compreender o conteúdo, não para pedir permissão de escrita. Se o analista tiver `knowledge:write`, a Íris envia a proposta automaticamente ao painel, sem confirmação via MCP e sem formulário. Sem esse scope, não tenta escrever e informa a limitação de acesso de forma funcional.

Uma proposta automaticamente criada é sempre **pendente**. A Íris não a ativa por conta própria no MVP.

### Consulta e construção de contexto

Quando o analista perguntar como executar um processo, a Íris consulta o índice de `Processos de trabalho` e traz somente os itens pertinentes. Deve explicar o processo em linguagem funcional, indicar exceções e limitações relevantes e relacionar itens quando isso ajudar a resposta. O uso desta fonte não inclui, no MVP, buscar ou analisar tarefas do ClickUp.

**Decisão de produto de 11/12/2026 — aprendizado proativo no MVP:** quando a busca autorizada trouxer informação insuficiente para atender à pergunta sobre o processo, a Íris identifica a lacuna em relação ao que foi pedido e pergunta ao analista como funciona a etapa, condição, responsável ou exceção que falta. Uma busca vazia, por ser lexical, indica apenas que a consulta não encontrou o conteúdo; a Íris refina os termos pertinentes antes de concluir que não consegue localizar a informação. Indisponibilidade ou falta de autorização devem ser relatadas como limitações de acesso, sem afirmar que o processo não existe.

A Íris usa a resposta do analista para continuar a tarefa e, quando ela descrever orientação duradoura suficientemente clara, compara com os itens aprovados e envia automaticamente uma proposta pendente com a adição ou alteração necessária, conforme o fluxo de autorização e revisão existente. Respostas pontuais ou incertas permanecem contextualizadas; ambiguidades materiais geram esclarecimento. A resposta ensinada não se torna orientação vigente antes da aprovação humana. Se a comparação ou escrita falhar, a Íris informa o estado e não afirma que gravou o ensinamento. Se o analista não souber ou não quiser responder, a Íris informa a limitação e prossegue com o que pode confirmar.

### Evolução futura separada: análise do fluxo de desenvolvimento no ClickUp

Fora deste MVP, uma skill de análise de tarefas poderá combinar os dados da tarefa atual e seus comentários no ClickUp com processos aprovados e outros contextos pertinentes. O objetivo futuro é ajudar a Íris a reconhecer quando o fluxo de desenvolvimento se desviou do processo acordado e indicar a próxima ação funcionalmente adequada. Isso é diferente de converter tarefas em processos: os cards continuam sendo evidências/contexto consultados pela skill, enquanto `Processos de trabalho` guarda o conhecimento ensinado pelos analistas.

Exemplo que motivou essa direção, sem virar regra fixa: uma correção de relatório mensal importante para a Librelato aguardava resolução, mas a execução teria sido desviada para uma melhoria não solicitada sem alinhamento com análise. No futuro, a skill deve usar o fluxo aprendido e as evidências da tarefa para avaliar o desvio e recomendar a próxima ação, sem presumir que toda tarefa ou inovação não solicitada está errada.

## Skill e responsabilidades do sistema

| Componente | Responsabilidade |
|---|---|
| Skill orquestradora (`iris`) | Reconhecer a intenção e encaminhar aprendizado/consulta à skill especializada; preservar o fluxo normal da conversa |
| Nova skill especializada de processos | Detectar ensinamentos duradouros, consultar itens existentes, relacionar informações, fazer perguntas conversacionais para esclarecer ambiguidades, estruturar e enviar propostas pendentes automaticamente quando houver `knowledge:write`, consultar processos aprovados e explicar respostas ao analista |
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

### Significado de aprovação e proveniência

A aprovação significa que a equipe aceita o conteúdo como orientação interna atual; não significa verificação independente por documento, sistema externo ou evidência técnica. A origem analista-ensinada deve ser preservada nos metadados. A Íris usa o processo aprovado normalmente e só menciona que foi ensinado por um analista quando essa proveniência for relevante para a resposta ou para explicar limites/certeza. Ela nunca apresenta aprovação humana como comprovação externa.

## Modelo conceitual de dados

O modelo físico deve ser mínimo e migrável; não se exige uma tabela para cada estágio de extração. Ele precisa representar, sem perda de histórico:

1. **Identidade estável do processo:** tópico/nome, breve propósito, estado atual e timestamps úteis.
2. **Itens atômicos e suas versões:** afirmações ou instruções curtas e pesquisáveis, com classificação e escopo de cliente por item. Guardar versões somente dos itens adicionados, alterados ou retirados; não duplicar o processo inteiro a cada mudança.
3. **Propostas de mudança:** autor, resumo estruturado do que será adicionado/alterado/retirado, vínculos ao processo e aos itens afetados, estado (`pending`, `approved`, `rejected` ou equivalente), decisão e timestamps. Depois da decisão, preservar a proposta e a decisão na trilha histórica.
4. **Relações/proveniência:** ligações entre processos e itens. Referências externas ficam fora do MVP de processos; se futuramente forem associadas, representam contexto/proveniência e não transformam o chamado/card em fonte do processo ensinado.
5. **Auditoria:** ator, ação, alvo, decisão e data, sem transcrição completa da conversa nem chain-of-thought.

Cada aprovação guarda apenas o delta dos itens afetados e os metadados da mudança; a consulta atual usa a versão vigente de cada item e o histórico permite reconstruir versões anteriores. Essa abordagem reduz a repetição de texto comparada a snapshots integrais, mantendo a trilha permanente. Há mais lógica para montar o estado vigente, mas não requer armazenar cópias completas de processos sem alteração. O desenho inicial escolhido é relacional e normalizado, com sete tabelas: processo, item, revisão do item, proposta, mudanças da proposta, relação entre processos e auditoria. Não criar entidades de armazenamento de arquivo, extração ou OCR para esta fonte.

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

**pgvector, geração de embeddings e busca semântica/híbrida não fazem parte do MVP de nenhuma fonte da Íris.** Ficam para um futuro distante, condicionado a recursos disponíveis e necessidade demonstrada. A extensão `vector` já instalada no Supabase pode permanecer sem uso; não é necessário removê-la. A primeira versão usa busca lexical PostgreSQL, sem contratar provedor nem criar chave de embeddings.

## Limites expressos do MVP

- Sem arquivos binários, buckets de Storage, tabela de anexos de processo, pipeline de extração/OCR ou exportação. Exportação só poderá ser considerada depois, se o usuário pedir backup.
- Sem aprovação automática pela Íris no MVP; o objetivo futuro definido é delegar à Íris a decisão de aprovar ou recusar, com controles próprios.
- Sem pgvector ou embeddings em qualquer fonte da Íris no MVP; busca semântica/híbrida fica para o futuro distante.
- Sem transformar automaticamente chamados, cards ou documentos em processos. O aprendizado de `Processos de trabalho` vem do ensinamento dos analistas.
- Sem consultar ou avaliar tarefas do ClickUp como parte deste MVP. Uma skill separada futura poderá usar o fluxo e os processos aprendidos para reconhecer desvios no fluxo de desenvolvimento e indicar a próxima ação.
- Sem exclusão automática ou expiração de processo.
- Sem alterar a fonte `Documentos administrativos` ou seus arquivos dentro da implementação dessa fonte.

## Plano de desenvolvimento do MVP

As fases abaixo ordenam o trabalho por dependência. Não se aplica migration nem se publica runtime até que a fase correspondente passe por revisão. A implementação deve ocorrer na worktree e PR próprias deste projeto, seguindo o `AGENTS.md` raiz e os dossiers de Supabase, MCP, plugin e Sites.

### Fase 0 — Fechar contratos e inventariar integrações

- Conferir o estado real das migrations remotas e o padrão existente de autenticação, scopes OAuth, painel e fila de revisão de feedback; reutilizar os mecanismos atuais onde couber.
- Desenhar o contrato mínimo entre skill, ferramentas MCP, backend, Supabase e painel: busca, envio de proposta, listagem e decisão.
- Definir como representar o escopo de cliente usando identificadores estáveis disponíveis. Não inventar integração com cadastro de clientes; se não existir identificador confiável, registrar a decisão antes da migration.
- Confirmar acesso de leitura dos quatro analistas, escrita condicionada a `knowledge:write` e permissão já existente para decidir propostas no painel.

**Saída da fase:** contrato revisado, inventário do banco remoto atualizado e nenhum requisito em aberto que altere o modelo de autorização ou escopo de cliente.

**Estado (2026-12-03): concluída.** A inspeção de catálogo e a lista do CLI confirmaram o estado remoto; leitura/escrita já usam `knowledge:read`/`knowledge:write`; a decisão no painel segue o controle administrativo existente (master); o escopo de cliente será uma chave canônica de texto, normalizada pelo backend, com recuperação exata e comportamento fail-closed quando o cliente não estiver identificado. O ledger local e remoto está alinhado até `20261022170000`.

### Fase 1 — Modelar e migrar a base

- Criar o menor modelo relacional que represente processos, itens atômicos vigentes, propostas de mudança, revisões/deltas, relações, escopo/classificação e auditoria. A arquitetura define entidades lógicas; não exige um número fixo de tabelas.
- Manter versões apenas dos itens adicionados, alterados ou retirados. Preservar propostas aprovadas e recusadas, autoria, decisão e timestamps; não armazenar transcrições integrais nem apagar histórico automaticamente.
- Impor as regras de classificação: `shareable` é aplicável a todos os clientes; informação específica de um cliente é `internal` e só pode ser recuperada nesse escopo.
- Habilitar RLS e negar acesso direto por padrão. Conceder operações somente por RPC/backend privilegiado, com validação dos scopes e da identidade autenticada.
- Criar migration e teste SQL; revisar e comparar com o ledger remoto antes de aplicar. O caminho de correção/rollback não pode apagar conhecimento já gravado.

**Critério de saída:** migration reproduzível e revisada; testes cobrem RLS, scopes, versionamento/delta, estados e isolamento de cliente; nenhum arquivo ou embedding é criado.

**Estado (2026-12-03): schema aplicado; validação funcional ainda aberta.** As migrations `20261203130000_process_work_knowledge.sql` e `20261203140000_process_work_rpcs.sql` foram aplicadas à Produção Supabase por solicitação explícita. A consulta remota confirmou as sete tabelas com RLS, sem policies, e grants restritos das RPCs. O rollback operacional é não destrutivo. A busca lexical escopada, submissão idempotente, fila administrativa, ajustes de classificação/escopo e decisão humana estão definidos. Itens podem ser confirmados ou aposentados sem apagar versões; mudanças usam revisão-base. Ainda faltam testes funcionais/autorizados do schema e validação integrada Worker→RPC; a execução da migration não encerra esses critérios.

### Fase 2 — Implementar acesso de aplicação e ferramentas MCP

- Implementar busca lexical de processos aprovados, filtrando estado, classificação e escopo do cliente antes de devolver contexto.
- Implementar envio autenticado de proposta pendente, listagem paginada de propostas e decisão de aprovar/recusar no fluxo administrativo.
- Derivar identidade do token validado no backend. Exigir `knowledge:write` para propor; não aceitar identidade, papel ou cliente privilegiado declarados apenas no argumento do modelo.
- Permitir ao backend registrar a classificação/escopo sugeridos pela Íris e a alteração feita pelo aprovador antes da decisão.
- Retornar erros úteis e sanitizados, limites explícitos, IDs estáveis e proveniência suficiente; propostas pendentes não podem aparecer na busca de conhecimento ativo.

**Critério de saída:** testes positivos e negativos para scopes, identidade, paginação, isolamento de cliente, itens pendentes e busca vazia/indisponível.

**Estado (2026-12-03): implementação local iniciada.** `work_process_search` exige `knowledge:read`; `work_process_submit_proposal` exige `knowledge:write` e usa a identidade do principal OAuth. A classe de acesso Supabase valida as respostas das RPCs e o MCP usa mensagens de erro sanitizadas. `npm run build` passou; migrations estão aplicadas, mas as ferramentas ainda não foram chamadas com OAuth contra o banco.

### Fase 3 — Integrar o painel de aprovação

- Criar uma fila própria de propostas de processo, reaproveitando componentes visuais do feedback onde possível, sem gravar processos em tabelas/eventos de feedback.
- Mostrar resumo da proposta, itens afetados, relações, classificação, escopo de cliente, autor e diferenças em relação à versão atual.
- Permitir a pessoas autorizadas no painel aprovar ou recusar; permitir corrigir a classificação/escopo propostos antes da aprovação. Registrar decisor, decisão e data.
- Tratar falhas, atualização concorrente e reenvio sem duplicar a mesma proposta.

**Critério de saída:** ciclo pendente → aprovado/recusado validado com a autorização real do painel e trilha de auditoria persistida.

**Estado (2026-12-03): implementação local iniciada.** A rota `/api/admin/work-processes` exige papel master, e a fila no painel permite revisar classificação/escopo antes de aprovar ou recusar. O schema RPC está publicado, mas a tela e a API ainda não foram validadas com sessão autenticada nem runtime publicado.

### Fase 4 — Criar a skill e conectar a orquestradora

- Criar a skill de Processos de trabalho e roteá-la pela orquestradora Íris para ensinar, complementar, revisar e consultar processos.
- Antes de propor, buscar o conhecimento relacionado e comparar com o ensinamento novo. Fazer perguntas conversacionais curtas quando houver lacuna material, usando contexto novo e existente; depois da resposta, atualizar a proposta.
- Não pedir permissão de escrita via MCP e não exigir formulário. Com `knowledge:write`, enviar automaticamente a proposta ao painel. Sem o scope, não chamar a escrita; explicar a limitação sem tentar contorná-la.
- Não promover dúvidas pontuais, hipóteses ou fatos transitórios a processo duradouro. Não inventar conteúdo para preencher ambiguidades.
- Na consulta, usar apenas versões aprovadas e responder como analista funcional. Usar o processo normalmente; mencionar a origem analista-ensinada quando relevante, sem afirmar verificação externa.

**Critério de saída:** instruções da skill e da orquestradora cobrem claramente consulta, ensino, pergunta de esclarecimento, chamada de escrita, falha de autorização e abstenção.

### Fase 5 — Validar segurança, qualidade e comportamento integrado

- Testar os quatro perfis de analista, `knowledge:read`, `knowledge:write`, ausência/expiração de scope e permissão do painel.
- Cobrir criação, complemento, revisão, conflito, duplicata, aprovação própria, decisão por outro aprovador, recusa, histórico, alteração de classificação e exceção de cliente.
- Confirmar que exceções de um cliente nunca aparecem como orientação para outro, inclusive quando o cliente da pergunta não foi identificado.
- Avaliar uma coleção de exemplos de ensino claro, ambíguo, contraditório e já conhecido; verificar perguntas úteis, propostas fiéis, relações corretas, ausência de perguntas de consentimento MCP e recuperação somente após aprovação.
- Verificar logs e métricas sem transcript integral, raciocínio privado ou dados desnecessários.

**Critério de saída:** testes automatizados e revisão dos analistas aprovam autorização, isolamento por cliente, qualidade das perguntas/propostas, histórico e busca lexical.

### Fase 6 — Aplicar, publicar e pilotar em etapas

1. Revisar migration, diff, testes e impacto no plano Supabase. **A migration já foi aplicada em Produção em 2026-12-03, por pedido explícito do usuário;** não repetir. Registrar correções posteriores como novas migrations e preservar a trilha aplicada.
2. Publicar primeiro em Homologação os componentes do backend/Sites e as versões correspondentes de plugin/skills, respeitando os fluxos de cada componente.
3. Fazer smoke tests autenticados com contas autorizadas e percorrer um ciclo completo: ensinar → esclarecer → propor automaticamente → aprovar/editar classificação ou recusar → consultar depois.
4. Corrigir falhas e registrar resultados nos dossiers. Só então solicitar revisão e seguir o fluxo autorizado para merge e Produção.
5. Iniciar piloto com os quatro analistas, monitorar erros, latência, duplicidade de propostas e casos em que faltou conhecimento; manter decisões humanas de aprovação.

**Critério de conclusão do MVP:** os quatro analistas conseguem ensinar e consultar processos compartilhados, propostas passam pelo painel com autorização correta, informações de cliente ficam isoladas, histórico permanece íntegro e a operação foi validada em ambiente publicado.

### Fora do MVP e trilhas futuras independentes

- Classificação `internal`/`shareable` para Documentos administrativos: próximo passo separado, sem alteração nessa fonte durante este MVP.
- Skill futura de análise do fluxo de desenvolvimento no ClickUp: combinar tarefa/comentários com processos aprendidos para identificar desvios e recomendar próximas ações; não converte cards em processos.
- Aprovação ou recusa autônoma pela Íris: objetivo futuro definido, dependente de recursos e controles próprios.
- pgvector, embeddings e busca semântica/híbrida para toda a Íris: futuro distante, condicionado a recursos e necessidade demonstrada.
- Sincronização incremental de Movidesk/ClickUp/documentos, histórico de conversas, backup/restore e monitoramento: trilhas transversais separadas; não ampliar o escopo da fonte de processos sem planejamento próprio.

## Diretriz de evolução

O acúmulo orgânico de conhecimento deve reduzir a necessidade de reexplicar rotinas. A aprovação autônoma pela Íris é um objetivo futuro definido, não parte do MVP; até sua implementação, a equipe mantém a decisão final sobre cada proposta.
