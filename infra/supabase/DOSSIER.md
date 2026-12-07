# Dossier do Supabase da Íris

Atualizado em 2026-12-07. A nomenclatura de marca foi normalizada para Íris por solicitação do usuário; o schema técnico `beta` é preservado por decisão explícita do usuário, sem migração de identidade planejada. Fatos e consultas são evidências datadas, não confirmação remota atual. Este documento registra o estado conhecido e as evidências disponíveis. O `README.md` contém o resumo operacional; regras de runtime e segurança também estão em `mcp/movidesk/AGENTS.md`.

## Resumo canônico

- **Processos de trabalho:** as migrations e RPCs foram introduzidas pela PR #85 e constam em `infra/supabase/migrations/`; o histórico da PR registra sua aplicação no projeto de Produção e alinhamento de 16/16 versões em 2026-12-07. Essa evidência é histórica e não foi repetida nesta reconciliação. Nenhum schema, dado ou migration foi alterado pela integração local com a PR #89. A fonte usa o schema `beta`, separado da decisão de identidade do plugin/MCP.

- Finalidade: base compartilhada de conhecimento para quatro analistas, consultada pelo MCP da Íris.
- Tecnologia escolhida: Supabase PostgreSQL com `pgvector`; Workers acessa a Data API/PostgREST por HTTPS.
- Projeto confirmado: `https://ywqoanfqcbcdecmkguze.supabase.co`.
- Schema criado: `beta`; tabelas observadas: `source_system`, `source_record` e `record_chunk`.
- Fontes iniciais observadas na tabela: Movidesk, ClickUp e Documentos administrativos.
- Inspeção SQL do catálogo recebida em 2026-10-20: RLS estava habilitado em `source_system`, `source_record` e `record_chunk`, sem políticas. Naquele momento havia ACLs DML amplas; a migration `20261020130000` as revogou, e a lista de fontes continuou funcional segundo teste informado pelo usuário. A Data API continua exposta como configuração separada.
- A extensão `vector` está instalada, mas não há coluna vetorial, índice vetorial, função/RPC ou trigger no catálogo observado. A busca atual é lexical: `record_chunk.search_vector` é `tsvector` gerado e usa índice GIN. Há quatro índices no total, incluindo o índice de relacionamento de chunks e índices de classificação/tipo-status.
- MCP: existe a ferramenta `knowledge_list_sources`, protegida por `knowledge:read`, que lista no máximo dez fontes. Em 2026-11-18, Sites informou versão 113 e revisão de ambiente 14; a chamada autenticada retornou as três fontes cadastradas. A chave Supabase continua marcada como segredo e seu valor não foi lido. A evidência confirma a consulta de catálogo, não a busca de conteúdo ou escrita.
- Inspeção do Sites em 2026-10-20: projeto `Íris MCP`, versão 73, deployment `appgdep_6ad73a9f28388191bb62480b2b452ec5`, revisão de variáveis 13. `SUPABASE_URL` e `SUPABASE_SECRET_KEY` aparecem no inventário. O usuário confirmou a rotação da chave e atualização da variável; valor mascarado. A listagem MCP funcionou após o hardening.
- O usuário registrou o baseline `20261020120000` e aplicou o hardening `20261020130000`; screenshot da lista de migrações mostra ambos em Local e Remote. Prévia informou apenas o hardening pendente e a consulta MCP posterior retornou as três fontes.
- Migration `20261020140000_enable_movidesk_knowledge_ingestion.sql` e rollback restrito foram preparados e, conforme screenshot compartilhado pelo usuário em 2026-10-20, a migration foi aplicada remotamente com sucesso. Runtime foi publicado no Sites como versão 74; reautorização dos analistas e registro de chamado continuam pendentes.

## Inspeção somente leitura e proposta “Processos de trabalho” — 2026-12-03

Esta seção registra a inspeção anterior à aplicação das migrations. A implantação posterior e sua validação estão registradas em “Migrations de Processos de trabalho aplicadas” abaixo.

Consulta de catálogo executada em transação somente leitura com Supabase CLI, projeto `ywqoanfqcbcdecmkguze`, ambiente identificado pelo CLI como Produção. Nenhuma migration, linha operacional ou conteúdo de chamado foi lido ou alterado durante a inspeção.

