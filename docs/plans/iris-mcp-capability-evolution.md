# Plano de evolução das capacidades MCP da Íris

**Estado:** execução autorizada em 2026-12-14. Ondas 8–10 têm MVP local no commit `5be1d24d14094d090166bc9f7e07a0219f277fd5`; ondas 13 e 15 no commit `fb67da086aef14fdac3d932040ff5685f3441f6c`; Onda 11 no commit `6a4d0de9255664c7e9f52be972b6e5161f66951e`; ondas 12 e 14 estão implementadas localmente nesta PR nova. A Onda 12 aplica Tasks negociadas por chamada para análise de recorrências, estado D1 por usuário/resource e reautorização; a Onda 14 usa bus D1 entre isolates com HMACs derivados de segredo do servidor no armazenamento e mantém a URI assinada só em memória. Nenhuma onda 8–15 foi formalmente aceita pelo ChatGPT/ambiente integrado; os gates restantes estão nos dossiers.
**Escopo:** implementar e validar as 15 ondas nesta fase. Ondas 8–15 deixaram de ser apenas uma avaliação condicional por pedido explícito do usuário; limitações de suporte do host serão registradas e testadas sem declarar consumo que não foi observado.
**Fora do escopo:** publicar ou alterar ambientes externos sem o fluxo e autorização próprios, mudar escopos sem necessidade, ou iniciar expansões posteriores antes da revisão final.
**Fonte normativa:** [contrato de capacidades MCP](../../mcp/movidesk/AGENTS.md#contrato-de-capacidades-e-metadados-mcp).
**Estado/evidências:** [dossier MCP](../../mcp/movidesk/DOSSIER.md#revisão-de-capacidades-e-metadados-mcp-2026-12-13).

## Objetivo da fase

Entregar um MCP interoperável, seguro e observável para as operações úteis à Íris, respeitando os contratos existentes e as capacidades declaradas no wire. A fase tem 15 ondas ordenadas: ondas 1–7 fecham o núcleo obrigatório; ondas 8–15 agora também devem ser implementadas no servidor. Suporte do cliente é um gate separado de compatibilidade e disponibilidade, não evidência automática de que o servidor implementou ou de que o ChatGPT consumiu a capacidade.

Cada onda é uma unidade de entrega: verificar baseline, construir o MVP mínimo, adicionar testes de contrato/segurança, obter revisão, validar em Homologação após autorização e atualizar o dossier. A aprovação de uma onda não comprova a seguinte. As expansões estão no backlog pós-fase e só começam depois que toda a fase for encerrada e priorizada.

## Regras comuns de execução e aceite

- Preservar os nomes, schemas, escopos mínimos, recursos OAuth, autorização por pessoa, limites de cliente e compatibilidade já suportada nas 19 ferramentas MCP atuais. Mudança incompatível exige análise e gate próprio antes de implementação.
- Não anunciar capability antes de implementá-la e exercitá-la no transporte/cliente aplicável. `server/discover` e respostas JSON no fio (“wire”) são a evidência; configuração interna do SDK, teste unitário ou build isolados não bastam.
- Para toda leitura ou escrita protegida, verificar positivo e negativo, escopos e identidade no backend, isolamento de cliente, resposta vazia, fonte indisponível, erro sanitizado e ausência de efeito colateral não autorizado.
- Usar fixtures sintéticas e D1 efêmero quando o teste persistir estado. Não inserir exemplos de teste na única base Beta Supabase de Produção. Testes live read-only só após confirmar destino, autorização e escopo.
- Em cada onda, executar testes focados, regressões MCP/Node/Workerd, typecheck e build proporcionais; registrar evidência humana quando o cliente final precisar confirmar apresentação ou suporte.
- Capacidades das ondas 8–15 devem ter implementação exercitável no transporte, testes positivos/negativos e capability anunciada somente quando o runtime a implementar. Se o host não consumir a capacidade, registrar a limitação e manter o teste do servidor; não alegar disponibilidade no ChatGPT sem smoke real.
- Não publicar sem pedido explícito e seguir o fluxo de merge/publicação do AGENT raiz. A validação do cliente ChatGPT é um gate separado da CI local.

## Baseline conhecido antes das ondas

- **Onda 1:** `server/discover`, catálogo moderno e transporte legado foram implementados e a Homologação v6 respondeu discovery/rota sem bearer. O catálogo autenticado no ChatGPT e uma leitura real ainda aguardam reconexão do usuário, então a onda segue parcial.
- **Onda 2:** dossier registra handlers com identidade/versão `movidesk-mcp`/`1.1.0` em mais de um ponto; nome público desejado `iris-mcp` e versão central ainda não estão satisfeitos.
- **Ondas 3–7:** catálogo de 19 ferramentas, schemas e `securitySchemes` existem, mas a revisão estática identificou falta de assertions integrais de wire para metadados/capabilities, cache e comportamento completo. Não contar existência de código como aceite.
- **Ondas 8–10:** recursos, prompts e completion têm implementação local; faltam CI/revisão/validação do cliente.
- **Onda 11:** elicitation implementada localmente; confira os gates restantes no dossier.
- **Ondas 12 e 14:** implementação local nesta PR. Tasks só assíncrona para recorrência e quando há capability por chamada; sem ela permanece síncrona. Subscriptions notificam URI apenas após uma leitura autorizada observar alteração; catálogo estático não emite `tools/list_changed`. Faltam CI, revisão e confirmação de uso pelo host real.
- **Ondas 13 e 15:** paginação moderna e ícone do servidor estão em implementação local na PR #115; faltam suíte integral, CI e validação de exibição pelo host.

Os pontos acima são um resumo de baseline; SHAs, deployment e limites da evidência estão no dossier MCP e devem ser revalidados quando cada onda começar.

## Ondas da fase

### Onda 1 — descoberta moderna, tools/list e tools/call com compatibilidade legada

- **Benefício:** o cliente consegue identificar a versão/protocolo e descobrir e invocar as ferramentas existentes, sem quebrar clientes legados já suportados.
- **MVP:** implementar as versões modernas MCP declaradas, incluindo `server/discover`, `tools/list` e `tools/call`; validar envelopes e versões; preservar transporte legado apenas nas versões atualmente suportadas; devolver erros MCP/HTTP coerentes.
- **Limites:** somente catálogo atual de ferramentas; sem declarar recursos, prompts, elicitation ou outras capabilities opcionais.
- **Dependências:** runtime MCP central e inventário dos clientes/transports suportados.
- **Aceite:** Workerd/Miniflare confirma descoberta e chamada com e sem bearer; versão/envelope inválido falha de forma explícita; cada transporte legado coberto mantém o contrato; teste autenticado em Homologação e cliente-alvo lista e executa leitura autorizada.
- **Encerrar sem código:** só se a auditoria wire demonstrar que a implementação atual satisfaz integralmente os itens e a compatibilidade legada; guardar a saída e clientes testados.
- **Expansão pós-fase:** negociar versões futuras e adicionar clientes só quando necessários, cada um com matriz de compatibilidade.

### Onda 2 — identidade estável do servidor e versão centralizada

- **Benefício:** cliente, suporte e logs conseguem reconhecer sem ambiguidade a Íris e a versão efetiva do runtime.
- **MVP:** nome público normativo `iris-mcp`, uma versão obtida de fonte central única e metadados consistentes em todos os handshakes modernos e legados.
- **Limites:** não renomear host, Site, repositório, tabelas, schema Supabase nem ferramentas existentes.
- **Dependências:** inventário de metadados de cada transporte e decisão de compatibilidade da identidade anterior.
- **Aceite:** testes serializados provam nome/versão idênticos nos transports; nenhuma cópia de versão hardcoded em handlers; cliente-alvo exibe a conexão corretamente; reconexão não quebra tokens/resource existentes.
- **Encerrar sem código:** não aplicável se os nomes/versões atuais divergirem do contrato; apenas remover uma alteração proposta se demonstrar incompatibilidade não mitigável.
- **Expansão pós-fase:** automatizar proveniência de build/commit e matriz de versões por ambiente, sem expor dados de implantação ao modelo.

### Onda 3 — metadados completos das ferramentas

- **Benefício:** cliente e modelo conseguem escolher a ferramenta, validar parâmetros e interpretar resultados usando o contrato publicado.
- **MVP:** preservar no JSON serializado `name`, `title`, `description`, `inputSchema`, `outputSchema` quando existente, `annotations` verdadeiras e `_meta` utilizado; manter consistência entre catálogo moderno e legado.
- **Limites:** não inventar output schemas, annotations, nem ícones. `readOnlyHint`, `destructiveHint` e `openWorldHint` precisam refletir comportamento real.
- **Dependências:** ondas 1–2 e inventário por ferramenta das definições de origem, adapters e JSON wire.
- **Aceite:** teste percorre todas as 19 ferramentas e compara integralmente campos aplicáveis; prova schemas válidos, annotations verdadeiras, ausência de metadados perdidos e paridade onde devida; cliente seleciona e chama as ferramentas sem erro de schema.
- **Encerrar sem código:** item individual só se metadado for inaplicável e isso for registrado; a onda não fecha com ferramenta omitida da cobertura.
- **Expansão pós-fase:** schemas de saída mais ricos, exemplos de uso e metadados adicionais somente quando suportados pelo cliente e úteis para reduzir erros.

### Onda 4 — securitySchemes com escopos mínimos por ferramenta

- **Benefício:** cliente aprende qual permissão cada operação exige e solicita somente acessos necessários.
- **MVP:** manter a extensão `securitySchemes` usada pelo conector deste projeto, declarada no nível correto do objeto da ferramenta serializado; mapear exatamente o scope mínimo de todas as 19 operações.
- **Limites:** documentar como extensão de interoperabilidade, não campo universal obrigatório MCP; não ampliar scope nem confiar na declaração do cliente como enforcement.
- **Dependências:** catálogo e contratos OAuth da onda 3 e configuração real de scopes no servidor.
- **Aceite:** teste wire de cada ferramenta compara scopes anunciados ao backend; chamadas positivas funcionam; negativas sem scope devolvem desafio/erro correto e não tocam backend nem gravam dados.
- **Encerrar sem código:** se uma ferramenta for pública, documentar justificativa e teste de acesso; nenhuma ferramenta protegida pode ficar sem scope.
- **Expansão pós-fase:** negociar extensões alternativas com outros hosts apenas após comprovar que o mecanismo atual não é interoperável.

### Onda 5 — OAuth e metadados do recurso protegido

- **Benefício:** conectar e renovar com segurança, vincular autorização ao recurso certo e bloquear escopos, contas ou consentimentos inválidos.
- **MVP:** discovery OAuth e Protected Resource Metadata coerentes com endpoints/grants implementados; PKCE; audiência/recurso canônico; identidade autenticada, conta ativa, consentimento vigente e escopo verificados em cada chamada; refresh apenas conforme contrato atual.
- **Limites:** nenhuma identidade/papel enviado pelo modelo; tokens/secrets nunca no log ou resposta; permissão ausente não bloqueia outros scopes independentes.
- **Dependências:** ondas 1–4, estado atual OAuth/termos e cliente MCP.
- **Aceite:** testes positivos e negativos para token ausente, inválido, expirado, revogado, audiência errada, scope insuficiente, conta desativada e consentimento vencido; metadados lidos do endpoint publicado; fluxo completo OAuth e uma operação autorizada no ChatGPT.
- **Encerrar sem código:** só para subitem já coberto por teste wire e smoke registrado; cliente incompatível requer decisão explícita, não enfraquecimento dos controles.
- **Expansão pós-fase:** integração corporativa de identidade/SSO e revogação administrativa avançada se houver necessidade comprovada.

### Onda 6 — resultados estruturados, erro, vazio e fonte indisponível

- **Benefício:** a Íris pode distinguir “não encontrou” de falha operacional e explicar resultados sem dados ambíguos.
- **MVP:** manter `content`, `structuredContent` quando definido, `isError`, mensagens sanitizadas, limites e distinção explícita entre busca vazia, autorização insuficiente, fonte indisponível e falha técnica.
- **Limites:** não devolver corpo bruto do provedor, token, SQL, stack trace, dados não autorizados ou uma lista vazia como substituto silencioso de falha.
- **Dependências:** catálogo/serialização das ondas 1–5 e contratos atuais de tools.
- **Aceite:** cada ferramenta cobre resposta típica, vazia, inválida, limite/truncamento, indisponibilidade e falha; asserted wire não contém segredo/PII; resposta do cliente interpreta erro e vazio de forma distinta.
- **Encerrar sem código:** campos já conformes podem ser mantidos se os testes verificarem cada classe de resultado.
- **Expansão pós-fase:** mensagens de recuperação específicas por operação, códigos diagnósticos estáveis e telemetria agregada sem conteúdo sensível.

### Onda 7 — ordem estável do catálogo e política de cache segura

- **Benefício:** reduz rediscovery e variações de escolha, mantendo lista correta para cada identidade e conjunto de permissões.
- **MVP:** catálogo determinístico; definir headers/cache validators compatíveis com protocolo; qualquer cache deve ser limitado por usuário, autorização, scopes e versão do catálogo, ou ser desativado quando isolamento não puder ser demonstrado.
- **Limites:** cache não pode compartilhar lista ou resultados de um usuário/cliente com outro; sem cache de chamadas de escrita ou resultados sensíveis sem chave e invalidação comprovadas.
- **Dependências:** ondas 1–5; prova do comportamento real do cliente e das respostas HTTP.
- **Aceite:** testes repetidos confirmam ordem e versão estáveis; concorrência entre duas identidades/scopes comprova isolamento; alterações de catálogo invalidam cache; sem cache, headers impedem persistência compartilhada indevida.
- **Encerrar sem código:** cache pode ficar explicitamente desativado se o ganho não justificar complexidade; a ordem ainda deve ser determinística.
- **Expansão pós-fase:** cache eficiente por versão com invalidação distribuída e métricas antes/depois, condicionado ao volume medido.

### Onda 8 — Resources e templates de resources

- **Benefício:** permite navegar itens de conhecimento curados, quando navegação for melhor que busca textual.
- **MVP:** expor um conjunto pequeno de processos aprovados, somente leitura, com URI estável, classificação, fonte e escopo de cliente verificados no backend a cada leitura; validar o ChatGPT como gate separado.
- **Limites:** sem listagem irrestrita da base, proposta pendente, dado de outro cliente ou URI adivinhável que contorne `knowledge:read`/autorização. Templates só se a seleção dinâmica for necessária.
- **Dependências:** autorização e classificação atuais, teste de isolamento por cliente e decisão de navegação por usuário.
- **Aceite:** comparação sintética busca vs navegação comprova caso de uso; cliente lê apenas resources autorizados; tentativa sem scope, cross-client e resource inexistente falha sem vazamento; suporte demonstrado em cliente real.
- **Fechar sem código:** somente após demonstrar incompatibilidade técnica incontornável e obter nova decisão explícita do usuário; falta de suporte no ChatGPT não apaga a implementação do servidor.
- **Expansão pós-fase:** coleção paginada, templates versionados e referências correlatas após uso e escala comprovados.

### Onda 9 — Prompts MCP

- **Benefício:** pode oferecer fluxos selecionáveis em hosts MCP genéricos que não usam as skills do plugin.
- **MVP:** um prompt curto, reutilizável e seguro para um fluxo selecionável, sem copiar a skill `iris` nem codificar dados reais; testar `prompts/list`/`prompts/get` no transporte moderno.
- **Limites:** prompts não autorizam ferramentas nem substituem política, skill ou validação de backend.
- **Dependências:** prova de comportamento do host-alvo, catálogo atual e texto funcional aprovado.
- **Aceite:** cliente exibe o prompt; conteúdo usa somente instruções públicas/aprovadas; seleção não altera escopos e as ferramentas continuam aplicando seus gates.
- **Fechar sem código:** somente após demonstrar incompatibilidade técnica incontornável e obter nova decisão explícita do usuário; evitar duplicar o conteúdo da skill usando prompt pequeno e complementar.
- **Expansão pós-fase:** biblioteca pequena versionada de fluxos, baseada em telemetria de uso e manutenção explícita.

### Onda 10 — Completion para filtros

- **Benefício:** reduz erro ao preencher parâmetros de busca.
- **MVP:** completar um filtro de vocabulário não sensível, com valores autorizados e limitados para aquela identidade/cliente, resultado determinístico e limite baixo.
- **Limites:** nunca enumerar clientes, pessoas, e-mails, tickets ou conteúdo restrito; completion é conveniência, não fonte de autorização.
- **Dependências:** métrica/observação de erros de preenchimento, controle de acesso e sinal de suporte do host.
- **Aceite:** dados sintéticos validam ordenação, limite, prefixo, vazio e autorização; tentativa de enumeração não revela valores fora do escopo; a UX demonstra redução de erro.
- **Fechar sem código:** somente após demonstrar incompatibilidade técnica incontornável e obter nova decisão explícita do usuário; suporte do cliente fica como validação separada.
- **Expansão pós-fase:** completar vocabulário técnico/versionado com relevância e cache escopado, se reduzir erros sem aumentar exposição.

### Onda 11 — Elicitation estruturada

- **Benefício:** obter contexto faltante dentro de uma operação MCP e refinar a busca sem adivinhar.
- **MVP:** uma pergunta material por vez quando o host declarar capacidade; validar resposta contra schema e considerar resposta dado não confiável. Fallback segue pergunta conversacional atual. Resposta não vira conhecimento aprovado nem gravação automaticamente.
- **Limites:** sem elicitation por URL; sem pergunta que solicite segredo/dado desnecessário; sem bloquear resultado já útil quando contexto não é essencial.
- **Dependências:** capability-negotiation da onda 1, ferramenta de busca representativa e confirmação funcional/sênior de perguntas úteis.
- **Implementação local (2026-12-14):** no transporte moderno, `work_process_search` solicita um detalhe quando uma busca autorizada conclui sem resultados; a resposta é validada e usada em nova busca. Cliente sem `elicitation.form` recebe fallback conversacional. Teste sintético pelo Worker cobre pergunta, refinamento, fallback, cancelamento e ausência de gravação. Ainda falta resposta inválida, suíte/CI após commit e confirmação de uso pelo ChatGPT.
- **Aceite:** cliente com capability completa uma pergunta/resposta e refina resultados; cliente sem capability segue fallback; timeout/recusa/cancelamento não gera dado parcial ou escrita; evidência de resposta não altera base automaticamente.
- **Fechar sem código:** somente após demonstrar incompatibilidade técnica incontornável e obter nova decisão explícita do usuário; sem capability, preservar e testar fallback conversacional.
- **Expansão pós-fase:** formulários multi-campo condicionais, só após comprovar ganho e acessibilidade no cliente.

### Onda 12 — Tasks, progresso e cancelamento

- **Benefício:** permite acompanhar operações longas sem bloquear a conversa.
- **MVP:** suportar uma operação representativa com estado temporário isolado por identidade/recurso, revalidação OAuth em cada retomada e expiração/limpeza definida; fornecer progresso e cancelamento seguro. Medir duração e custo sem declarar benefício operacional não observado.
- **Limites:** nenhuma task sem duração/materialidade medida, nenhum estado global ou resultado compartilhado, nenhuma repetição de escrita ao retomar.
- **Dependências:** suporte negociado pelo host, operação longa real, persistência D1/controle de retenção e idempotência/revisão humana para escrita.
- **Compatibilidade observada (2026-12-14):** o SDK moderno fixado aceita `2026-07-28`, mas não oferece runtime Tasks para essa revisão. O adaptador fica na borda HTTP e implementa somente o contrato JSON-RPC público, sem usar handlers internos do SDK.
- **Decisão operacional atualizada (2026-12-14):** não configurar Cron no Site. A limpeza física de `mcp_tasks` ocorre nas chamadas de ciclo de vida Tasks e após cada evento de ferramenta MCP registrado, seguindo o padrão de limpeza oportunista dos logs. A task expira logicamente em 15 minutos e não pode ser lida depois disso; sem tráfego, a remoção física espera o próximo evento de ferramenta ou chamada Tasks. O teste wire deve provar a remoção quando uma ferramenta comum gera telemetria. O restante do contrato permanece: isolamento, limites, retomada autorizada e cancelamento.
- **Estado nesta PR:** MVP local para `movidesk_detect_recurrent_issues`; discovery anuncia a extensão, a task é persistida antes de responder, `tasks/get`/`tasks/cancel` renovam autorização e limitam lookup por `task_id + user_id + resource`. O pedido fica temporariamente no D1, com limite de 100 KB; se a execução perder o lease de 10 segundos, um poll autorizado pode retomá-la. Respostas acima de 1 MB falham com mensagem sanitizada; o teto de três tasks ativas por analista/recurso é aplicado por INSERT condicional atômico no D1. A ausência de capability preserva chamada síncrona. Cancelamento grava estado em D1, aborta localmente e é observado entre isolates pelo monitor D1; `AbortSignal` segue para chamadas Movidesk. `tasks/update` responde erro claro porque nenhuma task fica aguardando input. O status não inventa percentual: informa `working` e mensagem da etapa. Testes cobrem criação, conclusão, recuperação de lease, limpeza oportunista, admissão concorrente, modo síncrono, renovação de scope, isolamento entre analistas e cancelamento enquanto a chamada Movidesk está pendente.
- **Aceite ainda pendente:** revisão independente, CI e confirmação de polling/renderização no host real. Não há retry automático; a operação é somente leitura.
- **Fechar sem código:** somente após demonstrar incompatibilidade técnica incontornável e obter nova decisão explícita do usuário; manter Tasks sem ativação para operações que não aceitem execução retomável segura.
- **Expansão pós-fase:** agendamento/filas e várias operações concorrentes após medições de carga, disponibilidade e custo.

### Onda 13 — Paginação adicional do catálogo

- **Benefício:** permite que listas grandes cresçam sem truncamento, omissão ou duplicidade.
- **MVP:** implementar cursor MCP opaco, versionado e estável sem dados de usuário, validando cobertura sem salto/duplicidade com catálogo sintético maior que o limite.
- **Limites:** a lista atual de 19 ferramentas continua em uma página; a paginação MCP moderna usa o cursor padrão do protocolo, com teto de 100 itens por página. Não alterar o transporte legado nem criar paginação paralela incompatível.
- **Dependências:** medição de tamanho/limites do cliente, capability/protocolo da onda 1 e ordem estável da onda 7.
- **Estado de implementação (2026-12-14):** helper moderno de cursor opaco, versionado e vinculado ao SHA-256 do catálogo completo; fixture de 237 itens percorre páginas de 100 sem salto ou duplicação, e cursor malformado, adulterado ou obsoleto é recusado. O catálogo real de 17 permanece uma página. Falta exercitar listagem em múltiplas páginas através do handler MCP completo e do cliente host.
- **Aceite:** fixture maior que o limite valida todas as páginas, cursor inválido/obsoleto, mudança de metadados e ausência de duplicatas; cliente suporta percurso completo.
- **Fechar sem código:** somente após demonstrar incompatibilidade técnica incontornável e obter nova decisão explícita do usuário; a lista pequena pode continuar como uma página.
- **Expansão pós-fase:** paginação incremental de catálogo dinâmico após métricas mostrarem necessidade.

### Onda 14 — Notificações de catálogo e assinaturas de resources

- **Benefício:** permite que hosts atualizem lista/resource após mudança sem polling ou reconexão manual.
- **MVP:** tratar `notifications/tools/list_changed` e subscriptions de resources como subcapacidades distintas; notificar somente após atualização válida, respeitando cancelamento e isolamento da sessão.
- **Limites:** sem subscription para evento por cliente/registro nem conteúdo de origem; sem manter estado/polling contínuo sem necessidade.
- **Dependências:** onda 7 e, para resources, onda 8; suporte explícito do cliente e origem confiável da mudança.
- **Implementação local nesta PR (2026-12-14):** `subscriptions/listen` do SDK usa `D1ServerEventBus` para compartilhar eventos entre instâncias enquanto houver listeners; o polling para quando o último listener fecha e renova o lease dos mapeamentos privados de URI enquanto houver listener ativo. Assinaturas válidas de URI de processo são autorizadas com `knowledge:read`; a URI é mantida somente em memória no isolate da conexão, enquanto D1 armazena HMACs (URI e conteúdo) derivados do segredo de serviço já exigido pela consulta. O resource observa mudanças em nova leitura. D1 retém até 500 fingerprints HMAC, sem prazo temporal, e desalojará os mais antigos quando exceder o limite; nenhum corpo ou URI é armazenado em claro. A notificação usa a URI original apenas ao entregá-la a um listener inscrito. Testes com dois buses sobre D1 confirmam entrega cross-isolate para URI de busca, inclusive após avanço simulado além de cinco minutos, e ausência de consulta legível no banco. Não há `tools/list_changed` porque o catálogo é estático. Aprovação do Supabase não envia evento ao Worker; uma leitura autorizada continua necessária para observar a mudança.
- **Limites medidos no código:** o SDK moderno gere o protocolo e o ciclo da sessão; o bus D1 fornece eventos entre instâncias. Não existe fonte push das aprovações do Supabase, então uma nova leitura autorizada é necessária para observar mudança.
- **Aceite ainda pendente:** teste wire de cancelamento/unsubscribe e reconexão, revisão/CI verde no head final e smoke do host real; não declarar consumo do ChatGPT antes disso.
- **Fechar sem código:** somente após demonstrar incompatibilidade técnica incontornável e obter nova decisão explícita do usuário; o catálogo estático ainda deve invalidar com segurança quando mudar.
- **Expansão pós-fase:** invalidação em tempo real cross-instance e subscriptions filtradas por autorização, após provar escala e governança.

### Onda 15 — Ícone do servidor

- **Benefício:** facilita reconhecer visualmente a conexão Íris no cliente.
- **MVP:** reutilizar apenas asset de marca já aprovado, servido em URL estável e no campo/forma compatíveis com o protocolo; testar a resposta do asset e registrar separadamente sua exibição no host.
- **Estado de implementação (2026-12-14):** a resposta moderna `serverInfo` recebe o asset aprovado `iris-wireframe.svg` com URL absoluta, MIME SVG e tamanho `any`; o teste confirma que o arquivo existe. Ainda falta teste HTTP do asset servido no Worker e comprovação visual no host.
- **Limites:** não criar novo asset sem solicitação/design aprovado; não adicionar ícones por ferramenta, que não mostraram benefício.
- **Dependências:** asset aprovado e suporte comprovado em discovery/cliente.
- **Aceite:** metadado do ícone aparece no local correto do JSON wire, URL carrega sem autenticação perigosa ou redirecionamento, asset não inclui tracking e cliente o renderiza corretamente em tema claro/escuro.
- **Fechar sem código:** somente após demonstrar indisponibilidade de asset aprovado e obter nova decisão explícita do usuário; não inventar marca nem tracking.
- **Expansão pós-fase:** formatos/densidades alternativos se clientes suportados demonstrarem exigência; ícone por ferramenta permanece excluído salvo novo caso de uso.

## Backlog de expansão após concluir a fase

Não iniciar antes de fechar e revisar as 15 ondas da fase. Priorizar somente após observar comportamento em Homologação/cliente, conferir segurança e comparar custo/manutenção:

- expandir Resources de coleção pequena para navegação paginada e templates por fonte, mantendo escopo/classificação em cada leitura;
- ampliar prompts com fluxos realmente selecionáveis, sem duplicar skills;
- adicionar Completion a mais filtros só após medir redução de erros e risco de enumeração;
- expandir elicitation para formulários multi-etapa e condicionais somente após compatibilidade/accessibilidade testadas;
- ampliar Tasks para várias operações e progresso duradouro somente com medições de duração, isolamento, idempotência, retenção e recuperação;
- ampliar catálogo paginado e notifications/subscriptions conforme crescimento dinâmico e demanda de hosts reais;
- fornecer alternativas visuais do ícone do servidor se clientes suportados precisarem; ícones por ferramenta seguem fora do escopo;
- reconsiderar capabilities não priorizadas apenas com caso de uso, host suportado, impacto em segurança/privacidade, custo de operação, plano de teste e gate de rollback.

### Ideias exploratórias posteriores, fora das 15 ondas

Estas ideias não são compromisso de implementação nem adicionam ondas à fase atual. Só entram em planejamento depois da revisão final das 15 ondas:

- **Imagem/áudio multimodais:** começar por um único caso de diagnóstico de imagem sintética ou fornecida com consentimento, sem escrita, com formatos/tamanho limitados, tratamento explícito de falha e sem persistência do anexo. Confirmar suporte do ChatGPT, sensibilidade das imagens de máquinas/etiquetas e se a busca textual já resolve; depois avaliar outros tipos de mídia.
- **MCP Apps:** explorar uma visualização interativa somente leitura de evidências e fontes de um diagnóstico dentro do chat, desde que o cliente ofereça MCP Apps e a UI não duplique o painel Sites. MVP candidato: cartão/visão de evidências com referências e limites, sem ação de gravação; expansão para navegação e filtros apenas após teste de uso e revisão de isolamento.
- **Skills sobre MCP:** verificar primeiro se existe mecanismo interoperável suportado pelo cliente, sem tratar uma extensão proprietária como parte do protocolo padrão. MVP candidato: expor um fluxo curto baseado em skill canônica para cliente MCP genérico, com versão e origem rastreáveis, sem duplicar a skill do plugin; autorização e regras continuam no backend/ferramentas. Expandir só se clientes reais usarem esse caminho.

## Fora do escopo desta fase

Roots, sampling e logging herdados do protocolo; elicitation por URL; ícones por ferramenta; payloads multimodais; MCP Apps; Skills sobre MCP que duplicam o plugin; e qualquer capability que o runtime não implemente de ponta a ponta. Só reconsiderar com benefício comprovado, suporte real dos clientes e revisão de segurança.

## Critério de conclusão da fase

1. Ondas 1–7 aprovadas pelos critérios wire, segurança e regressão; aceites autenticados do cliente e limites pendentes têm evidência e responsável claros.
2. Ondas 8–15 implementadas e testadas no servidor; toda limitação de suporte/consumo no cliente é registrada individualmente, sem capability anunciada se não existir implementação wire.
3. Testes proporcionais, typecheck, build, revisão independente, CI, diff e dossier atualizados; publicação e disponibilidade no cliente registrados como gates separados.
4. Revisão final confirma os contratos preservados, os riscos residuais e o backlog pós-fase, antes de iniciar qualquer expansão.
