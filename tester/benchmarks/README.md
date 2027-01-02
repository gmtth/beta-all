# Benchmark lexical isolado

O gerador lê as migrations versionadas e emite SQL para uma sessão PostgreSQL descartável. Não abre conexão. Todos os objetos de dados e funções são criados em `pg_temp`, dentro de uma transação terminada em `ROLLBACK`. O modo de comparação lê somente a proposta versionada fixa.

Em um PostgreSQL local descartável, com cliente psql, execute em Bash na raiz do projeto.

```bash
node tester/benchmarks/knowledge-search-performance.mjs \
  | psql -X -h 127.0.0.1 -p 55439 -U iris_benchmark -d postgres -v ON_ERROR_STOP=1

node tester/benchmarks/knowledge-search-performance.mjs --compare \
  | psql -X -h 127.0.0.1 -p 55439 -U iris_benchmark -d postgres -v ON_ERROR_STOP=1
```

O host e a porta são exemplos para uma instância descartável dedicada. Nunca aponte a conexão à base compartilhada. Use `set -o pipefail` no shell para preservar erros do gerador.

A amostra determinística contém 6.159 registros e 41.737 trechos sintéticos. Os termos e frequências são artificiais e não reproduzem a distribuição real da cópia. Os índices são extraídos do schema inicial e da migration de protocolo. O plano usa o corpo interno da função com os mesmos parâmetros, pois EXPLAIN da chamada PL/pgSQL só mostra Function Scan. A função instrumental usa SQL dinâmico para permitir EXPLAIN ANALYZE e pode diferir do cache de planos da função normal.

O padrão usa `work_mem=64MB`. Acrescente `--low-memory` para repetir com `64kB`, inclusive em combinação com `--compare`. A comparação ordena explicitamente por ordinalidade e verifica contagens esperadas, inclusive resultados restritos, confidenciais e excluídos.

A saída contém latência de duas chamadas da RPC por caso e resumo do plano interno, incluindo custo estimado, linhas, loops e blocos. O primeiro plano inclui a sobrecarga de instrumentação. Na comparação, os resultados completos são comparados em ordem e há casos de paginação, filtros, consulta negativa e correspondência por título, ID externo e protocolo. Qualquer divergência aborta a transação. Os tempos dependem do ambiente, cache e distribuição sintética. Eles não comprovam a causa dos HTTP 500 em HML.