- Confirmados no schema `beta`: dez tabelas (`source_system`, `source_record`, `record_chunk`, `knowledge_ingest_audit` e seis tabelas de feedback/autodiagnóstico); RLS habilitado em todas, sem policies, e nenhuma concessão direta de tabela retornada para os papéis de API na consulta de grants.
- `source_system` contém, por chave estável: `movidesk`/Movidesk, `clickup`/ClickUp e `documents`/Documentos administrativos. A chave `code` tem constraint unique. IDs numéricos foram observados, mas não devem ser codificados como constantes.
- `extensions.vector` existe. A busca de conhecimento permanece lexical por `tsvector`/GIN; não há coluna/indexação de embeddings no catálogo consultado.
- As RPCs `beta.search_knowledge` e as demais funções beta consultadas têm `SECURITY DEFINER`; os ACLs observados concedem execução a `service_role` e `postgres`, sem execução a `PUBLIC`, `anon` ou `authenticated`. O runtime continua responsável por validar OAuth/scope/estado do usuário antes da RPC.
- Não existe bucket em `storage.buckets`, nem policy encontrada para `storage.objects`. A inspeção de métricas retornou estimativas — não contagens exatas — de aproximadamente 1.477 registros-fonte, 11.638 trechos e 2.432 eventos de ingestão.
- O ledger remoto lista migrations aplicadas até `20261022170000`. Em 2026-12-03, `supabase migration list --remote=ywqoanfqcbcdecmkguze` confirmou as 13 migrations locais e remotas alinhadas, e `supabase db push --dry-run --remote=ywqoanfqcbcdecmkguze` mostrou apenas `20261203130000_process_work_knowledge.sql` como pendente. O dry-run não aplicou alterações.
- A primeira proposta de schema para `Processos de trabalho` foi descartada após alinhamento funcional em 2026-12-03. A migration, rollback e teste SQL daquela proposta foram removidos da árvore ativa; nenhuma migration de processos foi aplicada ao Supabase. O desenho vigente é [`../../docs/architecture/processos-de-trabalho-iris.md`](../../docs/architecture/processos-de-trabalho-iris.md).
- Decisões do MVP: fonte conversacional separada de Documentos administrativos; propostas criadas e enviadas pela Íris ao painel sem pedir permissão; aprovação humana, com autoaprovação do autor permitida; quatro analistas com leitura e `knowledge:write` para propor; classificação e escopo de cliente por item; histórico permanente sem exclusão/expiração automática; busca lexical PostgreSQL. Sem arquivos/buckets/extração/OCR ou pgvector/embeddings em qualquer fonte da Beta no MVP. A aprovação autônoma pela Íris é um objetivo futuro definido, fora do MVP.
- Esclarecimento confirmado em 2026-12-03: a Íris deve fazer perguntas conversacionais para resolver ambiguidades de processos, considerando o ensinamento atual e o conhecimento já guardado. Essas perguntas não são consentimento de escrita. Com `knowledge:write`, a proposta é enviada automaticamente ao painel, sem confirmação via MCP nem formulário; sem o scope, a escrita é negada pelo backend.
- Proveniência confirmada em 2026-12-03: a aprovação humana marca a orientação como aceita pela equipe, sem representar validação externa. A Íris usa o processo aprovado normalmente e só informa sua origem analista-ensinada quando isso for relevante; a origem permanece preservada nos metadados.
- Não há tabelas correspondentes no banco remoto. As migrations `20261203130000_process_work_knowledge.sql` e `20261203140000_process_work_rpcs.sql`, mais o rollback operacional não destrutivo, estão locais nesta worktree; ainda não foram aplicadas nem enviadas ao GitHub. A primeira cria as sete tabelas, liga RLS e revoga acesso direto de todos os papéis, incluindo `service_role`. A segunda define RPCs de busca lexical, envio idempotente de propostas, listagem administrativa, ajuste de classificação/escopo e decisão; alterações usam revisão-base para bloquear atualização obsoleta. O Worker e a rota do painel já foram ligados localmente, com validação OAuth/master antes das RPCs. A policy do navegador `/admin/database` segue negando prévia de linhas de tabelas novas por padrão.

Limites da evidência naquele momento: a inspeção do catálogo Supabase foi somente leitura. O dry-run confirmou somente a ordem e as versões pendentes; não compilou nem executou o SQL. A validação local com Docker/PostgreSQL não foi feita. A aplicação e a verificação remota posteriores constam abaixo.

## Migrations de Processos de trabalho aplicadas — 2026-12-03

Por solicitação explícita do usuário, foram aplicadas ao projeto Supabase `ywqoanfqcbcdecmkguze` (Beta, Produção) as migrations `20261203130000_process_work_knowledge.sql` e `20261203140000_process_work_rpcs.sql` via `supabase db push --remote=ywqoanfqcbcdecmkguze --yes`. A saída CLI terminou com sucesso; a consulta `supabase migration list --remote=ywqoanfqcbcdecmkguze` confirmou ambas as versões iguais em Local e Remote.

**Verificação remota somente leitura:** sete tabelas (`work_process`, `work_process_item`, `work_process_item_revision`, `work_process_proposal`, `work_process_proposal_change`, `work_process_relation`, `work_process_audit`) existem com RLS habilitado e zero policies. A fonte `work_processes`/“Processos de trabalho” está ativa em `source_system`. As RPCs `search_work_processes`, `submit_work_process_proposal`, `list_work_process_proposals` e `review_work_process_proposal` são `SECURITY DEFINER` e executáveis por `service_role`, mas não por `anon` ou `authenticated`; `apply_work_process_proposal` também é `SECURITY DEFINER` e não é executável por esses três papéis, inclusive `service_role`, conforme projetado. A camada Worker é responsável por autorização e chama as quatro RPCs concedidas.

**Limites:** catálogo, existência de objetos, RLS e grants foram conferidos; não foram criados registros de processo nem testados fluxos funcionais de proposta/aprovação. O runtime não foi publicado, e nenhuma chamada MCP autenticada foi feita. Revisão SQL manual limitada e execução remota confirmam que as migrations foram aceitas pelo PostgreSQL, mas não substituem avaliação independente de segurança nem testes integrados. A tentativa formal de diff scan do Codex Security não inicializou, conforme registro no dossier MCP.

## Revisão independente da primeira fatia — 2026-12-03

Revisão estática do diff local após a aplicação das migrations; `npm run build` passou e `git diff --check` passou. Não foram executados testes automatizados, chamadas MCP autenticadas ou scan formal de segurança. A revisão encontrou bloqueios a corrigir antes de publicar o runtime:

- **Bloqueador funcional da RPC de propostas:** em `20261203140000_process_work_rpcs.sql`, `v_target_process_id` é testado antes de ser carregado de `p_proposal`. Como a variável inicia `NULL`, propostas com operações para processos existentes são tratadas como propostas de processo novo e recusadas. Corrigir com uma migration nova, preservando intacta a migration aplicada; adicionar uma verificação de regressão antes da publicação.
- **Risco de escopo entre clientes:** o filtro da busca aplica `client_scope_key` somente à revisão do item, mas o resultado sempre inclui `work_process.title`, que não tem classificação nem escopo no schema. Se um processo combinar item geral com título ou resumo específico de cliente, o título pode aparecer em uma consulta de outro cliente. Definir e impor a política de escopo para metadados do processo antes de inserir conteúdo real ou ativar a busca.
- A tela de aprovação mostra o texto proposto, mas não o conteúdo vigente anterior para `update_item`/`retire_item`; relações são mostradas pelo UUID, sem nome do processo relacionado. O plano da Fase 3 prevê comparação com a versão atual. Completar o contexto visível antes de usar o painel para aprovar alterações de conhecimento.
- A ferramenta MCP aceita até 30 alterações com até 4.000 caracteres cada, enquanto a RPC rejeita o JSON total acima de 24.000 bytes. Propostas válidas na camada Zod podem falhar na RPC e receber erro genérico. Alinhar limites e diagnóstico entre ferramenta e banco.

