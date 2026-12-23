# Site e portal no Dokploy

O arquivo [compose.vps.yaml](../../compose.vps.yaml) sobe dois serviços do GHCR. O portal usa o PostgreSQL do Neon. O Dokploy termina o HTTPS e encaminha os pedidos à porta interna 3000 de cada serviço.

## Preparar a release

1. Confira os testes do commit integrado e publique as duas imagens da mesma tag com o [procedimento do GHCR](../publicacao-ghcr.md).
2. Confirme projeto, branch, banco e endpoint direto do Neon com o responsável. Faça o [backup e a prova de restauração](backup-restauracao.md) antes de [aplicar as migrações](migracoes-release.md). O Compose inicia as aplicações e não executa migração.
3. Reaplique as permissões do papel limitado do portal após migrar. Guarde a conexão de manutenção fora do ambiente das aplicações.

## Configurar o Dokploy

Crie um serviço do tipo **Docker Compose**. Use o provedor GitHub com o caminho `compose.vps.yaml`, ou importe o conteúdo do arquivo Raw do commit da release. Mantenha os dois serviços no mesmo projeto Compose.

Na aba de domínios, aponte os dois registros DNS à VPS e adicione as rotas com HTTPS. Confira a prévia do Compose gerado pelo painel.

| Domínio                         | Serviço  | Porta interna |
| ------------------------------- | -------- | ------------- |
| `www.etegilrodrigues.com.br`    | `site`   | 3000          |
| `portal.etegilrodrigues.com.br` | `portal` | 3000          |

Na aba Environment do Dokploy, preencha o bloco abaixo. Use a tag publicada e a conexão limitada do Neon por TLS. No Hostinger Email, informe o endereço completo da caixa em `EMAIL_FROM` e `SMTP_USER`. O Compose usa `smtp.hostinger.com`, porta 465 e TLS implícito por padrão. Para outro provedor, ajuste `SMTP_HOST`, `SMTP_PORT` e `SMTP_TLS_MODE`.

```dotenv
ETE_VERSAO=sha-<tag-publicada>
DATABASE_URL=<conexao-limitada-do-neon>
EMAIL_FROM=<email-institucional>
SMTP_USER=<email-institucional>
SMTP_PASSWORD=<senha-da-caixa>
```

O auxiliar de números fica no perfil opcional `numeros-ao-vivo`. A chave `SCHOOL_GEOAPIFY_API_KEY` habilita a busca integrada por endereço. O pino no mapa e a opção de colar um link já funcionam com a configuração padrão.

Depois do primeiro deploy, valide o certificado e os dois destinos. Defina `HTTPS_VERIFIED=true` após verificar o proxy. Habilite o acesso de produção com `PORTAL_ACCESS_MODE=school` na janela aprovada e confira login, convite e primeiro acesso com e-mail real. A emissão escolar usa `DECLARATION_ISSUANCE_MODE=school` somente após aprovação dos modelos e conferência dos QRs no endereço definitivo.

Antes de uma apresentação da emissão, confira no Environment se `DECLARATION_ISSUANCE_MODE=school` foi aplicado ao portal após o redeploy. Entre com uma conta ativa da Secretaria e confirme as matrículas da turma nos painéis de turmas ou importação. Confira situação ativa, período e datas de vigência com os registros da escola. Para uma matrícula individual, abra **Alunos e acesso → Situação escolar**. Faça o ensaio com um aluno cuja matrícula já foi conferida e valide o QR da declaração.

O cadastro escolar de aluno funciona com o SMTP vazio. O convite para criar uma conta da Secretaria ainda depende de um transporte de e-mail configurado. Confira o login da conta administrativa antes do ensaio.

O portal monta o volume `midia` em `/data/midia` para os vídeos da biblioteca do site (EC-142). Ele é criado no primeiro deploy e não deve ser apagado ao recriar o serviço; inclua-o no [backup](backup-restauracao.md).

O Docker confere a saúde do site e do portal a cada 30 segundos. No Compose da VPS, `HEALTHCHECK_PATH` aponta para arquivos estáticos, porque a página inicial do site e o login consultam o banco: com eles, o Neon nunca ficaria os 5 minutos sem uso de que precisa para dormir. A checagem mostra se a aplicação responde, não se o banco funciona. Para conferir o banco, use a [conferência de saúde](monitoramento.md).

O site recebe o endereço público do portal ao iniciar pelo Compose. Assim a mesma imagem validada pode atender ambientes com endereços diferentes.

O [painel de monitoramento](painel-monitoramento.md) sobe em outro serviço do Dokploy, com o próprio Compose.

[Domínios no Dokploy](https://docs.dokploy.com/docs/core/docker-compose/domains)
