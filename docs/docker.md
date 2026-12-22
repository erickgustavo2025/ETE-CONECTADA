# Imagens Docker

Para preparar acessos, recuperação e manutenção do servidor autorizado, consulte o [procedimento de operação da VPS](operacao/acessos-vps.md).

Site e portal têm imagens separadas, construídas pelo `Dockerfile` da raiz. Elas usam Node 26 e o servidor standalone do Next.js. Não é preciso instalar dependências ao iniciar o container.

Sem configuração, a imagem do portal inicia com cadastro, login e operações de produção bloqueados. O acesso só abre com `PORTAL_ACCESS_MODE=school`, `HTTPS_VERIFIED=true` e origem HTTPS em `PORTAL_PUBLIC_URL`; a emissão de declarações depende também de `DECLARATION_ISSUANCE_MODE=school`. A ordem de liberação está em [Site e portal no Dokploy](operacao/dokploy.md). O healthcheck confirma que o servidor responde, sem atestar conexão com banco ou autorização de uso real.

## Construir

Na raiz, com Docker e BuildKit disponíveis:

```bash
docker build --target site -t ete-site:local .
```

Forneça `PORTAL_LOGIN_URL` ao iniciar o site, com a URL HTTPS pública do portal. O argumento de build `NEXT_PUBLIC_PORTAL_LOGIN_URL` permanece disponível para versões anteriores. Consulte o [Compose do Dokploy](operacao/dokploy.md).

Forneça `PORTAL_LOGIN_URL` ao iniciar o site, com a URL HTTPS pública do portal. O argumento de build `NEXT_PUBLIC_PORTAL_LOGIN_URL` segue disponível para instalações anteriores. Guarde senhas e conexões do banco no ambiente de execução. Consulte o [Compose do Dokploy](operacao/dokploy.md).

As configurações privadas e as origens `SITE_PUBLIC_URL` e `PORTAL_PUBLIC_URL` são fornecidas ao iniciar, por mecanismo externo. Fora de desenvolvimento, as origens configuradas precisam usar HTTPS. `HTTPS_VERIFIED=true` só deve ser usado depois de conferir o HTTPS real do proxy. Não inclua arquivos `.env` na imagem.

Para conexão fornecida por arquivo externo, o início standalone aceita `DATABASE_URL_FILE`; não configure `DATABASE_URL` ao mesmo tempo. O [laboratório com Compose](compose-laboratorio.md) explica montagem, permissões, limitações e teste de persistência com dados fictícios.

## O que entra na imagem

A `.dockerignore` permite apenas código, manifests, arquivos de configuração necessários e recursos visuais. Exclui configurações locais, planilhas, backups, dumps, logs, chaves e saídas de desenvolvimento. O cliente Prisma é gerado durante o build. O tracing parte da raiz do monorepo para incluir dependências e compartilhados; fontes do PDF, imagem institucional e o leitor XLS têm conferência específica.

Em `public`, somente os ícones e as marcas listados entram no contexto. Ao acrescentar um recurso público aprovado, inclua seu caminho na lista e confira o resultado. Um arquivo novo colocado nessa pasta não deve entrar silenciosamente na imagem.

`public` e `.next/static` são copiados para cada aplicação, com as licenças das fontes preservadas. O diretório de trabalho do portal mantém os caminhos usados pelo gerador de PDF. O runtime usa o usuário `node`; npm e Yarn ficam fora dele. O início não executa seed nem migrações.

A base oficial é fixada por tag e digest. Mudanças devem passar novamente por build, testes de runtime e auditoria. `npm ci --ignore-scripts` usa o lockfile, incluindo as dependências opcionais da plataforma, necessárias ao Sharp. O builder também usa o usuário `node` e não recebe credenciais de produção.

## Testar sem dados reais

Em Linux x64, com Node 26, Python 3, curl e Docker disponíveis:

```bash
npm ci --ignore-scripts
node node_modules/@playwright/test/cli.js install --with-deps chromium
bash .github/scripts/test-containers.sh
```

O teste usa o commit `HEAD`, copiado para uma pasta temporária, sem ler os arquivos locais ignorados. Inclui arquivos fictícios com um marcador para provar que a `.dockerignore` os exclui. Uma imagem negativa demonstra que apagar um arquivo depois de copiá-lo não o remove da camada anterior. As duas imagens finais são verificadas em todas as camadas e na configuração.

