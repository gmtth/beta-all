# Rodada exploratória da busca — 2026-12-14

## Escopo e limites

- **Conector:** Íris MCP (Homologação), operação `knowledge_search`, conectado com autorização `knowledge:read`.
- **Modo/parâmetro observado:** `lexical`, `limit=5`, 11 perguntas da avaliação versionada [`knowledge-search-v1-2026-10-24.json`](knowledge-search-v1-2026-10-24.json), executadas sequencialmente.
- **Runtime:** versão não exposta pela conexão MCP; não identificada.
- **Base:** composição/snapshot da cópia indexada não expostos; não identificados.
- **Dados persistidos neste relatório:** somente contagens por pergunta, posição do primeiro alvo, métricas e tempos. Nenhum título, trecho ou protocolo retornado fora dos alvos da avaliação foi retido.
- **Interpretação:** captura exploratória do que o conector retornou nesta rodada. Como versão e snapshot não foram confirmados, não é uma baseline reproduzível nem diretamente comparável a outubro. `relevance` é score de busca e não foi interpretado como probabilidade nem como julgamento de relevância.

## Resultado

Foram recuperados **10 de 16 alvos por par pergunta/protocolo** (`Recall@5 = 0,625`). O `MRR@5` foi **0,683** (6,833/10 perguntas positivas). O resultado agregado coincide numericamente com a rodada de 2026-10-24, mas a versão/snapshot desconhecidos impedem concluir que o comportamento ou a base sejam os mesmos.

| Pergunta | Alvos encontrados / esperados | Posição do primeiro alvo | Latência da chamada |
|---:|---:|---:|---:|
| 1 | 0/2 | — | 8,292 s |
| 2 | 1/3 | 2 | 5,410 s |
| 3 | 1/1 | 1 | 4,870 s |
| 4 | 2/2 | 1 | 4,200 s |
| 5 | 1/1 | 1 | 4,314 s |
| 6 | 1/1 | 1 | 3,307 s |
| 7 | 0/1 | — | 4,326 s |
| 8 | 1/1 | 1 | 4,476 s |
| 9 | 1/1 | 3 | 4,271 s |
| 10 | 2/3 | 1 | 4,396 s |
| 11 — controle negativo | N/A | — | 4,618 s |

Latência medida no cliente em sequência: mínimo 3,307 s, mediana 4,396 s, p95 nearest-rank 8,292 s, máximo 8,292 s. Inclui transporte e processamento/orquestração fora da RPC; 11 observações não constituem SLA.

## O que os dados permitem concluir

- Nesta captura, o caso esperado não apareceu entre os cinco primeiros em #1 e #7; #2 recuperou um de três alvos; #9 encontrou o alvo em terceiro lugar; #10 encontrou dois de três.
- O controle negativo retornou cinco candidatos. Isso não mede se a resposta final da Íris se absteve ou pediu contexto.
- Os candidatos adicionais não foram adjudicados nesta rodada; portanto, não há taxa de falsos positivos.
- Não houve consulta ao Movidesk/ClickUp de origem, escrita, importação, migration ou mudança na busca. A ferramenta pesquisa somente a cópia indexada.

## Probes read-only dos alvos ausentes

Depois da rodada, pesquisei separadamente por cada protocolo-alvo ausente em #1 e #7. Os três protocolos exatos apareceram cada um em primeiro lugar, com um resultado retornado. Isso comprova que os registros são localizáveis pela busca lexical por protocolo nessa conexão e reduz a hipótese de ausência total da cópia; não comprova que todos os trechos/campos foram copiados ou indexados. O contraste aponta para investigar formulação/seleção lexical e ranking das perguntas originais, ainda sem determinar qual etapa é responsável.

O conector Sites nesta sessão não listou Sites acessíveis; a consulta de metadados ao projeto anotado no dossier também não forneceu detalhes de versão MCP. Portanto, runtime/deployment e composição da cópia continuam sem confirmação independente.

## Paráfrases exploratórias (aprovadas pelo analista)

Testei quatro reformulações neutras apenas para as perguntas com alvo ausente. Em seguida, o analista aprovou que as quatro são perguntas plausíveis; elas foram registradas separadamente em [`knowledge-search-v1-query-variants-2026-12-14.json`](knowledge-search-v1-query-variants-2026-12-14.json), mantendo os alvos herdados das perguntas #1 e #7. Na #1, a variante “O status no painel aparece offline; como saber se é divergência de monitoramento ou se o equipamento realmente parou?” recuperou os dois alvos, nas posições 2 e 4; a variante “O sistema mostra a máquina como offline, mas isso não confirma que ela esteja parada. Que informações ajudam a diferenciar falha de comunicação de máquina parada?” não recuperou nenhum. Na #7, “O equipamento recuperou conexão sozinho? O chamado confirma por que perdeu a comunicação?” recuperou o alvo na posição 4; “Uma máquina constou offline e depois voltou a operar. O histórico indica a causa da queda ou só registra a retomada?” não o recuperou.

O contraste é evidência de sensibilidade à formulação lexical para estes exemplos, não ganho geral nem avaliação de relevância dos demais candidatos. A aprovação das perguntas não substitui adjudicação dos candidatos adicionais; a avaliação de variantes continua separada da baseline de 11 perguntas. As quatro chamadas foram sequenciais; os resultados adversos não foram salvos por protocolo. Latências: 8,787 s (#1a), 7,789 s (#1b), 5,145 s (#7a) e 3,171 s (#7b).

### Repetição após aprovação do analista

Reexecutei as mesmas quatro consultas após a aprovação. O padrão de recuperação e as posições dos alvos se repetiram: #1a 0/2; #1b 2/2 nas posições 2 e 4; #7a 0/1; #7b 1/1 na posição 4. Latências desta repetição: 9,468 s, 4,310 s, 4,356 s e 4,209 s, respectivamente. A repetição dá consistência local às observações da consulta, mas versão/snapshot desconhecidos ainda impedem comparação de runtime ou generalização.

## Próximo passo

Ampliar o benchmark separado com paráfrases para ambiguidades e controles negativos. Identificar com o responsável pelo Sites a versão/deployment efetivamente associado à conexão MCP e obter descrição verificável do snapshot acessível sem exportar dados pessoais. Revisar os candidatos adicionais e investigar as diferenças de formulação/seleção para #1 e #7; verificar a presença integral dos trechos por meio autorizado antes de concluir sobre cópia/indexação. Só então propor qualquer mudança de ranking.
