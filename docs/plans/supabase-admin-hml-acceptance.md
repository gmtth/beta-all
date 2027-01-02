# Aceite do painel Supabase em HML

Executar após integração serial, CI verde, publicação HML autorizada e instalação autorizada das funções v1 e v2. Confirmar SHA, versão Sites, domínio HML e configuração de quota antes de iniciar. Usar sessões nativas autorizadas. Não retornar ou inspecionar valores de clientes, gravar dados ou testar em PRD. A v2 lê external_id e content internamente para ordenação e comprimento.

## Matriz

| Cenário | Evidência esperada |
|---|---|
| Sem sessão | API retorna 401 sem dados de medição. |
| Conta não master autorizada para teste | API retorna 403 e painel administrativo permanece protegido. |
| Master | Abrir Supabase, verificar medição física, horário, grupos e atualização. Conferir responsividade e navegação por teclado. |
| Fontes | Movidesk e ClickUp exibem contagens e bytes lógicos da amostra, com indicação de cobertura. Processos exibem bytes físicos dedicados. Nenhum nome, conteúdo ou identificador de cliente. |
| Quota confirmada | Confirmar plano e projeto único pelo operador. Configurar somente em HML 500000000 bytes se a unidade decimal for confirmada. Saldo é estimativa instantânea de quota, sem alegar espaço livre do disco. |
| Quota ausente | Em ambiente isolado, remover configuração e confirmar saldo indisponível. Não alterar configuração HML em uso sem autorização. |
| Parcial, vazio, erro e cache | Exercitar em ambiente efêmero com fixtures sintéticas e API simulada. Confirmar cobertura parcial, origem vazia, erro e retry, TTL e chamadas concorrentes. Não provocar falha ou popular dados no banco compartilhado. |
| Privacidade | Inspecionar apenas respostas agregadas e configuração pública. Confirmar ausência de credenciais, textos e identificadores de clientes na saída. A RPC consulta internamente external_id para ordenar e content para calcular octet_length. Não satisfaz uma exigência de zero acesso a essas colunas. |

Registrar horário, SHA, versão HML, identidade de papel sem e-mail, status HTTP e evidências sanitizadas. Se não houver sessão de teste autorizada, marcar o caso pendente. Testes simulados e pgTAP isolado não comprovam aceite real.

## Reversão

Interromper o aceite se houver exposição, erros ou latência elevada. Reverter a aplicação consumidora por fluxo autorizado. Se necessário, Revisor verifica dependências e executa os rollbacks autorizados de v2 e depois v1. Não remover tabelas nem alterar dados.
