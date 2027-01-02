# Plano de segurança da Íris

## Referência e limites

Baseline Git `d498a9eaa28a35db1340fb95f5bac8e709a0b2e9` (main remota verificada). A PR #250 foi integrada em `6ab0ffe53ba14cbcaa3b0310f972fc28e8bbc76a`; CI pós-merge [53273493188](https://github.com/gmtth/beta-all/actions/runs/53273493188) concluída com sucesso. O registro anterior informa Sites PRD v175 e smokes OAuth/MCP aprovados. Isso não comprova a segurança dos controles abaixo.

O plano autoriza execução em fases com PRs isoladas. Testes de segurança somente em homologação ou fixtures locais isoladas. Homologação do Sites compartilha o banco Supabase de produção, portanto não executar testes mutáveis nele. Não testar segurança em produção, não escrever no Movidesk, não publicar correções em produção sem nova autorização. Preservar a PR draft #133. Não alterar expectativas de testes existentes sem autorização explícita.

## Fases e critérios

| Fase | Risco e trabalho | Aceite e evidência |
|---|---|---|
| 1 — Identidade | Cabeçalhos de identidade do Sites podem ser falsificáveis se a borda não os remover. Verificar a fronteira confiável e o contrato da plataforma antes de mudar autenticação. | Evidência documental e teste controlado em HML com identidade sintética autorizada. Sem prova da fronteira, registrar lacuna e bloquear mudança especulativa. Preservar login e papéis. |
| 2 — CSRF | Mutações administrativas com sessão do navegador podem aceitar origem indevida. Inventariar rotas e aplicar proteção de origem compatível com o fluxo real. | Testes positivos de mesma origem e negativos de origem ausente ou externa, incluindo métodos e rotas relevantes. Não interromper login, callback e OAuth MCP. |
| 3 — Conhecimento | Evitar exposição indevida e perda de aplicabilidade. Os quatro analistas compartilham a base interna. Escopo de cliente representa aplicabilidade exata, sem presumir política de público externo. | Fixtures de conteúdo geral e específico, busca e propostas pendentes/aprovadas, isolamento por aplicabilidade e permissões. Conferir RPCs, RLS e limites sem mutar o banco real. |
| 4 — Escritas | Evitar execução sem aprovação, concorrência e repetição após resultado incerto. Preservar confirmação nativa e efeitos esperados do provedor. | Fixtures positivas e negativas de autorização, revalidação, concorrência, envio único, releitura e resultado incerto sem retry automático. Nenhuma escrita real. |
| 5 — Regressão transversal | Verificar contratos e privacidade entre componentes. | Testes sintéticos de OAuth moderno/legado, permissões, painel, conhecimento, processos, logs e catálogo; verificar cobertura de RLS em banco efêmero isolado quando disponível. Registrar lacunas de HML e CI. |

## Entrega e reversão

Cada fase deve registrar SHA, PR, evidência, limitações e pendências no dossier aplicável. Revisar o diff completo e os contratos antes de integrar. Preferir mudanças aditivas e isoladas, com reversão por revert da PR correspondente. Não presumir que rollback de código desfaz alterações de dados. Não alterar testes existentes sem autorização. Não há autorização neste plano para merge ou deploy de produção.

## Fontes

[AGENTS raiz](../../AGENTS.md), [dossier raiz](../../DOSSIER.md), [MCP](../../mcp/movidesk/DOSSIER.md), [Supabase](../../infra/supabase/DOSSIER.md), [Tester](../../tester/DOSSIER.md) e [arquitetura compartilhada](../architecture/arquitetura-base-compartilhada-iris.md).

## Verificação do marcador HML — 2027-01-02

A v38 do Site Íris HML foi salva da fonte Sites `041d5ca21396f53df974783b55fc4cca08e9c000`, sincronizada da main `75a313310cff470da256847d400db6c2a0e099f7`. O deployment inicial `appgdep_6b38bfffdeac819191d5a64fd75e897c` concluiu com a revisão de ambiente 21. O código de health, identidade MCP e catálogo corresponde aos blobs da main, com a substituição esperada de origem no helper CSRF.

