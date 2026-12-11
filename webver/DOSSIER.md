# Dossier dos pacotes Íris para ChatGPT na web

**Atualizado:** 2026-12-08
**Componente:** [`webver/`](./)
**Fonte canônica das skills:** [`plugins/iris/`](../plugins/iris/)

## Resumo e escopo

**Nota de reconciliação:** a nomenclatura de arquivos e textos de registros históricos foi normalizada por solicitação do usuário em 2026-12-05. Versões e hashes nos snapshots continuam se referindo aos artefatos examinados nas datas indicadas; a redação anterior pode ser recuperada pelo histórico Git.

Este componente mantém duas distribuições para o ChatGPT na web: `iris-web.zip`, com as skills e workflows Íris, e `iris-mcp.zip`, que referencia o app MCP registrado. A fonte canônica das skills é `plugins/iris/`. As instruções de atualização e os limites estão em [`AGENTS.md`](./AGENTS.md).

## Estado atual — 2026-12-08

- `iris-web.zip`: reconstruído dos arquivos versionados de [`plugins/iris/`](../plugins/iris/) no commit-fonte `d8cb57d918b3600be53d17ce3c23d02789f67b97`. O manifesto mantém `1.0.46`, `name: iris` e `interface.displayName: Íris`; `mcpServers` e `.mcp.json` foram removidos conforme o contrato. Os 154 arquivos foram comparados byte a byte com a fonte transformada; a lista de entradas e integridade passaram. SHA-256: `ef587718fbec6bb51869f798b153435c4d0a994efc236f0c2b2e8d00fb40aa3d`.
- A fonte contém 22 skills (orquestradora + 21 especializadas), incluindo `iris-anl-processostrabalho`; a PR #89 está integrada. A reconstrução do ZIP valida o artefato local, não instalação, sincronização, OAuth ou funcionamento no ChatGPT Web. O runtime MCP foi publicado separadamente; instalação/sincronização do pacote web no cliente continua sem validação.
- A versão imediatamente anterior `1.0.45` removeu 15 imagens não referenciadas de 13 skills; a atualização atual para `1.0.46` remove outras 29 cópias aprovadas, mantendo os ícones ativos e as 22 skills. A validação do ZIP prova correspondência com a fonte e suas transformações autorizadas, não instalação ou funcionamento no ChatGPT Web. Nenhuma sincronização de marketplace foi feita nesta etapa.

## Estado histórico — reconciliação de 2026-12-05

- `iris-web.zip`: reconstruído em 2026-12-05 somente dos arquivos versionados da fonte [`plugins/iris/`](../plugins/iris/), versão `1.0.43`, nome técnico `iris`, nome exibido `Íris`. Contém 194 arquivos versionados; não contém `.mcp.json`, `mcpServers` nem cache Python (`__pycache__`/`.pyc`). SHA-256 atual: `c2bc045e26d823d6ef2822613bddfded2678b2774cc161089de8fd312de92b10`. Integridade do ZIP e comparação byte a byte de todos os arquivos versionados com a fonte passaram; no manifesto só foram removidos `mcpServers` e mantida a identidade `iris`/`Íris`. Commit-fonte da pasta: `b773d7446819fa9bf3259a2697fdb909374562a5` (tree `a0d461992e558c2ee7dc0682dda131df4108b484`). Este pacote substitui o candidato anterior `1.0.42`, SHA-256 `c73bbb48994e65114a08da68860b1d1a99f1cffb76b20df09c1aa9c40f590448`, após a renomeação do arquivo de contexto da skill Sites.
- `iris-mcp.zip`: nome exibido `Íris MCP`, versão `1.0.2`, SHA-256 `b5fe58821c07488caaad70e51440512ff291200d5d15c647bc391223431a5aac`. O nome técnico `dev-6ae206df6c588191ac403e90f36e84a9` e o app ID `asdk_app_6ae206df6c588191ac403e90f36e84a9` foram preservados.
- Registro do pacote anterior `1.0.42`: ele foi gerado antes do commit da fonte e não correspondia sozinho ao HEAD de base. Foi substituído por `1.0.43`, cuja fonte está registrada em `b773d7446819fa9bf3259a2697fdb909374562a5`. Nenhum desses commits comprova push, instalação, sincronização ou publicação.
- O host MCP continua literalmente `https://beta-mcp.thngrns.chatgpt.site/mcp/`. Nenhuma configuração remota, OAuth ou permissão foi modificada.

