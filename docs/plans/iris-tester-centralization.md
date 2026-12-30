# Plano de centralização dos testes e do papel Tester

## Objetivo e estado

Proposta solicitada em 2026-12-30. Centralizar a fonte dos testes em `tester/tests/`, criar o papel Tester e aproximar sua atuação da revisão independente. O usuário permanece como orquestrador e autoridade para decisões e autorizações. Este documento registra o plano. A implementação e as alterações de instruções ou testes existentes exigem aprovação explícita do escopo correspondente.

O Revisor deverá avaliar a entrega completa, incluindo código, documentação, instruções, segurança e evidências do Tester. O Tester deverá manter o inventário, criar e executar testes e registrar resultados e lacunas em `tester/DOSSIER.md`. O Revisor avaliará a suficiência das verificações de forma independente. A autoridade de merge e publicação em Produção permanece com o Revisor, sujeita à autorização vigente. O ponto exato de bloqueio antes de enviar branches ao GitHub ou abrir PRs deverá ser confirmado pelo usuário antes de alterar o fluxo Git.

## Escopo e limites

- Criar `tester/AGENTS.md`, `tester/DOSSIER.md` e `tester/tests/`, organizando testes por componente conforme o inventário. Manter dados e arquivos auxiliares de teste junto dos testes que os usam.
- Atualizar o AGENTS raiz e os AGENTS ativos dos componentes afetados, incluindo o Revisor. Apresentar as seções e impactos para aprovação prévia conforme o AGENTS raiz.
- Preservar código funcional, critérios, casos, dados e expectativas dos testes existentes. A movimentação e os ajustes de importação/configuração dos testes existentes precisam de autorização explícita do usuário.
- Manter testes de banco com mutação exclusivamente em banco temporário isolado na CI. Nunca executar pgTAP ou fixtures contra Produção.
- Não publicar ambientes nem alterar funcionalidades da Íris como efeito da migração.

## Etapa 1 — Organização e regras

1. Inventariar testes e validações existentes, incluindo MCP, plugin, Supabase, scripts, navegador, integração e casos embutidos em ferramentas de validação. Separar testes executáveis, dados auxiliares e validações estáticas.
2. Criar o AGENTS e o dossier do Tester, definir responsabilidades, limites e colaboração com o Revisor. Atualizar o AGENTS raiz e os componentes afetados após aprovação.
3. Registrar para cada teste o caminho atual, destino, componente, comando, dependências e evidência de execução de referência. Identificar ferramentas que exigem caminhos específicos.

Aceite — inventário rastreável e regras coerentes, com responsáveis e limites claros.

## Etapa 2 — Migração dos testes

1. Mover os testes e seus dados auxiliares para `tester/tests/`, mantendo uma única fonte de cada teste. Remover os arquivos antigos ao movê-los, sem deixar cópias ou versões paralelas.
2. Ajustar somente caminhos, importações e preparação indispensáveis. Preservar casos, critérios, expectativas e limites existentes.
3. Comparar inventários antes e depois, verificando que cada teste e arquivo auxiliar continua representado e executável.

Aceite — nenhum teste perdido ou duplicado, nenhum critério enfraquecido e alterações de caminho rastreáveis. Conferir os caminhos antigos e o inventário para detectar cópias permanentes.

## Etapa 3 — Comandos e integração contínua

1. Atualizar comandos locais, configurações de execução e fluxos do GitHub para usar a fonte central.
2. Executar os testes diretamente de `tester/tests/` sempre que possível. Conferir como Python, Node, navegador e SQL descobrem os arquivos. Se houver uma limitação comprovada de caminho, apresentar a menor adaptação necessária antes de implementá-la.
3. Preservar isolamento, permissões e cobertura dos jobs existentes, incluindo os testes de integração Supabase e as verificações específicas de skills.

Aceite — os comandos locais e os jobs descobrem e executam os mesmos casos previstos no inventário. Não criar mecanismos de cópia de testes por precaução.

## Etapa 4 — Validação conjunta

1. O Tester executa as verificações proporcionais disponíveis e registra comandos, resultados, cobertura, falhas e limitações. Evidências de testes locais e de CI devem ser identificadas separadamente.
2. O Revisor compara o inventário e os critérios anteriores com os novos, confere os resultados, as instruções e o diff completo e aponta bloqueios ao implementador. O Tester revalida correções relevantes.
3. Registrar a decisão e os resultados nos dossiers canônicos, com links para as evidências. Solicitar integração somente pelo fluxo autorizado.

Aceite — revisão independente favorável, inventário reconciliado, comandos e verificações preservados e limitações declaradas.

## Riscos e recuperação

Mudanças de caminho podem quebrar importações, descoberta automática e comandos de CI. Comparar a execução anterior e posterior por componente e verificar explicitamente a quantidade de casos executados. Se uma etapa falhar, corrigir o caminho ou reverter os movimentos correspondentes pelo histórico Git, preservando critérios e dados. Dividir a migração em entregas verificáveis se necessário, seguindo a regra de uma PR por worktree.
