# Captura para avaliação da busca lexical

O avaliador `evaluate-knowledge-search.mjs` calcula métricas sobre uma captura JSON. Ele é offline: não acessa MCP, Supabase, Movidesk, credenciais ou dados reais. Selecione um manifesto versionado: a avaliação base de 11 perguntas [`knowledge-search-v1-2026-10-24.json`](knowledge-search-v1-2026-10-24.json) ou as paráfrases aprovadas [`knowledge-search-v1-query-variants-2026-12-14.json`](knowledge-search-v1-query-variants-2026-12-14.json). As métricas dos dois conjuntos são independentes. Limite máximo 5; salve cada captura fora do Git. Não registre conteúdo integral de chamados, nomes, e-mails, tickets ou tokens.

## Metadados obrigatórios

- `evaluation_id`: por exemplo `knowledge-search-v1`.
- `captured_at`: data/hora com fuso da captura.
- `runtime_version`: versão de runtime efetivamente observada; se desconhecida, a execução não está pronta para comparação.
- `mode` e `limit`: parâmetros efetivamente enviados.
- `database_snapshot`: descrição breve e não sensível da composição acessível, data e limites conhecidos. Use `unknown` quando não confirmado; não infira a composição.
- `cases`: exatamente os IDs declarados no manifesto selecionado (numéricos no conjunto-base; identificadores como `1a`/`7b` no conjunto de paráfrases). Para cada caso, inclua protocolos retornados na ordem original, latência em milissegundos e adjudicação de cada candidato.

`adjudication` aceita `direct`, `partial`, `irrelevant` ou `unreviewed`. O rótulo `direct` é reservado aos alvos adjudicados registrados no manifesto selecionado; a avaliação humana precisa justificar candidatos novos antes de os rotular. Não converta automaticamente todo resultado fora da lista de alvos em irrelevante. `partial` não conta como irrelevante. O controle negativo do conjunto-base não entra em recall/MRR e mede apenas candidatos retornados, não se a Íris se absteve.

Exemplo estrutural (dados sintéticos; não representa uma execução):

```json
{
  "evaluation_id": "knowledge-search-v1-2026-10-24",
  "captured_at": "2026-12-14T12:00:00-03:00",
  "runtime_version": "<versão observada>",
  "mode": "lexical",
  "limit": 5,
  "database_snapshot": "<composição/data/limites sem dados pessoais>",
  "cases": [
    {
      "id": 1,
      "returned": [
        { "protocol": "20260803000000007", "adjudication": "direct" },
        { "protocol": "<protocolo minimizado>", "adjudication": "unreviewed" }
      ],
      "latency_ms": 7000
    }
  ]
}
```

O exemplo é apenas estrutural e deliberadamente não é uma captura válida completa (faltam os outros dez casos). Execute com:

```sh
node infra/supabase/evaluations/evaluate-knowledge-search.mjs caminho/para/captura.json
```

O manifesto versionado fixa os protocolos esperados da rodada mais recente, preservando o alvo por pergunta. O relatório calcula Recall estrito por pares pergunta/protocolo esperado, MRR por pergunta positiva, posições, alvos ausentes, contagem de candidatos explicitamente adjudicados irrelevantes e latência descritiva (p95 nearest-rank). O controle negativo não entra em Recall/MRR. Esta amostra de 11 perguntas é direcionada e não representa toda a base. Avaliação da resposta final, qualidade das citações e abstenção continua em rodada humana separada.

## Comparação controlada e avaliação de evidências — 2027-01-02

O comparador `compare-second-brain-captures.mjs` exige o mesmo manifesto, modo, limite, snapshot e escopo de acesso, com versões de runtime identificadas. Falhas de consulta e metadados desconhecidos impedem comparação global. Versões diferentes podem ser comparadas somente mantendo os demais fatores constantes. Os identificadores de escopo devem ser rótulos minimizados de um circuito autorizado, sem identidade pessoal.

O módulo `evaluate-diagnostic-evidence.mjs` avalia marcações feitas por um analista sobre evidências citadas, disponibilidade, escopo, conflitos, esclarecimento e abstenção. As marcações são entradas de avaliação humana, não decisões de autorização nem prova automática da correção da resposta. Fontes não consultadas não devem ser marcadas como citadas. Guarde apenas referências autorizadas e minimizadas. A avaliação de respostas reais permanece separada dos testes sintéticos.

A rodada parcial documentada em [02/01](knowledge-search-live-2027-01-02.md) não fornece captura completa nem snapshot confirmado. Não pode ser usada como comparação controlada.

### Contrato de conclusão por caso

Cada caso da captura deve declarar `status: "success"` somente após obter
a janela solicitada de resultados. `returned: []` é válido quando a busca
concluiu sem candidatos. Status ausente, desconhecido ou de falha, erro
presente e `complete: false` impedem avaliação e comparação. Se informado,
`complete` descreve a captura da janela solicitada. O `complete` da página
MCP indica paginação da fonte e não deve ser copiado diretamente. Uma busca
com mais páginas pode ter uma janela top-5 completa.
