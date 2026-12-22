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

No `site`, cada pessoa abre a página inicial e a de um espaço da escola. No `portal`, entra com a própria conta e abre o início e a declaração, com pausas de 1 a 3 segundos entre as páginas. O comando cria 200 alunos fictícios antes do teste do portal e os apaga no fim. O teste não emite declarações.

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

## Medir na VPS

Este ensaio usa uma cópia do laboratório dentro da VPS. Ela só abre portas locais da própria máquina e não toca no banco da escola, mas divide processador e memória com o portal real. Combine um horário vazio e deixe o painel aberto.

1. Confira se há pelo menos 3 GB de memória livre com `free -h`.
2. Clone o repositório em uma pasta separada do Dokploy e suba o laboratório com `bash scripts/fap-local.sh subir`.
3. Limite a cópia a um núcleo por aplicação. O filtro escolhe só os contêineres do laboratório:

   ```bash
   docker update --cpus 1 $(docker ps -q --filter 'name=^ete-fap-.*-(site|portal)-1$')
   ```

4. Comece pelo perfil `leve` e siga para `turma`. Use `pico` só se o painel mostrar folga:

   ```bash
   CARGA_CPUS=1 bash scripts/carga-local.sh portal leve
   ```

5. Pare com `Ctrl+C` se o tempo de resposta do portal real subir no painel.
6. Desligue a cópia com `bash scripts/fap-local.sh parar`.

## Depois de um deploy

Para saber se a publicação subiu, use a conferência rápida. Ela faz uma visita a cada endereço, sem carga e sem login, e pode ser usada no site da escola:

```bash
node scripts/conferir-publicacao.mjs https://www.etegilrodrigues.com.br https://portal.etegilrodrigues.com.br
```

Acrescente o endereço do painel no fim para conferir também o Grafana. Site e portal precisam estar fora de manutenção.
