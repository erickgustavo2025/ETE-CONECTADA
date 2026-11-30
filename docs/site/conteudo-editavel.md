# Conteúdo editável do site (EC-139 e EC-148)

O portal guarda o conteúdo do site e controla rascunho, publicação e histórico. O site só lê a versão publicada, pelo serviço público do portal. Cobre o **nome da escola**, a **história** e, desde a EC-148, os **cursos**. Espaços, projetos e contatos entram depois com a mesma estrutura.

## Contrato

O tipo e a validação ficam em [`shared/site-content/site-content.ts`](../../shared/site-content/site-content.ts) e são usados pelo portal e pelo site.

```json
{
  "schemaVersion": 1,
  "schoolName": "ETE Advogado José David Gil Rodrigues",
  "history": ["Primeiro parágrafo.", "Segundo parágrafo."]
}
```

| Campo         | Regra                                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------------------- |
| `schoolName`  | De 3 a 120 caracteres. Espaços repetidos viram um só.                                                       |
| `history`     | De 1 a 8 parágrafos, na ordem em que aparecem no site. Cada um tem até 1.200 caracteres e não quebra linha. |
| Outros campos | Recusados.                                                                                                  |

A versão inicial do painel é o texto que o site já mostra (`apps/site/content/escola.ts`). Um teste unitário confere que as duas cópias continuam iguais.

## Cursos (EC-148)

A tela fica em **Site → Cursos do site** (`/secretaria/site/cursos`). Os cinco cursos têm identidade fixa, em `courseCatalogue`: `slug`, sigla e modalidade. A secretaria não cria nem apaga curso; edita o texto e escolhe as fotos.

```json
{
  "slug": "integrado-administracao",
  "name": "Administração",
  "summary": "Ensino Médio completo e formação técnica…",
  "shift": "Integral",
  "schedule": "Jornada integral, de segunda a sexta",
  "duration": "3 anos, junto com o Ensino Médio",
  "seats": null,
  "learn": ["Rotinas administrativas…", "…"],
  "careers": "Empresas de todos os portes…",
  "photos": ["6f1c…"]
}
```

| Campo                           | Regra                                                                            |
| ------------------------------- | -------------------------------------------------------------------------------- |
| `courses`                       | Opcional. Quando vem, traz os cinco cursos na ordem do catálogo.                 |
| `name`                          | De 3 a 80 caracteres.                                                            |
| `summary`                       | De 10 a 300 caracteres.                                                          |
| `shift`, `schedule`, `duration` | Até 40, 120 e 120 caracteres.                                                    |
| `seats`                         | Opcional (`null`), até 120 caracteres.                                           |
| `learn`                         | De 1 a 8 itens, cada um com 3 a 160 caracteres.                                  |
| `careers`                       | De 10 a 400 caracteres.                                                          |
| `photos`                        | Até 6 ids diferentes da [biblioteca](biblioteca-midia.md), na ordem de exibição. |

- O valor inicial (`initialCourses`) é o texto que o site já mostra em `apps/site/content/escola.ts`. O `test-site-content-input` confere que as duas cópias continuam iguais.
- Versões publicadas antes da EC-148 não têm `courses` e continuam válidas: o site mostra os cursos próprios.
- **Publicar** confere se cada foto existe na biblioteca, está liberada para o site e não foi removida. Se não estiver, a resposta é 422 com o nome do curso. Restaurar não confere: o site já omite foto que saiu do catálogo.
- O site junta o texto publicado ao próprio curso a curso, pelo `slug`, e mostra as fotos com `mediaSource()` (ver a biblioteca). O ícone da sigla continua vindo do site.

## Serviço da secretaria

`POST /api/secretaria/site`. Exige sessão da secretaria ativa e mesma origem. Toda resposta de sucesso devolve o estado completo do editor:

