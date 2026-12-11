# Avaliação editorial das skills Íris

**Data:** 2026-12-11

**Escopo:** 22 `SKILL.md` ativos em `plugins/iris/skills/`

**Estado:** lote 1 concluído nas cinco skills ANL identificadas; demais sugestões permanecem pendentes.

## Método e limites

Foram comparados os títulos, tamanho, referências, scripts e menções a exemplos de cada `SKILL.md` com o inventário contratual, a baseline estrutural e as diretrizes de `AGENTS.md`. Os tamanhos registrados na tabela correspondem à versão anterior ao lote 1. A contagem de linhas serve apenas para localizar possíveis custos de leitura: não é critério suficiente para dividir ou reescrever uma skill.

Esta avaliação não executa o modelo no cliente e não prova que uma reorganização preservaria o comportamento. O lote 1 removeu ilustrações concretas das cinco skills indicadas e abstraiu as regras correspondentes. As mudanças foram comparadas ao inventário contratual; os validadores locais serão registrados no dossier. A avaliação semântica no cliente continua pendente.

## Conclusões gerais

- As 22 skills têm um propósito identificável no inventário. Não há evidência para aposentar ou dividir qualquer skill agora.
- `iris-anl-clickupgeradorcards` é o candidato mais claro a divulgação progressiva: 751 linhas e vários tipos de demanda. Recomenda-se testar primeiro a separação de orientação condicional em referências por família de demanda, mantendo no `SKILL.md` a identidade, os critérios compartilhados, a análise comum, a segurança e o contrato de saída. Não há base para criar subskills antes de verificar se objetivos, gatilhos e critérios de sucesso realmente diferem.
- `iris-anl-qatestes` (353 linhas na auditoria-base) e `iris-anl-movidesk` (347) foram revisadas em detalhe. A elaboração de QA permanece no corpo principal; o ciclo ClickUp condicional foi extraído para referência própria, com gates essenciais mantidos no `SKILL.md`. No Movidesk, seleção da Action, parâmetros e paginação são centrais para a consulta; foi mantido sem extração.
- `iris-mod-artefatos` (296 linhas) já possui oito referências e um script; a questão é revisar se o roteamento para esses recursos está claro e se o conteúdo do `SKILL.md` duplica procedimentos. Não há recomendação automática de novos recursos.
- As skills MOD entre 200 e 267 linhas são procedimentos de domínio único e têm passos coerentes. Comprimento, sozinho, não justifica referências ou fragmentação. Preservar os passos que representam cobertura funcional e delimitação de módulos.
- `iris-anl-movidesk-relatorios` é curto (22 linhas) e já delega a tarefa determinística a um script. É um padrão útil de separação entre contrato e execução; conferir apenas a instrução de uso e o tratamento de erros quando houver revisão própria.
- Não foi identificado script adicional com benefício claro. Scripts devem ser considerados somente para transformação repetitiva, determinística, com entradas, saídas e erros verificáveis; não para substituir julgamento analítico.

## Revisão por skill

