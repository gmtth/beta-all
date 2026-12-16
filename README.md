# Íris

A Íris é uma assistente de suporte técnico e funcional para quatro analistas. Ela ajuda a investigar problemas de máquinas, erros de software e dúvidas sobre processos administrativos, usando conhecimento rastreável e respeitando as permissões de quem consulta.

Este monorepositório contém o plugin da Íris para ChatGPT, o servidor MCP que consulta o Movidesk e a base de conhecimento, a integração Supabase e a documentação do projeto.

## O que o projeto oferece

- **Plugin e skills** que orientam as tarefas, o roteamento e o formato das respostas da Íris.
- **MCP Movidesk** com ferramentas para consultar e analisar chamados. As operações no Movidesk são somente leitura; a importação de um chamado para a base de conhecimento é uma ação explícita e autorizada.
- **Base de conhecimento Supabase** com cópias rastreáveis de fontes aprovadas para consulta pela Íris.
- **Painel administrativo** para gerenciar acessos e revisar conhecimento, protegido por autenticação e autorização no servidor.

As respostas devem distinguir evidência, hipótese e recomendação, e preservar a origem dos registros usados. Dados disponíveis ao sistema não são automaticamente autorizados para qualquer público.

## Componentes

| Caminho | Conteúdo |
| --- | --- |
| [`plugins/iris/`](plugins/iris/) | Plugin, skills, referências, assets e validadores. |
| [`mcp/movidesk/`](mcp/movidesk/) | Aplicação MCP/OAuth, ferramentas, painel e testes. |
| [`mcp/movidesk-environments/homolog/`](mcp/movidesk-environments/homolog/) | Manifesto da conexão MCP de Homologação. |
| [`infra/supabase/`](infra/supabase/) | Configuração, migrations e testes SQL da base de conhecimento. |
| [`docs/`](docs/) | Arquitetura, contratos e guias de integração e operação. |

## Desenvolvimento local do MCP

Requer Node.js `>=22.22.2` e npm `12.2.3`. Os jobs do MCP na CI usam Node.js `24.23.0`. Para instalar as dependências e iniciar o servidor local:

```bash
cd mcp/movidesk
npm ci
npm run dev
```

O servidor precisa da configuração local correspondente às integrações usadas. Siga as instruções do [componente MCP](mcp/movidesk/AGENTS.md) e nunca versione arquivos `.env`, tokens, chaves ou dados reais de clientes.

Para identificar corretamente o ambiente no `iris_health_check`, configure `IRIS_DEPLOYMENT_ENV` com `homologation` ou `production` em cada projeto Sites (ou `development` localmente). Esse marcador não é segredo. Sem um valor reconhecido, a resposta informa `unknown`; `NODE_ENV=production` descreve o modo de execução e não distingue Homologação de Produção.

## Verificações

Execute os comandos dentro de `mcp/movidesk/` para validar o build, os tipos e o catálogo semântico:

```bash
npm run build
npm run typecheck
npm run validate:semantic-catalog
```

Para a suíte completa — incluindo testes do MCP, plugin, scripts e migrations Supabase em banco isolado — consulte o [workflow de qualidade](.github/workflows/quality.yml). Os comandos e pré-requisitos específicos estão nos dossiers dos componentes.

## Documentação

- [Instruções de trabalho](AGENTS.md): regras do repositório e roteamento para cada componente.
- [Dossier do projeto](DOSSIER.md): decisões compartilhadas, estado e pendências transversais.
- [Dossier do plugin e das skills](plugins/iris/DOSSIER.md).
- [Dossier do MCP Movidesk](mcp/movidesk/DOSSIER.md).
- [Guia Supabase](infra/supabase/README.md) e [dossier Supabase](infra/supabase/DOSSIER.md).
- [Guia de publicação no Sites](docs/components/sites.md).
- [Cenários de smoke do projeto](docs/plans/iris-project-smoke-scenarios-v1.md).
- [Plano de restauração e confiabilidade do Íris MCP](docs/plans/iris-mcp-restoration-plan.md): fases, ondas, evidências, gates e estado desta execução.

Os dossiers registram estado e evidências, que podem mudar. Consulte-os para versões e deployments atuais; este README descreve o propósito e os pontos de entrada do projeto.
