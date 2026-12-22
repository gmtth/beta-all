# Cencihub em homologação — 2026-12-22

A PR #184 foi reconciliada com a main 6c2d2f5. A árvore combinada passou em typecheck e nos testes MCP (407 aprovados, 1 ignorado). O Sites HML publicou a versão 20, commit de origem fa08f99c51d57620f9fcc578a983f531ed8158e7, deployment appgdep_6b2a9e2c85248191a57c2570680dddd8.

O smoke público confirmou discovery OAuth e o primeiro redirecionamento do login gerenciado. O health check autenticado respondeu healthy em homologation. O smoke foi ajustado para verificar o escopo Cencihub adicional em HML. O login individual e a consulta autenticada Cencihub ainda dependem de validação interativa com uma conta autorizada. A PR permanece em rascunho e Produção não foi publicada.