Esses achados foram identificados por inspeção estática e build; não houve teste de comportamento que os reproduzisse. O scan oficial não foi criado porque o diretório de saída foi rejeitado pelo host. As migrations permanecem aplicadas; o Worker e a skill continuam sem publicação, e nenhuma proposta real foi enviada por esta implementação.

## Remediação dos achados — 2026-12-04

À época, as correções estavam implementadas na branch da PR #85, ainda sem aplicação remota ou validação funcional. A migration aditiva `20261204100000_harden_work_process_proposals.sql` corrige a ordem de validação da RPC, faz a busca retornar somente um rótulo genérico e pesquisar conteúdo de itens (sem usar títulos potencialmente específicos de cliente), e amplia os dados da fila master com conteúdo da revisão-base e título da relação. Seu rollback `rollback/20261204100000_restore_work_process_proposal_rpcs.sql` restaura as funções anteriores e, com elas, os achados revisados; deve ser coordenado com o rollback do runtime. O Worker limita o JSON da proposta a 16.000 bytes antes da chamada e retorna diagnóstico explícito sem enviar payload excedente. Os checks comportamentais e o ciclo autenticado continuavam pendentes.

### Aplicação da migration de hardening — 2026-12-06

Por solicitação explícita do usuário, a migration `20261204100000_harden_work_process_proposals.sql` foi aplicada ao projeto Supabase `ywqoanfqcbcdecmkguze` (Beta, Produção). O dry-run prévio mostrou somente essa migration pendente. `supabase db push --yes --remote=ywqoanfqcbcdecmkguze` concluiu com sucesso; em seguida, `supabase migration list --remote=ywqoanfqcbcdecmkguze` confirmou `20261204100000` alinhada em Local e Remote. A migration substitui apenas funções RPC, sem criar tabelas ou modificar linhas operacionais. O rollback `rollback/20261204100000_restore_work_process_proposal_rpcs.sql` restaura as funções anteriores e reintroduz os achados; qualquer rollback deve ser coordenado com o runtime. A execução SQL e o ledger estão confirmados, não os fluxos autenticados.

**Validação local em 2026-12-06:** foram adicionados 12 testes focados para autorização/escrita, escopo de cliente, autoria, limite de payload e mapeamento das novas colunas administrativas. A suíte MCP combinada passou 99/99; `npm test` passou com build e 19/19 testes de renderização; ESLint dos três arquivos MCP alterados passou. Os validadores do plugin passaram (35 testes, 22 skills e 30 cenários de roteamento) e o catálogo semântico passou. Isso não substitui teste MCP autenticado contra runtime publicado. O runtime não foi publicado e os fluxos autenticados permanecem pendentes.

## Registro retroativo e qualidade da evidência

Este dossier foi reconstruído em 2026-10-20 a partir do contexto registrado nos documentos ativos da consolidação, do código em `mcp/movidesk/` e do estado de infraestrutura relatado pelo usuário durante a configuração. O resultado SQL do catálogo e a listagem end-to-end via MCP foram fornecidos pelo usuário; o primeiro informa DDL/grants sem dados operacionais e a segunda valida somente a listagem de fontes, não a busca de conteúdo.

Não foram incluídos tokens ou chaves. Uma chave Supabase secreta foi colada anteriormente na conversa e deve ser tratada como comprometida; usar uma chave nova, configurada somente no ambiente protegido do servidor. O valor antigo não deve ser recuperado nem reproduzido.

## Decisões e limites

- O Supabase guarda a cópia indexada para consultas rápidas. Movidesk e ClickUp são fontes de ingestão/rastreabilidade, não dependências síncronas para cada consulta cotidiana.
- OAuth identifica o analista e autoriza capacidades no backend. A chave de serviço Supabase não identifica analistas; não confiar em papéis, e-mails ou IDs fornecidos pelo modelo.
- Como a credencial `service_role` ignora RLS, aplicar autorização, classificação dos documentos, limites e seleção explícita de campos no backend antes de encaminhar contexto ao modelo.
- Separar registros-fonte, trechos de busca e histórico de conversas. Conversas e hipóteses não viram conhecimento confirmado automaticamente.
- Busca final deve combinar lexical e vetorial, aceitar sintomas e contexto de máquinas sem depender de códigos de erro, reranquear evidências e devolver referências às fontes.
- Gravação/atualização de conhecimento exige capacidade separada, validação e trilha de auditoria; `knowledge:read` não a autoriza.
- Eventos contextuais de feedback/autodiagnóstico ficam separados da base de conhecimento e da telemetria D1. A política de produto v1 está definida: detalhes por 90 dias; agregados mensais com identidade analista por até 12 meses, sem ocultar grupos pequenos. Migration e rollback foram preparados localmente, sem aplicação remota. Produção aguarda contato organizacional e textos públicos validados. Ver [`../../docs/architecture/feedback-and-self-diagnosis.md`](../../docs/architecture/feedback-and-self-diagnosis.md).

## Prontidão por etapa

