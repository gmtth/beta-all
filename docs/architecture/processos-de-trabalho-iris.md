# Processos de trabalho ensinados à Íris

**Estado:** decisões de produto e arquitetura para o MVP, registradas em 2026-12-03. Ainda não implementado.
**Escopo:** fonte de conhecimento `Processos de trabalho` no Supabase e comportamento da Íris, das skills, do MCP e do painel de controle para construir e consultar essa fonte.

Este documento formaliza as decisões mais recentes e prevalece sobre propostas anteriores de estrutura para processos que incluam arquivos, extração de documentos, pgvector no MVP ou publicação automática. A migration criada a partir daquela proposta foi retirada do escopo e nunca foi aplicada.

## Objetivo

Permitir que os quatro analistas ensinem à Íris, de forma natural e gradual, como o trabalho é feito. A Íris deve transformar esse aprendizado em propostas pequenas e estruturadas, relacioná-las ao conhecimento já existente, solicitar esclarecimentos quando necessário e, após aprovação humana, consultá-las em conversas futuras.

A base existe para que a própria Íris acumule e consulte o conhecimento operacional da equipe. Não se pretende exigir dos analistas documentos extensos nem exportar o conteúdo como parte do MVP.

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

Durante conversas de trabalho, a Íris deve reconhecer quando um analista está ensinando uma regra reutilizável, explicando uma etapa, corrigindo um processo existente ou informando uma exceção duradoura. Ela deve iniciar automaticamente a preparação de uma proposta — sem exigir um comando literal como “salve isso”. Nem toda frase da conversa é conhecimento duradouro: dúvidas pontuais, hipóteses, dados transitórios e informações insuficientes não devem ser promovidos a processo.

Antes de propor:

1. Consultar a fonte `Processos de trabalho` por meio do MCP para localizar processos e itens possivelmente relacionados.
2. Comparar o novo ensinamento com o que já existe para distinguir criação, revisão, complemento, exceção ou possível conflito.
3. Relacionar a proposta aos processos e itens existentes quando essa relação for útil e sustentada pelo contexto.
4. Perguntar ao analista quando faltar informação material, houver contradição ou mais de uma interpretação plausível. A skill responsável deve conduzir essas perguntas em linguagem natural e esperar as respostas antes de submeter uma proposta incompleta.
5. Apresentar ou submeter uma proposta clara, concisa e fiel ao que foi ensinado, sem acrescentar regras inferidas como se fossem fatos.

Uma proposta automaticamente criada é sempre **pendente**. A Íris não a ativa por conta própria no MVP.

### Consulta e construção de contexto

Quando o analista perguntar como executar um processo, ou quando processos forem relevantes para uma análise de tarefa, teste ou diagnóstico, a Íris consulta o índice de `Processos de trabalho` e traz somente os itens pertinentes. Deve explicar o processo em linguagem funcional, indicar exceções e incertezas relevantes e apontar relações ou fontes de origem disponíveis.

No trabalho de análise e teste, a Íris deve considerar o fluxo e o impacto operacional ensinados pelos analistas. Em termos gerais, se uma funcionalidade que já operava está quebrada e o cliente depende dela, a prioridade é entender e restaurar o comportamento esperado. Uma melhoria adicional que não foi solicitada ou validada pela análise pode ampliar o escopo, atrasar a correção e gerar retrabalho. A Íris deve sinalizar esse risco com base no contexto da tarefa e nos processos aprovados, pedir esclarecimentos quando necessário e não transformar um episódio isolado em regra universal.

O exemplo que motivou essa diretriz — uma exportação mensal importante para reposição, cobrança e auditoria, cuja correção foi atrasada por uma melhoria não solicitada — ilustra o tipo de contexto que a equipe quer ensinar. Ele não deve ser codificado como regra específica de cliente, card ou funcionalidade.

## Skill e responsabilidades do sistema

| Componente | Responsabilidade |
|---|---|
| Skill orquestradora (`beta`) | Reconhecer a intenção e encaminhar aprendizado/consulta à skill especializada; preservar o fluxo normal da conversa |
| Nova skill especializada de processos | Detectar ensinamentos duradouros, consultar itens existentes, relacionar informações, identificar ambiguidades e fazer perguntas, estruturar propostas, consultar processos aprovados e explicar respostas ao analista |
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
- Aprovação ou recusa autônoma pela própria Íris é uma possibilidade futura, fora do MVP. Deve ser projetada como etapa explícita, auditável e sujeita a controles próprios; não se presume autorizada por esta arquitetura.

## Modelo conceitual de dados

O modelo físico deve ser mínimo e migrável; não se exige uma tabela para cada estágio de extração. Ele precisa representar, sem perda de histórico:

1. **Identidade estável do processo:** tópico/nome, breve propósito, estado atual e timestamps úteis.
2. **Propostas e revisões versionadas:** conteúdo proposto, vínculo ao processo quando existente, autor, origem conversacional resumida, estado (`pending`, `approved`, `rejected`, `superseded` ou equivalente), decisão e timestamps.
3. **Itens atômicos de conhecimento:** afirmações ou instruções curtas e pesquisáveis, cada uma com classificação `internal` ou `shareable`, e relações com o processo e outros itens.
4. **Relações/proveniência:** ligações entre processo, itens e referências externas opcionais (por exemplo, um card ou chamado citado pelo analista). A ligação registra proveniência, não transforma Movidesk/ClickUp em fonte oficial do processo ensinado.
5. **Auditoria:** ator, ação, alvo, decisão e data, sem transcrição completa da conversa nem chain-of-thought.

