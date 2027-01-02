# Complemento de capacidade Supabase

Este complemento depende da PR #268. A função v2 chama a medição física v1 e acrescenta amostras de texto lógico por origem. A consulta limita a 50 registros por origem e 100 trechos por registro, com uma linha adicional para detectar cobertura parcial. Inclui registros excluídos logicamente que ainda estejam armazenados. Os bytes são o comprimento UTF-8 de `record_chunk.content`, sem índices, TOAST, metadados ou estruturas. Não somar ao tamanho físico. A amostra segue a ordem das chaves, não é aleatória e não deve ser extrapolada.

Uma origem ausente ou ambígua fica indisponível. A cobertura completa significa que todos os registros e trechos da origem foram incluídos. Processos de trabalho continuam medidos pelas relações físicas dedicadas. O servidor reutiliza o resultado por até 60 segundos por instância, sem garantia de cache compartilhado.

## Quota

Configuração exclusivamente no servidor após confirmação operacional da quota, das unidades e de que a organização possui apenas este projeto. Os valores não são definidos por padrão.

- `SUPABASE_DATABASE_QUOTA_SCOPE=organization_single_project`
- `SUPABASE_DATABASE_QUOTA_PROJECT_REF` com a referência do projeto confirmado
- `SUPABASE_DATABASE_QUOTA_BYTES` com a quota em bytes decimais explicitamente confirmados
- `SUPABASE_DATABASE_QUOTA_CONFIRMED_AT` com timestamp ISO da confirmação

Sem configuração válida, o saldo fica indisponível. O saldo exibido é uma estimativa da quota menos o tamanho atual do banco, limitado a zero. Não representa disco livre, saldo de faturamento ou média diária do período. Revalidar quando mudar plano ou composição da organização. A [documentação de tamanho](https://supabase.com/docs/guides/platform/database-size) e a [de cobrança](https://supabase.com/docs/guides/platform/billing-on-supabase) descrevem a base organizacional e a média do período.

## Implantação e reversão

A migration v2 cria uma função de leitura com EXECUTE restrito a service_role e search_path fixo. Depende da v1. Não modifica tabelas ou dados. Testar em banco efêmero com fixtures, ACLs, cobertura parcial e origem vazia. A rota continua exigindo master. A implantação remota das migrations e a configuração da quota exigem decisão específica. Não aplicar ao banco compartilhado nesta tarefa.

Se houver latência, exposição ou resultados incorretos, reverter a aplicação para v1 e remover somente a função v2 pelo rollback autorizado após verificar dependências. Validar o painel e ACLs. Testes de navegador usam respostas simuladas e não substituem aceite autenticado em homologação.

## Reconciliação da #271

Em 02/01, Matheus autorizou explicitamente a adaptação dos dois asserts de rótulos do Playwright de uso do banco, com cobertura adicional de quota e atribuição indisponíveis em desktop e móvel. A autorização não abrange enfraquecer outros testes. A integração e os resultados finais devem ser registrados após CI e HML.
