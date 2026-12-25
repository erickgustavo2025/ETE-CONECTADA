# ETE Conectada: rodar site e portal pelo Docker (FAP)

Este guia sobe o **site** e o **portal** da ETE Conectada na sua máquina, pelas imagens publicadas no GHCR, com um banco PostgreSQL local e contas de teste prontas. Nada aqui acessa o banco de produção. Use apenas dados fictícios.

## O que você precisa

- **Docker** instalado e **aberto** (com Docker Compose).
- **Git** e **Bash**.
  - Windows: use o **WSL** (Ubuntu) e rode tudo dentro dele. Se ainda não tem, abra o PowerShell como administrador, rode `wsl --install` e reinicie o computador. Depois, no Docker Desktop, ligue o Ubuntu em **Settings > Resources > WSL integration**.
  - Linux e macOS: o terminal já serve.
- Uns 3 GB livres de disco e internet para baixar as imagens.
- As portas **3443**, **3444** e **8025** livres.

Confira o Docker:

```bash
docker --version
docker compose version
docker info
```

## Jeito rápido: um comando só

```bash
curl -fsSL https://raw.githubusercontent.com/erickgustavo2025/ETE-CONECTADA/demo-fap/scripts/instalar-demo.sh | bash
```

O script faz tudo sozinho:

1. clona o projeto (pasta `ETE-CONECTADA`);
2. baixa as imagens do site e do portal no GHCR;
3. cria o banco PostgreSQL local e carrega a Turma DevOps;
4. sobe os dois containers (site e portal), o banco e a caixa de e-mails de teste;
5. cria os logins de demonstração.

Leva alguns minutos na primeira vez. No final ele mostra `PRONTO`, os endereços e os logins.

Se faltar alguma coisa (Docker fechado, porta ocupada, terminal errado), ele para, mostra `PAROU:` e diz o que fazer. Se já existir uma pasta `ETE-CONECTADA` de outra versão, ela fica como está e a demonstração vai para `ETE-CONECTADA-demo`.

## Navegador

Use **Chrome, Edge ou Firefox**. Não precisa importar certificado: o laboratório roda em `http://` nos endereços `*.ete.localhost`, que esses navegadores tratam como seguros.

## Endereços

| O quê                     | Endereço                               |
| ------------------------- | -------------------------------------- |
| Site da escola            | http://site.ete.localhost:3443         |
| Portal                    | http://portal.ete.localhost:3444/login |
| Caixa de e-mails de teste | http://127.0.0.1:8025                  |

> Use **exatamente** esses endereços. O portal recusa outros, como `localhost` puro ou o IP da rede, e mostra "Solicitação não autorizada".

## Logins de demonstração

Senha de **todos**: `Demo@12345`

| Perfil             | E-mail                                 |
| ------------------ | -------------------------------------- |
| Aluno Integrado    | `aluno.9900301@eteconectada.invalid`   |
| Aluno Integrado    | `aluno.9900302@eteconectada.invalid`   |
| Aluno Integrado    | `aluno.9900303@eteconectada.invalid`   |
| Aluno Integrado    | `aluno.9900304@eteconectada.invalid`   |
| Aluno Integrado    | `aluno.9900305@eteconectada.invalid`   |
| Aluno Subsequente  | `aluno.9900401@eteconectada.invalid`   |
| Aluno Subsequente  | `aluno.9900402@eteconectada.invalid`   |
| Aluno Subsequente  | `aluno.9900403@eteconectada.invalid`   |
| Aluno Subsequente  | `aluno.9900404@eteconectada.invalid`   |
| Aluno Subsequente  | `aluno.9900405@eteconectada.invalid`   |
| Secretaria         | `secretaria.demo@eteconectada.invalid` |
| Professor (equipe) | `professor.demo@eteconectada.invalid`  |
| Professor (equipe) | `professor2.demo@eteconectada.invalid` |
| Professor (equipe) | `professor3.demo@eteconectada.invalid` |