## Snapshot histórico normalizado — inspeção de 2026-12-04

Inspeção em 2026-12-04 no commit fonte `plugins/iris/` `8821cbc5049bd126c5f457e6eb133f67c7d7116a`:

- `iris-web.zip`: nome técnico `iris`, nome exibido `Íris para web`, versão `1.0.39` (copiada da fonte canônica). Contém 194 arquivos; não contém `.mcp.json` nem `mcpServers`. SHA-256: `60622FBDF11040C9AE0F9776FFD32932D8483E9C5FB9BA8EA21ECB1415013B18`. Os demais arquivos correspondem byte a byte à fonte do plugin; só foram removidos `.mcp.json` e `mcpServers` e alterados `name`/`interface.displayName` conforme as regras deste pacote.
- `iris-mcp.zip`: sem alteração nesta atualização; versão `1.0.1`, SHA-256 `1E4C9E1ACD816D2FF23A8039187647C507A367C9E785B913FC463B8C4FF29072`.
- O host canônico de Produção da skill continua `https://beta-mcp.thngrns.chatgpt.site/mcp/`; `iris-mcp.zip` não contém a URL do endpoint.
- Os pacotes foram inspecionados e os manifestos conferidos. Isso não comprova instalação, conexão OAuth nem funcionamento no ChatGPT na web. O marketplace GitHub aponta para `plugins/iris/`, não para `webver/`; não há mecanismo automatizado de publicação deste ZIP no cliente web.
- O app `Íris MCP` não pode ser tecnicamente tornado chamável somente pela Íris via campo desses manifestos. OAuth e políticas do app controlam acesso e ações, mas não identificam se a chamada veio da skill `beta`.

### Snapshot histórico de 2026-11-27

Inspeção dos pacotes em 2026-11-27, no checkout de preparação baseado na `main` `6cf44098e9516c4ad2801a88038ff1b0d2028639`:

- `iris-web.zip`: nome técnico `iris-web`, nome exibido `Íris para web`, versão `1.0.18` (copiada da fonte canônica). Contém 132 arquivos; não contém `.mcp.json` nem `mcpServers`. SHA-256: `1A3A2ECF5B080C16CB411D2507A062FD7C9412DF4B75DAFA78A43092D70416D0`.
- `iris-mcp.zip`: nome exibido `Íris MCP`, versão `1.0.1`; preserva o identificador técnico e o app ID já registrados no `.app.json`. SHA-256: `1E4C9E1ACD816D2FF23A8039187647C507A367C9E785B913FC463B8C4FF29072`.
- O host canônico de Produção da skill Íris para web agora é `https://beta-mcp.thngrns.chatgpt.site/mcp/`. `iris-mcp.zip` não contém a URL do endpoint; não precisou ser alterado.
- Os pacotes foram inspecionados e os manifestos conferidos. Isso não comprova instalação, conexão OAuth nem funcionamento no ChatGPT na web.
- O plugin/app `Íris MCP` não pode ser tecnicamente tornado “chamável somente pela Íris” por um campo nesses manifestos. Plugins instalados podem ser usados automaticamente quando relevantes e chamados diretamente por menção. OAuth e políticas do app controlam acesso e ações, mas não identificam se a chamada foi originada pela skill `iris`. Portanto, o pacote não declara nem garante esse bloqueio.

## Decisões vigentes

- Os nomes de arquivo e exibidos são `iris-web.zip` / `Íris para web` e `iris-mcp.zip` / `Íris MCP`.
- `iris-web.zip` mantém a versão da fonte e difere do plugin canônico somente pela remoção de `.mcp.json`, remoção de `mcpServers` e as duas mudanças de identidade autorizadas.
- `iris-mcp.zip` mantém o app ID e o identificador técnico para preservar o vínculo com o app provisionado; a revisão da alteração de nome exibido levou sua versão do pacote a `1.0.1`.
- A restrição de invocação exclusiva pela Íris permanece um requisito não atendido por configuração de pacote. Para garanti-la será necessário um mecanismo de plataforma ou uma decisão de arquitetura/servidor; não inventar um campo de manifesto.
- O ZIP `iris-web` foi reconstruído e validado neste checkout; isso não instala o pacote, sincroniza o marketplace ou comprova conexão OAuth/funcionamento no cliente web. O marketplace configurado aponta para `plugins/iris/`, não para `webver/`; não há mecanismo automatizado de publicação deste ZIP ao ChatGPT Web documentado neste componente.

