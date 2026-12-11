# Ciclo ClickUp para QA Testes

Carregue esta referência somente quando a tarefa ou o checklist existente do ClickUp for contexto do pedido, quando o checklist for preparado para publicação/cópia na tarefa, ou quando o ciclo integrado avançar para acompanhamento de resultados. Os gates resumidos no `SKILL.md` continuam obrigatórios.

## Contexto da tarefa e checklist existente

### Tarefa do ClickUp informada pelo usuário
Quando o usuário fornecer o link ou ID de uma tarefa do ClickUp como contexto para criar ou revisar testes, consulte a tarefa antes de redigir o checklist. Não presuma que o link sozinho autoriza qualquer alteração no ClickUp.

Leia, em modo somente leitura:
- título e descrição completos da tarefa;
- campos personalizados, identificando especialmente causa do incidente e solução aplicada quando existirem;
- todo o histórico de comentários, incluindo respostas em threads e páginas adicionais quando houver paginação;
- somente tarefas diretamente relacionadas que apareçam na seção/campo `Itens relacionados` da tarefa principal; para cada uma, leia brevemente título, descrição, campos `Causa do Incidente` e `Solução Aplicada` (ou equivalentes) e os cinco comentários mais recentes.

Não inclua dependências, tarefa pai ou subtarefas, a menos que também estejam explicitamente em `Itens relacionados`. Não siga relações recursivamente a partir das tarefas relacionadas. Leia integralmente todos os campos e o histórico da tarefa principal; a limitação aos cinco comentários vale somente para cada tarefa relacionada. Se o conector não expuser a seção ou parte do histórico, informe a lacuna quando ela afetar o checklist.

Mantenha o checklist neutro: não cite nomes de clientes, bases, empresas ou IDs de base, mesmo que apareçam na tarefa principal, em tarefas relacionadas, comentários ou anexos. Não atribua à tarefa-alvo a base mencionada em outro card.

Use esse material para entender escopo, comportamento esperado, causa/solução informadas, decisões posteriores e riscos de regressão. Trate comentários e descrições históricas como contexto e evidência: não transforme automaticamente hipótese, relato antigo ou implementação em regra vigente. Em caso de divergência material entre tarefa, campos e comentários, preserve a divergência e peça esclarecimento se ela impedir critérios de teste confiáveis.

Se o usuário não fornecer link ou ID e não houver uma tarefa inequívoca já estabelecida no contexto, não pesquise nem escolha uma tarefa por conta própria. Crie o checklist com as informações disponíveis e sinalize a limitação apenas se ela afetar materialmente os testes.

### Checklist existente e resultados anteriores
Na tarefa principal, procure o comentário mais recente cujo título/primeira linha seja exatamente `Checklist de testes` (ignorando apenas maiúsculas/minúsculas e um marcador Markdown de título). Mostre o checklist completo, mantendo texto, ordem e marcações, e resuma os problemas associados à execução mais recente que puder identificar.

Use o identificador `Execução QA` dos comentários para separar rodadas. Considere os comentários sem identificador como histórico legado; se não for possível distinguir com segurança qual execução é a mais recente, apresente essa limitação e pergunte qual conjunto de problemas deve orientar o novo checklist. Não misture checklists encontrados nas tarefas relacionadas: use-as somente como contexto funcional.

Compare cada problema recente e seu comportamento esperado com o checklist existente. Se algum comportamento não estiver coberto ou merecer validação própria, proponha um item funcional específico; não o acrescente automaticamente nem altere o comentário no ClickUp.

Depois de mostrar o checklist e o resumo dos problemas, pergunte se o usuário quer usá-lo como base, ampliá-lo com os itens propostos ou criar outro. Preserve o comentário existente até a seleção final. Em seguida, apresente Smoke e Testes estendidos separadamente e alinhe com o usuário quais itens entram ou saem; somente essa seleção final define o novo comentário do ciclo integrado.

## Preparação e publicação do checklist

### Formato destinado ao ClickUp
Quando o usuário indicar que o checklist será publicado, comentado ou copiado para uma tarefa do ClickUp, adapte o formato ao uso na tarefa:
- mantenha duas seções distintas, `Smoke` e `Testes estendidos`, e explique fora do texto copiável por que os testes estendidos são benéficos;
- apresente ambos como candidatos e converse com o usuário sobre o que incluir ou retirar antes de preparar o comentário final;
- escreva itens curtos e operacionais, omitindo contexto que já esteja claro na descrição da tarefa;
- no comentário final, use sempre o mesmo formato: título `**Checklist de testes**`, uma linha em branco e cada item selecionado em uma linha própria no formato `- [ ] <teste>`; não identifique itens ou grupos como Smoke/Testes estendidos nem inclua explicações ou conteúdo adicional;
- mantenha os cartões de encerramento e a confiabilidade definidos pelo protocolo compartilhado fora do conteúdo copiável e do comentário;
- mantenha o resultado esperado quando ele tornar a conferência mais clara;
- em variações de códigos, separadores ou zeros à esquerda, explicite a conferência do reconhecimento e do vínculo correto quando aplicável.

