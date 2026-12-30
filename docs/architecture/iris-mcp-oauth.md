# Arquitetura OAuth da Íris MCP

## Decisão

ChatGPT e Codex conectam-se ao URL `https://beta-mcp.thngrns.chatgpt.site/mcp/`. O Worker da Íris é a autoridade para descoberta, autenticação e autorização desse recurso. Os Sites de Produção e Homologação hospedam o Worker. Seus manifestos devem manter desabilitada a capability nativa `mcp`, pois o OAuth gerenciado pelo Sites ocupa o mesmo caminho de descoberta e anuncia outro emissor. A reversão dessa decisão exige revisão explícita da arquitetura e evidência de compatibilidade nos dois clientes. Um eventual plugin nativo do Sites precisa de um endpoint separado e de uma decisão específica sobre identidade e permissões.

| Superfície | Contrato |
| --- | --- |
| Discovery do recurso | `/.well-known/oauth-protected-resource/mcp`, variante com barra, variante na raiz e alias sob `/mcp` retornam a mesma identidade de recurso, com a barra final e o emissor do próprio ambiente. Preservar aliases históricos para clientes existentes. |
| Discovery do emissor | `/.well-known/oauth-authorization-server` anuncia `/oauth/authorize`, `/oauth/token`, CIMD, PKCE S256, identificação do emissor na resposta, cliente público e refresh. A seleção de CIMD pode depender do cliente. DCR e OIDC não fazem parte deste contrato. |
| Escopos | O recurso anuncia `movidesk:read`, `movidesk:write`, `knowledge:read`, `knowledge:write` e `feedback:write`. `movidesk:write` começa desativado para todas as contas, inclusive master, e requer concessão administrativa explícita. Ainda não há ferramenta ativa de edição de chamados. Cada ferramenta declara o mínimo necessário. `offline_access` é do emissor e habilita renovação para os clientes previstos. A concessão efetiva respeita o pedido, a conta e o aceite vigente. |
| Login | Preservar callbacks aceitos do ChatGPT e o loopback do Codex, validação de redirecionamento, PKCE, vínculo do token ao recurso, expiração, renovação e revogação. Preservar também o cliente predefinido compatível. |
| MCP | Descoberta e catálogo públicos nos transportes moderno e legado. Operações protegidas exigem token e permissões. Os desafios OAuth apontam para os metadados da Íris. Manter o catálogo e as capacidades existentes do Worker. |

## Evidência e evolução

