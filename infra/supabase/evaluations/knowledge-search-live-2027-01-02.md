# Verificação lexical parcial — 2027-01-02

## Contexto

Second Brain, frente D, itens D05–D08. Consultas somente leitura via `knowledge_search` do conector Íris PRD, modo lexical, limite 5, sem filtros adicionais. O health autenticado informou produção v174; o Sites informou versão 175. A versão efetivamente atendida e o snapshot da cópia não foram correlacionados, portanto a rodada não é uma baseline reproduzível nem uma comparação controlada com outubro.

As perguntas e os alvos vêm do [conjunto v1](knowledge-search-v1.md). Foram retidos somente contagens, posições quando disponíveis e tempos de parede do cliente. Nenhum trecho ou identidade de registro foi gravado neste relatório.

## Resultados

| Pergunta | Resultados | Alvos recuperados / esperados | Latência ms |
|---|---:|---:|---:|
| 1 | falha 500 | —/2 | 14273 |
| 2 | 5 | 1/3 | 11296 |
| 3 | 5 | 1/1 | 7522 |
| 4 | 5 | 1/2 | 7273 |
| 5 | 5 | 1/1 | 8811 |
| 6 | 5 | 1/1 | 6527 |
| 7 | 5 | 0/1 | 8876 |
| 8 | 5 | 1/1 | 6741 |
| 9 | 5 | 0/1 | 5961 |
| 10 | 5 | 2/3 | 7727 |
| 11 | 5 | 0/0 | 8226 |

A pergunta 1 falhou em três tentativas. Na última, o retorno estruturado indicou `UPSTREAM_UNAVAILABLE`, origem `knowledge_store`, diagnóstico `service_error`, status 500, trace `842527fd-acb9-4a82-bcf9-a68c96449553`. A origem exata no banco não foi identificada. A falha não conta como busca vazia. O conector também exibiu `error_code=INVALID_ARGUMENT` fora do erro estruturado, divergência a investigar no adaptador.

As nove perguntas positivas concluídas recuperaram 8 de 14 pares pergunta/alvo. A pergunta 11 é controle negativo e retornou candidatos; sua abstenção conversacional não foi avaliada. Não há Recall/MRR global válido para as dez perguntas positivas devido à falha da pergunta 1. Não foram adjudicados os candidatos adicionais.

## Paráfrases aprovadas

Conjunto separado da [PR #133](https://github.com/gmtth/beta-all/pull/133), consultado sem alterar o rascunho.

| Caso | Resultados | Alvos recuperados | Latência ms |
|---|---:|---:|---:|
| 1a | 5 | 0 | 13367 |
| 1b | 5 | 1 | 10038 |
| 7a | 5 | 0 | 6804 |
| 7b | 5 | 0 | 5867 |

As variantes recuperaram respectivamente 0/2, 1/2, 0/1 e 0/1 alvos. Não demonstram ganho geral nem causa da falha da consulta original.

## Próximos passos

1. Correlacionar o trace da falha com logs sanitizados do Worker/PostgREST e identificar o motivo do HTTP 500. Verificar a diferença entre versões reportadas e identificar o snapshot acessível.
2. Reexecutar o caso 1 após o diagnóstico e completar a medição com o avaliador da #133 quando autorizado. Preservar os rótulos e limites; revisar candidatos adicionais com analistas.
3. Avaliar respostas finais e abstenção separadamente. Propor alteração de ranking apenas após localizar a etapa responsável e comparar na mesma base.