## Componentes, dependências e fontes de verdade

| Tema | Fonte de verdade |
|---|---|
| Skills, conteúdo e versão canônica | [`plugins/iris/`](../plugins/iris/) e [`plugins/iris/DOSSIER.md`](../plugins/iris/DOSSIER.md) |
| Regras para os pacotes Web | [`webver/AGENTS.md`](./AGENTS.md) |
| App, OAuth e ferramentas MCP | [`mcp/movidesk/AGENTS.md`](../mcp/movidesk/AGENTS.md), [`mcp/movidesk/DOSSIER.md`](../mcp/movidesk/DOSSIER.md) e o app registrado pelo ID preservado em `iris-mcp.zip` |
| Estado, hashes e limites dos pacotes | Este dossier |

## Histórico verificável

- **2026-12-08 — atualização para a fonte v1.0.46:** `iris-web.zip` foi reconstruído da fonte no commit `d8cb57d918b3600be53d17ce3c23d02789f67b97`. Os 154 arquivos passaram na comparação byte a byte; `.mcp.json` foi omitido e `mcpServers` removido do manifesto, preservando identidade e versão. SHA-256 `ef587718fbec6bb51869f798b153435c4d0a994efc236f0c2b2e8d00fb40aa3d`. A atualização versiona o pacote no GitHub, mas não o instala nem sincroniza no cliente Web.
- **2026-12-08 — atualização para a fonte v1.0.45:** `iris-web.zip` foi reconstruído da fonte no commit `5294e062f37cc8077461c3ee686a2b23f47eece4`. Os 183 arquivos do pacote passaram na comparação byte a byte; `.mcp.json` foi omitido e `mcpServers` removido do manifesto, preservando a identidade técnica/exibida. SHA-256 `51dc874b51676261dc5cd57a2bfb628e117c9b1d6e875a5eef38672feac5904c`. A atualização é somente do artefato versionado no GitHub; não comprova instalação/sync no cliente Web.
- **2026-10-28 — pacotes iniciais:** a PR #53 adicionou `Íris-Skills-Web.zip` e `iris-mcp-Web.zip` (`8b671f5eb1fa5c7944c436fe750a5e66fb81ad92`). O primeiro era derivado do plugin de skills; o segundo mapeava o app MCP já registrado.
- **2026-11-17 — padronização documental:** `webver/AGENTS.md` e este dossier foram padronizados e `webver/` foi incluído no roteamento raiz. A PR #54 registra essa etapa.
- **2026-11-18 — renomeação dos pacotes:** por solicitação do usuário, os arquivos passaram a `iris-web.zip` e `iris-mcp.zip`, com nomes exibidos `Íris para web` e `Íris MCP`. O pacote de skills mantém `1.0.12` da fonte; o pacote MCP passou de `1.0.0` a `1.0.1`. No MCP foi preservado o app ID/identificador técnico. A estrutura dos dois ZIPs e a integridade dos manifestos foram verificadas; nenhum arquivo fora de `webver/` foi alterado nesta etapa.

- **2026-11-25 — sincronização com a fonte:** Íris para web atualizado para 1.0.15 a partir da main integrada pela PR #55. Validados 127 arquivos, conteúdo da fonte e apenas as diferenças de manifesto e MCP autorizadas. Íris MCP preserva o vínculo com o app anterior.
- **2026-11-27 — novo domínio canônico:** Sites confirmou `https://beta-mcp.thngrns.chatgpt.site` como URL atual do mesmo projeto de Produção. Naquele estado, `iris-web.zip` foi reconstruído da fonte `plugins/iris/` v1.0.17; 129 arquivos foram conferidos byte a byte, com somente remoção de `.mcp.json`, remoção de `mcpServers` e as duas mudanças de identidade. SHA-256 `6C15111ECD2B29839BBED1C4C7EDF3671CE5C130201AF7E9EF4CAE03FBAC1864`. `iris-mcp.zip` permaneceu inalterado porque não carrega o endpoint.
- **2026-11-27 — atualização para a fonte v1.0.18:** reconstruído `iris-web.zip` da `plugins/iris/` no commit `6cf44098e9516c4ad2801a88038ff1b0d2028639`. Foram comparados os 132 arquivos do pacote: 131 são byte a byte iguais à fonte; o manifesto conserva todos os campos, exceto as duas mudanças de identidade e a remoção de `mcpServers`; `.mcp.json` foi removido. A validação da lista, conteúdo e manifesto passou. SHA-256 do ZIP: `1A3A2ECF5B080C16CB411D2507A062FD7C9412DF4B75DAFA78A43092D70416D0`. `iris-mcp.zip` permaneceu inalterado. Esta atualização do repositório, por si só, não publica o ZIP no cliente ChatGPT Web.