| Etapa | Estado | Evidência / condição para concluir |
|---|---|---|
| Projeto Supabase e extensão `vector` | Confirmados pelo catálogo recebido | Extensão instalada; recurso vetorial ainda não está usado nas tabelas |
| Schema e catálogo inicial | Confirmados por catálogo e leitura MCP | DDL/grants recebidos e `knowledge_list_sources` retornou as três fontes; busca de conteúdo não testada |
| RLS, grants e exposição Data API | RLS/grants confirmados pelo catálogo; hardening aplicado conforme histórico CLI compartilhado | `service_role` lê o catálogo sem DML direto; exposição Data API continua configuração separada |
| Migração de baseline | Registrada como aplicada no histórico remoto pelo usuário | Não executou DDL no banco existente; baseline não contém dados |
| Hardening de grants no projeto atual | Aplicado pelo usuário; listagem MCP validada depois | `knowledge_list_sources` retorna as três fontes |
| Ingestão longa de ticket | Migration aplicada; runtime Sites v107 e importação autenticada registrados em 2026-10-22 | O protocolo `20260918000000203` foi importado como registro Movidesk `6667`, com 54 trechos. Busca por protocolo e conferência da Interação 1 e da Interação 16 foram registradas; detalhes e limites em [`baseline observada da busca`](evaluations/knowledge-search-baseline-2026-10-22.md). |
| Credencial do runtime | Listagem via MCP confirmada novamente em 2026-11-18; usuário confirmou rotação e atualização em outubro; valor mascarado | Evidência limitada a `knowledge_list_sources`; nunca no Git/plugin/browser |
| Consulta de catálogo pelo MCP publicado | Confirmada diretamente em 2026-11-18 | `knowledge_list_sources` retornou Movidesk, ClickUp e Documentos administrativos. Isso confirma autorização e leitura via MCP/Sites/Supabase para essa chamada, não a busca de conteúdo |
| Ingestão do chamado piloto | Confirmada em 2026-10-22 | A ferramenta publicada confirmou 14 trechos; consulta SQL do usuário encontrou `external_id = 5835`, `record_type = ticket`, título `[TESTE] CENCI - DATA PRÓXIMA ENTREGA`, `attributes.protocol = 20260702000000016` e 14 chunks. Busca lexical nos trechos confirmou vetores preenchidos e correspondências para vencimento, entrega/quantidade, Perfil-GHE e Thyssenkrupp. |
| Ingestão em lote ClickUp/documentos | Pendente | Definir sincronização incremental, idempotência, remoções/atualizações, retries e quarentena de falhas |
| Busca lexical de trechos | Migration base e reranking aplicados; baseline live repetida e revisada em 2026-10-24 | A RPC somente leitura filtra registros apagados e classificação `internal`/`shareable`, limita termos/resultados, devolve no máximo o melhor trecho por registro e inclui o protocolo Movidesk. A migration `20261022170000_rank_knowledge_by_query_coverage.sql` foi aplicada em `ywqoanfqcbcdecmkguze`; o `dry-run` listou somente essa migration e a lista CLI confirmou `20261022170000` em Local e Remote. A baseline atual está em [`evaluations/knowledge-search-live-2026-10-24.md`](./evaluations/knowledge-search-live-2026-10-24.md): após ampliar os alvos diretos, Recall@5 estrito é 10/16 (0,625) e MRR@5 é 0,683. A leitura exploratória dos 55 resultados classificou 10 como diretos, 29 como parciais/análogos e 16 como não relacionados; esses rótulos não equivalem a precisão nem a uma taxa final de falsos positivos. A checagem não controlada de exemplos de resposta identificou percentuais de certeza sem calibração e exposição de nomes internos; publicação/correção não verificada. |
| Busca semântica/híbrida e contexto consolidado | Pendente | A tabela não possui coluna/índice de embedding e nenhum provedor/modelo foi escolhido. Definir governança do provedor e modelo, dimensão, custo, retenção e geração/reindexação antes de adicionar vetores e reranking. |
| Histórico/telemetria e governança | Pendente | Definir papéis, minimização, retenção, correção/exclusão, backup e recuperação |
| Schema de feedback/frustração/autodiagnóstico | Migrations aplicadas no Supabase em 2026-10-22; sem eventos | Tabelas de detalhe, termos, clusters, auditoria e agregados estão criadas com RLS e sem grants diretos; RPCs estão limitadas ao `service_role`. A migration `20261022140000` criou o schema e a `20261022150000` agendou rollup/expiração horária e limpeza diária limitada aos dois jobs da Íris. `pg_cron` está ativo e ambos os jobs constam ativos. Build passou, runtime publicado no Sites v106 e smokes HTTP sem sessão confirmaram as proteções. Não há execuções registradas ainda; captura permanece desligada. Validação autenticada e piloto continuam pendentes. |
| Produção | Não aprovada por este dossier | Revisar limites do plano, backup/restore, disponibilidade, segurança e monitoramento |

## Próximos passos

| Prioridade | Item | Estado / condição para conclusão |
|---|---|---|
| Alta | Confirmar adjudicação qualitativa e avaliar respostas/abstenção; depois comparar uma candidata híbrida com a baseline lexical. | Duas rodadas lexicais permanecem separadas: a de 2026-10-22 e a repetição de 2026-10-24 em [`evaluations/knowledge-search-live-2026-10-24.md`](./evaluations/knowledge-search-live-2026-10-24.md). A revisão de 24/10 ampliou os alvos diretos nas perguntas #1, #2 e #10 e criou rubrica de evidência, separação do caso atual, esclarecimento, calibração e confidencialidade. Exemplos compartilhados pelo usuário apontam questões de certeza numérica e exposição de nomes internos; falta revalidar as mudanças de plugin/skills, obter revisão de analistas para rótulos parciais e avaliar respostas/abstenções sob protocolo controlado. Não há busca híbrida implementada para comparação. |
| Alta | Definir provedor/modelo de embeddings e projetar a busca semântica/híbrida. | Decisão de provedor impacta dados operacionais enviados, segredo server-side, custo, dimensões, latência e reindexação; implementar somente depois de decisão documentada e revisão de classificação. |
| Média | Definir sincronização em lote para ClickUp e documentos administrativos. | Especificar atualização incremental, idempotência, remoções, retries, quarentena e auditoria antes de importar em massa. |
| Média | Fechar política operacional de retenção, backup e recuperação. | Testar exportação e restauração e rever limites/disponibilidade do plano antes de ampliar o piloto. |
| Média | Validar a RPC dos indicadores agregados do painel administrativo, se ainda necessária. | Migration `20261020150000_admin_knowledge_overview.sql` aplicada junto com a busca; validar RPC e painel end-to-end sem retornar conteúdo de tickets. |
| Alta | Validar a integração e concluir o piloto controlado de feedback/fricção/autodiagnóstico. | Implementação integrada pela PR #21 e publicada no Sites v106; migrations `20261022140000` e `20261022150000` aplicadas e alinhadas entre local/remoto. RLS/grants e dois jobs ativos foram conferidos. Ainda faltam execução bem-sucedida dos jobs, validação autenticada/visual e piloto. Captura segue desligada até aprovação do contato organizacional e dos textos públicos. |
| Alta | Validar o navegador administrativo do Supabase de ponta a ponta. | A migration `20261021160000_admin_database_browser.sql` foi aplicada pelo usuário e as RPCs/catálogo/prévias foram conferidos no SQL Editor em 2026-10-22. Falta publicar a versão correspondente somente após merge e validar a página e as rotas HTTP com uma conta master. |

