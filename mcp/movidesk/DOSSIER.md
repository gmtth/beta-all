
### 2026-12-24 — Correção após a verificação completa da PR #196

O [CI #51520935177](https://github.com/gmtth/beta-all/actions/runs/51520935177), no SHA `41cabeb4afddfeb7e105ba6e1b2d381547c3d38d`, registrou falha no smoke de erro de envio de proposta. O teste existente esperava a mensagem iniciada por “Não foi possível registrar a proposta”, enquanto o novo texto usava outra formulação. A mensagem foi ajustada para preservar essa indicação e esclarecer que o resultado não foi confirmado, orientando conferir o painel antes de repetir com a mesma chave. O teste existente permaneceu intacto.

A suíte TypeScript completa executada localmente passou com 462 aprovados, zero falhas e um teste opcional ignorado de integração PostgREST local. A integração com banco isolado é verificada separadamente no CI. A verificação do novo SHA e a revisão independente permanecem pendentes. Não houve merge ou publicação.