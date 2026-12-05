# Reconciliação de AGENTS, dossiers e documentos

O objetivo é manter instruções ativas junto ao componente e preservar as versões históricas completas sem fundir regras incompatíveis silenciosamente.

Atualização de 2026-10-22: referências `legacy/...` nesta reconciliação descrevem a árvore histórica no commit `fd7c090bb25b7b9086de9ebea38a1680df6bddb4`. A pasta foi removida da árvore ativa; recupere esses arquivos pelo histórico Git.

| Documento de origem | Preservação no monorepo | Uso atual |
|---|---|---|
| AGENTS do workspace de origem | `AGENTS.md` revisado; cópia de origem com identidade normalizada em `docs/migration/source-documents/iris-workspace/AGENTS.md` | Regras globais e mapa do monorepo |
| Arquitetura compartilhada do workspace de origem | `docs/architecture/arquitetura-base-compartilhada-iris.md`; cópia de origem com identidade normalizada em `docs/migration/source-documents/iris-workspace/` | Fonte de decisões da base compartilhada |
| AGENTS, DOSSIER, README, CONVERSA_LEGADA e arquitetura do MCP remoto | `mcp/movidesk/` pela história subtree | Operação atual do MCP; dossier histórico/probatório |
| Versões locais desses documentos no checkout MCP | `docs/migration/source-documents/mcp-local/` e, para todo o diff, snapshot histórico em `legacy/local-snapshots/` no commit `fd7c090bb25b7b9086de9ebea38a1680df6bddb4` | Referência para reconciliar conteúdo recente local ainda não enviado; recuperável pelo histórico Git |
| AGENTS do plugin | `plugins/iris/AGENTS.md` pela história subtree | Regras de plugin e skills |
| Documentação do suite antigo | `legacy/iris/` e seus componentes em `legacy/source-archives/` no commit `fd7c090bb25b7b9086de9ebea38a1680df6bddb4` | Recuperação pelo histórico Git e comparação histórica |

O `DOSSIER.md` raiz resume as decisões entre componentes; ele não substitui os dossiers do MCP nem as fontes completas do plugin. `source-inventory.md` e o histórico Git registram proveniência. Uma divergência entre a versão local MCP e `main` não foi aplicada automaticamente ao runtime: as versões locais foram preservadas para revisão e a versão remota mais recente é a base ativa.

## Contexto documental incremental

1. Antes de uma alteração, ler `AGENTS.md` da raiz e o AGENTS do componente; ler o DOSSIER do componente para evidência histórica.
2. Atualizar instruções quando uma regra operacional mudar e o dossier quando mudar estado, decisão, publicação ou evidência.
3. Conservar a formulação histórica em `docs/migration/source-documents/` e no histórico Git; registrar novas decisões com data e estado sem reescrever decisões antigas.
4. Se um conflito não puder ser resolvido a partir do código ou da autorização do usuário, registrar a divergência e deixar a decisão pendente.

## Normalização de identidade em fontes — 2026-12-05

Por pedido explícito do usuário, referências de marca e nomes internos foram atualizados para Íris nos documentos ativos e em cópias de origem autorizadas, incluindo documentos de `docs/migration/source-documents/`, arquivos `origem-*` e a fonte integral de requisitos em `docs/plans/iris-evolution-requirements.md`. Esta exceção substitui, para os arquivos abrangidos, a regra geral de manter snapshots byte a byte: o conteúdo atual é uma cópia normalizada, não uma transcrição literal da origem. As versões anteriores permanecem recuperáveis no commit `73a32cddec3a1b1f6d6a3395959982696ec58756` pelo caminho original via `git show <commit>:<caminho>`.

A fonte de requisitos foi normalizada em 2026-12-05; a revisão preserva os 43 requisitos numerados e não altera o plano de 12 fases. SHA-256 normalizado (conteúdo com finais de linha LF): `dcedf42bb47ca6fe74297d8d9e2a9c28b617e6412224a176d479bca8139da1d7`. SHA-256 da versão anterior: `09e1ce556f98046a1d4ee32d2890b6f4a4f1050fc2d9717a3be16e8695004cf3`.

Foram preservados nomes de repositórios de origem, o schema Supabase `beta`, URLs/endpoints e outros identificadores técnicos ainda vigentes, para não apresentar uma migração de infraestrutura como concluída. Esta edição foi documental; não alterou código do runtime, banco, conexão MCP ou dados.