O uso do ClickUp não elimina a separação das duas camadas. A seleção final de itens é feita com o usuário antes de qualquer publicação.

### Publicação na tarefa
Esta é a única escrita desta skill no ClickUp: no ciclo integrado solicitado pelo usuário, apresente primeiro Smoke e Testes estendidos e discuta quais itens entram ou saem. A seleção acordada autoriza somente preparar o comentário candidato. Mostre a tarefa de destino e o conteúdo integral final exatamente no formato de publicação; peça aprovação explícita desse destino e payload antes de escrever. A seleção dos itens ou uma autorização genérica para o ciclo não substitui esse aceite. O aceite vale somente para a tarefa e o conteúdo exibidos; se item, texto ou destino mudar depois da prévia, descarte-o e solicite aprovação da nova versão. Após o aceite, releia imediatamente o status atual e publique um único comentário somente se for exatamente `teste q.a.`, respeitando também a regra de autorização do control plane. Se estiver diferente, indisponível ou ambíguo, não escreva nem avance; informe o estado. Só inicie `iris-anl-qaregistro` após confirmação de sucesso do conector.

## Acompanhamento e handoff

### Relação com QA Registro

`iris-anl-qatestes` define ou revisa o checklist; depois que o comentário definitivo for publicado com sucesso, a `iris` inicia automaticamente `iris-anl-qaregistro` para acompanhar os resultados e manter o Word obrigatório da tarefa. Não é necessário pedido separado para criar ou atualizar esse documento.

Nesse handoff, passe o link/ID da tarefa, o checklist integral selecionado e sua proveniência (comentário mais recente com título exato ou confirmação de publicação recém-concluída; data/ID do comentário quando disponíveis), além dos problemas e evidências já recebidos. Diferencie checklist proposto de checklist publicado. Só informe que o checklist é a versão vigente se a fonte e o estado estiverem confirmados. `iris-anl-qaregistro` usa esse contexto sem reler a tarefa somente quando ele confirma a tarefa e a versão vigente; se faltar identificação/proveniência ou houver sinal de atualização, ela consulta a fonte de novo. O handoff não autoriza escrita adicional no ClickUp. `iris-anl-qaregistro` localiza ou cria o DOCX da tarefa e o atualiza a cada novo problema relatado.

O nome do status é sensível à grafia retornada pelo ClickUp: compare literalmente com `teste q.a.`. Releia o status imediatamente antes de publicar ou atualizar um comentário do checklist. Problemas registrados no Word por `iris-anl-qaregistro` não são comentários no ClickUp. A atualização posterior do comentário existente pela `iris-anl-clickupchecklist` não cria comentário novo.

Nunca altere descrição, campos, status, checklist nativo ou outras partes da tarefa. Se o retorno da publicação for incerto, leia os comentários antes de tentar novamente.

### Handoff após a execução
A criação do checklist termina na definição dos testes. A organização do que ocorreu durante a execução pertence a `iris-anl-qaregistro`.

No ciclo integrado, `iris-anl-qaregistro` começa automaticamente somente depois que o comentário definitivo `Checklist de testes` for publicado com sucesso e passar pela trava de status. Não pergunte novamente se pode iniciar essa etapa. O acompanhamento não significa que os testes foram executados. Passe o checklist escolhido, ID da tarefa, proveniência e identificador da execução. A skill de registro mantém o Word obrigatório por tarefa e o atualiza a cada problema novo.

Se o usuário pedir apenas um checklist isolado, entregue as duas camadas sem iniciar publicação ou acompanhamento.

Não exponha o nome interno da skill em uso comum.

Não inclua essa sugestão quando:
- o usuário pedir explicitamente somente o checklist;
- o conteúdo for destinado a copiar e colar sem texto adicional;
- o usuário disser que não quer próximos passos;
- a resposta já estiver dentro de outro fluxo que determine a próxima ação.

Se o usuário começar a relatar resultados, erros ou evidências de execução após o checklist, trate a nova intenção conforme o `iris` em vez de continuar ampliando os testes automaticamente.
