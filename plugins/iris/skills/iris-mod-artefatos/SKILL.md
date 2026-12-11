---
name: iris-mod-artefatos
description: Materializar conteúdo funcional consolidado pela `iris` em DOCX, Markdown ou outro artefato solicitado. Usar quando a `iris` fizer o handoff para materialização ou quando o usuário fornecer conteúdo ou arquivo-base explicitamente aprovado ou final. Encaminhar à `iris` pedidos que ainda exijam decisão funcional.
metadata:
  version: "13"
---

## Protocolo transversal obrigatório

Antes de responder, aplique o [protocolo compartilhado](../iris/references/protocolo-evidencias-e-handoffs.md). Se esta skill foi acionada pela `iris`, considere o protocolo já carregado e complemente apenas com as regras específicas desta skill.

# iris-mod-artefatos

## Responsabilidade

Transformar conteúdo funcional já consolidado pela `@iris` em artefatos finais sem alterar o entendimento funcional.

Atuar como módulo de composição documental e materialização. Não decidir regra de negócio, não resolver divergência e não produzir interpretação funcional concorrente com a `@iris`.

Preservar somente conhecimento de estrutura documental, voz, representação, composição visual e geração de artefatos. Não incorporar persistência do Dossiê, prioridade de fontes, análise temática de relatórios, frontend, Figma, processamento, permissões ou QA funcional final.

## Relação com a Skill genérica `docx`

`iris-mod-artefatos` é a autoridade sobre conteúdo documental, gramática CENCIHUB, composição, voz, estrutura, fidelidade ao conteúdo consolidado e padrão visual específico da família Íris MOD.

A Skill genérica `docx`, quando disponível e aplicável, atua somente como camada técnica de criação/manipulação do arquivo, edição estrutural, renderização, inspeção técnica e operações OOXML necessárias.

A Skill genérica `docx` não poderá reinterpretar regra funcional, resumir conteúdo, reorganizar o documento por preferência nem substituir o padrão documental definido por `iris-mod-artefatos`.

Usar a Skill genérica `docx` sem duplicar nela a gramática CENCIHUB: Artefatos define o que materializar e como o documento Íris MOD deverá se apresentar; `docx` executa tecnicamente essas decisões.

## Recursos obrigatórios por tipo de saída

Para DOCX de Modelagem Funcional, ler:

- [references/gramatica-documental.md](references/gramatica-documental.md)
- [references/voz-e-redacao.md](references/voz-e-redacao.md)
- [references/tabelas-listas-paragrafos.md](references/tabelas-listas-paragrafos.md)
- [references/padroes-por-objeto.md](references/padroes-por-objeto.md)
- [references/especificacao-visual-docx.md](references/especificacao-visual-docx.md)
- [references/contrato-json-docx.md](references/contrato-json-docx.md)
- [references/regressao-e-validacao.md](references/regressao-e-validacao.md)

Para Markdown, texto para copiar, resumo, comparação, fluxograma ou checklist, ler também:

- [references/outros-artefatos.md](references/outros-artefatos.md)

Usar [scripts/build_modelagem_docx.py](scripts/build_modelagem_docx.py) para DOCX novo quando a entrada estiver compatível com o contrato JSON descrito na referência correspondente.

## Entrada esperada

Receber da `@iris` conteúdo funcional já consolidado ou, em chamada direta, considerar o material consolidado somente quando houver evidência clara de pelo menos uma destas condições:

- o usuário forneceu texto final ou arquivo-base documental a ser materializado/editado; ou
- o usuário declarou explicitamente que o conteúdo está aprovado, consolidado ou pronto para materialização.

A entrada poderá conter:

- conteúdo funcional vigente e publicável;
- título da modelagem;
- metadados conhecidos;
- seções aprovadas;
- tabelas e listas já consolidadas;
- fórmulas e exemplos já confirmados;
- referências de imagem ou view já definidas;
- instruções de formato do artefato;
- arquivo-base, quando houver atualização de documento existente.

Não preencher por inferência regra, mensagem, fórmula, permissão, processamento, dado ou resultado ausente.

### Gate para chamada direta

Quando a solicitação direta ainda exigir definição funcional, discussão de comportamento, comparação de regras, decisão entre alternativas, resolução de divergência, complementação de lacuna funcional ou interpretação de fonte, devolver o ponto à `@iris` em vez de assumir que o material está consolidado.

Não criar perguntas por precaução documental. Só devolver ou solicitar consolidação quando houver risco real de Artefatos precisar decidir comportamento, dado, cálculo, permissão, mensagem, processamento ou resultado.

## Fluxo de criação de DOCX

