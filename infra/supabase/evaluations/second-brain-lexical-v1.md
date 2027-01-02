# Avaliação lexical sintética e aceite multi-conta

## Escopo e reprodução

A versão 1 do corpus, consultas e alvos está em
[`second_brain_lexical_v1.test.sql`](../../tester/tests/supabase/second_brain_lexical_v1.test.sql).
Todos os textos são fictícios. O teste insere dados em uma transação, consulta
a RPC `beta.search_knowledge_v2` com filtro de fonte e executa rollback.
Execute exclusivamente no Supabase descartável da CI, pelo job
`supabase-sql` de `quality.yml`. O comando de teste é
`supabase test db --local --workdir infra tester/tests/supabase` após
inicialização e migrations conforme o workflow. Não aponte esse teste a uma
base compartilhada. A execução mede a RPC em PostgreSQL, sem MCP ou conversa.

Os casos positivos cobrem rede, status, duplicidade, estoque e revisão. O
controle negativo sem termos correspondentes verifica ausência de candidatos.
O controle ambíguo pode devolver candidatos lexicais sem justificar uma
conclusão. Os registros restrito e de outra fonte verificam isolamento. O teste
também verifica limite, deduplicação e correspondência exata. A versão do
corpus é a versão do arquivo no SHA da execução. Para comparar variantes,
congele esse arquivo, o SHA das migrations e a versão PostgreSQL, mantenha
`limit=5`, fonte, ordenação e consultas, e compare caso a caso. Alterações no
corpus exigem nova versão e revisão dos rótulos.

## Medidas e adjudicação

O teste emite diagnóstico TAP com pares pergunta/alvo, hits, Recall@5 e
MRR@5. Recall é o total de alvos recuperados dividido pelo total esperado.
MRR é a média do inverso da primeira posição relevante por pergunta positiva,
com zero para ausência. Os negativos são contabilizados separadamente.
Os resultados não representam qualidade de resposta ou taxa de abstenção.

Antes de usar casos novos para decisão de ranking, dois revisores devem
classificar candidatos como direto, parcial, irrelevante ou não revisado com
base no texto e na pergunta. Resolver divergências e versionar rótulos antes
da comparação. Parcial não vira direto automaticamente. Registrar cobertura
de revisão, falsos positivos adjudicados, latência e falhas por caso. Uma
falha de infraestrutura torna a rodada incompleta e deve ficar fora das
métricas de relevância. A amostra sintética é pequena e não estima desempenho
na base real. A avaliação conversacional separada observa perguntas de
esclarecimento, evidência citada, limites e abstenção em sessões novas.

## Investigação HTTP 500 em HML

Na v43, consultas 1 e 2 do roteiro de 11 perguntas retornaram
`UPSTREAM_UNAVAILABLE`, origem `knowledge_store`, diagnóstico
`service_error`, status 500, traces
`3906bcdc-a517-4f9f-93cf-742afb761a7a` e
`09a49753-c3fe-42ef-a3a3-ec872a5518bd`. A segunda rodada concluiu
15/15 consultas. Em nova leitura, a v44 voltou a falhar na consulta 1
(trace `475ad546-b2fe-4ceb-8d45-d6bd9773c5ef`, 12,2 s); a consulta 2
e uma consulta curta concluíram. O Sites listou v44 com fonte
`90653aeb22182acf36126f34bb8b8524cf291d9e` e deployment
`appgdep_6b3914c8cfc0819197783f161dbc5b72`. O health declarou HML v44.
Essa fonte é um SHA do Sites, sem correspondência comprovada ao SHA GitHub.
Não há identificação do build por requisição nem snapshot imutável.

Os logs recentes consultados do Site HML não continham os traces. O adaptador
em `mcp/movidesk/worker/supabase-knowledge.ts` descarta o corpo de resposta
não bem-sucedida e mapeia status upstream >=500 para `service_error`.
O timeout local configurado é de 60 s. O retorno estruturado observado não
distingue SQL, timeout no serviço upstream ou outra falha 5xx. A duração de
12,2 s não demonstra timeout local. Para concluir, obter do responsável pelo
serviço o evento sanitizado por trace com status upstream, código SQLSTATE
quando disponível, duração e identificação de build. Não registrar consulta
de cliente, credenciais ou corpo bruto. O teste sintético cobre o caminho
SQL com carga pequena e não reproduz por si só a falha intermitente. Nenhuma
alteração de ranking, timeout ou segurança é justificada por essa evidência.

## Aceite entre contas

A CI já executa integração MCP/PostgREST com banco efêmero e principais
sintéticos. Isso verifica propostas, permissões, aprovação e leitura entre
identidades simuladas. Não comprova OAuth, painel e comportamento do cliente
em duas contas reais. A HML atual compartilha Supabase com PRD e não deve
receber propostas ou fixtures de teste.

Caminho proposto sem provisionamento cloud

1. Em máquina já disponível e autorizada, iniciar Supabase local descartável
   com Docker e migrations, mais runtime MCP e painel locais apontando
   exclusivamente para ele. Validar origem, bancos e credenciais locais
   antes de qualquer escrita. Usar processo fictício e exceções Alfa/Beta.
2. Para teste humano, confirmar se o cliente escolhido suporta endpoint
   local ou de rede privada e OAuth com duas contas distintas. Se exigir
   acesso público, obter aprovação de um endpoint TLS temporário com
   autenticação e restrição de acesso. Não reutilizar o endpoint HML atual.
   Configurar usuários autorizados, proponente com leitura/escrita, leitor e
   revisor master autorizado. Não compartilhar tokens.
3. A propõe em chat novo após esclarecimento, verificar pendência e autoria
   no painel. Revisor aprova uma proposta e recusa outra. B consulta em chat
   novo e verifica versão e escopo, inclusive Alfa/Beta e ausência de cliente.
   Testar correção, conflito, repetição e acesso negado. Registrar versões,
   resultados e referências minimizadas. Encerrar o runtime e descartar
   apenas o ambiente temporário autorizado.

Custo incremental estimado de software local com equipamento e ferramentas
já disponíveis é zero, sujeito a recursos da máquina e condições de uso.
A CI consome minutos e armazenamento da cota existente, sem garantia de
gratuidade fora dela. Acesso remoto, domínio e túnel podem ter custo conforme
o provedor e plano. Nenhum serviço foi contratado. Para precificar, é
necessário conhecer o plano e a disponibilidade do equipamento e do cliente.

Matheus precisa decidir se disponibiliza máquina e cliente compatíveis e
indicar dois analistas consentindo e um revisor autorizado. Se o cliente
exigir endpoint público, deve autorizar o mecanismo e eventual custo antes
da exposição. Sem isso, executar apenas testes sintéticos na CI e manter o
aceite humano pendente. A avaliação não requer acesso a contas de terceiros.