### Modelagem local de feedback/autodiagnóstico (2026-10-22)

- A migration `20261022140000_feedback_diagnostics_schema.sql` cria eventos detalhados, palavras ofensivas associadas, clusters sugeridos/revisáveis, auditoria de revisão, métricas mensais por analista e contagens mensais por termo ofensivo. Inclui RPCs de gravação idempotente, listagem paginada de grupos, eventos e termos, resumo agregado e revisão de evento/cluster. Identidade autenticada permanece nas agregações para sustentar o ranking pedido; agregados não são anônimos. A versão foi numerada depois da sequência remota, que já contém `expand_recent_imports` como `20261022130000`. Foi aplicada em 2026-10-22; ainda não há eventos reais.
- Eventos detalhados recebem expiração de 90 dias. A RPC `aggregate_and_expire_feedback_events()` transfere apenas dimensões/contagens para agregados antes de apagar contexto e termos originais, mantendo agregados dentro da janela máxima de 12 meses. A rotina também remove auditoria expirada.
- Todas as tabelas têm RLS habilitado, sem policies ou grants diretos, inclusive para `service_role`; as dez RPCs desta migration são executáveis apenas por `service_role`. Autorização OAuth/role continua obrigatória no Worker antes de chamar leitura/revisão; só o Worker validado pode passar a identidade para a gravação.
- O rollback `rollback/20261022140000_drop_feedback_diagnostics_schema.sql` é destrutivo e remove todos os dados desse domínio. As tabelas estão vazias na aplicação; não executar esse rollback sem autorização e backup apropriado.
- O Worker adicionado nesta worktree chama a RPC de gravação somente após OAuth válido com `feedback:write`; a API master-only permite corrigir campos contextuais sem preservar o valor anterior, apagar um evento individual e apagar o histórico identificado completo de um analista, inclusive agregados mensais e termos ofensivos. Clusters que envolvam outros analistas são removidos e os eventos restantes ficam desagrupados. A captura MCP permanece desligada por `FEEDBACK_CAPTURE_ENABLED`.
- Nesta worktree, o aceite versionado dos Termos de Uso é persistido no D1 do Sites junto do fluxo OAuth e exigido pelo middleware antes das ferramentas protegidas; não é armazenado no Supabase. Isso não altera a separação entre métricas operacionais D1 e eventos contextuais Supabase.
- As RPCs de classificação/agrupamento automatizado, atribuição de evento a cluster e correção/mesclagem de clusters permanecem para os passos seguintes. A migration `20261022150000_schedule_feedback_retention.sql` criou um job horário para chamar `aggregate_and_expire_feedback_events()` e outro job para remover somente o histórico dos jobs da Íris com mais de sete dias. Ambos constam ativos em `cron.job`, mas ainda não têm execução registrada. O rollback `rollback/20261022150000_unschedule_feedback_retention.sql` remove apenas os jobs da Íris, sem desativar o módulo compartilhado. Até uma execução bem-sucedida, a remoção física/rollup não foi confirmada operacionalmente.
## Busca lexical da base e protocolo Movidesk (2026-10-22)

A base contém o registro piloto `external_id = 5835`, com 14 trechos e seus vetores lexicais. A RPC `beta.search_knowledge()` filtra fontes inativas, registros excluídos e classificações fora de `internal`/`shareable`, limita a 20 termos e a 10 registros por chamada, e devolve o melhor trecho por registro. O runtime valida `knowledge:read` e a resposta do PostgREST.

A migration `20261022120000_add_movidesk_protocol_search.sql` foi aplicada em `ywqoanfqcbcdecmkguze` e confirmada na lista CLI em Local e Remote. O usuário confirmou que `source_record.external_id = 5835` contém `attributes.protocol = 20260702000000016` e 14 trechos. O runtime com persistência e retorno do campo `protocol` foi publicado no Site Íris MCP v104. A PR #18 foi mesclada por squash em 2026-10-22 no commit `48554551ba00b72c9d6a82a70fa621aeb043ca3c`; ela estende a função SQL e o contrato MCP para permitir busca exata e expor o protocolo nos resultados. O usuário confirmou a validação live de `knowledge_search` por protocolo e sintomas. Busca vetorial/híbrida continua pendente: não há coluna de embedding nem provedor/modelo selecionado.

### Reranking lexical (2026-10-22)

