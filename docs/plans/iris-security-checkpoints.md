# Checkpoints do plano de segurança da Íris

## 2027-01-02 — baseline d498a9e

O plano está na [PR #251](https://github.com/gmtth/beta-all/pull/251). A main inclui a #250 e o CI pós-merge 53273493188 passou. A #133 permanece fora do escopo.

| Fase | Evidência | Limitação |
|---|---|---|
| 1 — Identidade | O backend lê cabeçalhos do Sites. Sondas HML anônima e com identidade sintética retornaram 530. A [resposta pública do suporte](https://community.openai.com/t/chatgpt-sites-security-guarantees-for-authenticated-user-headers-and-worker-access/1411607) confirma encaminhamento. | Não comprova sanitização nem ausência de acesso direto. Exigir garantia da plataforma e teste com conta sintética autorizada em HML. |
| 2 — CSRF | [PR #252](https://github.com/gmtth/beta-all/pull/252) exige origem exata nas mutações administrativas. OAuth não foi alterado. Testes locais MCP 595 passaram, 1 ignorado; typecheck passou. | Validar origem efetiva e painel autenticado em HML. CI do SHA final deve passar. |
| 3 — Conhecimento | Fixtures existentes verificam escopo geral, cliente exato e outro cliente, incluindo aprovação simulada. [PR #254](https://github.com/gmtth/beta-all/pull/254) adiciona verificação de RLS e privilégios de tabelas no banco efêmero da CI. | Teste SQL depende da CI isolada. Não houve consulta nem escrita na base real. |
| 4 — Escritas | Fixtures existentes cobrem aprovação nativa, concorrência e reconciliação. Novos testes locais cobrem revogação antes do envio e após aceitação, timeout sem repetição. | Não foi verificada escrita real ou clique de aprovação em cliente. |
| 5 — Regressão | Suíte MCP local cobre OAuth moderno/legado, permissões, catálogo, processos e privacidade do health. | Fluxos autenticados no Sites HML e validação independente continuam pendentes. Nenhum teste de segurança em produção. |

Não alterar expectativas de testes existentes sem autorização. Os resultados locais não comprovam o comportamento publicado. Nenhum merge, deploy, migration ou escrita externa foi executado nesta rodada.
