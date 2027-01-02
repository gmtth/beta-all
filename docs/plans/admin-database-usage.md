# Uso do banco no painel da Íris

O acordeão Supabase mostra bytes físicos do banco PostgreSQL, incluindo índices e TOAST nas tabelas agrupadas. A medição usa `pg_database_size` e `pg_total_relation_size` sobre uma lista fixa de relações, sem ler linhas de negócio. Processos têm relações próprias. Movidesk e ClickUp compartilham relações de conhecimento e seus bytes físicos individuais não são determináveis por essa medida. O restante inclui outros schemas, tabelas e estruturas do banco, sem dupla contagem.

O tamanho do banco não representa o disco provisionado nem os objetos do serviço Storage. A aplicação não recebe a quota do plano. Por isso, espaço livre e percentual da quota ficam indisponíveis até existir uma fonte confiável para o limite. A interface informa horário, método e limites da medição.

A RPC somente leitura é executável apenas pelo papel de serviço existente. O endpoint exige sessão master no servidor. A migration fica versionada para revisão e execução em banco efêmero na CI. Sua aplicação na base compartilhada exige o fluxo de revisão e autorização do projeto.

Referências [tamanho de banco e disco no Supabase](https://supabase.com/docs/guides/platform/database-size) e [funções de tamanho do PostgreSQL](https://www.postgresql.org/docs/current/functions-admin.html#FUNCTIONS-ADMIN-DBSIZE).