A baseline pré-reranking de 11 perguntas está preservada em [`evaluations/knowledge-search-baseline-2026-10-22.md`](evaluations/knowledge-search-baseline-2026-10-22.md). Ela registra que a busca exata por protocolo funciona, mas há ruído e sensibilidade a paráfrases no top 5. A migration `20261022170000_rank_knowledge_by_query_coverage.sql` altera somente o score/ordenação: 70% cobertura de termos no trecho, 20% cobertura no título e 10% sinal de proximidade do `ts_rank_cd` normalizado. Exatos por ID interno ou protocolo continuam com score `1.0`; o campo `relevance` passa a ser um score lexical limitado a `[0,1]`, não uma probabilidade nem grau de certeza.

**Estado da migration:** aplicada no projeto `ywqoanfqcbcdecmkguze` em 2026-10-22. O `dry-run` listou somente esta migration; `supabase db push` terminou sem erro e `supabase migration list` confirmou `20261022170000` em Local e Remote. Como o contrato da RPC não mudou, não foi necessária nova publicação do runtime Sites.

**Verificação SQL:** `supabase db test --linked` não iniciou porque o ambiente não tem Docker/Podman. A execução do arquivo via `supabase db query --linked --file` retornou somente a linha TAP da terceira asserção, então não foi tratada como evidência suficiente de que as três asserções pgTAP passaram. Em seguida, uma consulta transacional equivalente avaliou explicitamente as três condições (`coverage_order`, score `[0,1]` e score exato `1.0`); todas retornaram `true`. Uma consulta posterior confirmou zero registros sintéticos remanescentes. O teste pgTAP completo segue pendente em ambiente com Docker/Podman.

**Avaliação live pós-migration:** repetidas via Íris as mesmas 11 perguntas registradas em [`knowledge-search-baseline-2026-10-22.md`](evaluations/knowledge-search-baseline-2026-10-22.md), com `limit=5`. Compararam-se posições, não os valores de `relevance`, porque a escala mudou para `[0,1]`.

| # | Alvo relevante da baseline | Posição baseline → pós-migration | Resultado |
|---|---|---:|---|
| 1 | `20260803000000007` (status incorreto no painel) | ausente → ausente | Continua sem recuperar o caso esperado; trouxe outros chamados de máquina offline. |
| 2 | `20260803000000007` | ausente → ausente | Continua sem recuperar o caso esperado; resultados principais tratam de rede/entrega. |
| 3 | `20261013000000122`, `20260911000000145`, `20260803000000007` | #1 e #5 → ausentes | Regressão nos alvos adjudicados; apareceu outro caso de conexão (`20260918000000203`) em #1. |
| 4 | `20250604000000028` (retirada duplicada após demora) | #3 → #5 | Caiu duas posições, mas permaneceu no top 5. |
| 5 | `20250604000000028` | ausente → ausente | Paráfrase continua sem recuperar o caso esperado. |
| 6 | Nenhum caso confirmado; resposta deveria se abster | resultados ruidosos → resultados ruidosos | A ferramenta ainda retorna candidatos sem correspondência confirmada; a resposta deve abster-se. |
| 7 | `20260819000000195` (lentidão/travamento e causa) | #1 → #4 | O candidato esperado caiu; outros resultados podem ser relacionados, mas exigem leitura e validação da evidência. |
| 8 | `20260702000000016` (quantidade e próxima retirada) | ausente → #1 | Melhora clara; também apareceu outro chamado pertinente (`20260818000000185`) em #2. |
| 9 | `20260911000000145`, `20261013000000122` (DHCP/comunicação) | #4 e #5 → #5 e ausente | Recuperação parcial; `20261013000000122` permaneceu no limite do top 5. |
| 10 | `20260911000000140` (máquina não entrega) | #3 → ausente | O protocolo esperado saiu do top 5, embora tenham aparecido casos potencialmente relacionados. |
| 11 | `20260918000000203` (conexão após verificações) | #4 → #1 | Melhora clara; o caso esperado passou para a primeira posição. |

