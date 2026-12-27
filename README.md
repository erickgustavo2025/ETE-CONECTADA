# ETE Conectada

**Português** · [English](README.en.md)

O ETE Conectada reúne o site institucional e o portal da ETE Advogado José David Gil Rodrigues. Pelo portal, o aluno gera sua declaração de vínculo em PDF, e quem recebe o documento confere a validade pelo QR Code. A secretaria cuida das matrículas e do conteúdo do site.

- Site: [www2.etegilrodrigues.com.br](https://www2.etegilrodrigues.com.br/)
- Portal: [portal.etegilrodrigues.com.br](https://portal.etegilrodrigues.com.br/)

Os dois rodam em imagens Docker numa VPS, com Dokploy e banco PostgreSQL no Neon. Veja como o acesso e a emissão são habilitados em [Produção](#produção).

## O que já funciona

- Site institucional com acesso ao portal e conteúdo editado pela secretaria.
- Primeiro acesso com matrícula e nascimento, conferência da filiação quando ela consta no registro, cadastro de CPF, e-mail e senha e login.
- Recuperação de senha pelo e-mail confirmado, com encerramento das sessões anteriores.
- Emissão da declaração de vínculo pelo próprio aluno, com PDF para abrir ou baixar.
- Consulta pública da declaração por QR Code, sem expor CPF, nascimento ou o PDF.
- Painel da secretaria para matrículas, turmas e declarações emitidas, com cancelamento.

O código está organizado assim:

| Pasta         | Conteúdo                                                   |
| ------------- | ---------------------------------------------------------- |
| `apps/site`   | Site público da escola                                     |
| `apps/portal` | Portal dos alunos e da secretaria                          |
| `shared`      | Estilos, fontes e elementos visuais usados pelos dois apps |

As aplicações usam Next.js e TypeScript. O portal usa PostgreSQL, com Prisma para as consultas e migrações.

## Rodar localmente

Para começar com PostgreSQL local, Turma DevOps e contas fictícias, siga o [guia de ambiente da equipe](docs/ambiente-local.md).

Use Node.js 26, conforme a versão indicada em `.nvmrc`. Se você usa nvm, execute `nvm use` na raiz do projeto. Com o repositório clonado, instale as dependências:

```bash
npm ci --ignore-scripts
```

### Configurar o banco do portal

Use um banco de desenvolvimento. Configure um papel de acesso limitado para o portal e aplique as migrações com a credencial de manutenção. O [guia do banco](apps/portal/prisma/README.md) mostra os comandos e a configuração de `DATABASE_URL`.

Os comandos de desenvolvimento e build geram o cliente Prisma automaticamente.

Ao atualizar uma instalação existente, pare o portal antes de migrar e reinicie com o código novo. A correção de fuso da conexão encerra sessões e invalida links e prévias anteriores, preservando contas e dados escolares. Veja o [procedimento de atualização](docs/seguranca/horarios-banco.md).

### Abrir as aplicações

Abra dois terminais na raiz do projeto:

```bash
# Terminal 1
npm run dev:site
```

```bash
# Terminal 2
npm run dev:portal
```

- Site: [localhost:3000](http://localhost:3000)
- Portal: [localhost:3001/login](http://localhost:3001/login)

Para acessar pelo celular ou por outro computador na mesma rede, configure `NEXT_PUBLIC_LAN_HOST` com o IP da sua máquina em `apps/site/.env.local` e `apps/portal/.env.local`, por exemplo `192.168.1.120`. Reinicie os servidores e abra esse endereço com a porta do app.

### Experimentar o primeiro acesso

O aluno informa matrícula e nascimento. Se o registro escolar tiver filiação, o portal pede também o nome completo do pai ou da mãe. Depois vêm CPF, e-mail, senha e confirmação da senha. Com o envio de e-mail configurado, a conta é ativada pelo link de confirmação. O login aceita CPF ou e-mail.

O nome é uma conferência adicional. Se os dados não conferirem, o aluno precisa procurar a secretaria. As regras e os limites dessa conferência estão em [Acesso e entrega de documentos](docs/acesso-e-documentos.md).

Para enviar o link por e-mail, configure `RESEND_API_KEY` e `EMAIL_FROM`. Sem essas variáveis, o link aparece na tela apenas em desenvolvimento, permitindo experimentar a ativação.

### Recuperar a senha

Use **Esqueci minha senha** no login. O link dura 30 minutos; depois da troca,
é preciso entrar novamente. Quem perdeu acesso ao e-mail deve procurar a secretaria.

O envio exige `RESEND_API_KEY`, `EMAIL_FROM` e `PORTAL_PUBLIC_URL`, a origem do
portal, como `http://localhost:3002` no desenvolvimento local. A recuperação não
mostra links de teste na tela. Sem o envio configurado, não chega e-mail; a resposta
permanece genérica para não revelar contas. As [regras de acesso](docs/acesso-e-documentos.md)
explicam os limites e a configuração.

Há três alunos fictícios para os testes. A preparação do banco local descartável está no [guia de testes isolados](docs/testes-isolados.md), e as matrículas e acessos estão no [guia do banco](apps/portal/prisma/README.md). O seed e os testes usam esse banco separado, em vez do Neon configurado para a aplicação.

## Declaração de vínculo

Com a emissão escolar habilitada, o aluno resolve tudo pelo portal:

1. Em `/declaracao`, ele escolhe **Gerar declaração** e confirma o estado e o município de nascimento.
2. O servidor confere a conta, a matrícula e a vigência antes de emitir o PDF.
3. O aluno abre ou baixa o documento. Uma nova emissão substitui a anterior da mesma matrícula.
4. Quem recebe lê o QR Code e consulta a situação do documento. A [consulta pública](docs/verificacao-publica.md) mostra o nome parcialmente oculto.

A secretaria acompanha as emissões em `/secretaria/declaracoes`, onde pode abrir o original e cancelar um documento. A área exige uma conta com esse acesso.

Sem essa opção habilitada, o portal mantém o fluxo anterior: o aluno faz o pedido, a secretaria prepara o documento no papel e confirma quando ele está pronto para retirada.

Nos dois casos, a matrícula precisa estar conferida pela secretaria, ativa e dentro da vigência registrada. O período do PDF deve corresponder ao cadastrado. Registros antigos começam como não conferidos; importar um aluno não confirma seu vínculo. Veja as [regras de situação e vigência](docs/vigencia-matriculas.md).

No fluxo anterior, a secretaria pode gerar até 100 declarações por lote, uma por aluno. No integrado, a frequência é de 100%, conforme orientação da secretaria. O aluno confirma seu estado e município de nascimento no pedido; os dados disponíveis no cadastro já aparecem preenchidos para a conferência. Ajustes feitos no editor valem apenas para aquela minuta. Veja o [guia de preenchimento](docs/declaracao-vinculo/preenchimento.md).

Os [modelos e o exemplo fictício](output/pdf/) estão disponíveis para revisão. O subsequente usa seu próprio modelo, preenchido com curso, módulo, período e datas do calendário da turma, sem frequência. A pesquisa sobre a emissão está em [Declaração de vínculo](docs/declaracao-vinculo/viabilidade.md).

O [guia do banco](apps/portal/prisma/README.md) também explica a importação pelo backup JSON e a concessão de acesso à secretaria. O [núcleo de importação XLS](docs/importacao-nucleo.md) já valida arquivos, aplica alterações após confirmação e preserva o histórico das mudanças de matrícula pela API de desenvolvimento; a secretaria pode escolher a entrada do integrado ou do subsequente no menu do portal. Para o subsequente, cadastre antes o calendário da turma e do ingresso e confira as divergências de módulo e período na prévia.

## Verificações disponíveis

O [guia Docker](docs/docker.md) explica como construir e testar as imagens separadas do site e do portal. Em produção, o acesso e a emissão ficam bloqueados até a [configuração das chaves](#produção).

Tipos, lint e formatação: veja os comandos e o escopo no [guia de qualidade](docs/qualidade.md).

Estes comandos podem ser executados sem banco:

```bash
npm run test:unit
npm run test:guards
npm run build
npm run audit:dependencies
```

Os unitários verificam as regras do primeiro acesso, das senhas e das entradas de login/cadastro. O cliente Prisma é gerado automaticamente, sem consultar banco. As guardas verificam a recusa de configurações de teste inadequadas. O build compila os dois apps, e a auditoria aponta vulnerabilidades nas dependências. Os alertas conhecidos e sua avaliação estão na [triagem de dependências](docs/seguranca/dependencias.md).

Para testar o banco e os fluxos completos, siga primeiro a preparação do [ambiente de testes isolados](docs/testes-isolados.md):

```bash
npm run test:schema
npm run test:access-throttle
npm run test:integration
# Somente em banco novo, sem seed ou outros registros:
npm run test:cleanup
```

Os testes de integração executam importação, limites de tentativas, cadastro, recuperação de senha, declaração, sessão, bloqueios de produção e banco em sequência, com dados fictícios. Os limites e as janelas de acesso estão no [guia de tentativas de acesso](docs/seguranca/limites-acesso.md). Eles iniciam e encerram seu próprio portal; execute-os sem outro Next ativo na mesma pasta. `test:cleanup` confere se o banco novo ficou vazio.

Para testar as telas em Chromium, use `npm run test:browser` com o mesmo banco descartável. A suíte faz o primeiro acesso, retoma a confirmação, redefine a senha, entra e sai do portal e acompanha um pedido de declaração até a liberação para retirada. A instalação do navegador e os cuidados com os relatórios estão no [guia de testes de navegador](docs/testes-navegador.md). O CI também executa essa suíte.

O [GitHub Actions](.github/workflows/ci.yml) já compila os apps, aplica as migrações e executa a integração em PostgreSQL temporário. Isso acontece nos PRs para `main` e nos pushes para `main`, `feature/...` ou `codex/...`. O banco de cada execução é removido ao terminar. Os workflows também são validados antes do build. As permissões e os cuidados com PRs estão no [guia de segurança do CI](docs/seguranca/workflows.md).

O [Dependabot](.github/dependabot.yml) propõe atualizações semanais, que são revisadas antes do merge. A [auditoria de dependências](.github/workflows/dependency-audit.yml) também roda semanalmente e pode ser iniciada manualmente.

## Produção

O [compose.vps.yaml](compose.vps.yaml) sobe as imagens do site e do portal publicadas no GHCR. Três variáveis do portal controlam o uso real:

| Variável                    | Valor    | O que habilita                                   |
| --------------------------- | -------- | ------------------------------------------------ |
| `HTTPS_VERIFIED`            | `true`   | Confirma que o proxy HTTPS foi conferido         |
| `PORTAL_ACCESS_MODE`        | `school` | Login e primeiro acesso, com o HTTPS conferido   |
| `DECLARATION_ISSUANCE_MODE` | `school` | Emissão pelo aluno e consulta pública do QR Code |

Sem essa configuração, o portal recusa o acesso e a emissão. A emissão escolar deve ser habilitada depois da aprovação dos modelos pela escola. O [guia do Dokploy](docs/operacao/dokploy.md) mostra a configuração completa.

### Operar uma release

Use o [procedimento de migração e retorno do portal](docs/operacao/migracoes-release.md) para preparar a manutenção do banco e conferir a compatibilidade da versão anterior. Veja a [checagem operacional](docs/operacao/monitoramento.md) para conferir os serviços e identificar falhas. Para a resposta e a passagem de responsabilidade, consulte o [guia de incidentes e manutenção](docs/operacao/incidentes-e-manutencao.md).

Para acompanhar o site no ar, use o [painel de monitoramento](docs/operacao/painel-monitoramento.md). O [teste de carga](docs/teste-carga.md) mostra quantas pessoas o laboratório atende ao mesmo tempo.

## Como colaborar

Acompanhe o projeto no [Trello público](https://trello.com/b/KKqYSBZ8). As tarefas da equipe estão no [Trello ETE CONECTADA](https://trello.com/b/gOjNklJZ/ete-conectada). Escolhemos uma tarefa por vez, trabalhamos em uma branch própria e abrimos um PR para revisão antes de integrar à `main`. Se a mudança envolver banco, dependências ou código compartilhado, combinamos os arquivos com o outro dev antes de começar.

O [guia de contribuição](docs/contribuicao.md) mostra os comandos e o processo de revisão. O [template de PR](.github/PULL_REQUEST_TEMPLATE.md) ajuda a explicar o que mudou e como foi verificado. O [guia de segurança por funcionalidade](docs/seguranca/verificacao-por-funcionalidade.md) orienta os testes de acesso e de uso indevido de cada mudança.

## O que vem depois

- Homologar com a escola as duas entradas de importação e criar a exportação. O importador de backup JSON continua separado.
- Acompanhar o uso do portal por alunos e secretaria.
- Revisar com a escola os modelos de declaração, a proteção do primeiro acesso e a recuperação de contas.
- Levantar os requisitos de outros documentos, como certificados, histórico e diploma.
- Preparar a plataforma para outras escolas.

## Arquivos e dados

Configurações e credenciais ficam em `.env.local`. Backups de alunos, planilhas, documentos preenchidos com dados reais e arquivos de reunião ficam fora do Git. Em `output/pdf`, mantemos apenas as referências e o exemplo fictício permitidos pelo `.gitignore`.
