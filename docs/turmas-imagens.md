# Nome e imagem das turmas

O código da turma vem da planilha (1A DS, 3A DS…) e não muda. Além dele, a turma pode ter um **nome próprio**, como "Monarcas", que aparece em destaque no cartão com o código logo abaixo. Nome e imagem são editados juntos em **Editar turma**, na capa do cartão.

Em **Alunos**, cada turma aparece num cartão com capa. Sem imagem enviada, a capa usa a arte do curso (`apps/portal/public/images/cursos`). A secretaria troca ou remove a imagem pelo botão da capa.

## Turma inteira sem a planilha do sistema

Quando a turma não vem pela exportação XLS, a secretaria usa **Cadastrar turma** (código, curso, série ou módulo e ano). **Cadastrar turma**, **Adicionar aluno** e **Importar lista de alunos** abrem em janela, sem sair da lista de turmas. Logo depois de salvar, **Editar turma** abre para dar nome e foto, que são opcionais.

No cartão da turma, **Importar lista de alunos** recebe as linhas coladas da planilha (Excel ou Google Planilhas): matrícula, nome, nascimento e até duas filiações. A linha de títulos é ignorada. A prévia (`previewStudents` em `POST /api/secretaria/alunos/administracao`) não grava nada e mostra o que acontece com cada linha. A confirmação (`confirmStudents`) inclui a lista inteira numa transação, pelas mesmas regras do cadastro individual, com um registro de cadastro manual por aluno. Até 80 alunos por vez. Se uma linha tiver problema, nenhum aluno entra e o erro informa a linha e a matrícula. As matrículas entram como "a conferir", como no cadastro individual.

## Envio

- Tipos aceitos: JPG, PNG e WebP, conferidos pelos primeiros bytes do arquivo. Extensão e tipo informados pelo navegador não contam.
- Até 2 MB. No navegador, fotos maiores que 1600 px ou 2 MB são reduzidas para JPG antes do envio.
- Só turmas que existem: com matrícula em andamento ou cadastradas à mão, com período e curso ADM, DS ou ENF.

## Serviço

| Rota                                    | O que faz                                                                                                                                                                                      |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/secretaria/turmas/imagem`    | `save` (`imageBase64`), `remove` ou `rename` (`nickname`, de 2 a 60 caracteres; vazio retira o nome), com `mode`, `courseLabel`, `className` e `periodLabel`. Secretaria ativa e mesma origem. |
| `GET /api/secretaria/turmas/imagem/:id` | Devolve a imagem da versão. Só a secretaria; resposta privada guardada por até uma hora no navegador.                                                                                          |

A lista de turmas (`operation: classes`) traz `nickname`, `imageable` e `imageId` (versão atual ou `null`). Enviar a mesma imagem de novo não cria versão.

## Banco

`class_image_versions` guarda uma linha por troca ou remoção, com autoria e data. A imagem atual é a versão mais recente da turma (`scope_id`, a mesma identidade de turma usada pela importação). Remover grava uma versão sem imagem. `class_nickname_versions` faz o mesmo com o nome. Nas duas tabelas, gatilhos recusam `UPDATE`, `DELETE` e `TRUNCATE`; o papel do portal tem `SELECT, INSERT`.

Para publicar, aplique `20261129230000_class_images` e `20261129233000_class_nicknames` e reaplique os privilégios do usuário da aplicação (`npm run db:provision-runtime`), conforme o procedimento da VPS.

## Testes

`npm run test:class-images` (no `test:integration`): nome próprio, envio, leitura, mesma imagem, troca, remoção, recusas de sessão, papel, origem, campos, tipo, tamanho e turma inexistente, e histórico imutável.
