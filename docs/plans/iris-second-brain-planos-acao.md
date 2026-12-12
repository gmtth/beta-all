# Planos de ação do MVP — Íris como second brain

Planejamento iniciado em 11/12/2026 e atualizado em 12/12/2026 · referência de produto [Íris como second brain](iris-second-brain.md) · decisão funcional [aprendizado proativo](../architecture/processos-de-trabalho-iris.md#consulta-e-construção-de-contexto)

O [roteiro executável](iris-second-brain-roteiro-executavel.md) detalha os passos, dependências, verificações e evidências de cada frente.

## Resultado esperado

Quatro analistas usam a Íris para consultar processos e precedentes. Diante de uma lacuna relevante num processo, a Íris pergunta como funciona, usa a resposta na conversa e encaminha um ensinamento duradouro claro para revisão. Uma pessoa autorizada aprova e outro analista recupera a orientação vigente num novo chat. Exceções por cliente, autoria e histórico precisam funcionar durante todo o ciclo.

O MVP também avalia e melhora a busca lexical de chamados com as fontes atualmente disponíveis. A orquestradora deve saber encaminhar perguntas às fontes disponíveis e autorizadas — Processos de trabalho, documentos administrativos, Movidesk e ClickUp — e cruzar evidências quando forem complementares; não precisa consultar todas em toda pergunta. Sincronização contínua de Movidesk, ClickUp e documentos administrativos e consolidação de padrões de diagnóstico a partir de vários chamados ficam fora do MVP, conforme decisão de 11/12/2026. A busca semântica/híbrida permanece adiada conforme a decisão vigente.

## Coordenação das frentes

| Frente | Responsável pela entrega | Pode começar em paralelo | Depende de |
|---|---|---|---|
| A. Plugin e conversa | Responsável pelo plugin Íris | Leitura de contratos e cenários; implementação das instruções | Contrato das ferramentas atuais; validação integrada depende de B, C e D |
| B. MCP e busca | Responsável pelo MCP | Diagnóstico da busca e testes de contrato | Dados e critérios do plano D; qualquer mudança de contrato requer alinhamento com A e C |
| C. Painel e Site | Responsável pela interface administrativa/Sites | Inspeção da fila e testes visuais locais | Contrato de estados e autorização de B/D para integração |
| D. Supabase e busca lexical | Responsável pelo banco e avaliação de busca | Avaliação do SQL, fixtures isoladas e análise da amostra | Contrato de resultados com B; alterações no banco somente se evidência justificar |
| E. Integração e qualidade | Responsável pela integração e QA | Preparar matriz de testes e ambiente isolado | Entregas das outras frentes para aceite completo |
| F. Publicação e distribuição | Responsável pela release, com Revisor | Inventário de versões e conexões | Aceite E, fluxo de revisão e autorizações aplicáveis |

Uma pessoa coordena contratos, dependências e integração. Cada frente usa branch e worktree próprias quando executada em chats diferentes, e cada arquivo tem um responsável de escrita por vez. A frente E registra o SHA, a versão e o ambiente usados para cada resultado. Alterações em contratos compartilhados são alinhadas antes de modificar consumidores. Tarefas abaixo são trabalho planejado, com execução e publicação acompanhadas nos dossiers dos componentes.

```mermaid
flowchart LR
    A["A · Plugin e conversa"] --> E["E · Teste entre contas"]
    B["B · MCP e busca"] --> E
    C["C · Painel e Site"] --> E
    D["D · Dados e busca"] --> B
    D --> E
    E --> F["F · Revisão e distribuição"]
```

## Frente A — Plugin e comportamento conversacional

**Objetivo.** A Íris encontra orientação aprovada, identifica uma lacuna material e consegue aprender com a resposta do analista.

1. Ler o protocolo comum, a skill `iris-anl-processostrabalho`, o roteamento da `iris` e seus testes. Mapear o comportamento já existente antes de modificar instruções. Tornar explícito no roteamento da orquestradora quando consultar Processos de trabalho, documentos administrativos, Movidesk ou ClickUp, e quando cruzar evidências entre as fontes acessíveis e autorizadas.
2. Definir o que falta em relação à pergunta recebida. Ao obter busca vazia, tentar termos pertinentes alternativos e informar o limite da busca. Se houver parte do processo, explicar o que foi encontrado e perguntar objetivamente pela etapa, condição, responsabilidade ou exceção necessária.
3. Se a resposta trouxer ensinamento duradouro, consultar novamente itens relacionados quando necessário, distinguir novo item, complemento e conflito, respeitar cliente e classificação e encaminhar uma proposta pendente via contrato existente. Usar a informação na conversa sem apresentá-la como orientação já aprovada. Se não souber, não puder responder ou a busca/gravação falhar, comunicar o estado real.
4. Acrescentar cenários comportamentais com base nos requisitos, revisar roteamento e invocação direta e atualizar as versões do pacote e das skills efetivamente alteradas conforme as regras do plugin.
5. Executar os validadores de skill e roteamento e a suíte pertinente. Avaliar os cenários conversacionais no cliente compatível quando a versão estiver disponível.

**Critério de conclusão.** Cenários cobrem roteamento e cruzamento de evidências entre fontes pertinentes, processo incompleto, busca vazia com reformulação, esclarecimento, ensinamento pontual ou incerto, conflito, falta de permissão, gravação falha e aprovação humana. O teste no cliente demonstra a pergunta proativa, a proposta pendente e a resposta baseada em fontes cruzadas com referências rastreáveis. Evidência separa testes estruturais de comportamento observado.

**Arquivos de partida.** `plugins/iris/skills/iris-anl-processostrabalho/SKILL.md`, `plugins/iris/skills/iris/`, `plugins/iris/tests/processos-trabalho-acceptance.md`, manifesto e dossier do plugin. As alterações exatas dependem da investigação.

## Frente B — MCP, autorização e contrato de busca

**Objetivo.** As operações de leitura e proposta servem o fluxo do plugin com resultados confiáveis, limites claros e autenticação por analista.

1. Conferir os contratos ativos de `work_process_search`, `work_process_submit_proposal` e `knowledge_search`, seu registro, limites, tratamento de erros e exigências de escopo. A sessão desta conversa em 11/12/2026 executou uma busca de processo sem erro e recebeu zero resultados. Isso comprova apenas a leitura daquela consulta.
2. Em testes existentes e, se necessário, teste focado de regressão, verificar busca vazia versus erro, conta inativa ou sem permissão, cliente geral/exato, conteúdo aprovado e pendente, autoria derivada do token, limite, repetição de proposta e revisão-base obsoleta.
3. Confrontar os casos de busca com o conteúdo disponível e a ordenação. Identificar se a perda ocorreu na indexação, consulta ou ranking antes de propor uma correção. Reutilizar RPCs e contratos quando atendem ao requisito.
4. Se houver defeito demonstrado, corrigi-lo no contrato e camada responsáveis, com teste negativo e positivo, preservando o comportamento dos consumidores. Registrar versão, caso reproduzido e resultado.

**Critério de conclusão.** O plugin consegue distinguir resultados, ausência, falta de acesso e indisponibilidade. A proposta tem autoria autenticada e só fica pendente após confirmação real. Busca por cliente e escopos negados passam nos testes aplicáveis.

**Arquivos de partida.** `mcp/movidesk/worker/work-process-tools.ts`, `knowledge-tools.ts`, clientes Supabase e testes correspondentes.

## Frente C — Painel de revisão e Site

**Objetivo.** Quem revisa consegue entender o que mudou, decidir e perceber o resultado com segurança.

1. Inspecionar a fila de Processos de trabalho existente, a rota administrativa e os testes de interface, incluindo paginação e atualização da fila.
2. Validar na tela proposta e conteúdo vigente, tipo de alteração, autoria, classificação e cliente, e resposta para aprovação, recusa, falha e revisão obsoleta. Testar permissão administrativa e informações necessárias à decisão.
3. Corrigir somente lacunas reproduzidas que impeçam a revisão do MVP. Preservar o padrão visual existente e as permissões. O painel mostra estado real devolvido pelo servidor.
4. Preparar teste visual autenticado com contas e dados isolados. Registrar o que passou localmente, em cliente e no ambiente publicado em evidências distintas.

**Critério de conclusão.** A pessoa autorizada vê e decide a proposta correta, identifica seu estado e consegue revisar a versão anterior quando aplicável. Usuário sem acesso não consegue decidir. Não há vazamento entre clientes.

**Arquivos de partida.** `mcp/movidesk/app/work-process-admin-panel.tsx`, `app/api/admin/work-processes/`, testes de painel e [guia Sites](../components/sites.md).

## Frente D — Supabase, estado do conhecimento e busca

**Objetivo.** Preservar itens e revisões, pesquisar somente conteúdo autorizado e melhorar resultados lexicais a partir de evidência.

1. Conferir migrations, funções de busca e proposta, testes SQL e contratos com o Worker. Confirmar se o modelo atual já representa o delta do ensinamento proativo, sem pressupor necessidade de schema novo.
2. Em banco Supabase efêmero isolado, testar um processo geral e exceções de dois clientes fictícios, estados pendente/aprovado/recusado/retirado, histórico, revisão-base obsoleta, repetição e atomicidade. Conferir acessos e privilégios.
3. Repetir o conjunto v1 com `limit=5`, registrando referência do runtime, data, conjunto de dados e limitações. Acrescentar paráfrases e controles negativos com gabarito revisado por analistas. Classificar resultados como diretos, úteis com ressalvas ou inadequados, preservando os protocolos e a evidência mínima.
4. Investigar casos não encontrados em indexação, termos e ranking. Propor a menor mudança lexical justificável e comparar com a mesma amostra antes e depois, incluindo regressões. A avaliação de 11/12 nesta conversa recuperou 10 dos 16 protocolos de referência e ao menos um alvo em 8 das 10 perguntas positivas. Essa amostra é pequena e sua composição de dados pode mudar.
5. Se uma migration for necessária, preparar e testar migration e reversão conforme as instruções do repositório. Qualquer operação no banco real segue a política atual da base única e revisão das consequências.

**Critério de conclusão.** Estados, versões, isolamento de clientes e concorrência passam nos testes isolados. A comparação mostra quais perguntas melhoraram e quais pioraram. Um resultado ausente é diferenciado de falha de acesso ou consulta.

**Arquivos de partida.** `infra/supabase/migrations/`, `infra/supabase/tests/work_process_rpc_test.sql`, `infra/supabase/evaluations/` e dossier do Supabase.

## Frente E — Integração e avaliação com analistas

**Objetivo.** Demonstrar o ciclo completo com duas contas, um chat novo e dados controlados.

1. Preparar massa sintética em instância efêmera, com processo geral, exceção para um cliente fictício e outra para um segundo cliente. Preparar contas com leitura, escrita e aprovação adequadas. Identificar cliente suportado e conexão que exponha as ferramentas necessárias.
2. Em uma primeira sessão, consultar um processo incompleto e verificar que a Íris pergunta sobre o trecho faltante. Fornecer a orientação duradoura e verificar a proposta pendente, autoria e ausência na busca vigente.
3. Aprovar no painel com conta autorizada. Em uma segunda conta e chat novo, perguntar com palavras diferentes. Verificar resposta, fonte, escopo geral e cliente certo, outro cliente e cliente ausente.
4. Alterar uma orientação, aprovar a mudança e verificar revisão anterior e conteúdo vigente. Cobrir rejeição, concorrência com revisão obsoleta, ausência de permissão e falha de gravação.
5. Aplicar perguntas representativas de diagnóstico, incluindo ausência de contexto, e verificar evidências, pedido de esclarecimento e abstenção. Medir recuperação de resultados separadamente da qualidade da resposta.
6. Registrar por cenário ambiente, versão/SHA, conta ou papel sem dados pessoais, resultado, evidência mínima e defeito reproduzível. Corrigir falhas na frente responsável e repetir o cenário afetado.

**Critério de conclusão.** Todos os cenários de permissão, estado, cliente, aprendizado proativo e consulta em outro chat passam. A avaliação de busca e resposta registra acertos e limitações sem extrapolar da amostra.

## Frente F — Distribuição, ambientes e release

**Objetivo.** Garantir que cliente, plugin, MCP e banco estejam usando versões compatíveis, com evidência por etapa.

1. Inventariar versão integrada, pacote efetivamente instalado e catálogo de ferramentas exposto para cada cliente usado no piloto. Verificar leitura autenticada e escopos com contas adequadas.
2. Definir execução isolada do ciclo mutável. A base Supabase do projeto é única e de Produção. Testes com dados sintéticos e mutação usam banco efêmero isolado. Um Site de Homologação sozinho não cria banco isolado. Confirmar infraestrutura e ligações antes de qualquer teste integrado.
3. Após validação das mudanças, seguir o fluxo vigente para branch, PR, revisão e checks. Sincronização de marketplace e publicação no cliente são etapas próprias. Publicação de Homologação exige pedido explícito. Merge e publicação de Produção seguem a autoridade do Revisor e os gatilhos do `AGENTS.md` vigente.
4. Conferir versões e SHA, conectividade, descoberta das ferramentas, autenticação e operação relevante no cliente após a distribuição autorizada. Registrar rollback e os limites da comprovação.

**Critério de conclusão.** O pacote e o serviço compatíveis são identificáveis no cliente e o fluxo aplicável foi confirmado no destino autorizado. Manter separados estado do código, PR, merge, publicação e disponibilidade.

## Entregas e dependências para começar

| Onda | Entregas | Critério de passagem |
|---|---|---|
| 1. Diagnóstico paralelo | A mapeia comportamento e cenários; B verifica contratos; C revisa painel; D estabelece avaliação e testes SQL isolados; E prepara matriz e ambiente; F inventaria cliente e versões. | Cada frente registra evidência e um contrato comum para os pontos de integração. |
| 2. Correções e implementação | A implementa a pergunta proativa; B, C e D corrigem falhas comprovadas nas respectivas áreas. | Testes locais por frente e contratos compatíveis, com PRs isoladas quando vierem de chats distintos. |
| 3. Ciclo integrado | E executa o fluxo entre contas e a avaliação de busca; equipes corrigem falhas reproduzidas. | Cenários críticos de estado, autorização e cliente passam e há evidência por versão e ambiente. |
| 4. Distribuição | F executa o fluxo autorizado de revisão, integração e distribuição. | Cliente e ferramentas correspondem às versões validadas, e o uso relevante é verificado no destino autorizado. |

## Fontes de trabalho

- [Plano geral do second brain](iris-second-brain.md) e [processos de trabalho](../architecture/processos-de-trabalho-iris.md).
- [Dossier raiz](../../DOSSIER.md), [plugin](../../plugins/iris/DOSSIER.md), [MCP](../../mcp/movidesk/DOSSIER.md) e [Supabase](../../infra/supabase/DOSSIER.md).
- [Cenários de smoke](iris-project-smoke-scenarios-v1.md), [avaliação lexical](../../infra/supabase/evaluations/knowledge-search-v1.md) e [resultados de 24/10](../../infra/supabase/evaluations/knowledge-search-live-2026-10-24.md).
