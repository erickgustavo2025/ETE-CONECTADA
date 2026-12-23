# Painel de monitoramento

O painel mostra se o site, o portal e o banco respondem, o tempo de resposta, a validade do HTTPS e o uso de CPU, memória e disco da VPS. Quando algo sai do normal, ele avisa por e-mail. Ele complementa a [conferência de saúde](monitoramento.md), que confere também backup e permissões do banco.

| Peça         | Função                                                            |
| ------------ | ----------------------------------------------------------------- |
| `prometheus` | Guarda as medidas por 30 dias, ou até 1 GB, e avalia os alertas   |
| `sonda`      | Visita as páginas pelo endereço público, como uma pessoa faria    |
| `maquina`    | Lê CPU, memória e disco, sem montar pastas da VPS                 |
| `grafana`    | Mostra o painel e envia os e-mails. É a única peça com um domínio |

As quatro peças têm limite somado de 1 GB de memória. Elas ficam em um serviço próprio: uma falha ou atualização do painel não reinicia o site nem o portal. O monitor roda na mesma VPS que ele observa, por isso não consegue avisar se a máquina inteira cair.

## Subir no Dokploy

1. Crie um serviço do tipo **Docker Compose** com o provedor GitHub e o caminho `compose.monitoramento.yaml`.
2. Na aba Environment, preencha:

   ```dotenv
   GRAFANA_DOMINIO=<dominio-do-painel>
   GRAFANA_SENHA=<senha-longa-e-exclusiva>
   ```

3. Aponte o DNS desse domínio à VPS. Na aba de domínios, ligue-o ao serviço `grafana`, porta interna 3000, com HTTPS.
4. Faça o deploy e entre com o usuário `admin`.

`GRAFANA_SENHA` vale na primeira subida. Depois, troque a senha pelo próprio Grafana.

O Dokploy monta três imagens pequenas na VPS, que só copiam a configuração do repositório para dentro das imagens oficiais. Uma mudança em `infra/monitoramento` entra no próximo deploy desse serviço.

## Receber os alertas por e-mail

Os alertas aparecem no painel desde a primeira subida. Para receber também por e-mail, acrescente ao Environment e refaça o deploy:

```dotenv
ALERTA_POR_EMAIL=true
ALERTA_EMAIL=<quem-recebe>
EMAIL_FROM=<email-institucional>
SMTP_USER=<email-institucional>
SMTP_PASSWORD=<senha-da-caixa>
```

O padrão é `smtp.hostinger.com` na porta 465. Para outro provedor, ajuste `SMTP_HOST` e `SMTP_PORT`. Em **Alerting → Contact points**, use **Test** para enviar um e-mail de prova.

| Alerta                     | Quando dispara                             |
| -------------------------- | ------------------------------------------ |
| `ServicoForaDoAr`          | Site ou portal sem responder por 3 minutos |
| `BancoSemResposta`         | Última visita ao banco falhou              |
| `RespostaLenta`            | Média acima de 2 segundos por 10 minutos   |
| `CertificadoPertoDeVencer` | HTTPS vence em menos de 14 dias            |
| `DiscoQuaseCheio`          | Menos de 15% livre por 10 minutos          |
| `MemoriaQuaseCheia`        | Menos de 10% disponível por 10 minutos     |
| `MonitoramentoIncompleto`  | Uma peça do próprio monitoramento parou    |

O e-mail repete a cada 12 horas enquanto o problema durar e avisa quando ele se resolve.

## Por que o banco é conferido só a cada 30 minutos

O Neon desliga o banco após 5 minutos sem uso e cobra pelas horas ligadas. Uma sonda frequente o manteria ligado o dia todo. Por isso, a cada minuto são visitados arquivos que não consultam o banco (a logo do site e um ícone do portal). A rota `/api/publico/manutencao`, que responde 503 quando o banco falha, é visitada a cada 30 minutos. Uma queda do banco pode levar esse tempo para aparecer, e o quadro **Banco** mostra "Aguardando" até a primeira visita.

## Ver o painel no seu computador

Com o [laboratório FAP](../ambiente-fap-ghcr.md) rodando:

```bash
bash scripts/monitoramento-local.sh subir
```

Abra <http://127.0.0.1:3445> com o usuário `admin` e a senha do arquivo indicado pelo comando. O painel visita o laboratório, não a escola. Para ver um alerta de verdade, pare o contêiner do portal no Docker e espere cerca de quatro minutos. `bash scripts/monitoramento-local.sh parar` desliga o painel e guarda as medidas.

## Mudar um alerta ou o painel

As regras estão em `infra/monitoramento/prometheus/alertas.yml` e os cenários de teste, em `alertas.test.yml`. O painel é `infra/monitoramento/grafana/paineis/visao-geral.json`; mudanças feitas pela tela não ficam salvas. Confira tudo com:

```bash
bash .github/scripts/test-monitoring.sh
```
