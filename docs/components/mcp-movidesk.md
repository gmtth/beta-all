# MCP Movidesk

O código ativo do servidor MCP, OAuth, APIs e runtime do Site fica em `mcp/movidesk/`. Leia [`AGENTS.md`](../../mcp/movidesk/AGENTS.md) e [`DOSSIER.md`](../../mcp/movidesk/DOSSIER.md) antes de mudanças no componente.

O estado local não enviado em 2026-10-20 não foi aplicado ao runtime. O branch e os arquivos pendentes foram preservados em `legacy/source-archives/mcp-local-branch/` e `legacy/local-snapshots/mcp-2026-10-20/` na árvore até `fd7c090bb25b7b9086de9ebea38a1680df6bddb4`; essa árvore pode ser recuperada pelo histórico Git. As versões locais de AGENTS/DOSSIER e documentos correlatos continuam em `docs/migration/source-documents/mcp-local/` para comparação.

Para trabalhar nesse componente, use a raiz do monorepo para operações Git e `mcp/movidesk/` como diretório de execução dos comandos descritos no [`AGENTS.md` do componente](../../mcp/movidesk/AGENTS.md) e no [README principal](../../README.md). Não publique no Sites por efeito implícito de uma edição local.

