# Mídia em DOCX para registros de QA

Carregue esta referência quando o problema tiver imagem, captura de tela ou vídeo como evidência. O registro Word continua obrigatório; esta referência especifica somente a incorporação e conferência técnica da mídia.

## Procedimento obrigatório para inserir mídia no DOCX

Siga esta sequência para cada ocorrência; “imagem no documento” significa imagem efetivamente embutida no pacote DOCX, no ponto do registro, e não um link ou uma referência externa:

1. **Obter a fonte:** use os bytes da imagem original acessível. Para vídeo, primeiro inspecione o clipe e extraia os quadros selecionados em ordem cronológica. Não use URL, miniatura de conversa ou captura que não possa abrir/verificar como fonte final.
2. **Preparar uma cópia de trabalho:** ao atualizar um DOCX existente, preserve o original e edite uma cópia até concluir a verificação. Identifique o trecho `Evidência:` do achado correspondente; a mídia deve ficar logo depois dele e antes de `Comportamento esperado:`. Se houver várias imagens/quadros, mantenha a ordem cronológica pertinente.
3. **Inserir no fluxo do parágrafo:** coloque cada imagem em parágrafo próprio, como figura inline (`wp:inline`) no fluxo do texto. Não use figura flutuante/ancorada (`wp:anchor`), imagem vinculada, URL externa, tabela, caixa de texto ou operação que só acrescente a imagem ao fim. Com `python-docx`, se já estiver instalado, insira os bytes no parágrafo criado no local certo com `paragraph.add_run().add_picture(BytesIO(image_bytes), ...)`; `Document.add_picture()` acrescenta no final e não serve para inserir no meio.
4. **Dimensionar sem deformar:** limite largura ou altura à área útil da página conforme seção e margens; defina apenas uma dimensão para preservar a proporção. Se o detalhe ficar ilegível, use quadro adicional ou captura aproximada contextualizada, em vez de esticar ou reduzir até perder leitura.
5. **Reabrir e conferir antes de concluir:** reabra a cópia editada e verifique que o pacote contém a mídia em `word/media`, que a relação usa `r:embed`, que a figura é `wp:inline` sem `wp:anchor`, e que cada imagem está junto à evidência certa, na ordem certa, sem corte, distorção ou sobreposição. Use renderização/prévia Word disponível para conferir o aspecto visual. Só depois dessa conferência promova a cópia editada a documento atualizado.
6. **Parar com pendência se não der para verificar:** se faltar acesso aos bytes originais, ferramenta para extrair quadros, capacidade de editar no ponto correto, ou meio de reabrir/conferir o DOCX, não declare a evidência incorporada nem o registro concluído. Informe qual etapa falhou e mantenha o registro pendente até haver arquivo ou ferramenta acessível.

- Leia/assista ao vídeo inteiro ou use uma ferramenta de inspeção que localize com segurança a sequência relevante; não dependa de amostragem esparsa. Selecione o menor número de quadros que demonstre contexto, ação e resultado, em ordem cronológica e sem repetições; FFmpeg ou equivalente pode extraí-los por timestamp quando disponível.
- Se um detalhe ficar ilegível na imagem dimensionada para a página, acrescente uma captura aproximada que mantenha contexto suficiente. Não altere o conteúdo mostrado.
- Prefira ferramentas já disponíveis, sem instalar dependências. Não salve evidências em diretório fixo; arquivos temporários de extração podem ser descartados depois que o DOCX for verificado. Não acrescente legendas ou texto ao redor da mídia.
- Para DOCX existente, preserve os registros e mídias fora do alvo. Se não houver acesso ao vídeo, extração de quadros, edição ou verificação do Word, informe o arquivo/etapa afetados e mantenha o registro pendente até haver um meio acessível.