O teste autenticado independente relatou v37. A configuração HML na revisão 21 continha `IRIS_SITES_VERSION=37`; o health deriva o marcador dessa variável. Os traces `5b078079-27c5-4919-ba25-7f346ad70470` e `96cb33ea-3180-4082-a9d5-43074afd3b42` não apareceram entre os 100 eventos solicitados ao log Sites em 180 minutos. Isso não invalida a evidência da conexão autenticada.

Corrigida somente a variável HML para `38` e republicada a mesma versão salva. Deployment `appgdep_6b38c22dacd08191b6779bbbe62644ef` concluído com revisão de ambiente 22. O aceite do marcador no cliente autenticado permanece pendente de nova leitura. OAuth legítimo já foi observado pelo revisor independente. Nenhuma mudança de código ou de testes foi necessária. Produção, #133 e #253 permanecem fora do escopo.

## Checkpoint de identidade e validação isolada — 2027-01-02

A PR #256 foi integrada em `04320f59bcbe781d394b3c5f726d569a4fb70cee`. A [CI pós-merge](https://github.com/gmtth/beta-all/actions/runs/53280651327) passou nos nove jobs, inclusive migrações/pgTAP e integração de processos em Supabase descartável, navegador administrativo, OAuth e CLI. Não houve publicação em Produção.

O revisor independente confirmou pelo conector HML os traces `18d3a9c3-ca7d-49c8-b339-7a76157acfcc` e `affdf45a-66b4-400a-a71f-1efc87535a3c`: basic/deep healthy, homologation, v38, cinco escopos e oito RPCs no deep. Feedback de escrita não foi testado. Esse resultado sucede a pendência do registro da #256.

No navegador, o login normal do Site HML abriu o painel administrativo autenticado. GET anônimo e GET com cabeçalhos de identidade sintéticos para /admin/users retornaram 307 para login. São observações desses caminhos, sem prova universal de remoção de cabeçalhos ou de acesso a todos os caminhos da plataforma. A documentação da plataforma descreve a identidade encaminhada, mas não foi encontrada garantia explícita abrangente de sobrescrita dos cabeçalhos. A fronteira permanece parcialmente comprovada. Não houve alteração no painel.

A suíte focal local passou 251 casos de OAuth, autorização/revogação, CSRF, escritas e processos. A execução adicional de conhecimento e fronteira de escrita passou 41 casos, com sobreposição. Os testes usam mocks ou SQLite em memória. A CI validou RLS e privilégios no banco descartável. O service_role ignora RLS, portanto a autorização no servidor continua necessária. Não foi executado teste mutável em Supabase real ou Movidesk.

As sete ferramentas de escrita são movidesk_create_ticket, movidesk_update_ticket, movidesk_update_ticket_relation, movidesk_manage_person, knowledge_import_movidesk_ticket, work_process_submit_proposal e record_feedback. Os contratos diferem quanto à confirmação nativa e revisão humana. Os testes não comprovam uma escrita real nem uma confirmação em todos os clientes. Ainda falta evidência controlada da garantia de borda e do acesso autenticado com papel não master no painel HML, sem usar identidades reais de terceiros. Não houve alteração de código nem de testes existentes nesta rodada.

## Checkpoint de contratos e segurança — 2027-01-02

