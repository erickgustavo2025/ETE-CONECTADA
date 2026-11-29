# Conteúdo editável do site (EC-139)

O portal guarda o conteúdo do site e controla rascunho, publicação e histórico. O site só lê a versão publicada, pelo serviço público do portal. Esta primeira etapa cobre o **nome da escola** e a **história**. Cursos, espaços, projetos e contatos entram depois com a mesma estrutura.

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
- `npm run test:site-content` (no `test:integration`): fluxo completo pelo HTTP do portal em banco descartável. Cobre rascunho fora do site, publicação, publicação repetida, edição concorrente, restauração, autorização, conta sem acesso e histórico imutável.
