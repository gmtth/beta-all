# Checklist de integração do painel Supabase

Revisão da combinação #268 e #271 em 2027-01-02. Base observada `08d1da08`. A #271 está empilhada sobre `c73613b9` da #268 e seu head é `1c3e346f`. Confirmar os SHAs novamente antes de cada etapa. Matheus autorizou às 12h24 apenas as duas migrations de leitura, após a fila e a liberação do coordenador. Nenhum deploy de PRD está autorizado.

## Integração coordenada

1. Fazer fetch de main e conferir fila, PRs, CI e alterações concorrentes. Preservar branches e worktrees. Revisar #268 com base atual e repetir CI se o SHA mudar.
2. Após o squash autorizado da #268, confirmar que os arquivos e as migrations v1 estão em main. A #271 contém apenas os commits posteriores ao antigo head da #268.
3. Em worktree isolada, criar branch de integração a partir do head da #271 e rebasear somente os commits do complemento sobre a main atual. A operação equivalente é `git rebase --onto origin/main c73613b9 <branch-de-integracao>`, com SHA completo validado. Resolver conflitos com revisão dos dois lados. Não reexecutar a criação da v1.
4. Comparar a árvore e o diff contra main, retargetar a #271 para main e atualizar sua branch apenas pela operação coordenada do Revisor, com lease sobre o SHA remoto conferido. Reexecutar CI completa no novo SHA e obter revisão independente. Conferir novamente main imediatamente antes do merge.
5. Após integração, CI completa na main integrada. Publicação HML somente na sequência autorizada. PRD permanece preservado. O merge não instala funções no banco automaticamente.

## Banco e autorização

- A v1 `beta.get_admin_database_usage_v1()` mede o banco e grupos físicos de relações. A v2 `beta.get_admin_database_usage_v2()` chama a v1 uma vez e acrescenta amostras. O código final chama apenas v2. Não executar as migrations duas vezes. Verificar ledger, existência, assinatura e dependências antes de qualquer instalação autorizada.
- As migrations usam CREATE FUNCTION, SECURITY DEFINER, search_path pg_catalog e nomes de relações qualificados. Revogam EXECUTE de PUBLIC, anon e authenticated e concedem EXECUTE somente a service_role. Consulta somente leitura de pg_default_acl não encontrou entradas globais ou beta para funções no momento da revisão. Conferir ACL efetiva e proprietário após instalação autorizada.
- A rota verifica sessão e papel master antes de chamar o serviço. Confirmar 401 sem sessão, 403 para não master e 200 apenas para master autenticado. A chave fica no servidor. Nunca expor dados de linhas ou credenciais.
- Ordem autorizada de instalação v1 e depois v2, pelo Revisor após integração, CI verde e liberação da fila. Testar primeiro em banco efêmero com dados sintéticos, ACLs, resultados vazios, parciais e rollback. Confirmar o projeto Beta e o ledger antes de registrar a instalação. Nenhum outro DDL está autorizado. Não executar agora.
- Reversão após desabilitar a versão consumidora e verificar dependências. Remover somente v2 e depois v1 pelos respectivos rollbacks autorizados. Verificar ausência das funções e preservação dos dados. Se apenas v2 for revertida, restaurar aplicação compatível com v1 e manter v1.

## Custo e cobertura

### Limite de privacidade verificado

A v1 usa tamanhos de relações sem consultar linhas de negócio. A v2 consulta internamente `external_id` para ordenar e `content` como argumento de `octet_length`. Sua saída contém somente contagens, bytes, indicadores e códigos fixos de origem. O coordenador confirmou que essa leitura interna limitada está no escopo autorizado. Não retornar valores de clientes. A autorização de instalação continua condicionada à fila do Revisor.