## Histórico verificável

- **2026-12-04 — atualização para a fonte v1.0.39:** reconstruído `iris-web.zip` da fonte `plugins/iris/` no commit `8821cbc5049bd126c5f457e6eb133f67c7d7116a`. Foram comparados os 194 arquivos do pacote com a fonte: todos os arquivos não-manifesto correspondem byte a byte; no manifesto só diferem as transformações autorizadas (`name`/`displayName` e remoção de `mcpServers`), e `.mcp.json` foi omitido. SHA-256 `60622FBDF11040C9AE0F9776FFD32932D8483E9C5FB9BA8EA21ECB1415013B18`. `iris-mcp.zip` permaneceu inalterado. Atualizar o repositório não instala o pacote nem comprova funcionamento no cliente ChatGPT Web.

## Próximos passos

| Item | Prioridade | Evidência/contexto | Condição de conclusão |
|---|---|---|---|
| Validar a instalação e conexão de `Íris para web` e `Íris MCP` no ChatGPT na web. | Média | ZIPs inspecionados, mas não instalados ou testados no ambiente-alvo. | Cada pacote foi instalado/testado e a versão, conexão e limitações estão documentadas. |
| Definir como cumprir a restrição “somente a Íris pode acionar o MCP”. | Alta | O pacote permite uso automático e menção direta; seus manifestos não oferecem restrição por skill chamadora. | Identificar suporte de plataforma ou aprovar desenho de controle server-side/distribuição; validar comportamento sem depender só de instruções ao modelo. |

## Fontes consultadas