| Skill | Estrutura observada | Recomendação para a revisão planejada |
|---|---:|---|
| `iris` | 156 linhas; roteamento e contrato transversal em uma sequência coesa; 10 referências | Manter como centro de roteamento. Conferir links e evitar duplicar nela instruções que pertencem ao protocolo compartilhado ou às especialidades. |
| `iris-anl-clickupchecklist` | 183 linhas; autorização, seleção, marcação, preservação e validação | Lote 1: removidos exemplos de itens e formatos de comentários, o par concreto de correspondência e o bloco de invocação com URL; preservada a regra geral para itens iniciais isolados ou agrupados, tolerância limitada, autorização e limite de escrita. |
| iris-anl-clickupgeradorcards | 751 linhas antes do lote 1; vários tipos de demanda, análise, formato e limites | A seção 12 foi extraída em duas referências condicionais: quatro categorias funcionais e seis operacionais/de dados. O classificador e a regra híbrida permanecem no arquivo principal. O ganho de contexto ainda não foi medido em uso real; acompanhar se o carregamento condicional reduz conteúdo irrelevante sem omitir orientação necessária. |
| `iris-anl-duvidasfuncionais` | 71 linhas; consulta breve com hierarquia de evidências e saída | Lote 1: exemplos de perguntas e cenário de definição foram substituídos por intenções e dimensões contextuais gerais. Preservada a orientação de não interrogar quando a dúvida estiver clara. |
| iris-anl-movidesk | 347 linhas; consulta, síntese, parâmetros, paginação e modo direto | Manter no lote atual. Seleção de Action, filtros, paginação e limites participam da consulta usual; o custo de extrair detalhes pode superar a economia. |
| `iris-anl-movidesk-relatorios` | 22 linhas; contrato breve, um script e referências | Manter a separação atual. Em revisão própria, garantir que o SKILL indique entradas, execução, saída e falha do script e carregue apenas referências necessárias. |
| `iris-anl-processostrabalho` | 77 linhas; busca, proposta, classificação e escrita | Manter em um arquivo. As etapas são curtas e a fronteira de escrita precisa estar imediatamente disponível. |
| `iris-anl-qaregistro` | 129 linhas na auditoria-base; checklist, estados, handoff, DOCX e mídia | Aplicado: detalhes técnicos de incorporação de imagens/vídeo foram para `references/docx-media.md`, carregada somente quando há mídia. Permanecem no `SKILL.md` o DOCX obrigatório por tarefa, atualização por problema e bloqueio do encerramento se a evidência necessária não puder ser conferida. |
| iris-anl-qatestes | 353 linhas na auditoria-base; cobertura, leitura de fontes, checklist e handoff | Aplicado: leitura de tarefa/checklist, formato de publicação e detalhes do handoff condicional foram extraídos para `references/ciclo-integrado-clickup.md`. O `SKILL.md` mantém os gatilhos e gates críticos de aprovação, revalidação de status, limite de escrita e início do handoff após publicação confirmada. |
| `iris-anl-regrasnegocio` | 72 linhas; regra, evidências, saída e limites | Lote 1: perguntas e cenário de regra foram convertidos em dimensões condicionais e critério geral para registrar lacunas. Preservadas precedência do conhecimento canônico e separação de evidência complementar. |
| `iris-anl-triagemincidentes` | 97 linhas; classificação, pesquisa e resposta | Lote 1: perguntas demonstrativas e cenário foram substituídos por dimensões para selecionar até três perguntas de alto valor e separar sintoma, fluxo e alcance, mantendo causa como hipótese até confirmação por evidência. |
| `iris-mod-artefatos` | 296 linhas na auditoria-base; vários artefatos, oito referências e um script | Aplicado: detalhes editoriais e visuais repetidos foram consolidados nas referências já existentes; o `SKILL.md` preserva roteamento, fluxos, gates, limites e saída. Nenhuma referência/script foi criado ou removido. O contexto carregado pode não diminuir porque as referências seguem obrigatórias conforme o tipo de saída. |
| `iris-mod-dossie` | 251 linhas; estados, destinos, persistência e publicação | Manter como procedimento único de domínio. A extensão é explicada por estados e filtros de publicação; não dividir sem objetivo independente. |
| `iris-mod-figma` | 212 linhas; procedimento sequencial de análise e validação | Manter o fluxo em uma peça. Evitar separar etapas dependentes ou transformar uma lista de checagem em múltiplos recursos. |
| `iris-mod-fluxos` | 240 linhas; construção e revisão de fluxos em etapas | Manter o procedimento sequencial. A extensão não indica tarefas separáveis; preservar condições de navegação, estados, mensagens e referências de tela. |
| `iris-mod-fontes` | 249 linhas; inventário, prioridade, recência e comparação | Manter o núcleo de precedência e tratamento de evidência junto. Avaliar referência apenas para protocolo de formato de arquivo se houver detalhe volumoso e condicional; sem evidência atual, nenhuma extração recomendada. |
| `iris-mod-permissoes` | 259 linhas; mapa de acesso, atores, dados e riscos | Manter como sequência de análise. Os passos são cobertura do mesmo objetivo; não fragmentar por categoria de risco. |
| `iris-mod-processamento` | 267 linhas; ciclo, concorrência, falhas e auditoria | Manter como ciclo de vida coerente. Reorganização editorial pode agrupar conceitos sem mover as regras condicionais de falha parcial ou idempotência para conteúdo difícil de carregar. |
| `iris-mod-qa` | 260 linhas; revisão de modelagem com doze verificações | Manter como checklist analítico integrado. Melhorar orientação de navegação por seção somente se o inventário mostrar repetição; não reduzir verificações por concisão. |
| `iris-mod-regras` | 209 linhas; princípios, fluxo e integridade de regras | Manter como sequência única. Normalizar rótulos com outras skills apenas se tornar a localização mais clara; não uniformizar por aparência. |
| `iris-mod-relatorios` | 168 linhas; modelagem de cálculo, granularidade e exportação | Preservar a validação de cenários matemáticos fornecidos. O cabeçalho “Exemplos” não contém um caso específico, mas pode ser renomeado para “Validação matemática e cenários-limite” para refletir a função sem retirar critérios. Remover referências a exemplos concretos só após mapear cada regra preservada. |
| `iris-mod-sites` | 202 linhas; fluxo isolado de reconstrução e validação de referência | Manter isolada e sequencial. Não extrair etapas do fluxo que dependem da consolidação de escopo e referência. |

