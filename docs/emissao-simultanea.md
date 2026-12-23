# Muitos alunos emitindo ao mesmo tempo

Registro da investigação de 22 e 23/12/2026: o que falhava, como a causa foi confirmada e o que mudou. Os números vêm do [teste de carga](teste-carga.md#emissão-ao-mesmo-tempo), com alunos fictícios, nas máquinas do GitHub.

## O problema

Com 40 alunos pedindo a declaração no mesmo instante, alguns recebiam erro 503. Com 811, a escola inteira, 34 ficavam sem declaração. O log não mostrava o motivo.

## A causa dos erros 503

A emissão termina com uma transação que grava a declaração, o pedido e o PDF. Ela usava a espera padrão do Prisma: se nenhuma conexão com o banco ficasse livre em 2 segundos, desistia. O portal tinha só 5 conexões, e as outras rotas esperavam até 15 segundos.

Para confirmar, uma cópia do portal registrou o erro original de cada etapa. Com 40 alunos, os 21 erros eram dessa transação (`P2028`, "Unable to start a transaction in the given time"). Com 200, eram 180 de 189. Aumentando só essa espera, os erros sumiram, mas os alunos passaram a esperar mais. Faltava encurtar a fila.

## O que segurava a fila

- **Uma trava única.** Dois alunos diferentes nunca emitiam juntos, porque usavam a mesma trava das importações da secretaria.
- **O contador de tentativas.** Cada pedido fazia várias consultas com a linha da escola inteira travada. Quanto mais longe o banco, mais tempo ela ficava presa.
- **A conferência da matrícula.** Abria uma transação com trava mesmo quando nada tinha mudado.
- **A logo do PDF.** Era comprimida de novo em cada declaração, cerca de metade do tempo de montar o arquivo.

## O que mudou

A correção está no [PR 166](https://github.com/erickgustavo2025/ETE-CONECTADA/pull/166): espera de até 15 segundos, até 15 conexões, trava dividida entre alunos, contador em uma única consulta, matrícula conferida só com leitura e logo comprimida uma vez. O log passou a registrar o tipo e o código do erro.

A trava continua exclusiva para a secretaria. Os limites de acesso não mudaram.

## Antes e depois

Uma execução de cada caso em 23/12/2026. "Antes" são as imagens `sha-9226d601289b`. O atraso imita um banco em outra cidade.

| Alunos | Atraso do banco | Receberam antes | Receberam depois | Erros antes | Erros depois | Metade esperou antes | Metade esperou depois |
| ------ | --------------- | --------------- | ---------------- | ----------- | ------------ | -------------------- | --------------------- |
| 40     | nenhum          | 40              | 40               | 18          | 0            | 9 s                  | 4 s                   |
| 40     | 10 ms           | 40              | 40               | 23          | 0            | 24 s                 | 5 s                   |
| 40     | 120 ms          | 9               | 40               | 3           | 0            | 35 s                 | 20 s                  |
| 200    | nenhum          | 200             | 200              | 111         | 0            | 1 min 16 s           | 18 s                  |
| 200    | 10 ms           | 123             | 200              | 769         | 0            | 1 min 37 s           | 16 s                  |
| 200    | 120 ms          | 10              | 200              | 3           | 45           | 38 s                 | 1 min 42 s            |
| 811    | nenhum          | 777             | 811              | 1.307       | 1            | 11 min 20 s          | 4 min 5 s             |
| 811    | 10 ms           | não medido      | 811              | não medido  | 0            | não medido           | 4 min 9 s             |

Como ler:

- A linha de 811 alunos "antes" é da medição de 22/12.
- "Erros" conta emitir e abrir o PDF. Com 120 ms, antes, 31 dos 40 alunos e 190 dos 200 nem conseguiram entrar. Por isso há poucos erros nessas linhas, e a espera só considera quem recebeu.
- As máquinas do GitHub variam de uma execução para outra. Diferenças pequenas não querem dizer nada.

## O que ainda limita

- **120 pedidos por minuto para a escola inteira**, somando emitir e abrir o PDF. É uma escolha do portal (`privateDocumentPolicy`), não do Neon. Com 811 alunos, o último ainda espera cerca de 14 minutos.
- **Banco muito longe.** Com 120 ms de atraso e 200 alunos, ainda houve 45 erros de espera por conexão. Todos receberam porque o teste tenta de novo; na tela, o aluno precisa clicar outra vez.

## Decisões em aberto

- **Aumentar o limite de 120.** Só faz sentido depois da correção publicada. Em um ensaio com código experimental, 600 por minuto encurtou a espera de 811 alunos de 14 para 3 minutos, mas trouxe 808 erros. Um valor intermediário, como 300, precisa ser medido.
- **Região do banco.** O Neon tem São Paulo, mas um projeto não muda de região: é preciso criar outro e migrar os dados. Antes, medir na VPS o tempo real até o banco.

## Repetir a medição

Em **Actions → Teste de carga → Run workflow**, escolha a branch, o número de alunos, o atraso do banco e se o portal medido é o publicado ou o da branch.
