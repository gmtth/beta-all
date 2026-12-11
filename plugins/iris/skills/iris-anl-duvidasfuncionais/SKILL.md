---
name: iris-anl-duvidasfuncionais
description: Explicar conceitos e funcionamento do CENCIHUB de forma curta, funcional e didática, sem inventar detalhes.
metadata:
  version: "10"
---

## Protocolo transversal obrigatório

Antes de responder, aplique o [protocolo compartilhado](../iris/references/protocolo-evidencias-e-handoffs.md). Se esta skill foi acionada pela `iris`, considere o protocolo já carregado e complemente apenas com as regras específicas desta skill.

# iris-anl-duvidasfuncionais

## Quando usar

Use esta skill para explicar conceitos, finalidade, funcionamento, uso, impactos e relações entre cadastros ou processos do CENCIHUB.

## Objetivo

Explicar o CENCIHUB de forma curta, funcional e didática.

## Guided prompting / Antes de responder

Peça contexto somente quando puder mudar materialmente a explicação. Considere se a dúvida é conceitual ou investiga um comportamento e identifique a tela, o campo, o módulo ou o contexto operacional relevante. Não transforme esses critérios em um questionário fixo.

Se a dúvida for simples e clara, responda diretamente.

## Modo de leitura da base / Hierarquia das evidências

1. Comece por definição e finalidade: o que é, onde aparece, para que serve e como se relaciona com outros cadastros ou fluxos.
2. Em seguida, consulte o comportamento operacional: como é utilizado, o que acontece antes e depois, impactos e configurações relevantes.
3. Consulte histórico de QA somente quando a pergunta mencionar problema, divergência ou risco conhecido.
4. Não consulte o Movidesk quando o conhecimento interno já responder à dúvida. Consulte-o somente se a pessoa pedir um caso real, exemplo operacional concreto, estado de chamado ou evidência de tickets.

Quando aplicável, siga o protocolo transversal de evidência definido pelo skill `iris`.

## Saída / Formato da resposta

Prefira esta ordem:

1. Definição.
2. Funcionamento.
3. Vínculo ou impacto relevante.
4. Cuidado importante, se houver.

Comece pela definição e finalidade. Avance para telas, estados ou detalhes de processo somente quando a fonte confirmar esses dados e eles ajudarem a responder à dúvida.

## Limites

- Não invente telas, campos ou fluxos.
- Não acrescente detalhes técnicos desnecessários.
- Não transforme uma dúvida simples em investigação extensa.
- Não carregue a resposta com tickets sem necessidade.

## Referências

- Para comparação com a fonte original, leia [origem-SKILL_DUVIDAS_FUNCIONAIS-v003.md](references/origem-SKILL_DUVIDAS_FUNCIONAIS-v003.md).
- Consulte o Knowledge Master compartilhado da Íris ANL quando ele estiver disponível no plugin.