- O catálogo remoto somente leitura confirmou índices válidos em source_record(source_system_id, external_id) e record_chunk(source_record_id, ordinal). A consulta usa LIMIT 51 e até 101 trechos por registro para detectar truncamento, retornando até 50 registros e 100 trechos por registro por origem. As chaves ordenadas permitem buscas indexadas. O plano efetivo depende do otimizador. Validar EXPLAIN ANALYZE em banco efêmero representativo antes da liberação e observar latência no cliente autorizado.
- Bytes UTF-8 de content são texto lógico. A amostra ordenada não é aleatória e não permite estimar o total com confiança. Quando completa, cobre os trechos armazenados da origem, inclusive registros excluídos logicamente. Não somar aos bytes físicos. Processos usam relações dedicadas.
- No pgTAP isolado da CI, cobertura parcial, origem vazia, UTF-8, ACL e tamanho físico passaram. Não há teste de carga real. O cache de 60 s é por instância, sem garantia de compartilhamento.
- Teste local com fetch simulado encontrou 8 chamadas upstream para 8 requisições simultâneas no cache frio e zero chamadas adicionais no cache quente. TTL, falha não armazenada, troca de projeto e preservação de origem desconhecida passaram. Proposta concreta se houver concorrência relevante manter uma Promise em andamento por projeto, removê-la em finally e testar falha, timeout e 8 chamadas paralelas com uma única consulta. Isolates diferentes continuam independentes.

## Quota e aceite

- O plano Free foi observado pelo operador. A quota de faturamento é organizacional e a documentação usa média do período. Confirmar no Dashboard a organização, plano Free, projeto único, quota e unidade, com data e responsável. Revalidar após alteração de plano ou composição. [Documentação de tamanho](https://supabase.com/docs/guides/platform/database-size) e [cobrança](https://supabase.com/docs/guides/platform/billing-on-supabase).
- Configuração somente no servidor do ambiente correto. `SUPABASE_DATABASE_QUOTA_SCOPE=organization_single_project`, `SUPABASE_DATABASE_QUOTA_PROJECT_REF` igual ao identificador confirmado, `SUPABASE_DATABASE_QUOTA_BYTES` em bytes inteiros e `SUPABASE_DATABASE_QUOTA_CONFIRMED_AT` em ISO. Se 500 MB forem confirmados como decimais, usar 500000000 bytes. Não usar 500 MiB nem 2 GB de disco como quota do banco.
- A configuração é uma declaração operacional. O código valida escopo, referência, número e data, mas não consulta o plano e não expira automaticamente a confirmação. Proposta concreta exigir reconfirmação quando o plano ou a organização mudar e, se desejado, adicionar validade explícita à configuração. Sem confirmação, omitir a quota. O saldo é estimativa instantânea, não o saldo de faturamento nem espaço livre de disco.
- No cliente real autenticado em HML, verificar expansão Supabase, atualização, medição e horário, cobertura parcial e vazia, erros, responsividade e acesso master. Confirmar ausência de credenciais no navegador. Registrar evidência real separadamente dos testes simulados. Nenhum teste de escrita em dados compartilhados.

## Estado observado

Na main `1e8ef1bd`, #267, #272, #268 e #271 já estavam integradas. O Revisor coordena a instalação autorizada das duas funções e o aceite HML real. A promoção PRD é condicional à verificação exaustiva e à liberação registrada no [plano](supabase-promotion-safe-20270102.md). A [evidência PostgreSQL isolado](supabase-usage-postgres-evidence-20270102.md) registra EXPLAIN, ACL e rollback.

CI da #268 aprovada. [CI da #271](https://github.com/gmtth/beta-all/actions/runs/53316329285) aprovada 9/9 no head indicado. A primeira execução da #271 falhou apenas pela contagem do plano pgTAP, corrigida no head. Nenhuma migration aplicada remotamente nesta revisão. Merge, publicação e aceite real permanecem na fila do Revisor.


## Integração concluída até #270 — 02/01/2027

#268 1f28c380 e #271 1e8ef1bd passaram nas CIs pós-merge 53321116958 e 53322848126. A alteração dos dois asserts do navegador teve autorização específica às 13h00 e preservou os cenários de quota ausente e atribuição indisponível. Os dois SQLs read-only foram aplicados uma única vez, com ledger 20270102161718 e 20270102161736 e ACL restrita a service_role. Os nomes foram reconciliados sem alterar SQL. HML v46 exibiu o painel master e cobertura parcial; falta sessão não master legítima. Não publicar PRD sem os gates materiais.


## Quota HML confirmada na interface — 02/01/2027

A revisão 32 da configuração do Site HML aplicou somente a quota de 500000000 bytes, vinculada ao projeto Beta. Após atualização do painel master, o saldo estimado foi 359,5 MiB para 117,34 MiB ocupados. O resultado não mede espaço livre de disco ou faturamento. O deployment appgdep_6b3926bf0cd4819180daca0518191576 manteve a fonte v46. Nenhuma variável de PRD foi alterada.
