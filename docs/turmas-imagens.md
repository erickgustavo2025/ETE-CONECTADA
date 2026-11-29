# Imagem das turmas

Em **Alunos**, cada turma aparece num cartão com capa. Sem imagem enviada, a capa usa a arte do curso (`apps/portal/public/images/cursos`). A secretaria troca ou remove a imagem pelo botão da capa.

## Envio

- Tipos aceitos: JPG, PNG e WebP, conferidos pelos primeiros bytes do arquivo. Extensão e tipo informados pelo navegador não contam.
- Até 2 MB. No navegador, fotos maiores que 1600 px ou 2 MB são reduzidas para JPG antes do envio.
- Só turmas que existem: com matrícula em andamento ou cadastradas à mão, com período e curso ADM, DS ou ENF.

## Serviço

| Rota                                    | O que faz                                                                                                                    |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/secretaria/turmas/imagem`    | `save` (`imageBase64`) ou `remove`, com `mode`, `courseLabel`, `className` e `periodLabel`. Secretaria ativa e mesma origem. |
| `GET /api/secretaria/turmas/imagem/:id` | Devolve a imagem da versão. Só a secretaria; resposta privada guardada por até uma hora no navegador.                        |

A lista de turmas (`operation: classes`) traz `imageable` e `imageId` (versão atual ou `null`). Enviar a mesma imagem de novo não cria versão.

## Banco

`class_image_versions` guarda uma linha por troca ou remoção, com autoria e data. A imagem atual é a versão mais recente da turma (`scope_id`, a mesma identidade de turma usada pela importação). Remover grava uma versão sem imagem. Gatilhos recusam `UPDATE`, `DELETE` e `TRUNCATE`; o papel do portal tem `SELECT, INSERT`.

Para publicar, aplique `20261129230000_class_images` e reaplique os privilégios do usuário da aplicação (`npm run db:provision-runtime`), conforme o procedimento da VPS.

## Testes

`npm run test:class-images` (no `test:integration`): envio, leitura, mesma imagem, troca, remoção, recusas de sessão, papel, origem, campos, tipo, tamanho e turma inexistente, e histórico imutável.
