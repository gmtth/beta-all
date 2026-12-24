# Plano de padronização dos contratos da Íris MCP

**Estado:** proposta de execução em 2026-12-23. Esta PR contém planejamento e registro de evidência. Nenhuma ferramenta, permissão, banco ou ambiente é alterado por este plano.

## Objetivo e limites

Tornar previsíveis os contratos das ferramentas existentes para o agente e o cliente MCP, preservando diferenças funcionais legítimas. Priorizar erros, saídas, continuidade e validação. Não criar ferramentas ou ampliar acesso só para uniformizar nomes. A capacidade deve existir no servidor, no transporte e no cliente quando este precisar consumi-la.

O relatório fornecido pelo usuário descreve a Íris HML com 35 ferramentas, uma leitura de status em três páginas e um health check profundo. O relatório não contém a resposta bruta de `tools/list` nem negociação capturada. A afirmação de 2/35 saídas tipadas é da interface observada pelo cliente; ainda precisa ser confrontada com o JSON bruto dessa mesma versão. O relatório não comprova falha do servidor nem ausência de schemas.

### Evidência de referência

- Base desta proposta: `76a559dc5e9ed3307e926fd0eee270dfb3da94ad` de `origin/main`. A descoberta moderna local, com transporte real e vínculo Cloudflare simulado, percorreu todas as páginas de `tools/list` e retornou **31/31 schemas de saída do tipo objeto**, 31/31 com os quatro indicadores booleanos de anotação. Isso comprova presença e forma no catálogo local, não conformidade de cada resultado nem consumo pelo ChatGPT.
- A HML relatada possui 35 ferramentas. A [PR #189](https://github.com/gmtth/beta-all/pull/189), aberta e não mesclada na consulta desta rodada, contém as consultas de status, urgências, categorias e a sondagem de catálogo. A base desta PR de planejamento não incorpora essa branch. Reconciliar o inventário após a integração autorizada da #189, sem copiar seus commits ou assumir que o código de `main` corresponde à HML.
- O teste informado percorreu status em páginas 2/2/1, cinco IDs distintos e `sourceCount=5`, com `coverage=page_only`. Isso valida a coleção recebida nas chamadas, sem comprovar o catálogo completo da origem. Não repetir esse teste apenas por padronização.
- O código de [registro](../../mcp/movidesk/worker/mcp.ts) mantém dois transportes, adapta schemas do SDK e restaura metadados no limite do protocolo. Uma interface que mostra `Promise<unknown>` pode estar exibindo o tipo do cliente ou da função, e não o `outputSchema` de `tools/list`. Capturar evidência por versão e transporte antes de corrigir.
- A elicitação de esclarecimento está condicionada à capacidade declarada pelo cliente e ao resultado vazio de `work_process_search`. A falta de anúncio de elicitação pelo servidor não demonstra falta de suporte do cliente. O fluxo de confirmação de escrita direta no Movidesk continua separado e não foi implementado por esta auditoria.
- Tasks têm caminho específico para `movidesk_detect_recurrent_issues` quando o cliente declara a extensão e o contexto de execução está disponível. A descoberta da extensão não prova que o cliente a negociou ou usou. Não presumir Tasks em todas as ferramentas.

## Critérios comuns

1. Preservar nomes, scopes mínimos, semântica, acesso e compatibilidade moderna/legada. Preferir campos aditivos e adaptadores. Mudanças incompatíveis exigem análise de consumidores e migração explícita.
2. Distinguir resultado vazio, falha de entrada, autenticação, autorização, recurso ausente, conflito, limite, tempo excedido e indisponibilidade. Não expor credenciais, corpos brutos ou dados pessoais desnecessários.
3. Preservar o contrato nativo de recursos binários, fontes múltiplas e operações com efeitos colaterais. Uma escrita com resultado incerto não pode ser repetida automaticamente. A política de repetição depende da operação.
4. Evidência em camadas: código e testes sintéticos, JSON serializado de ambos os transportes, HML autorizada e consumo pelo cliente. Ausência de evidência em uma camada permanece pendente.
5. Criar testes novos para novos contratos. Alterar testes existentes, snapshots, critérios ou fingerprints exige autorização explícita conforme o AGENTS raiz. Se uma alteração exigir isso, apresentar o motivo antes de editar; não desabilitar verificações.

## P0 — contratos e segurança

### 1. Inventário e schemas de saída

- Construir um inventário gerado de `tools/list` completo, incluindo paginação, nome, transporte, schemas, anotações, scopes e alternativas de retorno. Comparar com o registro e os resultados sintéticos de cada handler.
- Revisar tipos aninhados, campos obrigatórios, opcionais, nulos, estruturas abertas e resultados em `structuredContent`. Tratar conteúdo binário/recurso conforme seu contrato real. Localizar `z.json()` e objetos livres e tipar somente o que a origem garante.
- Aceite: cada ferramenta tem schema coerente com seus resultados de sucesso e erro; divergências justificadas ficam no inventário. Validar respostas reais sintéticas contra o schema serializado em ambos os transportes. Não assumir que a presença do objeto prova sua utilidade.

### 2. Erros e rastreabilidade

- Comparar os envelopes existentes de Movidesk, Knowledge, Processos, Feedback e saúde antes de criar um adaptador compartilhado. Definir um núcleo compatível com `code`, `message`, `origin`, `status` opcional, `details`, `retryable`, `retryAfterSeconds` e `traceId` quando aplicáveis.
- Preservar códigos específicos e desafios OAuth do protocolo. Diferenciar HTTP da origem e do proxy, erro de validação e erro de ferramenta. Preservar `partial` e possível efeito colateral quando houver escrita. Definir quando um identificador correlaciona telemetria e quando é apenas identificador da resposta.
- Aceite: matriz sintética por domínio com entrada inválida, 401/403, 404, 409, 429, timeout, 5xx, resposta inválida e vazio válido. Sem vazamento e sem converter falha em sucesso. Manter comportamento atual durante migração e registrar exceções justificadas.

### 3. Continuidade e cobertura

- Inventariar paginação por cursor, offset, página e fontes independentes. Criar metadados comuns aditivos para quantidade retornada, total conhecido ou desconhecido, continuação e alcance. Preservar campos atuais enquanto consumidores migram.
- Comparar backlog e métricas: avaliar `current_done`/`historical_done` e `next` do contrato de métricas para evitar reler fontes concluídas no backlog. Não confundir contagem da página com total global.
- Aceite: páginas vazias, último item, limite da origem, mudanças entre páginas, falha parcial e duplicatas têm interpretação explícita. Não declarar catálogo completo a partir de `page_only`.

### 4. Validações condicionais

- Expressar exclusividade de ID/protocolo, pares de datas, filtros seletivos, limites e combinações incompatíveis no JSON Schema quando o protocolo/cliente suportar. Manter validação equivalente no servidor e erros claros.
- Verificar coerção e defaults efetivamente serializados, limites de protocolo e formatos de data. Preservar formatos aceitos existentes; padronizar sugestões de nomes sem quebrar entradas.
- Aceite: casos válidos e inválidos são rejeitados antes de acessar a origem. Testar o schema no fio, inclusive `oneOf`/`anyOf` quando suportados, e documentar restrições que o cliente não consegue expressar.

## P1 — experiência e capacidades

### 5. Identificadores e evidências

- Correlacionar falhas e execução com telemetria sanitizada. Separar referências de evidência de identificadores técnicos. Preservar proveniência, cobertura, recortes e confiança das análises; não gerar confiança artificial para leituras simples.
- Aceite: incidente sintético pode ser localizado sem registrar argumentos, resultados ou segredos. Revisar retenção e acesso antes de qualquer persistência nova.

### 6. Tasks e cancelamento

- Reutilizar a implementação existente de Tasks. Priorizar candidatos por duração e número de chamadas, começando pela avaliação de busca de conteúdo, similaridade e métricas. Medir antes de ampliar; não aplicar a leituras rápidas nem a escritas com efeito incerto.
- Verificar negociação por chamada, propriedade por usuário/recurso, limites, expiração, cancelamento e retomada após perda de lease. Sem capacidade/contexto, manter caminho síncrono limitado. Não prometer progresso que não existe.
- Aceite: testes de ciclo completo e negações com armazenamento isolado, mais evidência separada no cliente alvo. Mudanças de infraestrutura ou retenção requerem revisão própria.

### 7. Elicitação e clientes

- Mapear `work_process_search`, o mecanismo atual de esclarecimento e as versões de protocolo. Verificar capacidade declarada, resposta aceita/recusada/cancelada/inválida e ausência de suporte. Não usar elicitação indiscriminadamente nem tratá-la como autorização de escrita.
- Para escrita no Movidesk, manter decisão específica de confirmação vinculada à proposta. Avaliar compatibilidade antes de ativar; sem suporte, falhar fechado. Fallback conversacional só para esclarecimento sem escrita.
- Aceite: teste de transporte com cliente sintético que anuncia e que omite capacidade; teste manual direcionado no cliente real quando autorizado. O health check não comprova negociação de uma sessão.

### 8. Anotações MCP

- Conferir os quatro indicadores de cada ferramenta contra seus efeitos reais, incluindo acesso externo, importação e idempotência. Anotações são dicas do protocolo, nunca autorização.
- Aceite: catálogo serializado confere flags por ferramenta e escopos mínimos em ambos os transportes. Auditar somente divergências materiais.

### 9. Saúde por ferramenta

- Avaliar catálogo de capacidades e dependências declaradas, última falha e verificações sintéticas seguras. Diferenciar saúde da integração, disponibilidade de ferramenta e suporte do cliente. Evitar executar todas as ferramentas no health check profundo.
- Aceite: diagnóstico útil sem ler chamados/pessoas nem executar escritas. Sinalizar não testado e limites de cobertura; não apresentar saúde global como prova de cada operação.

## P2 — evolução funcional condicionada

### 10. Catálogos e relacionamentos

- Reutilizar serviços, pessoas e catálogos existentes. Investigar com documentação oficial ou fornecedor definições de campos adicionais, opções, equipes, ativos e justificativas. Separar vínculos de uma pessoa/chamado do catálogo completo.
- Validar relações serviço/categoria/urgência, tipo/status/justificativa e elegibilidade do responsável quando houver fonte confiável. Documentar indisponibilidade e bloquear a escrita de combinações não verificáveis.
- Não criar ferramentas para endpoints hipotéticos nem inferir catálogo completo de valores de chamados. A sondagem candidata é temporária; decidir manutenção após evidência e preservar acesso restrito.

### 11. Nomenclatura e formatos

- Inventariar `ticket_id`, `id`, `recordId`, `processId`, ordenação e datas. Unificar explicações e defaults; preservar nomes públicos e formatos aceitos. Aliases ou depreciação exigem plano de compatibilidade e observação de consumidores.
- Aceite: exemplos e schemas refletem o comportamento real, inclusive formatos legados e limites de fuso/data.

### 12. Recuperação de conhecimento

- Avaliar busca híbrida e embeddings com evidência de relevância, custo e privacidade; manter busca lexical e filtros de autorização. Planejar cobertura/sincronização das fontes, atualização e proveniência. Avaliar extração de anexos por tipo com limites e autorização.
- Não confundir download de mídia com análise, nem importação pontual com sincronização completa. Mudanças de banco, índices, processamento e novos serviços precisam de desenho e autorização próprios, incluindo revisão independente antes de escrita no Supabase de Produção.
- Aceite: avaliação com conjunto autorizado e métricas de recuperação, isolamento por público, rastreabilidade e custo. Decidir investimento antes de implementar.

## Inventário de trabalho por ferramenta

Os itens abaixo são pontos de inspeção e critérios de melhoria, não defeitos confirmados. Os nomes de HML devem ser reconciliados com a versão publicada. A prioridade vem dos grupos acima.

| Ferramentas | Verificação ou ajuste específico |
|---|---|
| `movidesk_get_ticket`, `movidesk_get_ticket_timeline` | ID/protocolo exclusivo onde aplicável; ausência versus erro; projeção e referências cronológicas. |
| `movidesk_list_ticket_attachments`, `movidesk_get_attachment` | Cursor, relação com ticket, MIME, limites e recurso binário; erro de download e repetição segura. |
| `movidesk_summarize_ticket`, `movidesk_classify_ticket_issue` | Evidência, confiança e limites do resumo; manter hipótese separada de fato. |
| `movidesk_search_tickets`, `movidesk_list_open_tickets` | Filtros, datas e defaults; diferenciar busca geral de dia de criação. |
| `movidesk_get_backlog`, `movidesk_get_ticket_metrics` | Continuação independente por fonte, estados concluídos e falha parcial. |
| `movidesk_search_ticket_content`, `movidesk_find_similar_tickets` | Página de candidatos versus resultados, limites de texto e evidências; avaliar Tasks por custo. |
| `movidesk_detect_recurrent_issues` | Cobertura por página, ciclo de Tasks, cancelamento e alternativa síncrona. |
| `movidesk_search_people`, `movidesk_list_services`, `movidesk_list_metadata` | Critérios seletivos, paginação distinta e limites de cobertura de vínculos. |
| `movidesk_list_statuses`, `movidesk_list_urgencies`, `movidesk_list_categories`, `movidesk_probe_catalog` | Incorporar evidência da #189 quando integrada; diferenciar página recebida de catálogo completo e sondagem de consulta permanente. |
| `movidesk_get_agent_teams`, `movidesk_get_person_assets`, `movidesk_get_ticket_custom_fields` | Distinguir não informado de vazio; vínculos e valores não representam catálogos globais. |
| `knowledge_list_sources`, `knowledge_get_record`, `knowledge_search` | Cursor, cobertura, versão, autorização e resultado vazio; avaliar recuperação semântica separadamente. |
| `knowledge_import_movidesk_ticket` | Proveniência, idempotência, falha de persistência e resultado incerto; sem repetição cega. |
| `work_process_get`, `work_process_list`, `work_process_get_proposal`, `work_process_list_proposals` | Escopo de cliente, visibilidade, cursor e inexistência versus falha. |
| `work_process_search`, `work_process_submit_proposal` | Esclarecimento opcional com capacidade negociada; proposta pendente, autoria e idempotência. Preservar decisão humana de revisão. |
| `record_feedback`, `iris_health_check` | Idempotência, sanitização e feature flag do feedback; saúde de dependências versus capacidade real por ferramenta. |

## Sequência de entrega e gates

1. Inventário reproduzível e matriz de diferenças entre fonte, transporte e HML. Registrar o SHA, versão, paginação do catálogo e limitações de observação.
2. Entregar P0 em mudanças pequenas, iniciando por schemas e erros. Medir compatibilidade com contratos atuais antes de propor adaptações de testes existentes.
3. Entregar P1 por capacidade, com testes sintéticos e observação dirigida de cliente. Solicitar autorização específica antes de publicar em HML ou mudar testes existentes.
4. Avaliar P2 conforme fontes e benefício comprovados. Dependências externas e alterações no banco seguem seus próprios fluxos de aprovação.
5. Registrar evidência e pendências no [dossier MCP](../../mcp/movidesk/DOSSIER.md). Merge e publicação em Produção seguem exclusivamente o fluxo do Revisor e pedido explícito.

## Fontes

- Relatório de auditoria fornecido pelo usuário em 2026-12-23, sem captura bruta do protocolo.
- [Instruções do MCP](../../mcp/movidesk/AGENTS.md), [dossier MCP](../../mcp/movidesk/DOSSIER.md), [plano anterior de capacidades](iris-mcp-capability-evolution.md).
- [Registro MCP e adaptadores](../../mcp/movidesk/worker/mcp.ts), [ferramentas Movidesk](../../mcp/movidesk/worker/mcp-tools.ts), [Tasks](../../mcp/movidesk/worker/mcp-tasks.ts), [capacidade de elicitação](../../mcp/movidesk/worker/mcp-elicitation.ts).
- [Testes de contrato no transporte](../../mcp/movidesk/tests/oauth-mcp-local-runtime.test.ts), [catálogo e escopos](../../mcp/movidesk/tests/tool-security-schemes.test.ts).
