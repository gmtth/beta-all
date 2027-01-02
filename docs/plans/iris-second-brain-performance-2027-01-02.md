# Second Brain — desempenho lexical e aceite A–F, 02/01/2027

## Evidência HML

Íris HML v47 passou no health básico e profundo informados pelo coordenador. A chamada `knowledge_search` com `relatório integração`, fonte 1 e limite 2 retornou HTTP 500, trace `2da6424a-ae0e-4336-8562-e67ec595a806`, com `upstreamSqlState=57014`. O D1 HML registrou o mesmo trace às 17:10:12Z, duração 10548 ms e HTTP 500. O código PostgreSQL indica cancelamento da consulta. O log histórico de timeout de instrução e o limite de 8 s do papel authenticator são compatíveis com timeout, mas não provam a causa específica desse novo trace. Uma chamada anterior igual retornou dois candidatos em 6,3 s. Não repetir em loop.

A proposta não foi aplicada à base compartilhada. A versão v47 observada não prova que a proposta de SQL já esteja publicada.

## Experimento PostgreSQL descartável

O corpus sintético determinístico tem 6159 registros e 41737 trechos. O gerador usa a definição da função e os índices das migrations existentes. A distribuição de termos, tamanho dos textos, cache e hardware diferem da HML. O EXPLAIN ANALYZE roda apenas em objetos temporários locais, em transação com rollback. O plano instrumentado executa o corpo da consulta, porque EXPLAIN da chamada PL/pgSQL isolada mostra apenas Function Scan.

A primeira proposta de UNION global foi rejeitada. Em filtro seletivo comum, o tempo passou de 4,87 para 91,27 ms em 64 MB de work_mem e de 11,62 para 471,10 ms em 64 kB. Aplicar filtros antes da união reduziu esse problema, mas ainda piorou o prefixo amplo. Materializar todos os candidatos também não melhorou o caso alvo.

A proposta calcula vetor, cobertura e rank do título uma vez por registro elegível. Preserva pesos, cálculo de cobertura, rank de trecho, classificação, filtros, ordenação e paginação. Na versão inicial sem guardas, em PostgreSQL 17.12 com UTF-8 e LC_CTYPE português, 64 MB de work_mem, o alvo fonte 1 passou de 327–328 para 153–157 ms, a busca ampla de 538–541 para 221–222 ms e o prefixo seletivo de 74–79 para 29–30 ms. O EXPLAIN interno do alvo indicou 298 para 142 ms e custo estimado 12668 para 8550. Com 64 kB, o alvo passou de 344 para 293–301 ms. O protocolo exato com 64 kB passou de 197–198 para 227–229 ms, uma regressão de cerca de 15%. São medições locais sujeitas a variação. Uma rodada anterior com locale C separava letras acentuadas e serve apenas como evidência auxiliar.

A primeira versão sem guarda regrediu de 285–289 ms para 1599–1614 ms em uma consulta de 20 termos sem correspondência. A versão proposta agora só calcula cobertura e rank quando o vetor do título corresponde à consulta OR. Sem correspondência, ambos são zero. Em um experimento controlado separado, o alvo passou de 361 para 130 ms e o negativo de 20 termos de 249 para 126 ms com 64 MB. Com 64 kB, o alvo passou de 417 para 304 ms e o negativo de 292 para 294 ms. Consultas de 20 termos comuns excederam 5 s em todas as variantes, inclusive a original. Não foi possível verificar equivalência nesse caso dentro desse limite.

A materialização ainda examina todos os títulos elegíveis. O corpus sintético não comprova que a alteração elimina o 57014 na HML. A guarda não altera os pesos, a ordenação ou a elegibilidade.

No benchmark final, 26 cenários de paridade ordenada passaram com 64 MB e 64 kB. Com 64 MB, o alvo passou de 323 para 144 ms, a busca ampla de 540–542 para 209–213 ms e o negativo de 20 termos de 291–306 para 192–210 ms. Com 64 kB, o alvo passou de 344–349 para 285–290 ms, o negativo de 294–325 para 312–323 ms e o protocolo exato de 197–198 para 215–219 ms. A regressão do protocolo em memória baixa deve ser considerada na decisão. O teste transacional de ACL e rollback passou em PostgreSQL 17.12 local.

## Reprodução e decisão

Os comandos e limites estão em [benchmark](../../tester/benchmarks/README.md). O CI compara linhas completas em ordem, filtros, visibilidade, colisões, páginas e casos negativos. A verificação ACL executa candidato e rollback em uma transação do Supabase descartável e confirma permissões e restauração da definição. O benchmark usa apenas objetos temporários. Nenhum teste pode apontar ao banco compartilhado.

Os arquivos [candidato](../../infra/supabase/proposals/search-knowledge-v2-candidate.sql) e [rollback](../../infra/supabase/proposals/search-knowledge-v2-rollback.sql) são propostas fora de migrations. A eventual operação substitui a função existente e reaplica seus grants, sem criar índices ou alterar dados. A transação pode bloquear brevemente alterações concorrentes no catálogo e planos ativos podem variar. A materialização usa memória e pode gerar I/O temporário. Antes de aplicar, o responsável deve conferir e salvar a definição e ACL efetivas, abortar se divergirem da migration e revisar custo, dependências e janela. Obter autorização específica e confirmar o alvo. O rollback restaura a definição e os grants esperados pela migration. O Revisor mantém PRD bloqueada. Após autorização e eventual aplicação no alvo permitido, repetir um teste HML correlacionado, verificar latência, SQLSTATE e resultados. Sem essa validação, a falha HML continua sem validação da correção.

## Aceite A–F

A e B permanecem parciais no cliente. A leitura de processo sobre falha de calibração retornou dois itens gerais com continuação, sem provar uma regra específica. A resposta deve esclarecer equipamento e autorização relevantes, reformular somente quando útil e manter hipótese separada de ensino duradouro.

C e D têm evidência automatizada de revisão e escopo na #275 e corpus lexical sintético na #273. A falha HML e a ausência de snapshot real imutável impedem atribuir ganho de ranking. As fontes copiadas de ClickUp, documentos e processos estavam vazias na última listagem HML, enquanto a busca de processos aprovados é uma operação distinta. Não inferir ausência nas fontes originais.

E e F exigem aceite humano autorizado. Matheus e um segundo analista consentido devem usar suas próprias contas em ambiente descartável isolado, com revisor autorizado. Em conversas separadas, observar pergunta por lacuna, reformulação, abstenção, proposta pendente, aprovação ou recusa, recuperação por B em chat novo e exceção apenas para cliente exato. Registrar versões, papéis e resultados minimizados. Não criar propostas de teste na base compartilhada. Se não houver ambiente isolado e cliente compatível, manter o gate aberto. Testes sintéticos e leituras assistidas não equivalem a duas contas reais.


## Checkpoint de integração

A #280 integrou em `2405d83767875e2b8808a6a715e7934519b191a9`, com CI 53332826303 e 53334254230 verdes. O candidato permanece apenas em `proposals/`. A função compartilhada foi comparada por metadados e corresponde ao corpo da migration em CRLF, com ACL restrita a postgres e service_role. Nenhuma DDL foi aplicada. Para prosseguir, solicitar autorização específica da substituição na base compartilhada, capturar definição e ACL para rollback e validar a consulta HML após aplicação. A melhora sintética não comprova resolução do 57014. A promoção PRD continua condicionada aos gates de identidade, painel não master e estabilidade.
