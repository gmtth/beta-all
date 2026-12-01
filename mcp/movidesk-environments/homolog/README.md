# Homologação do MCP Movidesk

Este diretório guarda a identidade do Site separado de homologação. O runtime fonte continua canônico em `mcp/movidesk/`; sincronize-o com o comando de destino fixo `npm run sites:sync:homolog -- <checkout>`. Esse comando troca as URLs de Produção nos arquivos da aplicação (`app/`) pela origem de Homologação declarada em `scripts/sites-environments.mjs`, incluindo os painéis de configuração exibidos no Site, sem reescrever a documentação do checkout. Para abrir o workflow do Sites, use `npm run sites:workflow:homolog -- --helper <caminho-absoluto-site-workflow.mjs> --project-id <id-homolog>`; o wrapper valida o ID contra este manifesto e informa a origem selecionada. Atualize a tabela de origens se Sites alterar o domínio.

O binding `DB` pertence ao Site de homologação e deve permanecer independente da base D1 de Produção. Nunca copiar ou trocar o `project_id` de produção. Segredos de Movidesk e Supabase não são herdados do Sites de Produção: configurá-los no ambiente de homologação por procedimento próprio, sem gravá-los no Git. Se um segredo de integração não estiver configurado, a capacidade correspondente não estará pronta para smoke funcional.

Endpoint MCP: `https://beta-mcp-homolog.thngrns.chatgpt.site/mcp/`

Discovery OAuth: `https://beta-mcp-homolog.thngrns.chatgpt.site/.well-known/oauth-authorization-server`

Em 2026-11-27 foi publicada a v2, com a base atual de `main` e os smokes HTTP/OAuth básicos aprovados. Para validar chamadas reais às ferramentas, configure neste Site os segredos próprios `MOVIDESK_TOKEN`, `SUPABASE_URL` e `SUPABASE_SECRET_KEY`; não reutilize os de Produção automaticamente.