Baseline `bcf93b441edce67f14936c1a9e8bbb5851ab5973`. A [CI da main](https://github.com/gmtth/beta-all/actions/runs/53288354001) concluiu nove jobs com sucesso, incluindo PostgreSQL/RLS descartável, integração de processos, navegador administrativo e fronteiras OAuth.

A validação local em worktree isolada executou 605 casos TypeScript, com 604 aprovados e um ignorado por depender de PostgREST local, além de 36 testes JavaScript, 22 de scripts/estrutura e 79 do plugin. Typecheck, build e catálogo semântico passaram. O validador de 22 skills e 39 casos de roteamento passou. Os dez casos de identidade humana continuam não executados. O teste de integração com PostgREST pertence ao job isolado da CI.

O inventário MCP identificou oito descrições ausentes em campos aninhados de relationships em movidesk_manage_person. Foram acrescentadas descrições aditivas, sem alterar validação ou permissões, e o inventário passou com 38 ferramentas e paridade conforme as exceções documentadas de transporte. O comando de inventário passa a integrar a CI. Os 15 testes focados de pessoa e catálogo e o typecheck passaram sem alterar expectativas existentes. A falha HTTP 400 de criação em HML não foi atribuída a essas descrições.

O trace HML `79782ecd-614a-4b34-97db-3f2654afe435` corresponde a um evento de criação rejeitada com HTTP 400, estado `person_body_unrecognized` e duração de 4367 ms. A telemetria guarda apenas a classificação fixa, sem corpo do provedor. Não identifica o campo ou vínculo rejeitado. Não repetir criação real sem evidência adicional. O health autenticado v40 foi reportado pelo revisor independente com oito RPCs disponíveis, trace `1cff4562-d82b-49c3-a929-8b4ba494ca17`.

Identidade de borda e painel não master seguem parcialmente comprovados. O login master e os caminhos anônimos foram observados anteriormente. A garantia abrangente de sobrescrita dos cabeçalhos da plataforma e uma sessão não master autorizada ainda são necessárias. A CI isolada cobre RLS, que não restringe service_role. A autorização no servidor permanece obrigatória. Não foram feitos testes de segurança em produção, alterações de permissões ou escritas reais no Movidesk.

OAuth moderno e legado, recursos, prompts, subscriptions, elicitation, tasks, conhecimento e processos têm cobertura sintética na suíte; os testes de escrita verificam revalidação, concorrência e resultado incerto. Isso não equivale a aceite de escrita real ou de todas as capacidades em cada cliente. Prosseguir com a validação autorizada de identidade e painel não master e com os gates isolados restantes. Produção e PRs #133/#253 permanecem intocadas.


## Publicação HML v41 — 2027-01-02

A [PR #262](https://github.com/gmtth/beta-all/pull/262) foi integrada em `50a8f5f83bb2c43cea6dbebaf527e9791535799e`. CI da PR [53290763149](https://github.com/gmtth/beta-all/actions/runs/53290763149) e da main [53291131292](https://github.com/gmtth/beta-all/actions/runs/53291131292) concluídas com sucesso.

O Site de homologação recebeu v41, fonte Sites `6c989db6fda12413119ff201ea2afa35a582a40e`, deployment `appgdep_6b38e07a33188191a4ed4a89598ca243` concluído, revisão de ambiente 25. A origem e audiência foram preservadas. A descoberta OAuth e de recurso respondeu HTTP 200. O tools/list publicado retornou 39 nomes únicos, incluindo a sonda exclusiva de HML. As descrições de organização e serviço estão presentes no schema publicado. O inventário local usa origem neutra e retorna 38 sem essa sonda.

Falta confirmar o health autenticado v41 no cliente e concluir os gates de identidade/painel com conta não master autorizada. O HTTP 400 de criação de pessoa permanece sem identificação da causa pelo provedor. Não houve nova escrita real. Produção, #133 e #253 permanecem intocadas.


## Gates de identidade e protocolo — 2027-01-02

O revisor independente confirmou HML v41 autenticada em `277f2b7d-0abe-4b10-a735-9d52b45c68f0`, cinco escopos e oito RPCs disponíveis. Em leitura pública de HML, /admin/users redirecionou com 307 e a API de esquema retornou 401. POSTs sem origem ou com origem externa em processos e feedback retornaram 403, sem alteração de dados. Isso não comprova CSRF com sessão real autenticada.

A listagem MCP de HML respondeu 200 nos dois protocolos, com 39 ferramentas no moderno e 35 no legado. As quatro operações de escrita Movidesk são exclusivas do moderno conforme o contrato. Recursos, prompts, subscriptions, tasks e elicitation foram verificados por testes sintéticos da suíte. A fixture nova exercita as rotas reais de processos e esquema administrativo com sessões e stores simulados, cobrindo papéis ausente, desconhecido, support e master, origem inválida e mesma origem. Não comprova a fronteira de identidade do Sites.

A suíte TypeScript local passou 605 casos, com um ignorado por depender de PostgREST local; 156 testes focados passaram e o inventário MCP passou. A documentação oficial de [Sites](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites) descreve login, e a referência instalada de identidade descreve os cabeçalhos encaminhados. Não foi localizada garantia explícita abrangente sobre a remoção de cabeçalhos fornecidos pelo visitante. Falta confirmação formal da plataforma ou evidência controlada equivalente, além de sessão não master autorizada em HML para validar o painel e CSRF autenticados. Não foram criadas contas, alteradas permissões ou executadas escritas reais. Produção e #133/#253 permanecem intocadas.

## Revalidação da main c8b38f06 — 2027-01-02

A [CI da main](https://github.com/gmtth/beta-all/actions/runs/53312020228) passou nos nove jobs. A suíte TypeScript local passou 619 casos, com um skip por PostgREST local; a CI executou integração e RLS em banco descartável. Typecheck e inventário MCP passaram. RLS não limita service_role; as verificações de autorização do servidor continuam necessárias.

A revisão independente inventariou mutações administrativas com verificação de origem antes do store. Fixtures com papéis master, support e desconhecido passaram. A fronteira de cabeçalhos da plataforma ainda não tem garantia abrangente comprovada. Falta uma sessão não master legítima em HML para verificar painel e CSRF autenticados.

Os testes sintéticos das sete ferramentas de escrita cobrem os contratos e as barreiras existentes. A confirmação nativa depende do cliente MCP: o teste de wire demonstra uma chamada simulada sem elicitation. Não há prova de bloqueio universal no servidor para clientes que invoquem diretamente com OAuth válido. O aceite de confirmação no cliente deve ser registrado separadamente.

O health autenticado HML v43 retornou healthy e checks_passed, trace 88cb170f-08d1-48f1-9ed7-25548ab98b45; feedback write não foi testado. A evidência funcional de pessoa está no [plano de validação](iris-person-ticket-hml-validation.md). Produção e #133/#253 permanecem fora do escopo. Não houve teste mutável em Supabase compartilhado.


## Checkpoint v46 — 02/01/2027

A fila #267/#272/#268/#271/#270 foi integrada com CI pós-merge verde. HML v46 foi publicada e health básico/profundo autenticado passou. O painel master autenticado exibiu os agregados; sem sessão, API 401 e página 307. Fixtures verificam os papéis e CSRF. Falta comprovar a fronteira de identidade da plataforma e uma sessão não master legítima para o aceite do painel/CSRF autenticado. Não executar testes de ataque em PRD nem presumir garantia de cabeçalhos. A matriz [prática](iris-tool-coverage-2027-01-02.md) mantém as lacunas explícitas.


## Pendências de promoção — 02/01/2027

O painel master HML confirmou quota estimada depois da configuração somente HML. A busca filtrada de conhecimento apresentou 500 transitório, trace 604054e0-47dd-4975-8cc1-299c816140d2, seguido de um sucesso. Não atribuir causa definitiva sem correlação. Continuam pendentes a prova da fronteira confiável de identidade e a sessão não master autorizada em HML. A produção permanece bloqueada até confirmação dos gates materiais pelo coordenador.


## Gate de busca HML

O registro PostgreSQL 57014 com statement timeout é temporalmente compatível com o HTTP 500 da busca HML. O papel authenticator declara limite de 8 s. A #276 adiciona diagnóstico limitado; não altera a consulta nem comprova resolução. Promoção PRD permanece bloqueada até validação suficiente da busca e dos gates de identidade e painel não master.
