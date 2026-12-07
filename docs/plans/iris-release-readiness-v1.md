# Íris — relatório de prontidão para homologação e release v1

**Data:** 2026-12-02
**Fase:** 11 — preparação local parcial
**Veredito:** `partial`; não elegível para release ou distribuição.

## Baseline e comparação

| Ponto | Revisão/escopo | Resultado |
|---|---|---|
| Base de comparação | `main` / base da PR #75: `aaff401cbf7de133b7a3ebc671527b76c0407206` | Revisão local limpa e testada em worktree temporária; removida após a execução. |
| Testes comuns | `tests/test_movidesk_report.py` no baseline e no candidato | `3/3` passaram em ambos; não houve diferença observada nesse conjunto comum. |
| Suíte completa do baseline | Descoberta em `plugins/iris/tests` na revisão-base | `3/3` passaram. A suíte aumentou durante as fases; os novos testes não existiam na base, portanto os totais não são comparáveis diretamente. |
| Suíte completa do candidato | `python -m unittest discover -s tests` | `29/29` passaram, incluindo os testes de protocolo, ClickUp, identidade e compatibilidade adicionados durante o plano. |
| Skills e roteamento | Validadores documentados em `plugins/iris/AGENTS.md` | Skills: `21/21`, links do protocolo `21/21`, marcadores de identidade `5`; roteamento: `26` cenários, `20` skills especializadas, `2` transições; sem erros. |
| Catálogo comportamental | `validate_iris_identity_cases.py` | Catálogo estrutural válido, `10/10` casos `not_run`, gate `not_assessed`; nenhum comportamento foi homologado. |
| Manifestos e assets | JSON dos manifestos e verificação estática dos caminhos | JSON válido; `21` skills e `42` caminhos de ícone sem erros; ícone/logo do manifesto existem e são relativos. Isto não valida o schema YAML nem o renderizador do cliente. |
| Diff | Comparação contra a revisão anterior desta branch, reconhecendo CRLF | `git diff --check` passou. Worktree sincronizada e limpa após o commit. |

## Itens não verificados

| Critério | Estado | Motivo / evidência necessária |
|---|---|---|
| Parsing/schema oficial de YAML | `not_run` | PyYAML/validador YAML não está instalado. Não foi instalada dependência; os validadores locais verificam apenas estrutura textual selecionada. |
| Geração de pacote de homologação | `not_run` | Não há comando de empacotamento documentado disponível nesta máquina. A fonte do pacote é o diretório `plugins/iris/`; não foi criado ZIP por ferramenta improvisada. |
| Instalação nova e atualização de `1.0.29` para o candidato `1.0.33` | `not_run` | Requer cliente/workspace de homologação acessível. |
| Coexistência de versões | `not_run` | Mesmo identificador técnico `iris`; não presumir suporte a instalações paralelas sem teste/documentação do cliente. |
| Nome exibido, cartão “Skills acionadas” e invocação `$iris` | `not_run` | Não houve renderização nem chamada no cliente. |
| MCP, OAuth, permissões e reconexão | `not_run` | Nenhuma sessão/conexão remota foi acionada; configuração estática preserva host e scopes. |
| Rollback real após atualização | `not_run` | Procedimento está descrito em [`iris-migration-compatibility-v1.md`](./iris-migration-compatibility-v1.md), mas depende da instalação de homologação. |
| Sincronização do marketplace e Produção | `not_run` | PR #75 continua rascunho; sem merge, sync ou publicação. |

## Riscos e decisão

- Os resultados locais sustentam consistência estrutural do pacote e a preservação dos IDs `iris`, `iris` e `$iris`; não provam instalação, ativação, renderização, conexão OAuth ou compatibilidade real.
- O teste comportamental da identidade Íris segue bloqueado por disponibilidade do cliente; o gate continua `not_assessed`.
- A auditoria anterior identificou 13 descrições de ativação acima de 300 caracteres. Elas permanecem backlog independente e precisam ser avaliadas quanto a efeitos de roteamento antes de uma release ampla.
- Nenhum dado, permissão, conector, endpoint, segredo ou ambiente foi alterado nesta preparação.

**Conclusão da Fase 11:** preparação local parcial. Não há base para declarar gates completos, criar release, sincronizar o marketplace ou distribuir o pacote. Para fechar a fase faltam, no mínimo, validação YAML/pacote por ferramenta suportada e homologação de instalação/atualização, invocação, apresentação, OAuth e rollback no cliente suportado. A autorização de release continua separada.

## Retomada local da Fase 11 — 2026-12-05