```json
{
  "draft": {
    "content": { "schemaVersion": 1, "schoolName": "…", "history": ["…"] },
    "revision": 3,
    "basedOnVersion": 2,
    "updatedAt": "2026-11-29T18:00:00.000Z",
    "updatedBy": "Nome da secretaria",
    "unpublished": true
  },
  "published": {
    "number": 2,
    "content": {},
    "publishedAt": "…",
    "publishedBy": "…"
  },
  "versions": [
    {
      "number": 2,
      "kind": "PUBLISH",
      "restoredFrom": null,
      "createdAt": "…",
      "createdBy": "…"
    }
  ]
}
```

| Operação  | Corpo                                                     | O que faz                                                                                                                                                 |
| --------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `read`    | `{ "operation": "read" }`                                 | Rascunho, versão publicada e as 30 últimas versões. Sem rascunho salvo, o rascunho parte da versão publicada ou do texto atual do site, com `revision` 0. |
| `save`    | `{ "operation": "save", "revision": 3, "content": {…} }`  | Salva o rascunho. A prévia da secretaria muda, o site não.                                                                                                |
| `publish` | `{ "operation": "publish", "revision": 4 }`               | Publica o rascunho como nova versão, com autoria e data.                                                                                                  |
| `restore` | `{ "operation": "restore", "revision": 4, "version": 1 }` | Cria uma nova versão com o conteúdo da versão escolhida. O site e o rascunho voltam a esse texto e o histórico continua completo.                         |

`revision` é a revisão do rascunho que a tela carregou. Se outra pessoa salvou, publicou ou restaurou no meio do caminho, a resposta é `409` e a tela deve recarregar o estado. Assim, uma edição não apaga a outra sem que ninguém perceba.

| Status | Quando                                                                                       |
| ------ | -------------------------------------------------------------------------------------------- |
| 400    | Operação ou campo desconhecido, ou revisão ausente.                                          |
| 401    | Sem sessão.                                                                                  |
| 403    | Outra origem ou conta que não é da secretaria ativa.                                         |
| 404    | Versão a restaurar não existe.                                                               |
| 409    | Revisão desatualizada, nada novo para publicar ou restauração da versão que já está no site. |
| 422    | Conteúdo fora do contrato. A mensagem diz qual campo conferir.                               |
| 429    | Limite de tentativas: o mesmo da administração de alunos.                                    |

## Leitura pública

`GET /api/publico/conteudo` devolve somente a última versão publicada, sem autoria:

```json
{
  "version": 3,
  "publishedAt": "…",
  "content": { "schemaVersion": 1, "schoolName": "…", "history": ["…"] }
}
```

A resposta é `204` enquanto nada foi publicado. O portal guarda a leitura por 30 segundos, e uma publicação limpa essa memória no mesmo processo. O site usa `PORTAL_INTERNAL_URL` e espera até 2 segundos. Se o portal não responder, não houver publicação ou os dados vierem fora do contrato, o site mostra o texto próprio.

## Banco

| Tabela                  | Papel do portal          | Conteúdo                                                                                   |
| ----------------------- | ------------------------ | ------------------------------------------------------------------------------------------ |
| `site_content_drafts`   | `SELECT, INSERT, UPDATE` | Uma única linha (`id = 1`) com o rascunho, a revisão, quem editou e a versão de origem.    |
| `site_content_versions` | `SELECT, INSERT`         | Uma linha por publicação ou restauração. Gatilhos recusam `UPDATE`, `DELETE` e `TRUNCATE`. |

Para publicar a versão que inclui esta migração, aplique `20261129120000_site_content` e reaplique os privilégios do usuário de aplicação (`npm run db:provision-runtime`), conforme o procedimento da VPS.

## Testes

- `node --import tsx scripts/test-site-content-input.ts` (no `test:unit`): contrato e cópia inicial.
- `npm run test:site-content` (no `test:integration`): fluxo completo pelo HTTP do portal em banco descartável. Cobre rascunho fora do site, publicação, publicação repetida, edição concorrente, restauração, autorização, conta sem acesso, histórico imutável e cursos com foto não liberada (422) e depois liberada.
- Playwright: `site-editor.spec.ts` e `courses-editor.spec.ts` (curso com foto da biblioteca, em 320 px).
