# ETE Conectada no Docker — Turma DevOps

O laboratório usa as imagens publicadas do site e do portal e um PostgreSQL próprio. O Docker prepara o banco e entrega os e-mails de cadastro, senha e convite em uma caixa local. Você usa o Docker Compose, Git, Bash e OpenSSL. No Windows, execute pelo WSL com a integração do Docker habilitada e mantenha a pasta do projeto dentro do WSL.

## Rodar na sua máquina

1. Clone o repositório com o histórico Git. A preparação precisa do commit que originou as imagens.
2. Abra o Docker. No terminal, entre na pasta do projeto e execute:

   ```bash
   bash scripts/fap-local.sh subir
   ```

3. Para abrir o site e o portal por HTTPS, importe o certificado `tasks/fap-ghcr/ca.pem` como autoridade local no navegador ou no sistema em que vai testar. Remova essa autoridade ao terminar de usar o laboratório. Para conferir o portal no terminal:

   ```bash
   curl --cacert tasks/fap-ghcr/ca.pem https://portal.ete.localhost:3444/login
   ```

| Para acessar                    | Endereço                                                       |
| ------------------------------- | -------------------------------------------------------------- |
| Site da escola                  | [site.ete.localhost:3443](https://site.ete.localhost:3443)     |
| Portal                          | [portal.ete.localhost:3444](https://portal.ete.localhost:3444) |
| Caixa de e-mails do laboratório | [127.0.0.1:8025](http://127.0.0.1:8025)                        |

No site, use **Acessar portal** para entrar ou **Primeiro acesso** para criar a conta de aluno. O portal também abre diretamente pelo endereço da tabela.

Se você já usa o laboratório, atualize o clone e rode `bash scripts/fap-local.sh subir` na mesma pasta. O Compose atualiza as imagens e reaproveita o volume do banco, as contas e as senhas. Use a caixa de e-mails local. O script configura o ambiente automaticamente.

## Criar as contas

- **Aluno:** abra [Primeiro acesso](https://portal.ete.localhost:3444/cadastro), escolha uma linha da [Turma DevOps](turma-devops.md#dados-para-primeiro-acesso) e preencha os dados fictícios. Use um endereço como `devops-01@example.invalid` e escolha sua senha. Abra o e-mail de confirmação na caixa local e clique no link para ativar a conta.
- **Secretaria:** abra o convite enviado para `secretaria.fap@example.invalid` na caixa local, defina uma senha e entre pelo portal. Se o convite vencer antes da ativação, execute novamente o comando de subida.

O par de imagens fixado no Compose fornece dez alunos do Integrado e um convite. Para o próximo par, a preparação está configurada para incluir [mais dez alunos do Subsequente](turma-devops.md#dados-do-subsequente-no-fap) e nove convites adicionais, de `secretaria.fap02@example.invalid` a `secretaria.fap10@example.invalid`.

Use apenas dados fictícios neste ambiente. Os endereços ficam na máquina que executa o Docker. Os e-mails ficam na caixa local, e o banco usa um volume exclusivo.

## Abrir o PostgreSQL local

Com o laboratório rodando, abra o terminal do banco.

```bash
bash scripts/fap-local.sh banco
```

O comando abre o `psql` no contêiner do PostgreSQL local. Use `\dt` para listar tabelas e `\q` para sair.

## Parar e retomar

Execute `bash scripts/fap-local.sh parar` para parar os contêineres e preservar as contas e os alunos. Use `subir` para retomar na mesma pasta. Guarde `tasks/fap-ghcr` enquanto usar o volume: a pasta contém as credenciais geradas para esse banco e o certificado local.

O Compose baixa **site** e **portal** pelo GHCR, ambos da versão `sha-9226d601289b` para Linux AMD64. As referências completas estão no [arquivo Compose](../compose.fap.yaml). A preparação extrai do histórico Git a mesma revisão identificada nas duas imagens e usa esse código para migrar e alimentar o banco dentro de um contêiner auxiliar. Se um volume já tiver migrações mais recentes, atualize as imagens antes de reutilizá-lo. O comando de subida faz os downloads automaticamente.