## Testar o cadastro (Primeiro acesso)

Os 10 alunos abaixo **não têm conta**: eles servem para você criar a conta pelo Primeiro acesso em `http://portal.ete.localhost:3444/cadastro`.

1. Preencha **matrícula, data de nascimento e nome do pai ou da mãe** exatamente como na tabela e clique em "Conferir cadastro".
2. Na próxima etapa, digite o **CPF da tabela** (é fictício e já está no cadastro do aluno), um e-mail qualquer e uma senha.
3. Abra a caixa de testes, http://127.0.0.1:8025, clique no link da mensagem e depois em "Confirmar e-mail".
4. Entre no portal com o e-mail e a senha que você escolheu.

| Turma       | Matrícula | Nome                 | Nascimento | Nome do pai ou da mãe    | CPF           |
| ----------- | --------- | -------------------- | ---------- | ------------------------ | ------------- |
| Integrado   | `9900306` | Ivo Barros Mota      | 06/06/2008 | César Barros Mota        | `99999030610` |
| Integrado   | `9900307` | Luna Leal Torres     | 24/07/2008 | Beatriz Leal Torres      | `99999030700` |
| Integrado   | `9900308` | Ravi Vale Castro     | 13/08/2008 | Daniel Vale Castro       | `99999030882` |
| Integrado   | `9900309` | Mila Duarte Lima     | 30/09/2008 | Ana Duarte Lima          | `99999030963` |
| Integrado   | `9900310` | Noé Rocha Melo       | 11/10/2008 | Bruno Rocha Melo         | `99999031005` |
| Subsequente | `9900406` | Fábio Fictício Fap   | 06/02/2005 | Responsável Fictício Fap | `99999040683` |
| Subsequente | `9900407` | Giovana Fictício Fap | 07/02/2005 | Responsável Fictício Fap | `99999040764` |
| Subsequente | `9900408` | Hugo Fictício Fap    | 08/02/2005 | Responsável Fictício Fap | `99999040845` |
| Subsequente | `9900409` | Íris Fictício Fap    | 09/02/2005 | Responsável Fictício Fap | `99999040926` |
| Subsequente | `9900410` | João Fictício Fap    | 10/02/2005 | Responsável Fictício Fap | `99999041060` |

Cada aluno só pode criar a conta uma vez. Se errar, rode `bash scripts/instalar-demo.sh` de novo ou use outro aluno da tabela.

O portal tem dois perfis: **aluno** e **secretaria**. Os "professores" são contas de equipe, com o mesmo acesso da secretaria.

## O que testar

