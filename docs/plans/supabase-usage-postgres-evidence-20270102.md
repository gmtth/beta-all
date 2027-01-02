# Evidência PostgreSQL isolado — painel Supabase

Em 2027-01-02, as migrations v1 e v2 da #271 foram executadas em PostgreSQL 17.12 local, em cluster temporário independente. O servidor foi encerrado após a verificação. Nenhuma conexão ao banco compartilhado foi usada neste ensaio.

## Plano e cobertura

O esquema sintético reproduziu os índices de origem e identificador externo e de registro e ordinal. A fixture incluiu 6.159 registros e 41.737 trechos de Movidesk, ClickUp vazio e relações dedicadas de processos. Todos os valores foram gerados localmente.

Após instalar as duas migrations locais, foi extraído o corpo SQL da v2 e executado diretamente com `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)`. A função SECURITY DEFINER não foi usada como substituto do plano interno.

O ensaio registrou 5,670 ms de planejamento e 86,563 ms de execução, com 666 blocos compartilhados encontrados em cache e 8 lidos. O plano usou os índices de source_record e record_chunk, com 2 e 50 ciclos respectivamente, e uma leitura sequencial de source_system. Os números são locais e não representam latência ou custo do projeto compartilhado. A fixture não reproduz TOAST, volume de texto, estatísticas e todos os índices reais.

## Autorização e reversão

- Chamadas diretas como anon e authenticated foram negadas com SQLSTATE 42501 nas duas funções. A ACL efetiva permitiu service_role e negou os outros dois papéis.
- service_role executou com search_path alterado para pg_temp, public. A saída não continha os identificadores nem o texto sintéticos.
- Foram verificados origem vazia, amostra parcial com 51 registros e 101 trechos, e rollback v2 seguido de v1.
- A leitura interna limitada de external_id e content foi autorizada pelo coordenador. A saída contém apenas agregados e códigos fixos de origem.

O aceite autenticado no Sites HML continua pendente. Ver o [plano de aceite](supabase-admin-hml-acceptance.md) e o [checklist de integração](supabase-capacity-integration-checklist.md). Nenhum DDL remoto, merge ou deploy foi executado nesta rodada.
