# Aceite e promoção segura do painel Supabase

## Evidência disponível

Na #271, o saldo é a quota configurada menos o tamanho atual do banco, limitado a zero. Sem configuração válida, o saldo fica indisponível. A amostra de Movidesk e ClickUp mede bytes UTF-8 de texto lógico, sem atribuição física por fonte. Cobertura parcial não é extrapolada. Processos usam relações físicas dedicadas.

Os testes de handler verificam 401 sem sessão e 403 sem papel master antes da medição. A ACL SQL nega execução a anon e authenticated. O [ensaio PostgreSQL](supabase-usage-postgres-evidence-20270102.md) registra EXPLAIN, acesso negado, dados sintéticos e rollback. Os testes de quota cobrem referência divergente, data futura, valor inválido e saldo limitado a zero.

O Playwright direcionado da #271 passou 5/5 em 390 e 1200 px com API simulada. Inclui quota ausente, amostras parciais e vazias, métricas desconhecidas, gráfico, atualização, retry e overflow. Os dois asserts adaptados foram autorizados por Matheus às 13h00. O Tester repetiu a execução e o revisor independente verificou o diff. O [registro HML](supabase-hml-acceptance-20270102.md) contém a observação master independente e o estado do reteste pós-deployment.

## Ordem de promoção

1. Revisor confirma head, main, CI, revisão independente e autorização. Integrar serialmente e exigir CI completa no SHA integrado.
2. Confirmar ledger e projeto Beta. Somente Revisor instala uma vez as duas funções autorizadas, v1 antes de v2, verificando proprietário, search_path e ACL efetiva. Não alterar tabelas, grants amplos ou dados.
3. Em HML, confirmar organização, projeto único, plano, quota e unidade com operador autorizado. Somente então configurar as quatro variáveis descritas no [complemento](supabase-capacity-followup-implementation.md) no servidor HML. Verificar o painel em sessão master e os limites de autorização em sessões nativas permitidas. Registrar SHA, versão, horário e respostas agregadas sanitizadas.
4. Promoção PRD permanece bloqueada até aceite HML e verificação exaustiva da versão integrada. Somente o Revisor pode confirmar a liberação autorizada por Matheus. Conferir separadamente a organização e o projeto efetivos de PRD. Não copiar referências ou datas de HML. Se não houver confirmação de quota, manter as quatro variáveis ausentes em PRD e exibir saldo indisponível.
5. A configuração de quota não requer chave adicional. Manter credenciais existentes exclusivamente no servidor, sem exportar, copiar para o cliente ou ampliar permissões. Verificar a configuração por presença e escopo, sem registrar valores secretos. Somente após a liberação, Revisor publica a mesma versão aprovada e registra o resultado.

## Reversão

Se houver falha de autorização, exposição, erro ou latência incompatível, interromper a promoção. Reverter primeiro a aplicação consumidora para versão compatível. Se necessário e autorizado, Revisor verifica dependências e executa apenas os rollbacks v2 e depois v1. Retirar apenas as variáveis de quota acrescentadas no ambiente afetado. Preservar tabelas e dados. Registrar evidências e manter PRD intacta até a liberação.