- [`AGENTS.md` raiz](../AGENTS.md), [`DOSSIER.md` raiz](../DOSSIER.md), [`webver/AGENTS.md`](./AGENTS.md).
- [`plugins/iris/AGENTS.md`](../plugins/iris/AGENTS.md), [`plugins/iris/DOSSIER.md`](../plugins/iris/DOSSIER.md) e manifesto da fonte.
- [`mcp/movidesk/AGENTS.md`](../mcp/movidesk/AGENTS.md) e [`mcp/movidesk/DOSSIER.md`](../mcp/movidesk/DOSSIER.md).
- [Packaging de plugins](https://developers.openai.com/plugins/build/plugins), [Skills](https://developers.openai.com/plugins/concepts/skills) e [Plugins no ChatGPT](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt).

## Governança transversal (2026-11-27)

Somente o agente Revisor pode mesclar PRs do monorepo e publicar o Site MCP em Produção, após revisão independente. Este componente pode preparar e validar os pacotes web; push não autoriza merge nem deploy de Produção. Fonte normativa: [`../AGENTS.md`](../AGENTS.md) e [`../revisor/AGENTS.md`](../revisor/AGENTS.md). Nenhum pacote foi publicado nesta atualização documental.


## Dossier Web — linhas anteriores substituídas — snapshot de 2026-12-07

O bloco abaixo preserva, sem reinterpretação, as linhas anteriores que a reconciliação desta branch substituiu ou removeu. Use o estado atual acima para decisões vigentes.

````markdown
# Dossier dos pacotes Beta para ChatGPT na web
**Atualizado:** 2026-12-04
**Fonte canônica das skills:** [`plugins/beta/`](../plugins/beta/)
Este componente mantém duas distribuições para o ChatGPT na web: `Beta-Web.zip`, com as skills e workflows Beta, e `Beta-MCP.zip`, que referencia o app MCP registrado. A fonte canônica das skills é `plugins/beta/`. As instruções de atualização e os limites estão em [`AGENTS.md`](./AGENTS.md).
## Estado atual e limites da evidência
Inspeção em 2026-12-04 no commit fonte `plugins/beta/` `8821cbc5049bd126c5f457e6eb133f67c7d7116a`:
- `Beta-Web.zip`: nome técnico `suite-beta-web`, nome exibido `Beta Web`, versão `1.0.39` (copiada da fonte canônica). Contém 194 arquivos; não contém `.mcp.json` nem `mcpServers`. SHA-256: `60622FBDF11040C9AE0F9776FFD32932D8483E9C5FB9BA8EA21ECB1415013B18`. Os demais arquivos correspondem byte a byte à fonte do plugin; só foram removidos `.mcp.json` e `mcpServers` e alterados `name`/`interface.displayName` conforme as regras deste pacote.
- `Beta-MCP.zip`: sem alteração nesta atualização; versão `1.0.1`, SHA-256 `1E4C9E1ACD816D2FF23A8039187647C507A367C9E785B913FC463B8C4FF29072`.
- O host canônico de Produção da skill continua `https://beta-mcp.thngrns.chatgpt.site/mcp/`; `Beta-MCP.zip` não contém a URL do endpoint.
- Os pacotes foram inspecionados e os manifestos conferidos. Isso não comprova instalação, conexão OAuth nem funcionamento no ChatGPT na web. O marketplace GitHub aponta para `plugins/beta/`, não para `webver/`; não há mecanismo automatizado de publicação deste ZIP no cliente web.
- O app `Beta MCP` não pode ser tecnicamente tornado chamável somente pela Beta via campo desses manifestos. OAuth e políticas do app controlam acesso e ações, mas não identificam se a chamada veio da skill `beta`.
- `Beta-Web.zip`: nome técnico `suite-beta-web`, nome exibido `Beta Web`, versão `1.0.18` (copiada da fonte canônica). Contém 132 arquivos; não contém `.mcp.json` nem `mcpServers`. SHA-256: `1A3A2ECF5B080C16CB411D2507A062FD7C9412DF4B75DAFA78A43092D70416D0`.
- `Beta-MCP.zip`: nome exibido `Beta MCP`, versão `1.0.1`; preserva o identificador técnico e o app ID já registrados no `.app.json`. SHA-256: `1E4C9E1ACD816D2FF23A8039187647C507A367C9E785B913FC463B8C4FF29072`.
- O host canônico de Produção da skill Beta Web agora é `https://beta-mcp.thngrns.chatgpt.site/mcp/`. `Beta-MCP.zip` não contém a URL do endpoint; não precisou ser alterado.
- O plugin/app `Beta MCP` não pode ser tecnicamente tornado “chamável somente pela Beta” por um campo nesses manifestos. Plugins instalados podem ser usados automaticamente quando relevantes e chamados diretamente por menção. OAuth e políticas do app controlam acesso e ações, mas não identificam se a chamada foi originada pela skill `beta`. Portanto, o pacote não declara nem garante esse bloqueio.
- Os nomes de arquivo e exibidos são `Beta-Web.zip` / `Beta Web` e `Beta-MCP.zip` / `Beta MCP`.
- `Beta-Web.zip` mantém a versão da fonte e difere do plugin canônico somente pela remoção de `.mcp.json`, remoção de `mcpServers` e as duas mudanças de identidade autorizadas.
- `Beta-MCP.zip` mantém o app ID e o identificador técnico para preservar o vínculo com o app provisionado; a revisão da alteração de nome exibido levou sua versão do pacote a `1.0.1`.
- A restrição de invocação exclusiva pela Beta permanece um requisito não atendido por configuração de pacote. Para garanti-la será necessário um mecanismo de plataforma ou uma decisão de arquitetura/servidor; não inventar um campo de manifesto.
- O ZIP `Beta-Web` foi reconstruído e validado neste checkout; isso não instala o pacote, sincroniza o marketplace ou comprova conexão OAuth/funcionamento no cliente web. O marketplace configurado aponta para `plugins/beta/`, não para `webver/`; não há mecanismo automatizado de publicação deste ZIP ao ChatGPT Web documentado neste componente.
| Skills, conteúdo e versão canônica | [`plugins/beta/`](../plugins/beta/) e [`plugins/beta/DOSSIER.md`](../plugins/beta/DOSSIER.md) |
| App, OAuth e ferramentas MCP | [`mcp/movidesk/AGENTS.md`](../mcp/movidesk/AGENTS.md), [`mcp/movidesk/DOSSIER.md`](../mcp/movidesk/DOSSIER.md) e o app registrado pelo ID preservado em `Beta-MCP.zip` |
- **2026-10-28 — pacotes iniciais:** a PR #53 adicionou `Beta-Skills-Web.zip` e `Beta-MCP-Web.zip` (`8b671f5eb1fa5c7944c436fe750a5e66fb81ad92`). O primeiro era derivado do plugin de skills; o segundo mapeava o app MCP já registrado.
- **2026-11-18 — renomeação dos pacotes:** por solicitação do usuário, os arquivos passaram a `Beta-Web.zip` e `Beta-MCP.zip`, com nomes exibidos `Beta Web` e `Beta MCP`. O pacote de skills mantém `1.0.12` da fonte; o pacote MCP passou de `1.0.0` a `1.0.1`. No MCP foi preservado o app ID/identificador técnico. A estrutura dos dois ZIPs e a integridade dos manifestos foram verificadas; nenhum arquivo fora de `webver/` foi alterado nesta etapa.
- **2026-11-25 — sincronização com a fonte:** Beta Web atualizado para 1.0.15 a partir da main integrada pela PR #55. Validados 127 arquivos, conteúdo da fonte e apenas as diferenças de manifesto e MCP autorizadas. Beta MCP preserva o vínculo com o app anterior.
- **2026-11-27 — novo domínio canônico:** Sites confirmou `https://beta-mcp.thngrns.chatgpt.site` como URL atual do mesmo projeto de Produção. Naquele estado, `Beta-Web.zip` foi reconstruído da fonte `plugins/beta/` v1.0.17; 129 arquivos foram conferidos byte a byte, com somente remoção de `.mcp.json`, remoção de `mcpServers` e as duas mudanças de identidade. SHA-256 `6C15111ECD2B29839BBED1C4C7EDF3671CE5C130201AF7E9EF4CAE03FBAC1864`. `Beta-MCP.zip` permaneceu inalterado porque não carrega o endpoint.
- **2026-11-27 — atualização para a fonte v1.0.18:** reconstruído `Beta-Web.zip` da `plugins/beta/` no commit `6cf44098e9516c4ad2801a88038ff1b0d2028639`. Foram comparados os 132 arquivos do pacote: 131 são byte a byte iguais à fonte; o manifesto conserva todos os campos, exceto as duas mudanças de identidade e a remoção de `mcpServers`; `.mcp.json` foi removido. A validação da lista, conteúdo e manifesto passou. SHA-256 do ZIP: `1A3A2ECF5B080C16CB411D2507A062FD7C9412DF4B75DAFA78A43092D70416D0`. `Beta-MCP.zip` permaneceu inalterado. Esta atualização do repositório, por si só, não publica o ZIP no cliente ChatGPT Web.
- **2026-12-04 — atualização para a fonte v1.0.39:** reconstruído `Beta-Web.zip` da fonte `plugins/beta/` no commit `8821cbc5049bd126c5f457e6eb133f67c7d7116a`. Foram comparados os 194 arquivos do pacote com a fonte: todos os arquivos não-manifesto correspondem byte a byte; no manifesto só diferem as transformações autorizadas (`name`/`displayName` e remoção de `mcpServers`), e `.mcp.json` foi omitido. SHA-256 `60622FBDF11040C9AE0F9776FFD32932D8483E9C5FB9BA8EA21ECB1415013B18`. `Beta-MCP.zip` permaneceu inalterado. Atualizar o repositório não instala o pacote nem comprova funcionamento no cliente ChatGPT Web.
| Validar a instalação e conexão de `Beta Web` e `Beta MCP` no ChatGPT na web. | Média | ZIPs inspecionados, mas não instalados ou testados no ambiente-alvo. | Cada pacote foi instalado/testado e a versão, conexão e limitações estão documentadas. |
| Definir como cumprir a restrição “somente a Beta pode acionar o MCP”. | Alta | O pacote permite uso automático e menção direta; seus manifestos não oferecem restrição por skill chamadora. | Identificar suporte de plataforma ou aprovar desenho de controle server-side/distribuição; validar comportamento sem depender só de instruções ao modelo. |
- [`plugins/beta/AGENTS.md`](../plugins/beta/AGENTS.md), [`plugins/beta/DOSSIER.md`](../plugins/beta/DOSSIER.md) e manifesto da fonte.
````
