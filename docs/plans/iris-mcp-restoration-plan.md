# Plano de restauração e confiabilidade do Íris MCP

**Escopo desta execução:** restaurar as operações de conhecimento/processos que falham no deployment rotulado HML, tornar diagnóstico e erros confiáveis e validar compatibilidade nos clientes prioritários. O plano preserva as **28 ferramentas existentes**; não adiciona ferramentas novas nesta execução. Nenhum SLA será calculado sem configuração e fórmula oficiais validadas pelos analistas. ClickUp e embeddings ficam fora do escopo.

**Branch de trabalho:** `codex/iris-mcp-restoration-20261216`, PR [#177](https://github.com/gmtth/beta-all/pull/177). As sete migrations foram aplicadas e registradas no Supabase Beta de Produção em 2026-12-16. O código foi publicado em Homologação v15 e ainda não foi mesclado ou publicado em Produção. Evidências e limites no diário abaixo.

## Estado executivo

| Fase | Prioridade | Situação | Feito nesta execução | Próximo passo |
|---|---|---|---|---|
| 0 — Diagnóstico | P0 | Parcial concluída | Onda 0.1: ledger remoto e probes sintéticos confirmaram falhas sem ler conteúdo de clientes. Onda 0.2: Site HML identificado como v12/deployment `appgdep_6b21dcea7d508191bdc9354e01e5a261`; runtime declarou v1.1.0 e `environment=production`; logs de erro dos últimos 30 minutos vazios. | Repetir trace/log depois de um novo smoke e confirmar deployment/endpoint realmente usado no cliente; ausência de log não prova a causa. |
| 1 — Restaurar conhecimento/processos | P0 | Migrations aplicadas e ledger alinhado; smoke autenticado em HML v15 concluído, UAT nos clientes pendente | Onda 1.1: contratos e migrations revisados. Onda 1.2: CI e revisão aprovados. Onda operacional: sete versões aplicadas e verificadas individualmente. | Validar o runtime nos clientes e a revisão da PR antes da publicação. |
| 2 — Confiabilidade e erros | P0/P1 | Ondas 2.2a–2.2c implementadas e aprovadas no head `424181c` | Onda 2.1: leituras de conhecimento/processos distinguem falha de retorno vazio e preservam diagnóstico seguro, status, rastreamento, retryabilidade e parcialidade; rate limits preservam `Retry-After`. Onda 2.2a: backlog sinaliza sobreposição de IDs entre fontes, sem remover linhas nem combinar offsets. Onda 2.2b: resumo e busca textual explicitam limites de extração separadamente da incompletude da fonte. Onda 2.2c: métricas preservam deduplicação por ID e completude local, declarando que fontes/páginas não formam snapshot transacional. Filtros seletivos de pessoas foram revisados e preservados. | Após a Onda 3.3, retomar validação HML/cliente quando o gate de migrations da Fase 1 permitir. |
| 3 — Health check e observabilidade | P1 | Health básico/profundo implementado; Onda 3.3 parcialmente concluída | Ondas 3.1–3.2: probes RPC sem retornar dados e ambiente explícito por `IRIS_DEPLOYMENT_ENV`. Onda 3.3: auditoria confirmou que o runtime não dispõe de fonte segura/confiável para SHA de build; HML observado ainda executa health básico e não valida RPCs. Fingerprint do objeto wire completo das 28 tools passou CI #49712282961 (8/8 jobs) e revisão independente sem achados; P3 de cobertura resolvido. | Manter build SHA como não disponível até existir fonte oficial de metadados no executor/Sites; testar health profundo nos clientes após deployment autorizado. |
| 4 — Arquivos e evidências | P1 | Implementada no runtime, UAT pendente | Listagem e download de anexos existentes; vínculo ticket/hash e limite de payload registrados. | UAT binário nos dois clientes; testar arquivo grande, formatos, anexos inline e interpretação do conteúdo. |
| 5 — Métricas e inteligência operacional | P1 | Parcial; SLA bloqueado | Backlog, métricas de tickets e análise de recorrência já existem no runtime, com paginação/limites documentados. | Revisar amostra/cobertura das métricas; não calcular cumprimento de SLA até validar contrato, calendário, pausas e fórmula com analistas. |
| 6 — Conhecimento e aprendizado | P1/P2 | Parcialmente atendida no runtime | Busca lexical, recuperação de registros e propostas humanas fazem parte do sistema; o plano maior registra regras de escopo e aprovação. | Revalidar indexação/atualização depois da Fase 1; sem embeddings nesta execução. |
| 7 — Integrações futuras | P2 | Fora de escopo | Não foi identificada lacuna que justifique duplicar o conector ClickUp existente. | Reabrir só com caso de uso, owner, API autorizada e critérios de segurança/custo. |

## Fase 0 — Diagnóstico do ambiente e deployment

**Prioridade:** P0. **Tipo:** somente leitura. **Estado:** parcial concluída.

### Evidências confirmadas

- O conector identificado como HML retornou versão `1.1.0`, `environment=production` e conectividade geral saudável. `NODE_ENV=production` é modo de execução/build e não distingue Sites HML de Produção; portanto, a resposta não identificava com segurança o alvo.
- Chamadas MCP sintéticas a `knowledge_list_sources`, `knowledge_get_record`, `work_process_get` e `work_process_get_proposal` falharam por RPC indisponível. As chamadas não consultaram conteúdo real de clientes.
- A consulta read-only do ledger, com project ref explícito `ywqoanfqcbcdecmkguze`, mostrou 23 migrations alinhadas até `20261214160000` e sete versões locais `20261215100000`–`20261215160000` sem versão remota. Esse ref é a única base Beta do projeto e corresponde a Produção; HML Sites compartilha essa base, não possui Supabase isolado.
- A sondagem read-only dos logs D1 não encontrou eventos para os trace IDs consultados. A correlação por trace não foi comprovada; ausência de evento não demonstra a causa original.
- O health check anterior verificava conectividade REST e inferia disponibilidade dos módulos, sem testar cada RPC. Essa inferência podia declarar saúde funcional enquanto as ferramentas falhavam.
- Revalidação em 2026-12-16 pelo Sites: HML `appgprj_6b1d6e73142c8191b258adbbe464b01e`, versão 12, deployment `appgdep_6b21dcea7d508191bdc9354e01e5a261` (`succeeded`), fonte Sites `2f49d0ea7ba4104474a2e8e5d1288b01f3df850b`, audiência `public`; health do conector ainda reporta runtime `1.1.0`, `environment=production`. O health indica conexão Supabase online, mas não disponibilidade das RPCs.
- Smokes autenticados sintéticos em HML: `work_process_get` com UUID de fixture retornou indisponibilidade genérica; `knowledge_get_record` com ID `9223372036854775807` retornou `UPSTREAM_UNAVAILABLE`/`knowledge_store_unavailable` (trace `8bc353d9-5506-47fb-aa7c-281c11bda94a`). Não foi retornado conteúdo. A consulta de erros do Site nos 30 minutos anteriores não tinha eventos; não correlaciona sucesso do smoke nem explica a falha.
- Revisor repetiu a consulta read-only do ledger em 2026-12-16: 23 versões alinhadas até `20261214160000`; sete versões `20261215100000`–`20261215160000` ausentes no projeto `ywqoanfqcbcdecmkguze` (única Beta de Produção). Sem DDL remoto.

### Limites e aceite restante

Não afirmar que a ausência de migrations explica todos os casos sem validar cada chamada após a implantação. Para fechar a fase, registrar endpoint e projeto Sites efetivamente usados no cliente, versão/deployment/source SHA, variáveis somente por nome/presença, project ref mascarado, estado do ledger e trace/log correspondente. Nunca registrar valores de segredo, PII ou conteúdo.

## Fase 1 — Restabelecimento de conhecimento e processos

**Prioridade:** P0. **Estado:** código local corrigido; RPCs remotas ainda indisponíveis/não verificadas.

### Trabalho local feito

- Revisados integralmente as sete migrations da PR #174 e seus rollbacks. São aditivas; as ACLs restringem `EXECUTE` a `service_role` conforme os contratos existentes.
- O rollback `infra/supabase/rollback/20261215160000_report_controlled_knowledge_import.sql` restaura a RPC anterior, mantendo a coluna `outcome` e dados de auditoria. Remover a coluna apagaria evidência histórica; esse comportamento foi retirado.
- As falhas das leituras de conhecimento e processos agora retornam envelope estruturado e sanitizado. RPC ausente não é resposta vazia; ausência válida continua sendo sucesso tipado `found=false`/lista vazia.
- O health profundo verifica as assinaturas de RPC com argumentos que a validação rejeita antes de ler registros.

### Migrations e sequência de implantação

As sete versões aplicadas em 2026-12-16 foram:

1. `20261215100000_search_work_processes_v2.sql`
2. `20261215110000_read_list_work_processes.sql`
3. `20261215120000_read_work_process_proposals.sql`
4. `20261215130000_read_knowledge_record.sql`
5. `20261215140000_search_knowledge_v2.sql`
6. `20261215150000_read_knowledge_sources.sql`
7. `20261215160000_report_controlled_knowledge_import.sql`

**Execução autorizada:** após revisão e confirmação do alvo, o usuário autorizou a exceção de registro no ledger. As migrations foram executadas individualmente por SQL transacional com limites de lock e duração e registradas somente após verificação. Não houve `db push`, reset nem execução de fixtures em Produção.

### Critérios para fechar

- As sete versões aparecem no ledger remoto, com as assinaturas e ACLs esperadas.
- HML e Produção são identificadas separadamente; nenhuma consulta lê conteúdo real durante os probes.
- Smokes autenticados, com permissões mínimas e IDs sintéticos não existentes, distinguem sucesso, não encontrado, autorização negada e falha upstream para as seis ferramentas críticas de leitura.
- Verificar ferramentas: `knowledge_list_sources`, `knowledge_search`, `knowledge_get_record`, `work_process_search`, `work_process_get`, `work_process_list`, `work_process_get_proposal` e `work_process_list_proposals`.

## Fase 2 — Confiabilidade, integridade e erros

**Prioridade:** P0/P1. **Estado:** parte do contrato de erro está localmente corrigida; revisão dos demais comportamentos é pendente.

- Reproduzir interseção/deduplicação de `/tickets` e `/tickets/past`, entre páginas e sob alterações concorrentes, somente com fixtures. Definir ID canônico/precedência ou sinalizar ambiguidade; duas fontes e offsets separados não formam snapshot atômico.
- Revisar métricas para declarar população, período, timezone, offsets, deduplicação local, limite de paginação e cobertura. Não chamar agregados de páginas incompletas de totais globais.
- Reproduzir resumo incompleto e texto truncado em busca; manter separadas cobertura da fonte, evidência e confiança de interpretação.
- Revalidar filtros seletivos de pessoas (nome/e-mail/profileType/OData) com documentação e contratos; preservar a recusa de listagem ampla.
- Consolidar e testar o envelope comum de erros, sem quebrar contratos MCP já consumidos. `isError=true` e ausência normal permanecem estados distintos.
- Erros HTTP/MCP, negócio e upstream devem ter origem/código diferentes; timeout e 429 devem manter retry/intervalo seguro; processamentos parciais declaram parcialidade e possíveis efeitos colaterais.

## Fase 3 — Comunicação MCP, health check e observabilidade

**Prioridade:** P1. **Estado:** health check funcional implementado localmente; metadata de build/catálogo e validação nos clientes pendentes.

- `iris_health_check` tem `depth=basic|deep`. `deep` valida conectividade e RPCs essenciais sem retornar conteúdo; `basic` nunca declara saúde integral. Falha essencial torna o agregado `degraded` e a operação correspondente indisponível.
- Ambiente é derivado apenas do `IRIS_DEPLOYMENT_ENV` allowlisted (`homologation`, `production`, `development`). `NODE_ENV` não é usado como ambiente de deployment; variável ausente/inválida retorna `unknown`.
- Próxima auditoria: identificar deployment/build/commit e versão de contrato/catálogo sem depender de segredo; verificar latência, sanitização, autorização efetiva e resposta nos protocolos moderno e legado.
- Inventariar se a CI já mantém baseline de contrato das 28 tools. Somente adicionar artefato gerado se não houver cobertura equivalente; comparar nome, args, output, scopes, annotations e capabilities, sem criar ferramenta.
- Verificar `tools/list_changed`/notificações somente se resolver um problema real nos clientes Codex Windows/ChatGPT Web. Não adicionar Resources/Prompts que dupliquem as descrições atuais.

## Fase 4 — Recuperação de arquivos e evidências

**Prioridade:** P1. **Estado:** tools de listagem/download estão no runtime; entrega/interpretação no cliente não foi homologada.

- UAT nos dois clientes prioritários para bytes binários e arquivos representativos. Separar: anexo listado, autorizado, baixado pelo Worker, entregue ao cliente e interpretado pelo modelo.
- Testar anexos convencionais e referências/imagens inline em HTML sintético, incluindo imagem real, assinatura e URL externa. Nunca seguir URL arbitrária do conteúdo do ticket.
- Verificar limite, MIME por conteúdo quando disponível, timeout, redirect/SSRF, arquivo indisponível, formato corrompido e URL expirada. Respeitar o limite atual de payload de 10 MiB e o limite upstream; não prometer suporte não observado.
- Rollback: desabilitar apenas o caminho novo/inline sem remover a listagem nem `movidesk_get_attachment`.

## Fase 5 — Métricas e inteligência operacional

**Prioridade:** P1. **Estado:** backlog/métricas/recorrência existem; métricas de SLA dependem de validação humana.

- Revisar campos/endpoints, rate limits, paginação e cobertura das métricas existentes. Separar eventos (criação/resolução/fechamento) de fotografia atual (backlog/aging); não reconstruir histórico de status não fornecido.
- Documentar UTC ou converter para `America/Sao_Paulo` explicitamente, com intervalo inclusivo/exclusivo.
- SLA permanece bloqueado até identificar configuração efetiva e obter validação dos analistas sobre contrato/regra, calendário/feriados, horas úteis/corridas, pausas, população e exclusões. Não inferir fórmula nem rotular conformidade.
- Percentis, satisfação, FCR, reaberturas e histórico por responsável só são propostas após confirmar origem e completude dos campos.

## Fase 6 — Conhecimento e aprendizado organizacional

**Prioridade:** P1/P2. **Estado:** capacidades atuais já incluem índice lexical, busca, recuperação de registros e aprovação humana; revalidação depende da Fase 1.

- Após restaurar as RPCs, testar atualização incremental, dedupe, remoção, reindexação, origem/data e classificação/escopo, com fixtures sintéticas e evidência rastreável.
- Medir qualidade lexical antes de discutir embeddings. Embeddings não serão introduzidos nesta execução; qualquer decisão futura requer custo, privacidade, armazenamento, avaliação qualitativa, reindexação e rollback.
- Manter idempotência e aprovação humana; feedback/hipóteses não viram fatos ou regras sem análise e aprovação.

## Fase 7 — Integrações futuras

**Prioridade:** P2. **Estado:** fora de escopo.

- ClickUp: consultar o conector já disponível e seus dados indexados antes de propor qualquer consulta em tempo real. Sem sobreposição desnecessária.
- Telescope, CenciHub e logs: exigir caso de uso, owner, API autorizada, permissões mínimas, custo, fallback e limites de retenção antes de propor ferramenta.
- Nenhuma tool ou integração nova está autorizada por este plano.

## Estratégia comum de validação e entrega

- Fixtures sintéticas primeiro; integração PostgREST e pgTAP apenas em Supabase efêmero.
- Contratos MCP via `tools/list` e `tools/call` moderno/legado; verificar OAuth/scope, paginação, vazio, timeout, 429, resposta malformada, isolamento, parcialidade e não exposição de conteúdo/segredos.
- UAT real em Codex no Windows e ChatGPT Web; tasks/resources binários não contam como suportados sem teste no cliente. Não declarar disponibilidade apenas porque há código ou deployment.
- Cada onda: reconciliar `main`; implementar o menor delta; atualizar plano e dossiers; typecheck/build/testes/CI; revisão independente; homologação após autorização; produção somente pelo Revisor em SHA integrado e aprovado.
- Rollback de código preserva dados. Rollback de migration precisa restaurar a RPC sem apagar auditoria; usar expansão/contração quando necessário.

## Diário de execução

### 2026-12-15/16 — Fase 0 parcial; Fase 1 e Fase 3 em andamento

**Fase principal:** Fase 1/Onda 1.1 — auditoria local das RPCs/contratos e revisão das migrations, concluída localmente. **Frente paralela:** Fase 3/Ondas 3.1–3.2 — health profundo e ambiente explícito, implementadas localmente.

**Feito:** leitura read-only confirmou sete migrations locais ausentes no único ledger Supabase; probes MCP reproduziram falha nas operações de conhecimento/processos; log D1 não localizou os trace IDs consultados; revisão integral das sete migrations/rollbacks; health check aprofundado e envelopes de erro corrigidos localmente; rate limit de processos passou a preservar `Retry-After`; rollback da importação retém `outcome` e histórico; ambiente do health check corrigido para não confundir `NODE_ENV` com HML/Produção.

**Validação local:** `npm run typecheck`; suíte TypeScript: 373 aprovados, 1 teste opcional ignorado; `npm test` (build e renderização 25/25); `npm run validate:semantic-catalog`; `git diff --check`. Lint focado aponta 10 `no-explicit-any` preexistentes em arquivos antigos de conhecimento; nenhum lint novo reportado nas linhas alteradas.

**Próximo passo:** Fase 1/Onda 1.2 — CI da PR #177 passou 12/12 em 2026-12-16: Analyze (3), CodeQL, scripts multiplataforma, lint de workflows, MCP v2, testes Node/build/typecheck, catálogo do plugin, Supabase migrations/pgTAP isolado, integração MCP/Supabase e regressão browser. Aguardar revisão independente e corrigir achados, se houver. Após esses gates, avançar somente com a etapa manual SQL Editor, uma migration de cada vez; então Fase 1/Onda 1.3 — ledger read-only e probes/smokes autenticados sintéticos.

**Falta:** Fase 0 não tem contagem fechada de evidências de cliente/log; Fase 1 aguarda revisão independente e, depois, aplicação manual das 7 migrations e validação operacional; Fase 2 requer auditoria dos casos adjacentes; Fase 3 requer revisão dos metadados de build/catálogo e UAT nos clientes; Fase 4 requer UAT em 2 clientes; Fase 5 mantém 1 decisão humana bloqueante para SLA; Fases 6 e 7 permanecem dependentes/fora do escopo após restauração.

### 2026-12-16 — Fase 1/Onda 1.2 — CI concluído

**Feito:** os 12 checks da PR #177 passaram no head `2c2b5f21530e58568afc1b0a8e8140daae8b37bb`: Analyze (actions, JavaScript/TypeScript e Python), CodeQL, regressões de scripts multiplataforma, lint de workflows, MCP v2, Node/testes/build/typecheck, validação do catálogo do plugin, migrations/pgTAP em banco isolado, integração MCP/Supabase e regressão browser de administração de processos.

**Próximo:** revisão independente da PR #177; atender observações antes de qualquer integração. Se aprovada, confirmar o alvo Supabase por project ref e seguir a sequência manual de migrations no SQL Editor, uma por vez, com conferência read-only do ledger.

**Falta naquele head:** a revisão ainda não havia sido registrada quando o primeiro CI 12/12 terminou. A revisão posterior do head `5b187ba` encontrou o bloqueador P2 descrito no registro abaixo. Nenhuma migration foi aplicada remotamente, nenhum smoke autenticado pós-migration foi executado e nenhum Site foi publicado. O CI verde comprova os jobs automatizados, não a disponibilidade do deployment nem a causa operacional original.

### 2026-12-16 — Fase 1/Onda 1.2 concluída; Fase 2/Ondas 2.2a–2.2c aprovadas

**Fase:** Fase 2 — confiabilidade, integridade e erros. **Ondas:** 2.2a (sobreposição do backlog), 2.2b (truncamento da extração) e 2.2c (limites das métricas).

**Feito:** o head documental `52d5a30` recebeu CI verde 12/12 e confirmação do Revisor de que o P3 foi encerrado; não houve merge, deploy ou migration. No código local, `movidesk_get_backlog` acrescenta `cross_source_duplicate_count`, mantém as duas páginas intactas e avisa no texto quando um ID aparece em ambas. `movidesk_summarize_ticket` acrescenta `truncated` para limites de 500 caracteres/20 itens, sem misturar isso com `incomplete` (cobertura da fonte); `movidesk_search_ticket_content` acrescenta `matchedTextTruncated` por resultado. A auditoria das métricas confirmou deduplicação de IDs repetidos nas páginas lidas, offsets independentes e completude observada; contrato/descrição agora explicitam que fontes/páginas distintas não formam snapshot transacional e podem mudar durante a paginação. Os filtros seletivos de pessoas foram auditados: nome usa igualdade exata nos campos documentados, e-mail/ID/profileType/filtro OData são critérios seletivos; `active` sozinho é recusado para evitar listagem ampla. Testes focados: backlog/caracterização 62/62, resumo/conteúdo + caracterização 80/80, métricas 5/5; suíte padrão sequencial 260/260; build/render 25/25, typecheck e catálogo semântico passaram.

**Próximo:** retomar os gates operacionais da Fase 1 e as validações em Codex Windows/ChatGPT Web, depois da CI/revisão da Onda 3.3.

**Falta:** Revisor aprovou as Ondas 2.2a–2.2c no head `424181c` e CI 12/12 passou; portanto não estão mais pendentes. UAT Codex Windows/ChatGPT Web, merge, implantação das sete migrations no Supabase compartilhado e smokes pós-migration ainda não ocorreram. Não executar SLA sem configuração/regra aprovada.

### 2026-12-16 — Fase 3/Onda 3.3 — identidade de build e baseline de catálogo

**Fase:** Fase 3 — comunicação MCP e observabilidade. **Onda:** 3.3 — metadados de implantação e contrato do catálogo.

**Feito:** auditoria mostrou que `MCP_SERVER_INFO` publica apenas versão `1.1.0` e que o health check não recebe SHA de build/commit; não inventei fonte nem acrescentei variável sem pipeline que a preencha. O teste Streamable HTTP existente verifica 28 ferramentas, schemas, scopes, annotations e alinhamento do wire, mas não fixava hash de baseline. Acrescentei fingerprint SHA-256 canônico, independente de locale, do objeto wire completo das 28 ferramentas, cobrindo propriedades atuais e futuras. Smoke somente de health pelo conector HML retornou trace `3d626526-b9aa-4c81-b77c-482d9c065a26`, runtime `1.1.0`/`environment=production`, Movidesk e Supabase online e módulos de conhecimento/processos apenas `dependency_available` (`supabase_connection_only`); portanto esse health não comprovou RPCs nem identificou HML. Não consultou tickets nem conteúdo de clientes. O Revisor encontrou e apontou P3 no primeiro delta; corrigi a cobertura para incluir todos os campos wire. No head `ad62e5e0a7c2ce97392f091343e0c2d85aa26fde`, não encontrou novos achados e CI #49712282961 passou 8/8 jobs.

**Próximo:** retomar os gates operacionais da Fase 1 e as validações nos clientes prioritários; acompanhar fonte oficial de metadados de build quando disponível.

**Validação local (2026-12-16):** fingerprint wire focado passou; suíte sequencial 260/260, typecheck, build/render 25/25, catálogo semântico e `git diff --check` passaram. CI e revisão correspondentes ainda não foram executadas. O build apresenta avisos existentes de Vite/rolldown sobre imports e sourcemaps; não houve falha de build.

**Falta:** build SHA permanece indisponível; health profundo wire/cliente e UAT Codex Windows/ChatGPT Web seguem pendentes. Fase 1 continua bloqueada pela aplicação manual das sete migrations no Supabase compartilhado, uma por vez, e smokes após cada etapa; não houve DDL, merge ou publicação. Nenhuma validação de SLA sem regra aprovada.

### 2026-12-16 — Fase 0/Onda 0.2 e correções da revisão da PR #177

**Feito:** Revisor analisou independentemente o head `5b187ba` e bloqueou merge por P2: leituras retornavam `UPSTREAM_UNAVAILABLE` com `retryable=true` para RPC/configuração ausente. Corrigi conhecimento e processos para classificar retryabilidade pelo diagnóstico; testes confirmam `false` para `rpc_not_found` e `configuration_missing`, mantendo retry para rate limit/timeout. O Revisor confirmou novamente, somente leitura, as sete migrations ausentes do ledger. Também troquei o probe `get_work_process_proposal_v1` de UUID nulo para texto UUID inválido, que PostgREST rejeita com `22P02` antes de chamar a RPC; esse código é reconhecido como evidência de RPC existente, e uma regressão garante o argumento e o estado do health check.

**Validação local:** dependências instaladas com `npm ci` no componente sem alterar versões do lockfile; testes focados de conhecimento/processos passaram 59/59; suíte TypeScript completa 376 passou, 0 falhou, 1 opcional ignorado; `npm run typecheck`, build/render (25/25), catálogo semântico e `git diff --check` passaram. Após o hardening adicional, `health-tools.test.ts` passou 6/6 e typecheck/diff-check passaram novamente. `npm ci` informou nove vulnerabilidades moderadas e avisos de pacotes deprecated; não apliquei atualização automática.

**Próximo:** enviar o head corrigido e dossiers reconciliados à mesma PR #177; aguardar CI integral e nova revisão do Revisor. Corrigir qualquer achado antes de integração. Só após os gates, iniciar a aplicação manual das migrations, guiada e uma por vez, no SQL Editor do projeto explicitamente confirmado.

**Falta:** o Revisor aprovou o código no head `52dbdab`; o P3 documental foi corrigido nesta atualização, que também dispara nova execução de checks. O runtime não mudou desde o head aprovado. Sete migrations continuam ausentes e nenhuma foi aplicada. Ainda faltam ledger/smokes pós-migration, UAT Codex Windows e ChatGPT Web, fases 2–7 conforme os gates deste plano; SLA permanece bloqueado por decisão/regra humana.

### 2026-12-16 — Fase 1/Onda operacional — sete migrations aplicadas

**Feito:** no projeto Beta de Produção `ywqoanfqcbcdecmkguze`, as versões `20261215100000` a `20261215160000` foram executadas em ordem, com `lock_timeout=3s` e `statement_timeout=60s` locais à transação. Após cada execução foram conferidos catálogo, assinaturas, `SECURITY DEFINER`, `search_path=pg_catalog` e grants exclusivos de `service_role` entre os papéis de aplicação. Os índices da primeira versão estavam válidos e a última preservou o histórico de auditoria. Com autorização expressa, o ledger foi registrado após cada verificação. A listagem final confirmou 30/30 versões alinhadas.

**Validação:** em transação somente leitura com papel `service_role`, as RPCs de leitura responderam para IDs sintéticos, listagens e busca sem correspondência. Pelo conector HML, busca de processos e conhecimento, listagem de processos, consulta de proposta inexistente e consulta de registro inexistente responderam. A listagem de fontes e a de propostas responderam com parâmetros padrão, mas chamadas com limite 1 ou status all, respectivamente, falharam no conector. O banco aceitou os parâmetros equivalentes na sondagem SQL. A origem dessa divergência no cliente/runtime permanece aberta.

**Próximo:** reproduzir a divergência no runtime e validar os contratos publicados nos dois clientes prioritários. A aplicação de SQL não publica a PR nem comprova UAT. Nenhum dado de negócio foi alterado pela sondagem.

### 2026-12-16 — Fase 1/Onda operacional — paginação e propostas

**Feito:** identificada divergência reproduzível entre a RPC de fontes, que retorna no máximo o limite solicitado e sinaliza continuidade em `has_more`, e o adaptador, que exigia uma linha adicional. A validação local agora aceita a página limitada e rejeita tamanhos incompatíveis. O teste foi ajustado para refletir o contrato SQL real.

**Propostas:** o conector retornou `Instances of "undefined" type are not supported` para filtros com propostas existentes. O mapeador local passou a omitir propriedades opcionais indefinidas. Um teste verifica compatibilidade com serialização JSON. A origem exata do erro do conector continua sem confirmação, pois JSON já omite propriedades indefinidas.

**Validação:** 379 testes passaram, 1 opcional foi ignorado, typecheck e catálogo passaram, build e 25 testes de renderização passaram. A alteração de código ainda não está publicada. Não houve novo DDL.

**Próximo:** validar as duas listagens e a continuação de páginas no runtime atualizado em clientes autorizados, quando houver publicação em Homologação. Se a falha de propostas persistir, capturar o erro do transporte MCP e comparar com o adaptador do cliente.

### 2026-12-16 — Fase 1/Onda operacional — Homologação v15

**Feito:** o Site de Homologação recebeu a versão 15, fonte Sites `b5795752a315c7be25fc37c207aebce026f33fd4`, deployment `appgdep_6b226a3b56588191afb5ec8bd1e03802` com estado succeeded. O código do monorepo está no commit `b4cefbd12134b71d58f29bff32ceac997fed69ae`. A audiência pública foi preservada. A variável `IRIS_DEPLOYMENT_ENV=homologation` foi cadastrada apenas nesse Site, revisão 11.

A v13 revelou uma falha no contrato do health profundo e uma resposta de erro para processo inexistente. A v14 corrigiu ambas. A verificação de todas as páginas de propostas revelou repetição de cursor causada pela perda de microssegundos na conversão JavaScript. A v15 preserva o timestamp original do banco no cursor. Consulta agregada somente leitura confirmou oito propostas com precisão superior a milissegundos.

**Validação:** no conector HML, health profundo saudável, ambiente homologation e módulos de conhecimento e processos online. Fontes percorreram quatro páginas e propostas oito páginas, sem duplicação e com complete=true. Processo inexistente retornou found=false e complete=true. A suíte anterior ao ajuste final passou 380 testes e ignorou um opcional; o teste focal de precisão e typecheck passaram após o ajuste. O build do pacote Sites passou.

**Limites:** a validação pelo conector HML confirma essas chamadas. A UAT dedicada em Codex Windows e ChatGPT Web continua pendente. Produção Sites não foi alterada e a PR permanece sem merge.

### 2026-12-16 — Validação aprofundada em HML e CI

A validação direta do conector HML confirmou saúde profunda saudável, leitura e paginação de conhecimento, processos e propostas, respostas distintas para ausência e cursor inválido, e 404 não retentável para chamado inexistente. Foram verificadas métricas de 30/60/90 dias, backlog, recorrência e recuperação de anexos PDF, PNG e MP4 como recursos MCP. Os arquivos foram entregues como recursos, sem comprovação de interpretação visual pelo cliente. Não foram encontrados DOCX/XLSX na amostra de 24 chamados. Descoberta HTTP, OAuth metadata, catálogo de 28 ferramentas, prompts e templates responderam; o fluxo legado de inicialização também respondeu.

Dois problemas P1 foram reproduzidos nas métricas e permanecem para uma onda de correção da Fase 2/5

- Agrupar por analista ou cliente falhou com HTTP 400 do Movidesk em consultas válidas. O adaptador usa caminhos aninhados em $select; uma sondagem com os objetos em $select e projeção por $expand respondeu. Corrigir a projeção e validar o contrato upstream com regressão.
- Ao terminar uma fonte antes da outra, a paginação pode repetir a página final da fonte concluída. Em uma coleta de 60 dias, a última chamada repetiu 65 registros históricos. O contador de conclusão não garante soma global correta. Definir estado de conclusão por fonte, testar fontes com comprimentos diferentes e deduplicação entre páginas/fontes. A origem não oferece snapshot transacional.

A suíte local TypeScript passou com 380 testes e um opcional ignorado, além de typecheck, build/render 25/25, catálogo semântico e testes de scripts e plugin. O teste local isolado do spike falhou por dependência ausente; o mesmo componente passou 5/5 no CI. O CI #49777620394 passou 8/8, incluindo PostgREST isolado e pgTAP com 170 asserções. Esses resultados correspondem ao head anterior à atualização documental.

O conector foi exercitado no Codex. ChatGPT Web abriu sem sessão autenticada, portanto o UAT nesse cliente continua pendente. Não foram executadas escritas na base compartilhada HML/Produção, nem deploy ou migrações nesta validação. SLA depende de regras e calendários aprovados.

### 2026-12-16 — Fase 2/5, onda de correção das métricas

Corrigida localmente a projeção de responsável/cliente para usar objetos em $select e campos em $expand, formato aceito na sondagem HML. A paginação passou a combinar as fontes por ID descendente, consumindo apenas a fronteira comum e excluindo sobreposição entre páginas para fontes estáveis. O campo next reúne offsets e indicadores de fontes concluídas; envie todos esses campos na próxima chamada. Quando o teto de offset impede continuar, next é null e os indicadores de limite permanecem ativos. A origem não fornece snapshot transacional, portanto alterações concorrentes ainda podem afetar a cobertura.

Regressões cobrem projeção, fontes concluídas, sobreposição entre páginas, ordenação inválida e conjuntos sintéticos variados. O contrato MCP recebeu campos aditivos e o fingerprint do catálogo foi atualizado. A correção ainda requer publicação explícita em HML e smoke do runtime atualizado para comprovar o comportamento ponta a ponta. Não houve alteração de banco ou publicação nesta onda.

### 2026-12-16 — Fase 2/5, validação da correção em HML v16

Publicado o código `9c6c0b8` no Site de Homologação, fonte `5248a3433081a12fc0809d7efa8451699727d8a2`, deployment `appgdep_6b2307c76e548191a0d119ecbf7062d2` succeeded. O health autenticado está saudável. Consultas reais por analista e cliente responderam sem HTTP 400; a continuação e a marcação de fonte concluída responderam conforme o contrato. A garantia de deduplicação entre páginas para fontes estáveis é coberta pelos testes sintéticos. Não houve publicação em Produção nem alteração de banco nesta onda. UAT autenticado no ChatGPT Web permanece pendente.

### 2026-12-16 — Rodada Codex pelo MCP HML v16

Foram exercitadas as 25 ferramentas de leitura do catálogo de 28. As três operações de escrita ficaram fora da rodada por compartilharem a base com Produção. Health profundo saudável; health básico degradado por desenho. Busca, detalhe e paginação de conhecimento/processos/propostas responderam, assim como tickets, anexos, classificação, recorrência e backlog. O anexo foi entregue como recurso MCP, sem comprovação de interpretação visual. Ausência válida e entradas/cursor inválidos foram diferenciados. Métricas por analista e cliente passaram. Para 15/12, quatro páginas de métricas com top=3 somaram 11 tickets, igual à consulta única completa. Consultas de 30/60/90 dias permaneceram parciais e sinalizaram continuação.

Achados reproduzidos em HML

- Pessoas com retorno padrão falhou na validação do schema quando corporateName veio nulo. Com select=id,businessName a consulta por nome e ID respondeu. Revisar campos anuláveis do contrato e testar respostas reais sanitizadas.
- Serviços com retorno padrão falhou quando parentServiceId veio nulo. Com select=id,name a consulta por nome e o filtro parcial contains(name,...) responderam. Revisar nulabilidade e regressões.
- Serviço por id e filtro active=false retornaram HTTP 400. Com projeção e filtro OData explícito de ID/booleano houve sucesso. O proxy monta valores de filtros tipados entre aspas; revisar serialização por tipo e validar na API.
- A consulta de pessoa com filtro numérico id eq N retornou HTTP 400; a entrada id com projeção funcionou. Confirmar o tipo aceito pela origem antes de alterar esse filtro.

Próxima onda recomendada — corrigir contratos e serialização de filtros de pessoas/serviços com regressões, preservar filtros seletivos e validar em HML. ChatGPT Web e operações de escrita continuam sem validação nesta rodada. Nenhuma alteração de runtime ou banco foi feita.

### 2026-12-16 — Fase 2/3, onda de contrato e observabilidade de métricas

Pedido recebido após validação no ChatGPT Web. O runtime local já aceita current_done e historical_done com padrão false; a descoberta pelo cliente precisa ser comprovada no catálogo wire. O relato de cache ou divergência de catálogo permanece hipótese até comparar o manifesto consumido.

Plano de execução
1. Verificar schema wire moderno e legado, explicitar os quatro campos de next na descrição e testar defaults e aceitação no runtime.
2. Acrescentar traceId e diagnóstico sanitizado por fonte, distinguindo consulta, fonte concluída e ausência de tentativa. Propagar somente status e cabeçalhos numéricos permitidos do upstream, latência e contagem observadas. Preservar respostas e erros existentes.
3. Testar conclusão natural, flags, deduplicação, limites, falhas HTTP/rate limit, telemetria ausente e catálogo. Rodar suíte, typecheck e build. Validar ChatGPT Web após publicação autorizada.

Escopo restrito a movidesk_get_ticket_metrics, caminho HTTP necessário, testes e documentação. Sem banco, migração ou publicação nesta etapa. Rollback pelo commit anterior, preservando o contrato existente.

### 2026-12-16 — Resultado da onda de contrato e observabilidade de métricas

Concluída localmente. O runtime e o catálogo já declaravam os booleanos current_done e historical_done com padrão false. A descrição agora nomeia os quatro campos de next e orienta manter os filtros. Testes de tools/list moderno e legado verificam tipo, padrão e descrição, e o fingerprint do catálogo foi atualizado após revisão da mudança.

As respostas incluem traceId e diagnostics por fonte com estado, contagem de tentativas, status upstream/proxy, latência e limites numéricos quando fornecidos. A latência inclui o caminho interno. Fontes concluídas são ignoradas. Cabeçalhos não permitidos e valores inválidos não são expostos. Corrigida a propagação de Headers nas respostas JSON e a interpretação de Retry-After ausente. O identificador retornado é registrado na auditoria do servidor.

Evidências locais: TypeScript 387 aprovados, 1 ignorado, 0 falhas; teste opcional de persistência PostgREST ignorado por falta do ambiente dedicado. Build e 25 testes de renderização passaram. Typecheck e catálogo semântico passaram. Lint global falhou com 37 erros e 2 avisos preexistentes. Nos arquivos alterados com erros, as contagens anteriores e atuais são iguais. Não houve deploy nem teste novo no ChatGPT Web. A validação nesse cliente depende de publicar e atualizar o catálogo do conector. Não houve alteração de banco ou migração.

Próximo passo: publicar em homologação quando autorizado e repetir a descoberta e a paginação no ChatGPT Web, conferindo traceId e diagnósticos com dados autorizados.

### 2026-12-16 — Publicação da onda de métricas em homologação

PR #177 integrada em main a644ff0. CI e CodeQL passaram. Homologação v17 publicada com sucesso, conforme [registro Sites](../components/sites.md). O catálogo público confirmou os quatro campos de next, os padrões booleanos e os novos schemas de diagnóstico. O smoke autenticado no Codex confirmou health e métricas, inclusive zero requisições com ambas as fontes concluídas. A validação autenticada no ChatGPT Web permanece pendente. Produção não foi publicada.

### 2026-12-16 — Verificação do catálogo do conector HML

O catálogo HTTP da HML v17 inclui as flags nos transportes moderno e legado. O registro do app observado no Codex omite as flags, em concordância com o relato do ChatGPT Web. A causa interna da defasagem não foi comprovada. O procedimento de Refresh do app e a validação em chat novo estão registrados no [dossier MCP](../../mcp/movidesk/DOSSIER.md). Não houve novo deployment, mudança de OAuth ou alteração de banco. A validação Web permanece pendente.

### 2026-12-17 — Fase de correção de contratos de pessoas e serviços

Escopo da PR #179 — registrar a validação Web do catálogo, reproduzir em testes sintéticos a nulabilidade e a serialização de filtros de serviços, aplicar somente o patch comprovado e executar testes de contrato. A PR #180 pertence ao Revisor e permanece intocada. Sem merge, deploy, alterações de OAuth, banco ou escrita no Movidesk.

Evidência Web fornecida por Matheus — após Refresh, chat novo expôs current_done e historical_done. Ambas true retornaram complete=true, skipped_done e zero requisições nas duas fontes, traceId 965c3e80-bf53-45cc-9d07-e7e00266bcd0. [Conversa](https://chatgpt.com/c/6b239f7f-c680-83e8-a33c-a0949576a8a4). O item Web do catálogo está validado. A descoberta no Codex Windows será verificada separadamente.

Reprodução somente leitura na HML v17 — id sintético de serviço, isolado ou com active=false, retornou HTTP 400. O filtro OData id eq 0 and isActive eq false retornou lista vazia com sucesso. A leitura do código mostra serialização de todos os campos entre aspas e schemas de saída sem os dois campos anuláveis. Os testes locais usarão apenas dados sintéticos. Aceite — null preservado no contrato MCP, filtros tipados e busca vazia diferenciada de erro.


### 2026-12-17 — Fase de correção de contratos, onda pessoas e serviços

A descoberta no Codex disponibiliza current_done e historical_done no schema de entrada de movidesk_get_ticket_metrics. A chamada autenticada em HML v17 com ambas true retornou complete=true, next=null, skipped_done e requestCount=0 para as duas fontes, traceId 3b3234bb-099f-4e66-9147-a469268027a2. A validação Web informada por Matheus também concluiu após Refresh, traceId 965c3e80-bf53-45cc-9d07-e7e00266bcd0, [chat](https://chatgpt.com/c/6b239f7f-c680-83e8-a33c-a0949576a8a4). O item de descoberta Web está encerrado, sem nova publicação.

Na HML v17, filtros diretos de serviço por ID sintético e active=false falharam com HTTP 400. Um filtro OData tipado equivalente retornou lista vazia com sucesso. A correção local serializa ID numérico e isActive booleano sem aspas para serviços. Os schemas de saída agora aceitam corporateName e parentServiceId nulos. O catálogo do Codex foi inspecionado separadamente e expõe as ferramentas de pessoas e serviços. A saída atual de HML ainda exige a correção proposta para os campos nulos e filtros diretos.

Os testes sintéticos verificam valores nulos no MCP, schema wire, serialização OData e consulta pelo caminho OAuth/MCP/proxy com lista vazia. Suíte MCP local com 390 aprovados e 1 opcional ignorado, sem falhas. Typecheck, catálogo semântico, build e 25 testes de renderização passaram. Fingerprint atualizado para a alteração aditiva dos dois campos de saída. Sem alterações de banco, OAuth ou Produção, sem escrita no Movidesk, merge ou deploy. A validação funcional da correção em HML dependerá de publicação autorizada posterior.


### 2026-12-17 — Revisão da PR #179, complemento de pessoas

O Revisor identificou que a serialização tipada de atividade cobria somente serviços. Em HML, a consulta somente leitura com ID sintético e active=false retornou HTTP 400. O filtro equivalente com ID textual entre aspas e isActive false sem aspas retornou lista vazia com sucesso. A [documentação de pessoas do Movidesk](https://atendimento.movidesk.com/kb/pt-br/article/189/movidesk-person-api) define o ID como string alfanumérica.

O ajuste preserva IDs de pessoas como strings e serializa isActive como booleano para pessoas e serviços. Testes sintéticos cobrem o caminho OAuth/MCP/proxy até a requisição HTTP simulada, corporateName nulo, lista vazia e erro HTTP distinto de ausência. A regressão de serviços permanece coberta. Nenhuma mudança de OAuth, banco ou Produção, sem escrita no Movidesk, merge ou deploy. A publicação em HML e a validação da versão corrigida continuam pendentes da coordenação de revisão.

Validação local desta revisão — typecheck aprovado, suíte MCP com 392 aprovados, 1 opcional ignorado e nenhuma falha. O teste de integração sintético verifica o filtro enviado e diferencia sucesso vazio de HTTP 400.
