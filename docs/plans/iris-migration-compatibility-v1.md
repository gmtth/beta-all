# Íris — matriz de compatibilidade e rollback v1

**Data:** 2026-12-05
**Estado:** análise local preparada para a Fase 10, subetapa 5.3; clientes e marketplace não foram sincronizados nem testados.

**Reconciliação de nomenclatura:** termos de marca foram normalizados para Íris por solicitação do usuário; versões, limites e status `not_run` continuam sendo registros do snapshot de 2026-12-02. A matriz não confirma o estado atual de clientes ou serviços remotos.

## Escopo e baseline

Esta matriz cobre somente a migração de apresentação e compatibilidade do plugin Íris. Não autoriza alterar OAuth, mudar dados persistidos, sincronizar o marketplace, mesclar a PR ou publicar.

| Referência | Estado | Evidência / limite |
|---|---|---|
| Baseline do plugin, pacote `1.0.29` | Estado anterior à Fase 10, subetapa 5.2 | Versão registrada no histórico da branch; não se afirma que esse pacote esteja instalado em todos os clientes. |
| Íris, pacote `1.0.30` | Iteração da Fase 10, subetapa 5.2, supersedida na branch | Nunca sincronizada/publicada nesta execução. Revisões da subetapa 5.3 atualizam o manifesto para `1.0.32`, mantendo IDs técnicos e contratos. |
| Íris, pacote `1.0.31` | Iteração local supersedida | Alinhou a regra de nomenclatura em `AGENTS.md`; nunca integrada, sincronizada ou instalada. |
| Íris, pacote `1.0.32` | Candidato local atual | Alinha a nomenclatura das instruções e a saída do protocolo que lista skills ativadas; manifesto JSON e testes estruturais locais passam. Não está integrado, sincronizado nem instalado em cliente. |

## Matriz de compatibilidade

| Caminho / superfície | Evidência local | Teste no cliente | Estado |
|---|---|---|---|
| Identidade técnica do pacote | `name: iris` não mudou | Instalação/atualização real não testada | `verified_static` |
| Identidade do marketplace | ID técnico `iris` preservado; `displayName` configurado como Íris | Renderização após sync não testada | `verified_static` |
| Skill de entrada | Pasta e `name` continuam `iris`; prompt ainda usa `$iris` | Invocação direta no cliente não testada | `verified_static` |
| Cartão “Skills acionadas” | Protocolo usa o nome exibido Íris para a orquestradora, mantendo `iris` como identificador técnico | Renderização do cartão no cliente não testada | `verified_static` |
| MCP e OAuth | Diff da Fase 10, subetapa 5.2 não mudou `.mcp.json`, host, scopes ou política | Reconexão, sessão/token existente e permissões após atualização não testadas | `verified_static` |
| Atualização do plugin Íris | Mesmo identificador técnico `iris`; não há rename de pacote no manifesto | Atualizar instalação `1.0.29` para `1.0.32` sem perda de acesso | `not_run` |
| Coexistência das duas versões | Mesmo ID `iris`; não presumir instalação paralela como suportada | Comportamento do cliente não testado; tratar como atualização do mesmo pacote até evidência contrária | `not_run` |
| Retorno após falha de UI ou autenticação | IDs, host, scopes e dados foram preservados no diff | Nenhum cenário de rollback ou reconexão foi executado em cliente | `not_run` |

`verified_static` significa apenas que os arquivos locais e testes determinísticos confirmam o item descrito; não prova que o cliente aplique ou apresente a configuração como esperado.

## Plano de rollback

### Antes de integração ou sincronização

1. Interromper a homologação se o marketplace/plugin não puder ser localizado, se `$iris` deixar de invocar a entrada existente ou se surgir pedido inesperado de autorização.
2. Como esta mudança ainda é somente uma branch/PR em rascunho, reverter a alteração de apresentação por commit revisável na branch; não reescrever histórico compartilhado sem necessidade.
3. Reverter somente a apresentação na revisão correspondente; preservar o identificador atual `iris`, `$iris`, `.mcp.json`, host, scopes e dados.
4. Se o pacote ainda não foi distribuído, manter o versionamento coerente com a revisão da branch e registrar a reversão; não alegar que um pacote publicado foi revertido.

### Após integração ou sincronização para um workspace

1. Suspender expansão/novas instalações e registrar a versão, cliente e falha observada sem coletar tokens ou transcrições.
2. Preparar uma nova revisão do pacote que restaure os rótulos anteriores, mantendo todos os identificadores técnicos e permissões.
3. Incrementar a versão do pacote conforme `plugins/iris/AGENTS.md`; não diminuir, reutilizar ou substituir uma versão já distribuída.
4. Submeter a revisão ao fluxo normal, sincronizar somente após autorização e verificar o relatório de sync e a reconexão no cliente suportado.
5. Não revogar tokens, alterar scopes ou migrar dados como resposta a um problema apenas de nome exibido.

## Registro dos testes ainda necessários

No primeiro cliente de homologação disponível, registrar versão anterior/nova, tipo de cliente, nome exibido, caminho de atualização, resultado da invocação `$iris`, servidor MCP e resultado de OAuth. Repetir com instalação nova se suportada. Executar coexistência somente se a plataforma documentar ou permitir essa configuração. Para cada tentativa, registrar `passed`, `failed`, `inconclusive`, `blocked` ou `not_run`, com evidência sanitizada.

**Conclusão:** compatibilidade estrutural e caminho de rollback estão descritos; a aceitação da Fase 10, subetapa 5.3 permanece parcial até a instalação/atualização, invocação e reconexão serem avaliadas nos clientes suportados. A branch desta execução não sincronizou o marketplace nem acionou cliente remoto.