## Exemplos e neutralidade das instruções

A inspeção encontrou conteúdo explicitamente rotulado como exemplo ou ilustração em seis skills. A ocorrência precisa ser classificada pelo conteúdo, não apagada por busca e substituição:

| Skill | Ocorrência | Tratamento aplicado ou proposto | Risco a controlar |
|---|---|---|---|
| `iris-anl-clickupchecklist` | Itens de teste e formatos de comentários usados para ilustrar padrões, par de nomes concretos e bloco “Exemplo de uso” com URL de tarefa | Aplicado: abstraídas as estruturas reconhecíveis; removidos valores, caso e URL, mantendo fluxo e gates operacionais | Preservar correspondência limitada a itens do checklist e não confundir reconhecimento estrutural com inferência semântica. |
| `iris-anl-clickupgeradorcards` | Exemplos de tarefas, títulos, comparações, acrônimos e frases-modelo | Aplicado: removidos valores ilustrativos; preservadas regras de aplicação, concisão, prioridade, comparação, fontes e escrita direta. A prioridade urgente foi reconciliada em termos gerais na revisão da PR #103, sem recolocar casos na skill. | A regra explícita de até quatro palavras e seleção de termos permanece como critério de concisão. |
| `iris-anl-duvidasfuncionais` | Perguntas demonstrativas e um cenário de definição | Aplicado: convertidos em intenções e dimensões de informação faltante | Não converter dimensões em perguntas obrigatórias ou interrogatório padrão. |
| `iris-anl-regrasnegocio` | Perguntas demonstrativas e cenário de regra | Aplicado: convertidos em dimensões de regra/contexto e critério para registrar lacunas | Preservar o limite de que ticket e contexto operacional não se tornam regra. |
| `iris-anl-triagemincidentes` | Perguntas de esclarecimento em forma de exemplos e cenário de mensagem diferente do esperado | Aplicado: convertidos em dimensões discriminantes e critérios gerais de evidência | Preservar coleta de mensagem, fluxo e alcance sem forçar pergunta ou sequência igual em todo incidente. |
| `iris-mod-relatorios` | Seção “Exemplos” que define como validar dados fornecidos, sem caso numérico embutido | Mantido: não continha caso demonstrativo; representa capacidade de conferir cálculos com dados fornecidos | Evitar interpretar a diretriz de neutralidade como proibição de analisar dados reais enviados pelo usuário. |

Menções a exemplos como materiais que o usuário pode fornecer não são, por si, casos inseridos nas instruções. Por isso, a referência de `iris-anl-qatestes` a exemplos de QA fornecidos pelo usuário e a menção a exemplos como fonte em `iris-anl-clickupgeradorcards` foram tratadas como capacidades de entrada a preservar, sujeitas à revisão contextual. Não se recomenda remover automaticamente toda ocorrência lexical de “exemplo”.

## Próximo plano sujeito à aprovação

1. Revisar a renderização e o comportamento no cliente das cinco skills alteradas quando o executor estiver disponível; manter o resultado semântico como não avaliado até essa execução.
2. Avaliar o resultado de leitura das duas referências de iris-anl-clickupgeradorcards em uso real assim que houver executor de skill no cliente; marcar comportamento como não avaliado até lá.
3. Manter o detalhamento de criação de QA no `SKILL.md`; o ciclo ClickUp condicional foi extraído sem deslocar os gates essenciais. Manter `iris-anl-movidesk` intacta: parâmetros e paginação estão ligados à seleção e execução das Actions. A duplicação concreta encontrada em `iris-mod-artefatos` também foi consolidada, sem eliminar recursos.
4. Não alterar outras skills só para harmonizar títulos ou reduzir linhas; manter as conclusões “manter” desta avaliação.
5. Relacionar cada proposta futura a casos sintéticos externos e aos contratos existentes antes de editar; obter aprovação explícita do plano por arquivos.
6. Alterar um lote por vez, incrementar revisões apenas das skills tocadas e o patch do plugin, rodar validadores e comparar o resultado aos contratos. O comportamento do modelo continuará pendente até execução no cliente.
