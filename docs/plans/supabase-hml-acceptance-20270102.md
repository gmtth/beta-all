# Aceite real do painel Supabase em HML — 2027-01-02

O Divinho registrou validação independente em sessão master autenticada na nuvem às 13h38, horário de São Paulo. O Revisor informou republicação HML v46, deployment `appgdep_6b39282a7f048191a61f7ce9cb612ed5`, revisão de ambiente 32. O Sites manteve o número da versão na republicação. A versão e o deployment devem ser conferidos antes de uma nova promoção.

## Resultado observado

- Atualizar painel exibiu 117,34 MiB ocupados e saldo estimado de 359,5 MiB. A quota exibida foi 476,84 MiB, correspondente aos 500000000 bytes configurados.
- Medição às 13:38:06. Movidesk apresentou 50 registros, 311 trechos e 202,12 KiB de texto lógico, com amostra parcial. ClickUp apresentou zero registros e trechos, com cobertura completa. Processos de trabalho apresentaram 720 KiB físicos.
- A interface identificou a estimativa e informou que ela não representa espaço livre do disco ou saldo de faturamento. A amostra lógica não foi extrapolada.
- O ensaio anterior em sessão master confirmou loading e atualização do timestamp. Sem sessão, a API HML retornou 401. A verificação 403 de não master está coberta por fixture local, sem nova evidência de sessão nativa não master nesta rodada.
- Após a republicação informada às 13h39, o Revisor confirmou HTTP 200 em início, docs e descoberta OAuth, e 401 na API administrativa sem sessão. O novo reteste master pós-deployment foi solicitado ao Divinho e permanece pendente neste registro.

## Configuração e limites

O conector confirmou plano Free e um projeto na organização. A documentação de [cobrança](https://supabase.com/docs/guides/platform/billing-on-supabase) informa 500 MB por projeto no plano Free e aplicação organizacional da quota. A [documentação de banco e disco](https://supabase.com/docs/guides/platform/database-size) distingue quota de cobrança e espaço de disco. A configuração operacional usa MB decimais, 500000000 bytes, para o projeto único confirmado. A medição instantânea não substitui a média de faturamento.

Foram configuradas somente as quatro variáveis `SUPABASE_DATABASE_QUOTA_*` em HML, com escopo organization_single_project, referência correspondente ao projeto e timestamp de confirmação válido. Nenhuma credencial foi alterada. Revalidar plano e composição ao mudar a organização. A configuração PRD exige confirmação própria.

## Integração e limites

A #274 foi integrada em `d10483b9`. O [CI pós-merge](https://github.com/gmtth/beta-all/actions/runs/53325665414) passou 9/9. O Revisor confirmou as migrations v1/v2 no ledger real e ACLs restritas. Os [testes de navegador simulados e o rollback](supabase-promotion-safe-20270102.md) permanecem evidências separadas do aceite real.

Nenhum DDL ou dado de cliente foi alterado neste registro. PRD continua bloqueada pelos gates restantes, incluindo a intermitência de knowledge_search. O Revisor é o único responsável pela promoção após verificação exaustiva.
