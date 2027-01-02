# Second Brain — evidência complementar de aceite e busca lexical

## Reconciliação após a #267

Esta rodada complementa o registro histórico abaixo. A [#267](https://github.com/gmtth/beta-all/pull/267)
foi integrada em `49285e8030e7cbf1e356e13fd453a07330a0c69f`, com
[CI pós-merge 53319298836](https://github.com/gmtth/beta-all/actions/runs/53319298836)
9/9. A base examinada é `1f28c380017ef9787ea415de1a3e9492f6fa542f`.
O [status por passo](iris-second-brain-mvp-status-2027-01-02.md) é o
registro canônico. A #270 preserva a rodada HML v43 como histórico.

### Investigação e reprodução atual

Na HML v44, a pergunta 1 voltou a retornar HTTP 500, trace
`c46d2fb6-1b13-4bbf-820b-bb3423e5d6b1` (10,642 s). A pergunta 2
concluiu com cinco candidatos. O health profundo passou
(`b83c547e-75a4-4e71-8d7c-f1f061465f14`). Sites listou a fonte
`90653aeb22182acf36126f34bb8b8524cf291d9e` e deployment
`appgdep_6b3914c8cfc0819197783f161dbc5b72`. Não há vínculo comprovado
entre o build atendido por requisição e o SHA do GitHub. Os 32 eventos
consultados não correlacionaram o trace. O adaptador descarta o corpo de erro
e agrupa 5xx em `service_error`; o timeout local é 60 s. O tempo observado
não identifica SQL, timeout upstream ou transporte como causa. Solicitar ao
responsável pelo serviço status upstream, SQLSTATE quando disponível,
duração e build correlacionados, sem corpo ou dados pessoais.

A listagem agregada indicou 6.159 registros e 41.737 trechos Movidesk,
última importação em 28/12/2026 14:00:28.871 UTC. ClickUp, documentos e
processos estavam vazios nessa cópia. `syncStatus=not_checked` não comprova
sincronização. Contagem e data não constituem snapshot imutável. Não alterar
ranking, timeout ou corpus com base nessa rodada.

### Aceite reproduzível e limite humano

A CI executa o job MCP/PostgREST em Supabase efêmero com identidades
sintéticas A, B e revisor. A suíte usa endpoint loopback e redirecionamento
restrito a RPCs. Verifica proposta pendente, revisão, recuperação, versões,
escopo e negações. O painel e OAuth têm testes próprios com identidades
simuladas. Isso não demonstra duas contas humanas no cliente.

Para repetir, executar os jobs de `quality.yml` de Supabase efêmero,
MCP/Supabase, painel, plugin e testes Node. Usar
`node --test tester/tests/scripts/knowledge-search-evaluation.test.mjs tester/tests/scripts/second-brain-*.test.mjs`
para avaliação offline. A #273 possui fixture SQL sintética separada e
[CI 53316912464](https://github.com/gmtth/beta-all/actions/runs/53316912464)
verde após rerun. Sua amostra de cinco alvos obteve 5/5 e MRR@5 0,9; o
negativo ambíguo retornou candidatos. Isso não mede comportamento conversacional
nem substitui o corpus real. A #273 permanece independente.

Matheus precisa confirmar uma máquina autorizada com Docker e cliente que
aceite OAuth local, ou autorizar explicitamente um endpoint TLS temporário
restrito se o cliente exigir acesso remoto. Usar Supabase local descartável,
MCP e painel locais apontando apenas para ele, processo fictício e exceções
Alfa/Beta. Não usar a HML compartilhada para fixtures. Matheus e outro
analista consentido entram com suas próprias contas em chats separados; um
revisor autorizado aprova e recusa propostas. Verificar pergunta por lacuna,
proposta pendente, autoria, aprovação, versão vigente, recuperação por B,
escopo, conflito e recusa. Registrar SHA, versões, permissões e resultados
minimizados. Se o cliente não suportar esse circuito, manter E02–E11 pendentes.

O custo incremental local pode ser zero com equipamento e ferramentas já
disponíveis. A CI usa a cota existente. Túnel, domínio e infraestrutura
remota podem gerar custo e exigem decisão prévia. Nenhum serviço foi
provisionado ou contratado.


Rodada de 02/01/2027, somente leitura em Íris HML. Não houve publicação,
alteração de ranking, gravação em dados compartilhados ou acesso ao runtime PRD.

## Base e limites

- `main` examinada em `c8b38f06b549a974334a966570e41499497bab38`.
- Na rodada histórica, a [#267](https://github.com/gmtth/beta-all/pull/267) estava em fila, com
  SHA `f4b1a98b1f2bff5c6d11622dae370367d3a9e673` e
  [CI 53313804583](https://github.com/gmtth/beta-all/actions/runs/53313804583)
  em sucesso nos 9 jobs. O job de integração MCP/Supabase usa banco efêmero
  e identidades sintéticas. Não comprova duas contas reais no cliente.
- Health autenticado básico declarou `homologation`, `v43`, trace
  `3bbfb46f-515c-4842-b774-0c181aa26c4d`. Sites lista a versão salva 43,
  fonte `b6497280658f244e5a3e8b841c2f0208df67fe95`, deployment
  `appgdep_6b390d369bb88191a03124bac1770a92`. A consulta não retorna
  o SHA atendido por requisição. O health básico não valida RPCs.
- Metadados agregados antes e depois da segunda rodada indicaram Movidesk
  com 6.159 registros, última importação em 28/12/2026 14:00:28.871 UTC.
  ClickUp, documentos administrativos e processos de trabalho estavam vazios
  na cópia consultada. `syncStatus=not_checked` em todas as fontes.
  Contagens e datas não identificam um snapshot imutável nem verificam as fontes
  originais. Não há evidência de cruzamento real com as três fontes vazias.

## Busca lexical

Foram usadas as 11 perguntas de [v1](../../infra/supabase/evaluations/knowledge-search-v1.md)
e as quatro paráfrases aprovadas do conjunto separado
`knowledge-search-v1-query-variants-2026-12-14.json`. Limite 5, sem filtros,
sequencial, com os alvos do conjunto revisado de 24/10. As posições são de
protocolos esperados entre os cinco candidatos. Uma falha HTTP não é busca vazia.

Na primeira rodada, as perguntas 1 e 2 falharam com HTTP 500,
`UPSTREAM_UNAVAILABLE`, origem `knowledge_store`, diagnóstico `service_error`.
Traces `3906bcdc-a517-4f9f-93cf-742afb761a7a` e
`09a49753-c3fe-42ef-a3a3-ec872a5518bd`, respectivamente. A primeira
pergunta também havia falhado em uma tentativa preliminar. As demais nove
perguntas concluíram. O envelope externo do conector também indicou
`INVALID_ARGUMENT`, divergente do erro estruturado.

Na segunda rodada, as 15 consultas concluíram. Resultado por caso

| Caso | Posições dos alvos | Alvos esperados |
|---|---|---|
| 1 | nenhuma | 2 |
| 2 | 2 | 3 |
| 3 | 5 | 1 |
| 4 | 1 | 2 |
| 5 | 1 | 1 |
| 6 | 2 | 1 |
| 7 | nenhuma | 1 |
| 8 | 2 | 1 |
| 9 | nenhuma | 1 |
| 10 | 1, 2 | 3 |
| 11 | controle negativo com 5 candidatos | 0 |
| 1a | nenhuma | 2 |
| 1b | 5 | 2 |
| 7a | nenhuma | 1 |
| 7b | nenhuma | 1 |

Na segunda rodada, 8/16 pares pergunta/alvo foram recuperados, 7/10
perguntas positivas tiveram ao menos um alvo e MRR@5 = 0,47.
As paráfrases recuperaram 1/6 pares. A rodada não mede abstenção
conversacional, relevância dos candidatos adicionais ou causalidade.
Os rótulos adicionais exigem adjudicação humana como direto, parcial,
irrelevante ou não revisado. Não comparar estes valores como ganho sobre
outra versão ou base sem controlar o corpus e o runtime.

Os logs recentes do Site HML retornaram dois eventos sem correspondência
com os traces acima. O adaptador descarta o corpo da resposta não bem-sucedida
do PostgREST e classifica status >=500 como `service_error`
(`mcp/movidesk/worker/supabase-knowledge.ts`). A causa no banco permanece
desconhecida. Solicitar correlação sanitizada no serviço responsável pelo trace,
com status upstream, código de erro e duração, sem corpo de consulta ou dados
pessoais. Não há evidência para alterar ranking ou timeout.

## Aceite Fase 1 entre contas

A integração automatizada exercita MCP e PostgREST com proponente,
leitor e revisor sintéticos, incluindo publicação após aprovação.
Para o aceite de cliente ainda faltam duas contas reais autorizadas,
sessões separadas, um revisor autorizado e um circuito acessível ao cliente
que aponte exclusivamente para banco descartável isolado. O Site HML atual
compartilha Supabase com PRD e não pode receber fixtures ou propostas de teste.
O banco efêmero da CI termina com o job e não disponibiliza por si só um
conector autenticado para os analistas. Não há autorização para criar
infraestrutura paga nem usar identidade de terceiros.

Procedimento após disponibilização autorizada do circuito isolado

1. Registrar SHA, versão do plugin, conector, painel, identificação do banco
   descartável e papéis/permissões efetivos. Verificar o destino antes de
   qualquer escrita. Usar processo fictício incompleto e exceções Alfa/Beta.
2. Na conta A, em chat novo, pedir o processo sem informar a etapa faltante.
   Registrar pergunta de esclarecimento, ensinamento duradouro e proposta
   pendente com autoria. Confirmar que a busca de vigentes não a retorna.
3. Um revisor autorizado aprova uma proposta e recusa outra. Conferir
   decisão, autoria, data e histórico. Na conta B em chat novo, reformular a
   pergunta e verificar orientação aprovada com referência. Testar cliente
   A, B e ausência de cliente sem exposição cruzada.
4. Corrigir a orientação, verificar nova revisão, histórico, repetição e
   conflito de revisão-base. Testar ausência de escrita, papel inadequado,
   falha e ausência de resposta. Avaliar pergunta, evidência e conclusão
   separadamente com e sem dados discriminantes.
5. Registrar E02–E11 como aprovado, falha ou não executado. Preservar
   evidências minimizadas, sem tokens ou transcrições completas. Descartar
   apenas o circuito temporário autorizado ao final.

Matheus precisa indicar analistas consentindo com o teste e confirmar a
disponibilidade de um circuito isolado acessível ao cliente e painel.
Sem esses pré-requisitos, o aceite real permanece pendente. Na rodada histórica, a #133 estava
aberta, pronta para revisão e não mergeável; a #253 preserva o relato
parcial anterior. A #267 foi integrada; consultar a reconciliação acima antes de decidir integração.
