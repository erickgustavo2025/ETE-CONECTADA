# Teste de carga

O teste mostra quantas pessoas conseguem usar o site e o portal ao mesmo tempo antes de a resposta piorar. Ele usa o [k6](https://grafana.com/docs/k6/latest/) contra o [laboratório FAP](ambiente-fap-ghcr.md), com as imagens publicadas, um banco próprio e alunos fictícios.

**O teste nunca é feito no site da escola.** Os roteiros param antes da primeira visita se o endereço não for o do laboratório.

## Rodar

```bash
bash scripts/fap-local.sh subir
bash scripts/carga-local.sh site turma
bash scripts/carga-local.sh portal turma
```

| Perfil  | O que simula                                                       |
| ------- | ------------------------------------------------------------------ |
| `leve`  | Até 3 pessoas por 15 segundos, para conferir se o roteiro funciona |
| `turma` | 40 pessoas ao mesmo tempo                                          |
| `pico`  | Sobe até 200 pessoas ao mesmo tempo                                |

No `site`, cada pessoa abre a página inicial e a de um espaço da escola. No `portal`, entra com a própria conta e abre o início e a declaração, com pausas de 1 a 3 segundos entre as páginas. O comando cria 200 alunos fictícios antes do teste do portal e os apaga no fim. O teste do portal não emite declarações; para isso existe a [emissão ao mesmo tempo](#emissão-ao-mesmo-tempo).

O resumo aparece no terminal e o resultado completo fica em `tasks/carga`, fora do Git. O comando termina com erro se passar das metas:

| Medida                   | Meta           |
| ------------------------ | -------------- |
| Falhas                   | Menos de 1%    |
| Conferências do conteúdo | Mais de 99%    |
| 95% das páginas          | Até 1 segundo  |
| 95% dos logins           | Até 3 segundos |

São metas do laboratório, não uma garantia para a escola. O portal aceita 600 tentativas de acesso por minuto somando todos os usuários, conforme os [limites de acesso](seguranca/limites-acesso.md). Um teste com mais logins que isso mediria a proteção, não a capacidade.

Com o [painel de monitoramento](operacao/painel-monitoramento.md#ver-o-painel-no-seu-computador) aberto, dá para acompanhar CPU, memória e tempo de resposta durante o teste.

## Referência de 22/12/2026

Notebook com 16 CPUs lógicas e 7 GB de memória, imagens `sha-9226d601289b`, uma execução de cada perfil. O k6 rodou na mesma máquina.

| Teste               | Visitas | Metade em até | 95% em até | Falhas |
| ------------------- | ------- | ------------- | ---------- | ------ |
| Site, 40 pessoas    | 2.304   | 23 ms         | 47 ms      | 0%     |
| Portal, 40 pessoas  | 1.562   | 23 ms         | 55 ms      | 0%     |
| Site, 200 pessoas   | 9.426   | 99 ms         | 803 ms     | 0%     |
| Portal, 200 pessoas | 6.964   | 56 ms         | 754 ms     | 0%     |

Com 200 pessoas, os contêineres do site e do portal chegaram a cerca de 95% de um núcleo, e o banco ficou abaixo de 8%. O primeiro limite é o processo do Node, que usa um núcleo por contêiner. Para atender mais gente, a primeira opção a medir é uma segunda cópia do contêiner, não um banco maior.

O laboratório usa um PostgreSQL na mesma máquina. Na escola, cada consulta vai pela rede até o Neon, então os tempos serão maiores.

## Emissão ao mesmo tempo

```bash
bash scripts/carga-local.sh emissao turma
```

Todos os alunos entram aos poucos e pedem a declaração no mesmo instante. Quem recebe um aviso de espera (429) aguarda o tempo pedido e tenta outra vez. Quem recebe cinco erros desiste. Um em cada dez clica de novo, e todos abrem o PDF.

| Perfil   | Alunos |
| -------- | ------ |
| `leve`   | 3      |
| `turma`  | 40     |
| `pico`   | 200    |
| `escola` | 811    |

No fim, o comando confere no banco se cada aluno ficou com uma declaração, um pedido e um PDF. As metas são: todos com a declaração, menos de 1% de erros e 95% das emissões em até 5 segundos.

Uma declaração emitida não pode ser apagada. Por isso o teste troca o banco do laboratório por uma cópia e a descarta no fim. O original volta sem alteração. Se o teste for interrompido à força, o próximo `emissao` desfaz a troca antes de começar. Só um teste de carga roda por vez em cada laboratório: o segundo é recusado antes de tocar no banco.

### Onde rodar

Use de preferência as máquinas do GitHub: **Actions → Teste de carga → Run workflow**. O botão aparece quando o workflow estiver na `main`. Cada PR que mexe no teste roda só o perfil `leve`.

O formulário tem mais duas opções:

- **distancia:** atrasa o banco em 10 ou 120 ms, como se estivesse em outra cidade. O laboratório normal tem o banco na mesma máquina e esconde esse efeito.
- **portal:** mede as imagens publicadas ou o código da branch escolhida, antes de publicar.

No seu computador, todos os testes se recusam a começar com menos de 1.280 MB de memória livre (4 GB no perfil `escola`) e param se restarem menos de 700 MB.

### Resultado de 22/12/2026

Máquina `ubuntu-24.04` do GitHub, imagens `sha-9226d601289b`, uma execução de cada perfil:

| Alunos | Receberam | Metade esperou até | Pior espera | Erros 503 | Avisos de espera (429) |
| ------ | --------- | ------------------ | ----------- | --------- | ---------------------- |
| 3      | 3         | 1,3 s              | 1,4 s       | 0         | 0                      |
| 40     | 40        | 8,6 s              | 11,4 s      | 12        | 0                      |
| 200    | 200       | 2 min 16 s         | 4 min 5 s   | 183       | 617                    |
| 811    | 777       | 11 min 20 s        | 22 min 7 s  | 1.307     | 12.050                 |

Nenhum aluno ficou com declaração repetida. A partir de 40 alunos, o teste sai **fora das metas**. O que limita:

- **120 pedidos por minuto para a escola inteira.** O limite soma emitir e abrir o PDF. Só para 811 alunos fazerem as duas coisas são necessários mais de 13 minutos.
- **Erros 503 quando muitos chegam juntos.** A emissão desistia em 2 segundos quando as 5 conexões com o banco estavam ocupadas.

A causa, a correção e o resultado de antes e depois estão em [Muitos alunos emitindo ao mesmo tempo](emissao-simultanea.md).

Na tela real, o aluno precisa clicar de novo sozinho; o teste insiste por ele. O laboratório usa um banco na mesma máquina, então os tempos com o Neon podem ser maiores.

## Medir na VPS

O ensaio sobe uma cópia do laboratório dentro da VPS. Ela só abre portas locais da própria máquina e não toca no banco da escola, mas divide processador e memória com o portal real. Combine um horário vazio e deixe o [painel](operacao/painel-monitoramento.md) aberto.

Na VPS, em uma pasta separada do Dokploy, clone o repositório e rode, com o endereço do portal real:

```bash
bash scripts/ensaio-vps.sh https://portal.etegilrodrigues.com.br turma
```

O comando:

1. Para antes de começar se houver menos de 3 GB de memória ou 8 GB de disco livres, ou se o portal real não responder.
2. Sobe o laboratório e limita cada aplicação da cópia e o k6 a um núcleo.
3. Roda o perfil `leve` e depois o escolhido, no site e no portal da cópia. A carga nunca vai para o portal real.
4. Visita um arquivo estático do portal real a cada 5 segundos. Se ele demorar mais de 2 segundos duas vezes seguidas, o ensaio para sozinho.
5. Desliga a cópia no fim, mesmo se algo falhar.

Use `pico` no lugar de `turma` só se o painel mostrar folga. Anote a data, o tamanho da VPS e os resultados ao lado da referência acima.

## Depois de um deploy

Para saber se a publicação subiu, use a conferência rápida. Ela faz uma visita a cada endereço, sem carga e sem login, e pode ser usada no site da escola:

```bash
node scripts/conferir-publicacao.mjs https://www.etegilrodrigues.com.br https://portal.etegilrodrigues.com.br
```

Acrescente o endereço do painel no fim para conferir também o Grafana. Site e portal precisam estar fora de manutenção.
