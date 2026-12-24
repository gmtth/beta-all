# Cencihub em homologação — 2026-12-22

A PR #184 foi reconciliada com a main 6c2d2f5. A árvore combinada passou em typecheck e nos testes MCP (407 aprovados, 1 ignorado). O Sites HML publicou a versão 20, commit de origem fa08f99c51d57620f9fcc578a983f531ed8158e7, deployment appgdep_6b2a9e2c85248191a57c2570680dddd8.

O smoke público confirmou discovery OAuth e o primeiro redirecionamento do login gerenciado. O health check autenticado respondeu healthy em homologation. O smoke foi ajustado para verificar o escopo Cencihub adicional em HML. O login individual e a consulta autenticada Cencihub ainda dependem de validação interativa com uma conta autorizada. A PR permanece em rascunho e Produção não foi publicada.

## Conexões independentes

A autorização de /mcp nunca concede cencihub:read. Para acessar a Cencihub, configure um segundo servidor MCP em https://beta-mcp-homolog.thngrns.chatgpt.site/cenci/mcp/ e autorize-o com a conta Cencihub HML. A sessão dura até 15 minutos. Ao expirar, reconecte apenas esse servidor. O OAuth e as ferramentas da Íris permanecem independentes.

As páginas de autorização usam a identidade visual da Íris. O login gerenciado pelo Sites permanece sob controle da plataforma. Validar a conexão interativa nos clientes após a publicação.

## Contrato e diagnóstico

O recurso Cencihub publica `cenci_health_check` com autorização individual e escopo `cencihub:read`. O probe GET de ID inválido descarta os dados da origem. Respostas 404 e 422 são inconclusivas e produzem estado degradado. Sucesso requer resposta JSON com status verdadeiro. Falhas de autenticação, permissão, limite e transporte mantêm seus códigos sanitizados. A identidade da execução é correlacionada à auditoria. A checklist normativa está em `mcp/movidesk/AGENTS.md`.

O recurso separado aceita os transportes MCP moderno e legado. O painel HML apresenta seu endereço e as ferramentas Cencihub. A API documenta paginação para máquinas; as outras listagens informam a limitação quando não há parâmetros documentados. A descoberta OAuth em Produção exclui o escopo Cencihub.

Na tela de autorização, apresentar os escopos concedidos, os habilitados e não solicitados e os solicitados sem permissão. Em HML, apresentar `cencihub:read` em seção própria de conexão separada quando habilitado na conta. A exibição não concede esse escopo à conexão geral e não solicita credenciais Cencihub.