É aceitável agrupar parte dos dados em estruturas versionadas se isso preservar integridade, consulta e revisão. A escolha entre tabelas normalizadas e payload estruturado será feita durante o desenho da migration; não ressuscitar entidades de armazenamento de arquivo, extração ou OCR para esta fonte.

### Classificação por item

- `internal`: orientação de uso interno dos analistas; a Íris não deve repassá-la como conteúdo para cliente.
- `shareable`: conteúdo que pode ser explicado ao cliente, mantendo contexto e evitando prometer mais do que o processo aprovado diz.

A classificação é atribuída a cada item porque um mesmo processo pode conter instruções internas e uma explicação segura ao cliente. No MVP, ela orienta a redação da Íris aos analistas e a proteção contra divulgação inadequada. Os quatro analistas continuam compartilhando o acesso interno; a classificação não cria pastas privadas entre eles.

Essa convenção também é desejada para itens/conteúdo derivados de **Documentos administrativos**, em mudança própria e coordenada. A migration de processos não deve alterar registros, fontes nem classificações existentes de documentos administrativos.

## Ciclo de vida e preservação

```text
conversa/ensinamento → busca de contexto existente → esclarecimento, se necessário
                     → proposta pendente → aprovação ou recusa humana no painel
                     → versão aprovada pesquisável → revisão futura ou aposentadoria
```

- Processos não têm data fixa de validade. Guardar `created_at`, `updated_at`, `approved_at` e, quando os analistas confirmarem novamente, `last_confirmed_at`; essas datas ajudam a ordenar relevância e identificar conteúdo que merece reconfirmação.
- Timestamps são sinais de relevância, não expiração. Nenhum processo ou versão deve ser apagado automaticamente.
- Corrigir, substituir ou retirar conteúdo gera nova revisão/estado (por exemplo, aposentado ou supersedido), preservando as versões e a auditoria anteriores.
- Uma recusa conserva permanentemente o conteúdo submetido e a decisão na trilha de revisão, sem torná-lo recuperável como orientação aprovada.
- Não armazenar transcript integral, raciocínio privado, arquivos originais ou dados que não sejam necessários para explicar o item e sua proveniência.

## Busca no MVP

Usar busca textual do PostgreSQL/Supabase sobre itens atômicos e metadados, com filtros por estado aprovado e classificação. A busca precisa priorizar processos e itens ativos, retornar relações/contexto suficiente à skill e limitar resultados para não despejar a base inteira no prompt.

**pgvector, geração de embeddings e busca semântica não fazem parte do MVP.** Podem ser avaliados depois, usando testes de busca e necessidade real; a decisão de agora é simplificar a primeira entrega com busca lexical, sem chave ou serviço de embeddings.

## Limites expressos do MVP

- Sem arquivos binários, buckets de Storage, tabela de anexos de processo, pipeline de extração/OCR ou exportação. Exportação só poderá ser considerada depois, se o usuário pedir backup.
- Sem aprovação automática pela Íris; toda proposta requer decisão humana no painel.
- Sem pgvector ou embeddings.
- Sem transformar automaticamente chamados, cards ou documentos em processos. O aprendizado de `Processos de trabalho` vem do ensinamento dos analistas; referências externas podem ser associadas quando eles as fornecerem.
- Sem exclusão automática ou expiração de processo.
- Sem alterar a fonte `Documentos administrativos` ou seus arquivos dentro da implementação dessa fonte.

## Plano de implementação após aprovação deste desenho

1. Substituir a proposta anterior de schema por uma migration mínima de processos, revisões, itens e relações/auditoria necessárias, com RLS/grants e RPCs restritas ao backend.
2. Implementar ferramentas MCP para buscar processos aprovados, criar propostas e listar/decidir propostas no fluxo administrativo, todas com scopes, identidade validada e limites explícitos.
3. Criar a skill especializada de processos e atualizar a orquestradora para rotear ensino, revisão, esclarecimento e consulta.
4. Adaptar o painel de controle para a fila de propostas, reaproveitando o padrão de revisão de feedback sem misturar tabelas/eventos.
5. Aplicar migration após revisão, publicar os componentes conforme o fluxo oficial e validar ponta a ponta: quatro analistas, `knowledge:write`, consulta, pergunta de esclarecimento, proposta pendente, autoaprovação humana, recusa, revisão versionada, classificação por item, relações, busca e preservação histórica.
6. Planejar separadamente a adoção de `internal`/`shareable` em Documentos administrativos, sem modificar essa fonte nesta entrega.

## Diretriz de evolução

O acúmulo orgânico de conhecimento deve reduzir a necessidade de reexplicar rotinas e ajudar a Íris a perceber impactos e dependências do fluxo de trabalho. Melhorias futuras devem ser propostas a partir de uso e feedback reais, mantendo o analista no controle até que exista um fluxo explícito e confiável de aprovação autônoma.