**Conclusão:** houve melhora em 2 consultas (#8 e #11), regressão dos alvos esperados em 4 (#3, #4, #7 e #10), e ausência de melhora nas demais. A busca continua lexical e ruidosa; este reranking não deve ser considerado ganho geral nem substitui a busca semântica/híbrida. A autorização Íris funcionou nesta avaliação, sem importações ou outras alterações externas.

### Importação longa e amostra sem reimportação (2026-10-22)

O registro da PR #31 informa que a migration `20261022160000_expand_movidesk_ticket_ingestion.sql` foi aplicada, o runtime correspondente foi publicado no Sites v107 e o protocolo `20260918000000203` foi importado com 54 trechos como registro Movidesk `6667`. A busca por protocolo retornou o registro; a Interação 1 e a Interação 16 foram consultadas para conferir conteúdo no início e no fim do histórico. Essa evidência foi registrada na PR; não foi repetida nesta reconciliação. O conjunto de resultados pré-reranking e seus limites estão no arquivo [`knowledge-search-baseline-2026-10-22.md`](evaluations/knowledge-search-baseline-2026-10-22.md).

A mesma PR registra que 55 protocolos de máquina consultados em duas faixas de data já estavam indexados; nenhum foi reimportado. A próxima amostra deve conter até cinco tickets novos, fechados/resolvidos e ainda não indexados, deduplicados por protocolo e autorizados individualmente. Isso é uma regra para um piloto futuro, não autorização para iniciar ingestão.

### Conjunto de avaliação v1 (2026-10-22)

Após comparar as 11 consultas da baseline, foram consultados diretamente no Movidesk e resumidos chamados representativos de status offline por configuração do sistema, conexão de rede, máquina travada/falha física, retirada duplicada, falha de liberação e vencimento por quantidade. O conjunto inicial de 11 perguntas, protocolos esperados, adjudicação factual e controle de abstenção está em [`evaluations/knowledge-search-v1.md`](./evaluations/knowledge-search-v1.md). O arquivo guarda apenas perguntas, protocolos e evidência resumida; não reproduz transcrições ou dados pessoais.

As consultas diretas confirmaram, entre outros, que o protocolo `20260803000000007` atribui o painel offline a uma configuração que bloqueava a leitura do estado atual; `20260918000000203` registra ajustes de switch/IP; `20260819000000195` contém causas distintas em duas máquinas (mini-PC travado/motor em curto versus falta de rede); e `20260911000000140` registra conexões de rede e energia mal encaixadas, seguidas da retomada da operação. O caso de abstenção continua sendo a pergunta #11, sem protocolo-alvo. Esses precedentes não confirmam o diagnóstico de uma máquina atual.

O conjunto é direcionado e ainda pequeno; não demonstra representatividade estatística. A rodada lexical de referência e suas limitações estão registradas abaixo; a comparação futura deve repetir o mesmo conjunto e limite na candidata híbrida, adjudicando falsos positivos e abstenção da resposta. Nenhuma migration ou alteração remota foi feita nesta etapa.

**Rodada lexical live (2026-10-22):** as 11 perguntas foram executadas sequencialmente na ferramenta `knowledge_search` publicada em modo lexical e `limit=5`. Foram recuperados 9 dos 12 protocolos esperados nas 10 perguntas positivas (`Recall@5 = 0,750`; `MRR@5 = 0,733`). A mediana do tempo de parede da chamada via conector foi 6,840 s e o p95 observado 8,059 s; isso inclui rede/orquestração e não mede apenas o banco. Na pergunta negativa, a ferramenta retornou cinco candidatos, portanto a abstenção deve ser avaliada separadamente no comportamento de resposta. A revisão qualitativa dos títulos/trechos cobriu os 55 candidatos e apontou ruído e possíveis precedentes relevantes fora da lista adjudicada; ainda não há taxa rigorosa de falsos positivos, pois faltam leitura integral e revisão de todos os registros. A consulta #7 trouxe em #5 o protocolo `20260803000000013`, paralelo útil de erro no dashboard que não estava na lista original de esperados e não comprova recuperação espontânea. Evidência, limitações e próximos passos constam na avaliação v1. Esta é uma amostra pequena, sem repetições ou promessa de SLA; não houve escrita, importação ou alteração remota nesta rodada.

Na revisão anterior, 28 testes focados e o build passaram; `git diff --check` passou. A suíte geral `npm test` teve 9 aprovações e uma falha preexistente de texto antigo na página inicial. O estado do GitHub mais recente não mostrou checks/workflows associados à PR #18.

Quando algum item for concluído, remova-o desta lista e registre a evidência em `## Prontidão por etapa` ou no histórico apropriado.

## Navegador administrativo do banco — etapa 2 local (2026-10-21)

Implementadas duas RPCs estreitas na migration `20261021160000_admin_database_browser.sql`: catálogo do schema (colunas, chaves, índices, RLS/políticas por nome e comando, grants de roles selecionados e permissões de execução de RPCs) e prévia paginada com cursor por ID, limite máximo de 25 e campos explicitamente permitidos. `record_chunk` retorna somente metadados e não aceita prévia. Incluído rollback que remove somente as duas RPCs.

O runtime adiciona `/api/admin/database/schema` e `/api/admin/database/preview`. Ambas validam sessão ChatGPT e papel master no servidor antes de acessar Supabase; parâmetros de tabela/cursor/tamanho são allowlisted e respostas são validadas/sanitizadas. Erros retornam diagnósticos categorizados sem payload bruto. O RPC usa `service_role` server-side; a página deve explicar que esse papel ignora RLS, mantendo obrigatório o gate master. A migration `20261021160000_admin_database_browser.sql` foi aplicada pelo usuário antes da reconciliação do histórico em 2026-10-22; a consulta ao catálogo confirmou as duas funções. Nesta sessão, a migration foi registrada/aplicada novamente pelo CLI junto com as demais migrations pendentes; a lista remota confirma o histórico alinhado. Ainda não houve deploy nem teste ponta a ponta da página/rotas.

**Verificação registrada à época:** seis testes focados (quatro novos e dois existentes) passaram; `npm run build` passou e incluiu as duas rotas; `git diff --check` passou. Isso valida o contrato e o empacotamento, não a execução PostgreSQL/PostgREST. A aplicação/reconciliação posterior da migration e o teste local atual estão documentados acima.

## Navegador administrativo do banco — interface da etapa 3 (2026-10-22)

A nova rota master-only `/admin/database` exibe seletor das quatro tabelas aprovadas, metadados estruturais, constraints/relações, índices, estado RLS e nomes/comandos das políticas, grants de schema/tabela e roles autorizados a executar RPCs. Oferece prévia paginada para `source_system`, `source_record` e `knowledge_ingest_audit`; `record_chunk` permite consultar estrutura, sem carregar linhas. Inclui resumo dos gates de acesso do Site/MCP e do papel Supabase `service_role`, sem replicar usuários/tokens nem criar métricas. Um link “Banco de dados” aparece na home apenas para masters.

**Verificação local:** build reconhece `/admin/database` e ambas as rotas; seis testes focados passaram; `git diff --check` passou. A suíte de renderização também foi executada: 15 passaram e 1 falhou pela asserção preexistente de texto antigo na home (`Conecte o ChatGPT às ferramentas da sua equipe`), incompatível com o conteúdo atual já documentado; esta etapa não alterou essa asserção.

**Validação Supabase remota (2026-10-22):** o usuário aplicou a migration no projeto de ref `ywqoanfqcbcdecmkguze`. O catálogo confirmou as quatro tabelas aprovadas, sem ausências, todas com RLS habilitado; `record_chunk` está com prévia desabilitada. As duas RPCs existem com `SECURITY DEFINER` e `EXECUTE` apenas para `service_role`. `source_system` retornou três fontes; `source_record` e `knowledge_ingest_audit` retornaram zero linhas; chamada de prévia para `record_chunk` foi recusada com `unsupported table key`, como esperado. Posteriormente, o histórico CLI confirmou `20261021160000` também em Remote, após reconciliação. A verificação real das rotas HTTP/página continua pendente: não houve deploy desta branch nem chamada end-to-end via Site.

## Painel administrativo e refinamento da conexão (2026-10-20)

- A integração de status foi alinhada a `SUPABASE_SECRET_KEY` e ao endpoint real `beta.source_system`, com verificação HTTPS, medição de latência e retorno sem credenciais ou erros brutos.
- O painel master local em `mcp/movidesk/app/admin/users` reúne disponibilidade da Data API, latência, contagens de fontes/registros/trechos, importações recentes e escopos em tokens ativos por analista. Os endpoints permanecem protegidos por autenticação ChatGPT e papel master.
- A migration `20261020150000_admin_knowledge_overview.sql` cria uma RPC de leitura agregada, originalmente limitada a dez importações recentes e sem conteúdo dos trechos. A migration `20261022130000_expand_recent_imports.sql` elevou o limite para 30; ambas mantêm execução concedida apenas a `service_role`.

### Ampliação do histórico de importações no painel (2026-10-22)

A migration `20261022130000_expand_recent_imports.sql` substituiu somente `beta.get_knowledge_admin_overview()`, aumentando o limite da consulta de auditorias recentes de 10 para 30. Não alterou linhas nem outras tabelas. O `db push --dry-run` indicou exclusivamente essa migration pendente no projeto `ywqoanfqcbcdecmkguze`; o `db push` concluiu e `migration list` confirmou a versão `20261022130000` em Local e Remote. O rollback correspondente restaura o limite de 10.
- **Estado registrado à época:** painel/runtime publicados como Site versão 75 em 2026-10-20. Naquele registro a migration `20261020150000_admin_knowledge_overview.sql` estava pendente. Ela foi aplicada em 2026-10-22 junto com a busca; a conexão e os indicadores do painel ainda não foram revalidados end-to-end após o deploy.

## Protocolo do chamado na busca indexada — aplicada no Supabase (2026-10-22)

O usuário confirmou que a linha Movidesk `external_id = 5835` agora contém `attributes.protocol = 20260702000000016` e mantém 14 trechos. O campo `protocol` é o protocolo visível do chamado; `external_id` continua sendo o ID interno canônico.

A migration `20261022120000_add_movidesk_protocol_search.sql` foi aplicada no projeto Supabase `ywqoanfqcbcdecmkguze`; a lista CLI confirmou a versão `20261022120000` em Local e Remote. Ela habilita a busca exata pelo protocolo, o inclui no retorno da RPC e cria índice de expressão. O rollback restaura o contrato anterior e remove o índice. O runtime que persiste o metadado foi publicado no Site Íris MCP versão 104. Validação ponta a ponta reportada pelo usuário: a busca pelo protocolo retornou o chamado `5835`, o protocolo `20260702000000016` e a Interação 1 sobre a próxima retirada em 21/08; a busca pelo sintoma encontrou o mesmo chamado e a Interação 3, com 5 unidades, 10 dias por unidade, 50 dias e 21/08/2026. Não fiz uma nova leitura direta da linha no banco nesta etapa.

## Fontes internas

- [`README.md`](./README.md) — resumo e orientação operacional.
- [`mcp/movidesk/DOSSIER.md`](../../mcp/movidesk/DOSSIER.md) — estado do contrato MCP/OAuth e integração.
- [`docs/architecture/arquitetura-base-compartilhada-iris.md`](../../docs/architecture/arquitetura-base-compartilhada-iris.md) — requisitos e direção arquitetural.
- [`AGENTS.md`](../../AGENTS.md) — regras transversais de segurança e roteamento documental.

## Diagnóstico da resposta do catálogo (2026-10-22)

A RPC `beta.get_admin_database_schema()` pode reportar `columns: null` para índice de expressão, pois o índice não possui atributos de coluna que correspondam ao join do catálogo. O índice `source_record_movidesk_protocol_idx` é um caso concreto adicionado pela migration `20261022120000_add_movidesk_protocol_search.sql`. O runtime foi ajustado para interpretar esse campo nulo como ausência de nomes de colunas; a página mostra a descrição genérica de índice especial. Nenhuma migration ou dado remoto foi alterado nesta correção. A validação é local; a chamada autenticada à página em produção continua pendente até publicar o runtime.

## Governança transversal (2026-11-27)

Migrations e evidências Supabase seguem o fluxo geral do monorepo. Somente o agente Revisor pode mesclar PRs ou publicar o Site MCP em Produção, sempre após revisão; este componente documenta/valida o banco e não executa essas ações. Push não autoriza merge nem Produção. Fonte normativa: [`../../AGENTS.md`](../../AGENTS.md) e [`../../revisor/AGENTS.md`](../../revisor/AGENTS.md). Nenhuma migration, merge ou publicação foi executada por esta atualização documental.

## Conexão da CLI e auditoria das chaves de escopo da PR #85 — 2026-12-07

O workspace `infra/supabase` já estava vinculado ao projeto Beta `ywqoanfqcbcdecmkguze`, identificado pela CLI como Produção; a autenticação local existente foi aceita. A CLI v3.5.0 foi executada via `npx` (sem adicionar dependência ou arquivo ao repositório). `projects list --workdir infra` confirmou o vínculo, e `migration list --remote --workdir infra` confirmou as **16 versões locais/remotas alinhadas** até `20261204100000`.

Uma consulta `db query --remote --workdir infra --read-only` inspecionou somente contagens agregadas de `beta.work_process_item_revision` e `beta.work_process_proposal_change`: ambas têm **zero linhas com `client_scope_key` não nula**, zero chaves distintas, nenhuma violação do formato/tamanho da constraint e nenhum valor de chave foi retornado. Portanto, o conjunto atual não contém chaves legadas persistidas que possam colidir com a nova codificação. A consulta é um retrato do estado atual; ela não testa o runtime MCP autenticado nem garante a ausência de colisões em futuras entradas. Nenhuma migration, linha ou configuração versionada foi alterada.