- **Aluno:** entre no portal, abra "Declaração de vínculo", gere o PDF e baixe. Cada declaração tem um QR de verificação.
- **Secretaria:** entre, abra **Alunos**, **Declarações** e **Histórico**. Em **Site** (Personalização do site) edite textos, cursos, projetos e fotos, publique e veja no site.
- **Cadastro de aluno novo (Primeiro acesso):** use um dos 10 alunos da tabela "Testar o cadastro". O e-mail de confirmação chega na caixa de testes (http://127.0.0.1:8025).
- **Manutenção:** na Personalização do site, ligue a manutenção do portal e veja o aluno receber o aviso enquanto a secretaria continua entrando.

## Entenda o que cada coisa cria

| Ação                                                       | O que acontece                                                                                                                                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docker pull ...` (baixar as imagens)                      | Só baixa as imagens do site e do portal para o Docker da máquina. **Não cria pasta nem container.**                                                                                   |
| `git clone` (o comando único já faz)                       | Cria a pasta **`ETE-CONECTADA`**, dentro da pasta onde você rodou o comando.                                                                                                          |
| `bash scripts/fap-local.sh subir` (o comando único já faz) | Cria e inicia os **containers**: `site`, `portal`, `db` (PostgreSQL), `mail` (caixa de e-mails) e `proxy` (entrada pelos endereços `*.ete.localhost`). Cria também o volume do banco. |

Ou seja: os dois apps (site e portal) viram dois containers quando o `subir` roda. As imagens baixadas pelo `docker pull` são usadas por ele, e o `subir` baixa as imagens sozinho se elas ainda não estiverem na máquina. **Você não precisa rodar o `docker pull` se usar o comando único.**

## Comandos do dia a dia

Os comandos `bash scripts/fap-local.sh ...` **só funcionam dentro da pasta `ETE-CONECTADA`**, porque o script mora nela. Entre antes:

```bash
cd ETE-CONECTADA
```

Se você rodou o comando único na sua pasta pessoal, a pasta `ETE-CONECTADA` fica ali. Se não lembra onde, procure: `find ~ -maxdepth 3 -name fap-local.sh`.

```bash
bash scripts/fap-local.sh parar     # para tudo e guarda contas e dados
bash scripts/fap-local.sh subir     # sobe de novo, do ponto em que parou
bash scripts/fap-local.sh banco     # abre o banco (psql). \dt lista as tabelas, \q sai
docker ps --filter name=ete-fap     # lista os containers do laboratório em execução
```

Para atualizar para uma versão nova: `cd ETE-CONECTADA`, `git pull` e `bash scripts/fap-local.sh subir`. As contas e senhas são mantidas.

## Problemas comuns

| Sintoma                                             | O que fazer                                                                                              |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| "Solicitação não autorizada" ao entrar ou cadastrar | Abra pelo endereço exato da tabela. Não use `localhost` nem o IP.                                        |
| "O CPF não corresponde" no Primeiro acesso          | Use o CPF da tabela, na mesma linha da matrícula.                                                        |
| Página não abre ou vira `https://` sozinha          | Digite o endereço com `http://`. Se o navegador insistir em `https://`, abra uma janela anônima.         |
| `PAROU: o Docker está fechado`                      | Abra o Docker Desktop, espere aparecer "Engine running" e cole o comando de novo.                        |
| `PAROU: o Ubuntu não está enxergando o Docker`      | No Docker Desktop, ligue o Ubuntu em Settings > Resources > WSL integration. Feche e abra o Ubuntu.      |
| `PAROU: o Docker Desktop está no motor Docker VMM`  | Em Settings > General > Virtual Machine Manager, escolha WSL 2 e clique em Apply & restart.              |
| `PAROU: outra cópia do laboratório já está ligada`  | Rode `docker stop $(docker ps -q --filter name=ete-fap-)`. Os dados dela continuam guardados.            |
| `PAROU: a porta ... está ocupada`                   | Feche o programa que usa a porta ou reinicie o computador.                                               |
| Erro vermelho com `Invoke-WebRequest`               | O comando foi colado no PowerShell. Abra o Ubuntu e cole lá.                                             |
| "O clone Git precisa conter a revisão…"             | Clone com o histórico completo (sem `--depth`) e rode `git pull`.                                        |
| Login não entra                                     | Confira o e-mail inteiro e a senha `Demo@12345`. Rode o script de novo: ele recria as contas que faltam. |
| Windows                                             | Rode tudo dentro do Ubuntu (WSL), não no PowerShell nem no Git Bash.                                     |

## Limpar tudo

Para apagar containers, banco e dados do laboratório, pare e remova a pasta:

```bash
bash scripts/fap-local.sh parar
cd .. && rm -rf ETE-CONECTADA
```

## Modo com certificado (opcional)

Para testar o portal em HTTPS, como em produção, faça uma instalação nova com `ETE_FAP_MODO=https bash scripts/fap-local.sh subir`. Aí é preciso importar `tasks/fap-ghcr/ca.pem` no navegador como autoridade de certificação, e os endereços passam a ser `https://`. Remova o certificado do navegador quando terminar.
