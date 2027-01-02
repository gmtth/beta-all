# Checklist de promoção HML → PRD — 2027-01-02

Preparação somente documental. Revisor é o único integrador e publicador. PRD permanece preservada até autorização condicional e verificação exaustiva dos gates.

## Base observada

- Sites HML v46, fonte `00fdcf30`, deployment `appgdep_6b39282a7f048191a61f7ce9cb612ed5`, revisão de ambiente 32. PRD v175, fonte `20a9b17b`, deployment `appgdep_6b38b917967c819192017d150a4f5586`, revisão 33. Confirmar versões e status novamente antes de agir.
- Comparação apenas dos nomes de variáveis. HML tem CENCI_SESSION_KEY e quatro SUPABASE_DATABASE_QUOTA_* adicionais. PRD tem MCP_V2_SPIKE_ENABLED adicional. Os nomes comuns não comprovam valores iguais. Não copiar segredos, identidade de projeto, flags ou D1 entre ambientes.
- O diff GitHub desde a integração da #250 inclui painel e APIs administrativas, proteção de origem para mutações, diagnósticos de escrita Movidesk e busca lexical. As fontes Sites são repositórios distintos. Confirmar o manifesto do artefato candidato contra o SHA GitHub integrado, incluindo #276, antes de publicar.

## Gates

1. Confirmar CI pós-merge, revisão independente, contratos MCP, OAuth, identidade e escopos. O diagnóstico SQLSTATE não resolve a causa upstream da intermitência de knowledge_search. Manter o bloqueio até evidência suficiente.
2. Confirmar que as duas funções de medição já estão no ledger e com ACL restrita. Não repetir migrations. HML e PRD compartilham o projeto Supabase; testes de escrita ficam em ambiente efêmero.
3. Após autorização condicional final, confirmar no Dashboard a organização, projeto único, plano Free e unidade decimal antes de configurar quota PRD. A quota é organizacional e a composição pode mudar. Somente no servidor PRD, configurar as quatro variáveis com 500000000 bytes, escopo organization_single_project, referência verificada e timestamp atual. Sem confirmação, manter saldo indisponível. Nenhuma chave adicional é necessária.
4. Validar entrada e identidade por sessão nativa em cada ambiente. A [referência Sites](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites) descreve o produto e suas permissões. O contrato da skill Sites usa os headers oai-authenticated-user-id/email. A aplicação exige ambos e consulta papel ativo no D1 por e-mail normalizado. Fixtures cobrem 401/403/200 e origem de mutações. Elas não provam autenticidade dos headers na borda nem equivalência de papéis entre Sites. Confirmar essas garantias e sessão nativa não master antes de PRD. Não simular identidade contra o Site.
5. Revisor publica somente após liberação. Validar read-only em PRD a entrada, docs, descoberta OAuth, health, 401 sem sessão e painel master com quota, horário, cobertura parcial/vazia e atualização. Registrar SHA, versão, deployment e trace sanitizado. Confirmar que host e recursos OAuth apontam para PRD. Não executar ações de escrita em clientes.

## Retorno

Preservar o artefato PRD v175 e a revisão de configuração 33. Em regressão, interromper promoção e Revisor restaura a versão PRD anterior pelo fluxo Sites autorizado. Configurações de ambiente têm ciclo separado. Reverter apenas alterações novas de quota no ambiente afetado, se necessário, sem tocar credenciais. HML v46 é referência de aceite, não artefato para publicar como PRD. Verificar novamente os smokes e a sessão master. Não executar rollback SQL de funções compartilhadas como parte do rollback do Site.

Antes de qualquer alteração autorizada, registrar presença e valores não secretos das quatro variáveis de quota anteriores, sem capturar credenciais. Na reversão restaurar esses valores ou remover somente as variáveis acrescentadas. Conferir revisão de ambiente e deployment efetivo após a restauração.

## Evidências a vincular

O [aceite HML](supabase-hml-acceptance-20270102.md) identifica a sessão master e as limitações por deployment. O [CI integrado da #274](https://github.com/gmtth/beta-all/actions/runs/53325665414) passou 9/9. Os testes de painel e autorização em fixtures ficam no CI do SHA candidato. HML não comprova a identidade ou o papel efetivo em PRD.


## Atualização HML v47

A fonte Site a99e8f3e7e42f7391d88e003d67e0fe3c125ed1e foi publicada no deployment appgdep_6b392d6bf4b08191a2191cd6bf532974, configuração 33. Basic e deep autenticados confirmaram v47, traces 73320dcd-6c42-4b8f-a1fb-b15e008a39fb e 180ad549-1a18-4542-8954-21d487a16edb. Uma busca filtrada falhou sem diagnóstico capturado e passou no único reteste. O custo da consulta e os gates de identidade e painel não master ainda exigem comprovação. PRD permanece em v175 sem publicação nesta rodada.