- A [#112](https://github.com/gmtth/beta-all/pull/112) corrigiu a descoberta moderna e preservou os aliases do OAuth. A [#168](https://github.com/gmtth/beta-all/pull/168) tornou descoberta e catálogo públicos com autorização nas ferramentas.
- A [#147](https://github.com/gmtth/beta-all/pull/147) ativou a capability nativa do Sites, registrada em Produção v133. A intenção era provisionar e sincronizar um plugin nativo. O plugin nativo e a conexão manual pelo URL são superfícies distintas. A retirada da capability pode afetar o provisionamento, a atualização ou o uso daquele plugin. A integração precisa considerar instalações existentes.
- Em 2026-12-15, Produção retornou `auth.openai.com` e `openid resource.invoke email offline_access profile` no caminho exato `/.well-known/oauth-protected-resource/mcp`, o mesmo emissor e escopos das capturas. Nesse mesmo host a variante com barra, a raiz e o alias sob `/mcp` retornaram os dados da Íris. Homologação, cujo manifesto não ativa a capability, retornou os dados da Íris nas duas variantes do caminho. A evidência histórica disponível descreve os metadados e o fluxo, sem capturas da interface anterior.

## Bloqueios e aceite

1. O teste de manifesto no workflow Quality checks e o pré-voo de publicação rejeitam a capability nativa. O pré-voo confere tanto a fonte do monorepo quanto o checkout de publicação.
2. Os testes Workerd exercitam todas as rotas públicas de discovery listadas acima. A suíte OAuth preserva PKCE, clientes, escopos, recursos e renovação. A suíte MCP preserva o catálogo, a autorização e os transportes.
3. Após publicação autorizada, rodar `node scripts/smoke-iris-oauth-discovery.mjs production` ou o workflow manual **Iris OAuth live discovery**. O smoke exige concordância entre as variantes do recurso e os metadados do emissor, sem seguir redirecionamentos. Workerd sozinho não representa o roteamento da plataforma.
4. Em conexão nova no ChatGPT e no Codex, começar apenas pelo URL MCP, conferir emissor, endpoints, CIMD e escopos descobertos, concluir login e testar uma ferramenta de leitura. Conferir também reconexão de uma instalação existente. Testar separadamente um plugin nativo já provisionado, caso esteja em uso. A interface pode exigir selecionar CIMD e aceitar os termos. O smoke público não valida esse fluxo interativo.

Referência externa: [Autenticação para plugins — OpenAI](https://developers.openai.com/plugins/build/auth).


## Sessão Cencihub em avaliação em homologação

Para o escopo cencihub:read, a proposta exige autenticação individual na página de consentimento da Íris. O servidor envia a senha exclusivamente à API Cencihub HML. A senha não é persistida. O bearer retornado fica dentro de um envelope autenticado AES-256-GCM nas credenciais OAuth emitidas pela Íris. Códigos, tokens de acesso e de renovação têm usos criptográficos separados e são vinculados ao usuário, cliente e recurso. O D1 mantém os hashes e os controles de concessão existentes.

A sessão dura no máximo 15 minutos e respeita a validade informada pela origem. A renovação OAuth não prolonga a sessão Cencihub. O usuário reconecta quando ela expira. O secret CENCI_SESSION_KEY é exclusivo do ambiente HML e sua rotação invalida os envelopes. A revogação dos registros OAuth continua sendo aplicada.

O formato aumenta o tamanho das credenciais e exige validação real no ChatGPT Web e no Codex antes de qualquer liberação. O login fica restrito ao host de homologação e ao desenvolvimento local. A implementação não autoriza publicação em produção.

## Reconexão e diagnóstico

Existem duas transações. ChatGPT autoriza o MCP em `/oauth/authorize`, com o recurso da Íris, callback do conector e PKCE. Quando falta sessão do Site, a Íris encaminha o retorno como caminho relativo a `/signin-with-chatgpt`. O login gerenciado pelo Site usa seu próprio cliente, callback e parâmetros de identidade.

O endpoint de login da OpenAI rejeitou `resource` não vazio no teste sintético de 2026-12-22. Esse parâmetro é necessário na transação MCP e não deve ser copiado para o login do Site. A origem da configuração interna do botão de reconexão do ChatGPT permanece sem confirmação.

Se a conexão salva usar o emissor incorreto, confira a descoberta ao configurar um novo servidor MCP personalizado com `https://beta-mcp.thngrns.chatgpt.site/mcp/`. Preserve a conexão existente até validar a nova. Os endpoints esperados são `/oauth/authorize` e `/oauth/token` na origem da Íris. Se o botão continuar enviando a solicitação ao login OpenAI, encaminhe ao suporte da plataforma um relato privado com horário e códigos de erro, sem URL de sessão ou credenciais.

## Verificação

A CI executa os testes sintéticos de fronteira e valida a revisão Git com `gh`. O smoke público pode ser executado com `node scripts/smoke-iris-oauth-discovery.mjs production` ou `homolog`. Ele confere discovery e o primeiro redirecionamento do login sem seguir URLs de autorização. O workflow manual **Iris OAuth live discovery** executa o mesmo smoke e pode ser iniciado com `gh workflow run iris-oauth-live.yml -f target=production` após autenticar o GitHub CLI. Esse teste não valida a interface de reconexão nem a troca de tokens no cliente.
Para verificar uma PR localmente com o GitHub CLI, autentique com `gh auth login --hostname github.com --web`, instale as dependências em `mcp/movidesk` com `npm ci` e execute, na raiz, `node tester/tests/scripts/test-iris-oauth-github.mjs --pr 183`. A árvore deve estar limpa e no mesmo SHA da PR. O comando confere a árvore remota, executa os testes sintéticos e consulta os checks do SHA. Checks obrigatórios ausentes, pendentes ou com conclusão diferente de sucesso fazem o comando falhar. Os nomes obrigatórios são conferidos contra os jobs do workflow de qualidade nos testes sintéticos. Use `--target homolog` ou `--target production` para incluir o smoke público do ambiente autorizado. A consulta usa acesso de leitura e não publica nem mescla alterações.

### Escopos de conexão e reconexão

A descoberta do recurso anuncia o catálogo completo de escopos independentemente das permissões da conta. O desafio de token inválido aponta para os metadados sem restringir os escopos. O desafio de permissão insuficiente informa somente os escopos exigidos pela operação. O recurso Cencihub HML continua separado. O cliente escolhe os escopos enviados; o backend verifica cada operação individualmente.

O cliente controla a requisição OAuth que envia. Caso solicite um subconjunto, a tela identifica os escopos habilitados e não solicitados, assim como os solicitados e não habilitados. A concessão fica limitada ao que foi solicitado, apresentado como concedível e permanece habilitado no momento do aceite. A resposta informa o escopo efetivamente concedido quando diferente do pedido original. A confirmação no botão de reconexão de cada cliente exige teste interativo.
