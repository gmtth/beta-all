# Plano de centralização dos testes e do papel Tester

## Objetivo e estado

Proposta solicitada em 2026-12-30. Centralizar a fonte dos testes em `tester/tests/`, criar o papel Tester e aproximar sua atuação da revisão independente. O usuário permanece como orquestrador e autoridade para decisões e autorizações. O usuário aprovou as alterações de instruções e os ajustes de caminhos dos testes existentes. A implementação está na PR #242; resultados e pendências ficam no [dossier do Tester](../../tester/DOSSIER.md).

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

## Proposta concreta de alterações nas instruções

O usuário solicitou iniciar o trabalho em 2026-12-30. Para cumprir a aprovação prévia dos AGENTS, apresentar o escopo abaixo antes de editar esses arquivos. Os testes existentes também exigem autorização explícita para movimentação e ajustes de caminhos. Os critérios de aprovação permanecem intactos.

| Arquivo e seção | Mudança proposta |
|---|---|
| `AGENTS.md` raiz, roteamento e fluxo de desenvolvimento | Acrescentar Tester como responsável pela organização e execução dos testes em `tester/tests/`. Exigir fonte única e revisão independente do conjunto pelo Revisor antes da integração. Preservar a autorização do usuário para merge, publicação e alterações de testes existentes. Confirmar separadamente se a revisão deve impedir também o primeiro push. |
| `tester/AGENTS.md`, novo | Definir leitura inicial, inventário, criação e execução de testes, registro de evidências e colaboração com o Revisor. Proibir enfraquecer testes existentes sem autorização e executar testes mutáveis contra Produção. |
| `revisor/AGENTS.md`, escopo e autoridade | Conferir a entrega completa e as evidências do Tester, inclusive testes removidos ou duplicados. Preservar os limites de somente revisão e a autoridade exclusiva de merge e publicação em Produção. |
| `mcp/movidesk/AGENTS.md`, verificação e comandos | Atualizar caminhos dos comandos de teste para a pasta central, preservando os contratos do MCP e a exigência de autorização para mudar testes. |
| `plugins/iris/AGENTS.md`, validação local e preservação de fontes | Atualizar referências dos testes e dados auxiliares movidos. Preservar os validadores e o gate de aprovação de skills. |
| `infra/supabase/AGENTS.md`, segurança do banco | Apontar a fonte dos testes SQL para o Tester e preservar execução apenas em banco efêmero isolado. Verificar o comando suportado antes de mudar o caminho. |
| `webver/AGENTS.md`, validação e manutenção | Atualizar somente referências a testes que efetivamente forem movidos. Preservar regras de empacotamento e distribuição. |

O benefício esperado é localizar cada teste em um só lugar e tornar visíveis os resultados antes da integração. Os riscos são comandos quebrados, testes não descobertos e perda de cobertura. Validar por comparação de inventário e quantidade de casos, execução dos comandos locais e CI, busca por cópias antigas e revisão independente do diff. Se necessário, reverter os movimentos e ajustes de caminhos pelo Git. Nenhuma mudança funcional ou publicação faz parte deste plano.

## Proposta complementar — coordenação pelo AGENTS raiz

Em 2026-12-30, o usuário aprovou a proposta complementar. O AGENTS raiz foi atualizado na PR #242 e revisado pelo Revisor. Alterações futuras de AGENTS continuam sujeitas à aprovação explícita do escopo.

| Arquivo e seção | Mudança proposta |
|---|---|
| `AGENTS.md` raiz, Leitura por tarefa | Manter a leitura obrigatória do AGENTS e dossier raiz em toda tarefa, inclusive quando iniciada em um componente. Identificar responsáveis e participantes por tipo de trabalho. |
| `AGENTS.md` raiz, Coordenação com subagentes | Incentivar a delegação quando houver ganho de independência, qualidade ou execução paralela. Definir escopo, instruções, retorno e limites de cada subagente. O coordenador confere e integra os resultados. |
| `AGENTS.md` raiz, Tester e revisão da entrega | Encaminhar alterações de comportamento e código ao Tester conforme o impacto. Solicitar revisão independente ao Revisor antes de apresentar uma entrega relevante como pronta para integração. Encaminhar achados ao implementador e revalidar as correções pertinentes. |
| `AGENTS.md` raiz, Coordenação com subagentes | Distinguir a coordenação do desenvolvimento da orquestração da Íris entregue aos usuários. Permitir execução direta em tarefas simples e registrar a ausência de revisão independente quando não houver subagentes disponíveis. |

O mapa proposto associa mudanças de MCP, plugin, Supabase e Webver ao implementador do componente, com participação do Tester conforme impacto e do Revisor na entrega relevante. Mudanças em testes passam pelo Tester e pela revisão independente. Pedidos de merge e publicação MCP em Produção seguem exclusivamente ao Revisor. Publicação em Homologação continua exigindo pedido explícito e validação pelo implementador autorizado.
O usuário mantém a autoridade de decisão. O Revisor mantém a autoridade exclusiva de merge e publicação MCP em Produção conforme os gatilhos vigentes. O Tester não autoriza publicação. Os agentes de componentes seguem o raiz e suas instruções específicas. A proposta não altera a autorização de testes existentes, o fluxo de push ou os gates de publicação.

O benefício esperado é reduzir encaminhamentos esquecidos e tornar a revisão independente verificável. O risco é delegar tarefas pequenas sem necessidade. Validar o texto com cenários de MCP, plugin, Supabase, Webver e documentação, incluindo indisponibilidade de subagentes. Conferir links e limites de autoridade. A reversão consiste em restaurar as seções alteradas do AGENTS raiz. Os AGENTS dos componentes, skills e código funcional permanecem fora desta proposta.

## Inventário inicial

Na `main` de referência `01e68fbe`, uma busca por nomes e caminhos típicos encontrou 136 arquivos candidatos, incluindo documentos e dados auxiliares. A distribuição foi 95 em `mcp/movidesk/tests/`, 23 em `plugins/iris/tests/`, 12 em `infra/supabase/tests/`, 5 em `scripts/tests/` e 1 no spike MCP. A contagem é preliminar e não representa 136 testes executáveis. O inventário da migração classifica os arquivos e relaciona os comandos em [tester/INVENTARIO.md](../../tester/INVENTARIO.md).

## Estado de conclusão — 2026-12-30

As etapas de organização, migração, comandos e validação foram implementadas na PR #242. O [inventário](../../tester/INVENTARIO.md) e o [dossier do Tester](../../tester/DOSSIER.md) registram caminhos e evidências. A integração depende de pedido explícito ao Revisor. A referência da skill iris-mod-artefatos permanece pendente por decisão do usuário. O bloqueio de push antes da revisão continua sem alteração de regra.