O escopo inicialmente previa migração do schema e dos dados Supabase. Em 2026-12-05, o usuário esclareceu que esses identificadores devem permanecer `beta`; esta rodada atualiza o plano para preservar esse contrato. A leitura do catálogo remoto foi somente leitura e não alterou estado.

| Verificação | Resultado em 2026-12-05 |
|---|---|
| Suíte Python do plugin (`python -m unittest discover -s tests`, em `plugins/iris/`) | **37/37 passaram.** Inclui inventário, IDs, ícones, compatibilidade e critérios da Fase 11–12. |
| Validadores do plugin | Skills: 21/21 e 21 links canônicos; roteamento: 26 casos, 20 skills e duas transições; catálogo de identidade válido, mas `10/10` casos comportamentais seguem `not_run` e gate `not_assessed`. |
| Diff | `git diff --check` e `git diff --cached --check` passaram; avisos de conversão LF/CRLF permanecem informativos. |
| ZIP web | `iris-web.zip`, versão `1.0.43`, 194 arquivos versionados, manifesto `iris`/`Íris`, sem `.mcp.json`, `mcpServers` ou caches Python; integridade e comparação byte a byte com a fonte passaram, exceto transformações autorizadas no manifesto. SHA-256: `c2bc045e26d823d6ef2822613bddfded2678b2774cc161089de8fd312de92b10`. A fonte da pasta foi commitada em `b773d7446819fa9bf3259a2697fdb909374562a5`; commit local não significa push, instalação ou publicação. |
| Testes MCP e build | `tests/rendered-html.test.mjs` não iniciou por falta de `js-yaml`; `npm run build` não iniciou porque `vinext` não está instalado; `tsx` também não está disponível para a suíte TypeScript. |
| YAML oficial do plugin | `not_run`: PyYAML/validador oficial ausente. |
| Preflight Supabase | Consulta somente de leitura no projeto `ywqoanfqcbcdecmkguze`: schema `beta`, 17 tabelas com RLS, 20 funções `SECURITY DEFINER`, `pg_cron` e histórico de migrations presentes; painel indicou “No backups”. Nenhuma migration/DDL foi executada. |

**Veredito permanece `partial` e não elegível para Produção.** O Lote técnico 4 agora preserva o schema Supabase `beta`; nenhuma mudança de schema está planejada. Permanecem sem homologação instalação/atualização, renderização e invocação no cliente, OAuth/reconexão, execução dos dez casos humanos e compatibilidade da ferramenta MCP renomeada. Merge, sync de marketplace e publicação no Sites não foram executados. Nenhuma dependência foi instalada.

## Atualização da entrega para revisão — 2026-12-05

- Push confirmado para `codex/iris-technical-identity-plan-20261204`, head `303fb9f39fe7803670b9026f278434fefd6467de`; a comparação atual do GitHub mostra 16 commits à frente de `main`, nenhum atrás.
- PR #89 está aberta em rascunho contra `main`, com título “Consolidar identidade técnica e rótulos da Íris”. O head coincide com o push; GitHub reportou `mergeStateStatus: CLEAN` e nenhum check de CI listado.
- A PR descreve os gates Supabase, MCP/YAML e cliente ainda pendentes. Rascunho e `CLEAN` não significam aprovação, mergeabilidade comprovada sob todos os requisitos, nem elegibilidade para Produção.
- Revisão independente somente leitura da PR no head `1aae796559815651bab0040397bb6e3bd5aef570`: nenhum defeito pontual encontrado nos trechos MCP/feedback examinados; recomendação de manter em rascunho. A revisão confirmou que `iris_record_feedback` não oferece alias antigo. Clientes que ainda chamam `beta_record_feedback` precisam ser atualizados de forma coordenada e homologados antes da troca do servidor.

**Atualização local posterior (2026-12-05):** a ferramenta passou a usar o identificador neutro `record_feedback`, sem aliases. A linha acima registra o contrato revisado naquele head; a troca atual ainda requer validação MCP e no cliente antes de distribuição.
- A interface converte `feedback_event_profanity.target = 'beta'` para “Íris”; enum e dados `beta` permanecem inalterados conforme a decisão do usuário. A tradução é somente de apresentação.
- Na auditoria final, dois edits somente em comentários de migration/rollback históricos foram restaurados byte a byte para a versão da `main`, conforme o plano de preservar migrations antigas. A PR não deve reescrever migrations já aplicadas.
- Nenhum merge, migration remota, sincronização de marketplace, publicação ou smoke de cliente foi executado.
