# ETE Conectada: rodar site e portal pelo Docker (FAP)

Este guia sobe o **site** e o **portal** da ETE Conectada na sua máquina, pelas imagens publicadas no GHCR, com um banco PostgreSQL local e contas de teste prontas. Nada aqui acessa o banco de produção. Use apenas dados fictícios.

## O que você precisa

- **Docker** instalado e **aberto** (com Docker Compose).
- **Git** e **Bash**.
  - Windows: use o **WSL** (Ubuntu) e rode tudo dentro dele.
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

Leva alguns minutos na primeira vez. No final ele mostra os endereços e os logins.

## Passo obrigatório: o certificado

O laboratório usa HTTPS local. Importe o certificado no navegador, senão ele avisa de site inseguro:

- Arquivo: `ETE-CONECTADA/tasks/fap-ghcr/ca.pem`
- Chrome/Edge: Configurações → Privacidade e segurança → Segurança → Gerenciar certificados → **Autoridades de certificação raiz confiáveis** → Importar.
- Firefox: Configurações → Privacidade e Segurança → Certificados → Ver certificados → **Autoridades** → Importar.

Quando terminar de testar, **remova** esse certificado.

## Endereços

| O quê | Endereço |
| --- | --- |
| Site da escola | https://site.ete.localhost:3443 |
| Portal | https://portal.ete.localhost:3444/login |
| Caixa de e-mails de teste | http://127.0.0.1:8025 |

> Use **exatamente** esses endereços. O portal recusa outros, como `localhost` puro ou o IP da rede, e mostra "Solicitação não autorizada".

## Logins de demonstração

Senha de **todos**: `Demo@12345`

| Perfil | E-mail |
| --- | --- |
| Aluno Integrado | `aluno.9900301@eteconectada.invalid` |
| Aluno Integrado | `aluno.9900302@eteconectada.invalid` |
| Aluno Integrado | `aluno.9900303@eteconectada.invalid` |
| Aluno Integrado | `aluno.9900304@eteconectada.invalid` |
| Aluno Integrado | `aluno.9900305@eteconectada.invalid` |
| Aluno Integrado | `aluno.9900306@eteconectada.invalid` |
| Aluno Integrado | `aluno.9900307@eteconectada.invalid` |
| Aluno Integrado | `aluno.9900308@eteconectada.invalid` |
| Aluno Integrado | `aluno.9900309@eteconectada.invalid` |
| Aluno Integrado | `aluno.9900310@eteconectada.invalid` |
| Aluno Subsequente | `aluno.9900401@eteconectada.invalid` |
| Aluno Subsequente | `aluno.9900402@eteconectada.invalid` |
| Aluno Subsequente | `aluno.9900403@eteconectada.invalid` |
| Aluno Subsequente | `aluno.9900404@eteconectada.invalid` |
| Aluno Subsequente | `aluno.9900405@eteconectada.invalid` |
| Aluno Subsequente | `aluno.9900406@eteconectada.invalid` |
| Aluno Subsequente | `aluno.9900407@eteconectada.invalid` |
| Aluno Subsequente | `aluno.9900408@eteconectada.invalid` |
| Aluno Subsequente | `aluno.9900409@eteconectada.invalid` |
| Aluno Subsequente | `aluno.9900410@eteconectada.invalid` |
| Secretaria | `secretaria.demo@eteconectada.invalid` |
| Professor (equipe) | `professor.demo@eteconectada.invalid` |
| Professor (equipe) | `professor2.demo@eteconectada.invalid` |
| Professor (equipe) | `professor3.demo@eteconectada.invalid` |

O portal tem dois perfis: **aluno** e **secretaria**. Os "professores" são contas de equipe, com o mesmo acesso da secretaria.

## O que testar

- **Aluno:** entre no portal, abra "Declaração de vínculo", gere o PDF e baixe. Cada declaração tem um QR de verificação.
- **Secretaria:** entre, abra **Alunos**, **Declarações** e **Histórico**. Em **Site** (Personalização do site) edite textos, cursos, projetos e fotos, publique e veja no site.
- **Cadastro de aluno novo (Primeiro acesso):** em `https://portal.ete.localhost:3444/cadastro`, use uma matrícula, data de nascimento e filiação da Turma DevOps. Os dados estão em `docs/turma-devops.md` do projeto. O e-mail de confirmação chega na caixa de testes (http://127.0.0.1:8025).
- **Manutenção:** na Personalização do site, ligue a manutenção do portal e veja o aluno receber o aviso enquanto a secretaria continua entrando.

## Entenda o que cada coisa cria

| Ação | O que acontece |
| --- | --- |
| `docker pull ...` (baixar as imagens) | Só baixa as imagens do site e do portal para o Docker da máquina. **Não cria pasta nem container.** |
| `git clone` (o comando único já faz) | Cria a pasta **`ETE-CONECTADA`**, dentro da pasta onde você rodou o comando. |
| `bash scripts/fap-local.sh subir` (o comando único já faz) | Cria e inicia os **containers**: `site`, `portal`, `db` (PostgreSQL), `mail` (caixa de e-mails) e `proxy` (HTTPS). Cria também o volume do banco. |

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

| Sintoma | O que fazer |
| --- | --- |
| "Solicitação não autorizada" ao entrar ou cadastrar | Abra pelo endereço exato da tabela. Não use `localhost` nem o IP. |
| Aviso de site inseguro | Importe o `ca.pem` no navegador (passo do certificado). |
| "Abra o Docker" ou Compose indisponível | Abra o Docker Desktop e espere ele terminar de iniciar. |
| Porta ocupada (3443, 3444, 8025) | Feche o que usa a porta ou rode `bash scripts/fap-local.sh parar` numa instalação antiga. |
| "O clone Git precisa conter a revisão…" | Clone com o histórico completo (sem `--depth`) e rode `git pull`. |
| Login não entra | Confira o e-mail inteiro e a senha `Demo@12345`. Rode o script de novo: ele recria as contas que faltam. |
| Windows | Rode tudo dentro do WSL, não no PowerShell. |

## Limpar tudo

Para apagar containers, banco e dados do laboratório, pare e remova a pasta:

```bash
bash scripts/fap-local.sh parar
cd .. && rm -rf ETE-CONECTADA
```

Depois remova o certificado `ca.pem` do navegador.