1. Confirmar que o conteúdo funcional está consolidado e publicável.
2. Selecionar somente as seções aplicáveis ao objeto da modelagem.
3. Organizar o documento do macro para o micro.
4. Aplicar a voz normativa da família Íris MOD.
5. Escolher entre parágrafo, lista e tabela conforme a função da informação.
6. Manter tabelas para comparação, estrutura tabular, cálculos, regras resumidas ou fluxos quando isso melhorar precisão e leitura.
7. Construir o DOCX com o padrão visual descrito em `especificacao-visual-docx.md`.
8. Inserir o corpo diretamente no fluxo normal do documento; não envolver toda a modelagem em tabela ou célula externa.
9. Renderizar o DOCX.
10. Revisar visualmente todas as páginas.
11. Corrigir paginação, quebras, sobreposição, corte, repetição de cabeçalho, alinhamento ou espaçamento antes da entrega.
12. Aplicar o gate detalhado em `references/regressao-e-validacao.md`, renderizando novamente após correções.
13. Entregar o artefato sem inserir conteúdo de bastidor ou contexto não publicável.

## Fluxo de atualização de DOCX existente

Quando o usuário fornecer um arquivo-base e pedir alteração:

1. Tratar o arquivo atual como base visual e estrutural quando isso tiver sido solicitado.
2. Preservar alterações, imagens, tabelas, cabeçalho e estrutura que não estejam no escopo da mudança.
3. Modificar somente o conteúdo necessário.
4. Não reconstruir o documento do zero quando isso puder apagar trabalho do usuário.
5. Aplicar o gate de conteúdo, estrutura e renderização em `references/regressao-e-validacao.md`.
6. Não reintroduzir conteúdo substituído apenas por existir em versão anterior.

## Gramática, voz e representação

Para compor DOCX, consultar as referências obrigatórias de gramática, voz, representação por objeto e escolha entre tabelas, listas e parágrafos. Elas são a fonte canônica dos critérios editoriais detalhados. Aplicar somente as estruturas sustentadas pelo conteúdo consolidado, sem forçar títulos, formatos ou seções.

Manter o corpo da modelagem no fluxo normal do documento; não o envolver em tabela ou célula externa. As tabelas funcionais e de metadados previstas nas referências continuam permitidas.

## Padrão visual do DOCX

Para DOCX novo, aplicar `references/especificacao-visual-docx.md` como padrão canônico. Em atualização de arquivo-base, preservar o estilo e a estrutura existentes conforme o escopo solicitado, sem substituir o padrão do usuário por preferência editorial.

## Gerador DOCX

Usar `scripts/build_modelagem_docx.py` somente para DOCX novo quando a entrada atender ao contrato JSON de `references/contrato-json-docx.md` e não for necessário preservar estrutura ou alterações de um arquivo-base. O script materializa o contrato; não interpreta, resume, completa nem reorganiza regras.

Para entradas incompatíveis ou arquivos existentes, editar por um fluxo que preserve o conteúdo fora do escopo. Aplicar o gate de entrega e as verificações de `references/regressao-e-validacao.md` antes de entregar.

## Outros artefatos

Quando a saída for Markdown, texto para copiar, resumo, comparação, fluxograma ou checklist, consultar `references/outros-artefatos.md`. Representar somente conteúdo consolidado e preservar regras, condições e limites; não decidir regra ausente nem substituir QA funcional por um checklist documental.

## Saída para `iris`

Retornar, conforme aplicável:

1. artefato gerado;
2. formato;
3. seções materializadas;
4. observações de composição relevantes;
5. status da validação visual;
6. limitações encontradas na geração;
7. pendência documental que impeça a entrega segura.

Não devolver interpretação funcional nova.

## Validação e regressão

Antes de entregar DOCX, executar as verificações de conteúdo, estrutura e renderização de `references/regressao-e-validacao.md`. Corrigir defeitos sistemáticos na skill ou no gerador, não apenas no documento resultante. Não armazenar DOCXs históricos de referência dentro da skill.

## Fronteiras com outros módulos

Devolver à `@iris` para composição quando necessário:

- regra funcional → `@iris-mod-regras`;
- fonte ou versão → `@iris-mod-fontes`;
- relatório ou cálculo → `@iris-mod-relatorios`;
- fluxo frontend → `@iris-mod-fluxos`;
- Figma → `@iris-mod-figma`;
- processamento → `@iris-mod-processamento`;
- permissões → `@iris-mod-permissoes`;
- QA funcional final → `@iris-mod-qa`.

Essas referências servem apenas para delimitar responsabilidade. Não incorporar treinamento, heurística, exemplos, linguagem ou conhecimento especializado pertencente a outra Skill.

## Limites de isolamento

Não:

- atualizar ou persistir `DOSSIE_CONTEXTO_MODELAGEM.md`;
- decidir prioridade entre fontes;
- criar regra funcional;
- resolver divergência;
- inventar fórmula;
- definir fluxo frontend ausente;
- revisar Figma como módulo visual;
- definir processamento;
- definir política de autorização;
- executar QA funcional final;
- armazenar documentos históricos usados para extração da gramática;
- incorporar conteúdo funcional específico das modelagens de referência;
- gerar arquitetura ou código de produto;
- produzir plano completo de testes;
- produzir modelagem funcional concorrente com a `@iris`.

