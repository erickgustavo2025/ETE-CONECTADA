# Rodar as imagens Docker do site e do portal

As duas imagens são públicas no GHCR e saem do mesmo commit. Versão atual: **`sha-9226d601289b`** (commit `9226d60` da `main`, 30/11/2026, Linux AMD64).

| Imagem                                          | Digest                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------- |
| `ghcr.io/erickgustavo2025/ete-conectada-site`   | `sha256:e39cbd28f25aa9267a8995988e8bde1327314ca2fce2945cf393dcd9f8b49380` |
| `ghcr.io/erickgustavo2025/ete-conectada-portal` | `sha256:b0a260b3ccac9a3885c7e266cc3b1ef48bc8c10a81b74dc4df44b82567bb3a1d` |

Precisa de Docker com Compose. No Windows, use o WSL.

## 1. Só baixar as imagens

```bash
docker pull ghcr.io/erickgustavo2025/ete-conectada-site:sha-9226d601289b
docker pull ghcr.io/erickgustavo2025/ete-conectada-portal:sha-9226d601289b
```

## Atalho: um comando só (imagens + banco local + logins)

```bash
curl -fsSL https://raw.githubusercontent.com/erickgustavo2025/ETE-CONECTADA/main/scripts/instalar-demo.sh | bash
```

Baixa as imagens do GHCR, cria o PostgreSQL local e deixa prontos os logins `aluno.demo@`, `secretaria.demo@` e `professor.demo@eteconectada.invalid`, todos com a senha `Demo@12345`. Não usa o Neon.

## 2. Laboratório do FAP (tudo local, com banco e e-mails de teste)

Use dados fictícios. O banco e a caixa de e-mails ficam na sua máquina; nada acessa o Neon.

```bash
git clone https://github.com/erickgustavo2025/ETE-CONECTADA.git
cd ETE-CONECTADA
bash scripts/fap-local.sh subir
```

| Para acessar     | Endereço                          |
| ---------------- | --------------------------------- |
| Site             | https://site.ete.localhost:3443   |
| Portal           | https://portal.ete.localhost:3444 |
| Caixa de e-mails | http://127.0.0.1:8025             |

Para abrir por HTTPS, importe o certificado `tasks/fap-ghcr/ca.pem` no navegador e remova-o ao terminar. O laboratório traz uma turma do Integrado e uma do Subsequente, com 10 alunos cada, e 10 contas da secretaria. Os dados de primeiro acesso estão em [turma-devops.md](turma-devops.md).

```bash
bash scripts/fap-local.sh banco   # abre o psql do banco local; \dt lista as tabelas, \q sai
bash scripts/fap-local.sh parar   # para e preserva contas e alunos
bash scripts/fap-local.sh subir   # retoma na mesma pasta
```

Para atualizar: `git pull` e `bash scripts/fap-local.sh subir` na mesma pasta. Guarde `tasks/fap-ghcr`, que tem as credenciais do volume.

## 3. VPS (Dokploy ou Docker Compose)

O [compose.vps.yaml](../compose.vps.yaml) sobe o site, o portal, o serviço dos números ao vivo e o volume `midia` dos vídeos. Link fixado no commit desta versão:

```
https://raw.githubusercontent.com/erickgustavo2025/ETE-CONECTADA/9226d601289b4cd4558709f66a09ab0c857261df/compose.vps.yaml
```

```bash
curl -fsSLO https://raw.githubusercontent.com/erickgustavo2025/ETE-CONECTADA/9226d601289b4cd4558709f66a09ab0c857261df/compose.vps.yaml
cat > .env <<'ENV'
ETE_VERSAO=sha-9226d601289b
DATABASE_URL=postgresql://USUARIO_LIMITADO:SENHA@HOST/BANCO?sslmode=verify-full
# Preencher quando liberar: EMAIL_FROM, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD
# HTTPS_VERIFIED=true e PORTAL_ACCESS_MODE=school só depois de conferir o HTTPS
ENV
docker compose pull
docker compose up -d
docker compose ps
```

Antes de subir em produção:

1. Faça o backup e aplique as migrações pendentes do Neon: `media_library`, `site_maintenance` e `portal_maintenance`. Veja [migrações da release](operacao/migracoes-release.md).
2. `DATABASE_URL` precisa ser de um papel limitado do portal, nunca do dono do banco. O portal recusa o dono. Depois das migrações, rode `npm run db:provision-runtime -- NOME_DO_PAPEL`.
3. O volume `midia` guarda os vídeos e precisa entrar no backup.
4. Domínios, HTTPS e rotas no Dokploy: [dokploy.md](operacao/dokploy.md).

## Conferir

```bash
docker compose ps
docker compose logs -f portal
docker image inspect --format '{{ index .Config.Labels "org.opencontainers.image.revision" }}' ghcr.io/erickgustavo2025/ete-conectada-portal:sha-9226d601289b
```

O último comando deve imprimir `9226d601289b4cd4558709f66a09ab0c857261df`.
