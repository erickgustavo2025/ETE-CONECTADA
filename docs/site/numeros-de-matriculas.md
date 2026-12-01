# Contador de matrículas do site

A referência inicial do site são as cinco listas da Secretaria de outubro de 2026. Foram contadas 811 matrículas distintas marcadas como Matriculado, sendo 503 do Integrado e 308 do Subsequente. A referência é identificada pelo mês na página.

O portal calcula três totais agregados. Entram vínculos ativos e vínculos em aberto importados pelo fluxo de planilhas escolares. O encerramento de um vínculo retira esse vínculo do contador. A contagem de cada modalidade e a contagem geral deduplicam alunos. Uma matrícula da lista pode aparecer no contador enquanto aguarda a conferência para emissão de declarações.

Os outros números da faixa (salas de aula e ano de inauguração) não vêm do banco de matrículas. A secretaria edita esses dois em **Personalização do site → A escola em números**, com rascunho, prévia e publicação como o resto do conteúdo. Sem edição publicada, o site mostra 12 salas e 2016.

## Habilitar no Dokploy

1. Conferir a base do Neon e o total publicado pelo portal. Usar o papel limitado de aplicação e separar a conexão de manutenção. Manter a configuração de produção do portal e seus testes de acesso.
2. Mapear o serviço `numeros-ao-vivo` na porta interna 3000 para o caminho `/numeros-ao-vivo` do domínio HTTPS do site. Preservar o caminho na regra de roteamento. Testar o upgrade com a origem do próprio site. [Domínios para Compose no Dokploy](https://docs.dokploy.com/docs/core/docker-compose/domains)
3. Definir `PUBLIC_SCHOOL_NUMBERS_ENABLED=true` no ambiente do Compose e reimplantar a release que contém o serviço.
4. Conferir o contador numa página já aberta, alterar um vínculo autorizado e confirmar a atualização sem recarregar. Testar também a retomada após uma interrupção e a apresentação da referência datada enquanto a consulta estiver indisponível.

O serviço usa a mesma imagem do portal e consulta seu endpoint interno a cada cinco segundos enquanto houver visitantes conectados. O portal guarda a resposta por cinco segundos. Em condições normais, uma alteração aparece em até cerca de dez segundos. O WebSocket transmite os agregados e o navegador tenta reconectar após uma queda. O serviço de WebSocket usa somente a API interna do portal. A credencial do Neon só entra no serviço do portal.

Para conferir o protocolo localmente, executar `node scripts/test-site-numbers-live.mjs`. O ensaio usa um endpoint de teste e confirma envio inicial, alteração ao vivo, falha na fonte e recusa de outra origem.