Os containers de teste têm sistema de arquivos somente leitura, cache temporário limitado, capabilities removidas, restrição de processos/memória/CPU e portas publicadas somente em loopback. Conferem scripts, imagens, fontes, conversão nativa pelo Sharp, XLS com zero inicial e bloqueios de produção, inclusive com cookie e papel forjados. O navegador confere fontes, hidratação e tela pequena. Um destino TCP fictício detecta tentativas indevidas de consultar banco durante os pedidos bloqueados.

O scanner de vulnerabilidades é fixado e verificado por checksum; achados altos ou críticos nas imagens finais reprovam o teste. A conferência também recusa relatório incompleto, de outra imagem ou acompanhado de aviso de CVE sem metadados, mesmo se o processo do scanner terminar com sucesso. Somente os containers e imagens identificados como pertencentes à execução são removidos. O teste não inicia PostgreSQL, não cria volumes e não envia e-mail. Compose, backup e deploy são entregas separadas. A [publicação no GHCR](publicacao-ghcr.md) é um workflow manual que reaproveita o pacote verificado.

O workflow [Imagens Docker](../.github/workflows/images.yml) executa o mesmo procedimento em runner isolado. Não precisa de segredos nem de permissão de publicação. Os testes funcionais e a análise de código existentes continuam no CI.

Após os checks, o workflow também pode guardar um [pacote verificado das imagens](artefato-release.md) no próprio CI, sem publicação em registry ou deploy. Essa etapa consulta os checks com token de leitura temporário do GitHub; não utiliza credenciais da escola.

O ensaio Compose inclui uma [preparação de proxy e HTTPS](proxy-https-laboratorio.md), com certificados sintéticos e portas dos apps removidas. Domínio público, ACME e configuração da VPS continuam pendentes.

## Avaliação da base

Em 23/10/2026, a conferência local encontrou um aviso de metadados ausentes para CVE-2026-107891. O resultado filtrado do scanner não bastava para declarar a imagem aprovada. A [base oficial do Alpine](https://secdb.alpinelinux.org/v3.24/main.json) associa a correção à revisão musl 1.2.6-r3. O Dockerfile usava Node 24.22.1 oficial fixado por digest, incluindo essa revisão no build e no runtime; os testes conferem ambas as versões dentro dos containers. Em 01/12/2026 a base passou para Node 26.13.1 (LTS ativa), com Alpine 3.24.4 e a mesma revisão musl 1.2.6-r3. A mesma versão do Node fica registrada em `.nvmrc` para desenvolvimento e CI, conforme a [atualização de segurança de 21/10](https://nodejs.org/en/blog/release/v24.22.1). O PostgreSQL do laboratório permanece 16.15, com o digest atualizado da imagem oficial. A [publicação do Alpine de 21/10](https://alpinelinux.org/posts/Alpine-3.21.9-3.22.7-3.23.7-3.24.3-released.html) descreve a atualização do sistema. A presença de uma biblioteca afetada não comprova um caminho de exploração pela aplicação.

Na seleção de 18/10/2026, a base oficial Alpine apresentou menos pacotes e nenhum alerta alto/crítico do sistema operacional no scanner usado. As variantes Debian Bookworm e Trixie apresentaram alertas adicionais. A escolha exige conferir compatibilidade real com musl: o teste executa o Sharp dentro de cada imagem, além de conferir os arquivos usados pelo PDF e pelo XLS. A plataforma validada neste procedimento é Linux x64.

Os alertas do npm incluído na base pertencem à ferramenta descartável de build. O portal não importa essa instalação global, e ela é removida do runtime. O build não serve requisições de alunos nem recebe suas planilhas, credenciais ou cookies; usa argumentos fixos e dependências do lockfile. Isso não dispensa atualizar a base e rever os alertas das ferramentas de build. A auditoria da imagem final e a revisão de segurança antes da produção continuam obrigatórias.

Referências: [standalone e tracing no Next.js](https://nextjs.org/docs/app/api-reference/config/next-config-js/output), [boas práticas Docker](https://docs.docker.com/build/building/best-practices/), [binários e plataformas do Sharp](https://sharp.pixelplumbing.com/install/) e [auditoria de imagens no Trivy](https://trivy.dev/docs/latest/target/container_image/).
