# Íris como second brain compartilhado

Proposta de produto e implementação para os quatro analistas · 8 de dezembro de 2026 · requisito de orquestração entre fontes formalizado em 12 de dezembro de 2026

## O que a equipe precisa conseguir fazer

Quando alguém aprende, corrige ou decide algo que servirá para o próximo atendimento, a Íris ajuda a transformar essa conversa em conhecimento que outra pessoa consegue recuperar e aplicar. O analista consulta e ensina em linguagem natural. O painel é o lugar de revisar o que pode virar orientação vigente. A base compartilhada no Supabase é o que permite retomar o conhecimento em outro chat, com outra conta e em outro dia.

O primeiro resultado a provar é simples. Uma pessoa ensina um procedimento de passagem de turno, alguém com acesso ao painel aprova e uma segunda pessoa recupera o procedimento em um chat novo usando palavras diferentes. A resposta indica a fonte e aplica uma exceção somente ao cliente da exceção.

## O que já serve de base

- **Processos de trabalho** já tem skill, propostas pendentes, painel de decisão, busca textual de itens aprovados, itens versionados e escopo por cliente no desenho vigente. O código e as migrations foram integrados e há publicação registrada do runtime. A redescoberta das ferramentas e o ciclo autenticado completo no cliente ainda precisam de validação. [Desenho de Processos de trabalho](../architecture/processos-de-trabalho-iris.md) · [Cenários e evidências de teste](iris-project-smoke-scenarios-v1.md)
- **Busca de fontes** já tem busca textual na base e importação explícita de chamados do Movidesk, com referência à origem. Movidesk é a primeira fonte para ocorrências de máquinas. ClickUp complementa a análise de correções do sistema e documentos administrativos dão respaldo a procedimentos oficiais. A sincronização sistemática das fontes e a camada de padrões validados são evoluções acompanhadas no projeto. [Arquitetura compartilhada](../architecture/arquitetura-base-compartilhada-iris.md) · [Estado das integrações](../../DOSSIER.md)
- **Acesso e operação** já têm autenticação por conta, permissões de leitura e escrita e revisão no painel. O processo de aprovação existente continua sendo a base do piloto, inclusive a autoaprovação por autor autorizado conforme a regra vigente. [Regras do MCP](../../mcp/movidesk/AGENTS.md) · [Desenho da aprovação](../architecture/processos-de-trabalho-iris.md#acesso-e-aprovação)

## Que informação vai para cada lugar

| Informação | Fonte de referência | Como a Íris usa |
|---|---|---|
| Procedimento, critério, regra prática ou exceção duradoura | **Processos de trabalho** | Consulta os itens aprovados e vigentes. Mantém cada exceção vinculada ao cliente autorizado. |
| Política, modelo ou procedimento oficial | **Documentos administrativos** e sua origem oficial | Cita a versão aplicável. Uma mudança de política segue o fluxo do responsável pelo documento. |
| Ocorrência, teste aplicado ou resultado de atendimento | **Movidesk**, em especial para máquinas | Mostra o que aconteceu naquele chamado, com protocolo ou referência autorizada. Um caso semelhante serve de pista para o atual. |
| Correção de sistema, versão afetada ou escopo de entrega | **ClickUp** e a evidência de validação disponível | Distingue relato, correção no card e confirmação de entrega quando houver evidência de cada uma. |
| Padrão de diagnóstico reutilizável | Camada de **conhecimento consolidado**, proposta para uma etapa posterior | Resume sintomas, condições, verificações e soluções sustentadas por evidências. Cada afirmação relevante aponta para as fontes e passa por revisão humana. |
| Decisão operacional duradoura da equipe | Item aprovado em **Processos de trabalho**, quando a decisão vira orientação interna | Guarda o que mudou, para quem e desde quando. O motivo e a referência são incluídos quando forem conhecidos e úteis. Decisões do produto e registros formais continuam na sua fonte de autoridade. |
| Andamento e passagem de um atendimento específico | **Chamado no Movidesk** | Recupera, quando autorizado, o que foi observado, o que foi tentado e o que falta fazer. O histórico do chamado permanece como registro do atendimento. |
| Correção da resposta, lacuna de conhecimento ou falha de busca | **Feedback e autodiagnóstico**, conforme o contrato vigente | Dá insumo para revisar conteúdo, busca ou experiência. Um resultado informado em chat requer validação antes de sustentar uma regra ou padrão. [Contrato de feedback](../architecture/feedback-and-self-diagnosis.md) |

Quando uma prática ensinada divergir de um documento oficial aplicável, a Íris indica a divergência e encaminha a revisão ao responsável. Quando duas orientações internas parecerem aplicáveis, a Íris verifica escopo, vigência e relações entre as versões. Uma exceção mais específica só prevalece dentro do recorte que foi aprovado. Se o conflito continuar material, a Íris mostra o que precisa ser confirmado antes de orientar.

## Como funciona no dia a dia

```mermaid
flowchart LR
    A["Analista ensina ou corrige no chat"] --> B["Íris consulta o que já existe"]
    B --> C["Esclarece o que muda a orientação"]
    C --> D["Envia proposta pendente"]
    D --> E{"Pessoa autorizada decide no painel"}
    E -->|Aprova| F["Versão vigente na base compartilhada"]
    E -->|Recusa| G["Decisão preservada no histórico"]
    F --> H["Outro analista consulta em um chat novo"]
    I["Movidesk, ClickUp e documentos"] --> J["Íris recupera evidências autorizadas"]
    J --> H
    H -->|Correção relevante| A
```

### Ensinar e corrigir pelo chat

1. A Íris reconhece um ensinamento duradouro mesmo durante outra tarefa. Uma dúvida pontual, um relato de ocorrência ou uma hipótese continua sendo tratada na conversa em seu contexto.
2. Busca o que já foi aprovado e verifica se é um processo novo, complemento, correção, exceção ou conflito. Mantém o vínculo com o item afetado quando existir.
3. Se faltar uma informação que muda o uso da regra, faz uma pergunta objetiva. Por exemplo, “Isso se aplica a qualquer cliente ou só ao cliente deste atendimento?”
4. Com o conteúdo claro e a escrita autorizada, envia a proposta pendente pelo fluxo existente. Só informa que a proposta entrou na fila depois de receber confirmação. Diante de uma falha ou acesso insuficiente, informa o estado e mantém a distinção entre rascunho apresentado e gravação confirmada.
5. Uma correção propõe a mudança pontual e conserva o que continua em vigor. Reenvio da mesma proposta deve ser seguro. Uma revisão baseada em versão já superada volta para comparação com a versão atual antes de poder ser aprovada.

### Revisar no painel

O revisor vê a mudança lado a lado com o texto vigente quando houver, a autoria, o momento da proposta, a classificação, o cliente e os vínculos disponíveis. Aprova ou recusa com o controle de acesso já existente. Um motivo curto de recusa ou correção pode ajudar o autor a melhorar a próxima proposta. A decisão fica registrada com identidade autenticada, data e revisão afetada.

Para reduzir atrito no início, a mesma fila reúne os ensinamentos de Processos de trabalho. A proposta para a operação é a equipe combinar quem acompanha a fila e revisar semanalmente os itens que ficaram sem retorno, entraram em conflito ou foram sinalizados como desatualizados.

### Consultar e diagnosticar

Quando a consulta de um processo trouxer uma orientação incompleta para a necessidade do analista, a Íris deve reconhecer a etapa ou condição que falta e perguntar proativamente como ela funciona. Ao receber uma orientação duradoura clara, incorpora a resposta à tarefa e prepara uma proposta pendente para revisão humana, seguindo a [decisão de aprendizado proativo](../architecture/processos-de-trabalho-iris.md#consulta-e-construção-de-contexto). A ausência de resultado na busca lexical exige reformulação pertinente antes de indicar que a informação não foi localizada. Falhas de acesso ou de gravação são comunicadas conforme o ocorrido.

**Roteamento e cruzamento de fontes no MVP.** A orquestradora deve saber quando e como usar todas as fontes disponíveis e autorizadas para a tarefa: Processos de trabalho aprovados para orientação interna; documentos administrativos para política e procedimento oficial; Movidesk para ocorrências e histórico, especialmente de máquinas; e ClickUp para erros e correções do sistema. Não precisa consultar todas em toda pergunta: deve selecionar as pertinentes, cruzar informações quando uma fonte puder complementar ou confirmar outra e citar cada evidência pela sua origem. Ao sintetizar, preserva a diferença entre regra aprovada, documento oficial, fato registrado em chamado, correção relatada/validada em card e hipótese; aponta concordâncias ou divergências sem ocultá-las. Mantém Movidesk como fonte histórica prioritária para problemas de máquinas, ClickUp como complemento e documentos oficiais como autoridade para políticas/procedimentos. Se alguma fonte relevante não estiver conectada, indexada, acessível ou disponível naquela conversa, declara esse limite e não finge tê-la consultado. Sincronização contínua continua fora do MVP: este requisito vale para os meios de acesso que estiverem realmente disponíveis durante o piloto.

1. Identifica o objetivo da pergunta e, quando material, confirma cliente, máquina ou modelo, versão do sistema, componente e o contexto que separa as hipóteses. Aceita descrições em linguagem natural, inclusive sem código de erro.
2. Encaminha a pergunta às fontes pertinentes e autorizadas segundo o objetivo. Para procedimento, considera Processos de trabalho e documentos oficiais; para incidente de máquina, prioriza Movidesk; para erro ou correção do sistema, inclui ClickUp. Quando mais de uma fonte puder esclarecer aspectos diferentes ou confirmar a resposta, consulta e cruza as evidências em vez de concluir com a primeira correspondência. Quando as palavras do usuário divergem da fonte, refaz a busca textual com termos e nomes alternativos pertinentes.
3. Aplica classificação e escopo antes de enviar conteúdo ao modelo. Entre candidatos permitidos, prioriza compatibilidade com o contexto, força da evidência, confirmação de resolução e vigência. Apresenta a evidência de cada fonte consultada que sustenta a síntese, identifica concordâncias e divergências e não trata relato, correção ou hipótese como regra oficial.
4. Responde com a orientação aplicável, as verificações que separam hipóteses e a próxima ação concreta. Se a fonte estiver indisponível, desatualizada ou sem evidência suficiente, explicita o que conseguiu confirmar e o que falta. Uma coincidência de sintomas sustenta uma verificação, e uma causa do caso atual precisa de evidência do caso atual.
5. Em passagem de atendimento, uma consulta pelo protocolo pode produzir um resumo com fatos do chamado, tentativas, pendências e próximo passo. O Movidesk é consultado em somente leitura pela Íris.

### Aprender com casos recorrentes

Na etapa de conhecimento consolidado, o analista pode pedir à Íris para reunir casos de um mesmo sintoma. A proposta de padrão deve trazer os casos de origem, os modelos ou versões comparáveis, o que foi testado, onde a causa foi confirmada e quando a solução funcionou. Inclui condições, exceções e situações em que a evidência é inconclusiva. A equipe revisa o padrão antes de ele ser usado como conhecimento consolidado. Se uma fonte for corrigida ou retirada, o padrão dependente volta para análise e a indicação de validade deve refletir a evidência disponível.

## Modelo de informação e responsabilidades

| Registro | Dados essenciais | Responsabilidade |
|---|---|---|
| **Item de processo** | Identificador estável, título, instrução curta, condição, exceção, classificação, cliente quando aplicável, estado e revisão vigente | Usar o processo, itens e revisões existentes. A aprovação humana define a versão vigente. |
| **Proposta e decisão** | Autor, alteração de inclusão/correção/retirada, revisão de base, estado e decisão com identidade e data | A skill estrutura. O servidor valida e grava. O painel exibe e decide para perfis autorizados. |
| **Registro-fonte** | Fonte, identificador original, link autorizado, data na origem, data da última sincronização, estado, escopo e trechos permitidos | O processo de importação e sincronização mantém a cópia consultável. A origem responde pelo registro oficial. |
| **Padrão validado** | Sintomas, contexto compatível, evidências, verificações, solução e condições, responsável pela revisão, escopo e estado | Entrada futura. O responsável revisa também quando a fonte ou as condições de aplicação mudarem. |
| **Evento de melhoria** | Tipo de feedback ou falha, resumo mínimo, referência pertinente e estado de triagem | O fluxo já documentado de feedback trata o evento separado do conteúdo vigente. |

Uma proposta pendente ou recusada fica no histórico de revisão. Uma versão substituída ou retirada fica auditável, e a busca de orientação usa a revisão vigente. Quando a orientação é reconfirmada pela equipe, registra-se a confirmação conforme o modelo existente.

A Íris usa o painel e as operações já existentes sempre que elas atendem ao contrato. O plugin interpreta intenção e formula respostas. O servidor autentica cada operação, aplica as permissões por conta e controla as consultas ao Supabase. A base aplica os contratos de versionamento, revisão e pesquisa. A busca textual é o ponto de partida também para as novas fontes. A busca semântica/híbrida fica para a evolução futura já documentada. [Decisões vigentes do MVP](../architecture/processos-de-trabalho-iris.md#busca-no-mvp)

### Acesso e compartilhamento

- A leitura exige conta ativa com permissão de leitura. Propostas exigem permissão de escrita. O painel exige o papel autorizado para decidir. O servidor deriva autoria e papel da autenticação.
- Um resultado geral vale no escopo geral. Um resultado específico exige cliente identificado e correspondência exata. Trate a informação específica como interna desde a busca até a resposta. A autorização vale também para títulos, trechos, referências, anexos e metadados.
- Para comunicações com clientes, usar conteúdo explicitamente liberado para esse público e conferir a resposta completa. Conteúdo sem classificação segura ou fora do escopo fica indisponível para aquela consulta.
- Guardar somente o aprendizado estruturado e as referências mínimas autorizadas, com dados pessoais minimizados. A política vigente mantém conteúdo validado, dados de feedback e métricas operacionais em seus fluxos próprios. O conteúdo de chamados, documentos e cards é tratado como evidência, com as permissões definidas pelo servidor. [Regras globais](../../AGENTS.md) · [Política de feedback](../architecture/feedback-and-self-diagnosis.md)

### Sincronização e recuperação de falhas

Na fase de sincronização, cada fonte precisa ter responsável, regra de atualização, identificação estável e indicador da última atualização bem-sucedida. Proponho começar pelo Movidesk com um recorte bem definido. A execução incremental retoma do último ponto confirmado, evita cópias duplicadas, registra falhas e permite reprocessar um registro de forma controlada. Cada fonte terá um prazo de atualização definido. Assim que uma mudança de status, retirada ou alteração de acesso for identificada, a busca passa a refletir o novo estado e as dependências pertinentes são sinalizadas para revisão.

Uma falha temporária preserva a cópia anterior autorizada e registra a defasagem. Uma retirada ou revogação confirmada tira o registro de circulação, inclusive dos atalhos de busca. Na investigação de uma resposta ruim, a equipe identifica se faltava conteúdo, se a consulta deixou de encontrá-lo ou se a Íris interpretou mal a evidência. Cada causa leva a uma ação diferente.

## Piloto com quatro analistas

Começar com a **passagem de um chamado de máquina para o próximo turno** como tema sugerido. Usar exemplos sintéticos em ambiente isolado, com um procedimento geral, uma exceção para cliente fictício e uma segunda versão com uma mudança observável. A primeira pessoa ensina, uma conta autorizada decide no painel e outra pessoa consulta em um chat novo. As quatro contas são verificadas com as permissões do piloto.

| Teste de aceite | Resultado esperado |
|---|---|
| Ensinar com uma condição ambígua | A Íris pergunta pela condição que muda a regra e grava a proposta somente depois de esclarecer o conteúdo. |
| Consulta encontra processo incompleto | A Íris identifica a lacuna ligada à pergunta, solicita ao analista a orientação faltante e, com resposta clara e permissão, envia a mudança como proposta pendente. Outra conta só encontra o conteúdo como orientação vigente após aprovação. |
| Busca vazia, falha de acesso ou resposta desconhecida | A Íris refina a busca vazia com termos pertinentes, diferencia indisponibilidade e falta de acesso, e explica a limitação se o analista não souber responder. Não confirma gravação que não ocorreu. |
| Ensinar com permissão e consultar antes da decisão | A proposta aparece pendente com o autor correto. A consulta geral ainda reflete apenas o conteúdo vigente. |
| Aprovar e consultar com outra conta em chat novo | Uma pergunta formulada com outras palavras recupera a orientação vigente e permite identificar sua referência. |
| Corrigir e aprovar uma segunda versão | A orientação atual usa a nova revisão. O painel conserva a anterior e as decisões associadas. |
| Recusar, retirar e simular uma revisão antiga | Propostas recusadas e itens retirados ficam fora da busca vigente. Uma proposta obsoleta preserva a revisão mais nova. O histórico continua disponível para quem tem acesso. |
| Perguntar sobre cliente certo, outro e nenhum cliente | A exceção aparece somente no escopo exato autorizado. A orientação geral continua disponível. |
| Cruzar fontes relevantes | Diante de uma pergunta cuja resposta exija evidências complementares, a Íris consulta as fontes pertinentes e acessíveis entre Processos de trabalho, documentos administrativos, Movidesk e ClickUp; cruza os registros, cita cada origem e distingue regra, documento oficial, fato de chamado, correção de card e hipótese. Se uma fonte necessária estiver indisponível ou não conectada, explicita a limitação. |
| Tentar propor ou aprovar com a permissão incorreta | O servidor recusa a operação e o estado permanece íntegro. A Íris informa o resultado real. |
| Consultar um precedente de máquina com a fonte disponível e depois indisponível | A resposta cita o caso encontrado quando houver, distingue precedente de causa atual e informa a limitação da fonte quando ocorrer. Este cenário entra na etapa de diagnóstico. |

O critério para avançar é passar todos os cenários de segurança, estado e uso entre contas aplicáveis à etapa. Para entender o ganho de trabalho, propor uma rodada de dez perguntas representativas, incluindo algumas sem evidência suficiente, com avaliação por um analista sobre versão, fonte, aplicabilidade e próxima ação. Comparar o tempo até uma resposta verificável com o modo atual em tarefas equivalentes. Registrar a amostra, a contagem de respostas corretas e as causas dos erros antes de definir uma meta operacional.

Os testes de escrita usam instância efêmera isolada conforme as regras do repositório. Homologação do Sites é um runtime separado e depende de infraestrutura de teste apropriada para o exercício integrado. As verificações em Produção seguem a política da base única. [Política de ambientes e dados](../../AGENTS.md#supabase-base-única-de-produção) · [Catálogo de smokes](iris-project-smoke-scenarios-v1.md)

## Ordem de entrega proposta

As frentes por componente, as dependências e os critérios de conclusão estão detalhados nos [planos de ação do MVP](iris-second-brain-planos-acao.md).

**Decisão de escopo de 11/12/2026:** o MVP contempla a memória compartilhada, sua validação entre analistas e a avaliação da busca com as fontes já disponíveis. A sincronização contínua de Movidesk, ClickUp e documentos administrativos e a consolidação de padrões de diagnóstico a partir de vários chamados ficam como próximos passos futuros, fora do MVP.

| Prioridade | Entrega | Uso comprovado para avançar |
|---|---|---|
| **1. Validar a memória compartilhada existente** | Verificar pacote e ferramentas expostos no cliente, contas de teste, permissões, painel e possibilidade de usar dados isolados. Executar o ciclo completo sobre um único processo. Corrigir apenas bloqueios comprovados desse ciclo na etapa de implementação. | Um analista ensina, ocorre decisão humana e outro analista recupera a versão aprovada com escopo correto. |
| **2. Melhorar o diagnóstico com a base atual** | Selecionar casos com sintomas reais representativos e referências autorizadas, aplicar a busca textual e avaliar perguntas de esclarecimento, ordem dos resultados e citações. A orquestradora encaminha perguntas às fontes disponíveis e autorizadas — Processos de trabalho, documentos administrativos, Movidesk e ClickUp — e cruza evidências quando se complementarem; não precisa consultar todas em toda pergunta. | A equipe mede quantas perguntas encontram evidência aplicável, se as fontes pertinentes foram cruzadas e citadas corretamente e se acertos, ausências, conflitos e conclusões indevidas são rastreáveis. |
| **3. Manter fontes atualizadas — futuro, fora do MVP** | Projetar a sincronização incremental primeiro para um recorte do Movidesk. Estender a ClickUp e documentos após validar contratos de origem, acesso, atualização e retirada. | Atualizações e revogações reais deixam o índice coerente, com retomada após falha, controle de acesso e trilha de conferência. |
| **4. Consolidar aprendizados recorrentes — futuro, fora do MVP** | Projetar propostas de padrões com evidência por afirmação e revisão humana. Vincular mudanças das fontes à fila de revisão. | Um padrão aprovado pode ser encontrado por sintomas, traz os casos que o sustentam e volta para revisão quando a evidência muda. |

O próximo trabalho é a primeira linha da tabela. A proposta assume um piloto interno, com o processo de passagem de turno como candidato inicial. Antes das fases seguintes, ainda será preciso definir o responsável pela cadência da fila, o recorte inicial da sincronização e os critérios editoriais que fazem um conjunto de casos elegível a padrão validado. A primeira fase pode começar sem decidir esses pontos.
