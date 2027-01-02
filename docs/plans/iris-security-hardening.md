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

## Correlação de identidade do criador HML — 2027-01-02

A #257 foi integrada em `6d4737dd9a39cfed12642a1cef5e49d5454a0407` após CI [53281130136](https://github.com/gmtth/beta-all/actions/runs/53281130136) aprovada. Nenhum deploy de Produção foi feito.

No painel master HML, a linha de erro de `movidesk_create_ticket` às 07h17 BRT correspondeu ao e-mail pessoal da conta autenticada usada no teste. O evento de invocação no log Sites ocorreu às 10h17 UTC. O endereço foi comparado localmente e não é reproduzido aqui. A consulta independente de pessoas em HML retornou zero para esse endereço e uma pessoa ativa com e-mail corporativo na busca pelo nome. A busca por nome serve apenas como evidência de divergência e não autoriza vinculação.

O OAuth persiste o e-mail fornecido pelo login Sites no código e token, revalida conta/escopos/aceite e entrega esse e-mail à ferramenta. A criação consulta `Emails/any` por igualdade e exige exatamente um cadastro ativo com o mesmo e-mail. O filtro está documentado na [API de Pessoas](https://atendimento.movidesk.com/kb/pt-br/article/189/movidesk-person-api). O bloqueio sem escrita corresponde ao contrato. O sucesso de outras leituras e a pessoa corporativa demonstram acesso à instância consultada, mas não identificam de forma independente o tenant nem permitem comparar o segredo entre ambientes. O Sites redige o token.

Para retestar, autenticar com uma identidade corporativa autorizada que corresponda exatamente ao cadastro ativo no Movidesk e tenha acesso Íris e os escopos necessários. Se não houver tal identidade suportada, é necessária uma decisão de produto sobre um vínculo verificado e auditável. Não usar nome como vínculo nem alterar cadastros automaticamente. Sem mudança de código, configuração ou deploy nesta investigação.

O gate de papel não master em sessão HML continua pendente de uma conta de teste previamente autorizada com esse papel. O teste local de autorização cobre negação e a fronteira anônima foi observada em HML; isso não substitui a sessão não master. Os resultados de leitura comunicados pelo revisor independente incluem 10 fluxos NOT_FOUND do chamado antigo, sem prova de que ele exista na instância atual.
