# Conteúdo editável do site (EC-139 e EC-148)

O portal guarda o conteúdo do site e controla rascunho, publicação e histórico. O site só lê a versão publicada, pelo serviço público do portal. Cobre o **nome da escola**, a **história**, os **cursos** (EC-148) e os **projetos** (EC-150), além das partes editadas pelo TH (abertura, patrono, linha do tempo, contatos e espaços).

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

A tela fica em **Site → Cursos do site** (`/secretaria/site/cursos`). Os cinco cursos e o texto de cada um ficam em [`shared/site-content/site-courses.ts`](../../shared/site-content/site-courses.ts), lido pelo site e pelo portal, no mesmo padrão dos espaços. A identidade (`slug`, sigla e modalidade) é fixa: a secretaria edita o texto e escolhe as fotos.

O conteúdo guarda só os cursos editados, por `slug`:

```json
{
  "cursos": {
    "integrado-administracao": {
      "nome": "Administração",
      "resumo": "Ensino Médio completo e formação técnica…",
      "turno": "Integral",
      "horario": "Jornada integral, de segunda a sexta",
      "duracao": "3 anos, junto com o Ensino Médio",
      "vagas": "",
      "aprende": ["Rotinas administrativas…"],
      "atuacao": "Empresas de todos os portes…",
      "fotos": ["6f1c…"]
    }
  }
}
```

| Campo                         | Regra                                                                            |
| ----------------------------- | -------------------------------------------------------------------------------- |
| `cursos`                      | Opcional. Cada chave é o `slug` de um dos cinco cursos.                          |
| `nome`, `resumo`              | Obrigatórios, até 80 e 300 caracteres.                                           |
| `turno`, `horario`, `duracao` | Obrigatórios, até 40, 120 e 120 caracteres.                                      |
| `vagas`                       | Pode ficar vazio (o site esconde), até 120 caracteres.                           |
| `aprende`                     | De 1 a 8 itens, cada um com até 160 caracteres.                                  |
| `atuacao`                     | Obrigatório, até 400 caracteres.                                                 |
| `fotos`                       | Até 6 ids diferentes da [biblioteca](biblioteca-midia.md), na ordem de exibição. |

- `publishedCourses()` junta o texto publicado ao do site, curso a curso. Curso sem edição aparece como está.
- Versões publicadas antes da EC-148 não têm `cursos` e continuam válidas.
- **Publicar** confere se cada foto existe na biblioteca, está liberada para o site e não foi removida. Se não estiver, a resposta é 422 com o nome do curso. Restaurar não confere: o site já omite foto que saiu do catálogo.
- O site mostra as fotos com `mediaSource()` (ver a biblioteca). Sem símbolo escolhido, o curso usa o desenho original da sigla (`courseSymbols`, em `site-courses.ts`), servido pelos dois apps em `/images/cursos`.

## Projetos (EC-150)

A tela fica em **Site → Projetos do site** (`/secretaria/site/projetos`). Os projetos ficam em [`shared/site-content/site-projects.ts`](../../shared/site-content/site-projects.ts), cada um com um `id` estável. Diferente dos cursos, a lista é livre: a secretaria cria, ordena, oculta e apaga projetos. Quando o conteúdo traz `projetos`, a lista publicada substitui a do site inteira.

| Campo              | Regra                                                            |
| ------------------ | ---------------------------------------------------------------- |
| `projetos`         | Opcional, até 30 projetos, sem `id` repetido.                    |
| `id`               | UUID. Projetos novos ganham um no navegador.                     |
| `modalidade`       | `INTEGRADO` ou `SUBSEQUENTE`: define a aba em que aparece.       |
| `titulo`, `cursos` | Obrigatórios, até 120 e 160 caracteres.                          |
| `ano`              | Quatro dígitos, de 1900 a 2099.                                  |
| `resumo`           | Obrigatório, até 600 caracteres.                                 |
| `descricao`        | Pode ficar vazia, até 2.000 caracteres. Aparece em "Saiba mais". |
| `link`             | Pode ficar vazio; se vier, começa com `https://`.                |
| `destaque`         | Destaques aparecem primeiro na aba, com o selo "Destaque".       |
| `fotos`            | Até 6 imagens da [biblioteca](biblioteca-midia.md).              |
| `video`            | Um vídeo da biblioteca ou vazio.                                 |
| `visivel`          | Projeto novo começa fora do site; só os visíveis aparecem.       |

**Publicar** confere fotos e vídeo com o mesmo critério dos cursos e do retrato: item da biblioteca, do tipo certo, liberado para o site e não removido.

## Prévias fiéis ao site (EC-159 e EC-160)

As prévias da Personalização usam os mesmos componentes do site, em `shared/site-content/`. O que a secretaria vê no editor é o que o visitante verá, inclusive no celular: o layout de cada bloco segue a largura do próprio bloco (container queries), então a coluna estreita da prévia mostra a composição do site no celular.

| Bloco do site                 | Componente                              | Onde aparece a prévia                       |
| ----------------------------- | --------------------------------------- | ------------------------------------------- |
| Abertura, logo e legenda      | `school-hero.tsx`                       | Personalização do site                      |
| A escola em números           | `school-numbers.tsx`                    | Personalização do site                      |
| História e patrono            | `school-about.tsx`                      | Personalização do site                      |
| Linha do tempo                | `school-timeline.tsx`                   | Personalização do site                      |
| Localização e contatos        | `school-location.tsx`                   | Personalização do site (sem o mapa externo) |
| Cartão do curso               | `site-cards.tsx` (`CourseCard`)         | Cursos do site, em cada curso               |
| Cartão do projeto             | `site-cards.tsx` (`ProjectCard`)        | Projetos do site, em cada projeto           |
| Cartão do espaço no carrossel | `space-card.tsx`                        | Personalização do site, espaço em edição    |
| Página do espaço e galeria    | `space-detail.tsx`, `space-gallery.tsx` | Personalização do site, espaço em edição    |

- Cada app resolve os endereços das mídias. O site usa `/midia/<id>`; as prévias usam a versão atual pela rota autenticada da secretaria (`library-preview.ts`), com o mesmo critério do site: só itens públicos e não removidos, na ordem escolhida.
- Na prévia, os botões e links do site aparecem, mas não navegam. O vídeo de fundo só toca no site; a prévia mostra a capa ou o pôster.
- No celular, o editor alterna entre **Editar** e **Prévia**. Links que apontam para o painel escondido trocam o painel sozinhos.
- Sair do editor por qualquer link com alterações por salvar pede confirmação.

## Prévia privada do site inteiro (EC-161)

Em **Personalização do site**, **Salvar e abrir prévia** salva o que estiver por salvar e abre o site inteiro com o rascunho numa aba nova (`/previa` no site). A página inicial e as páginas dos espaços usam os mesmos componentes do site publicado (`components/home-page.tsx` e `components/space-page.tsx`), com os links internos dentro de `/previa`. Uma faixa amarela fixa avisa que é o rascunho e mostra até quando a prévia vale, com **Sair da prévia**, que fecha a aba e devolve a pessoa ao editor. Se o navegador não deixar fechar a aba, ela vai para o editor no portal.

O site fica em outra origem e não recebe o cookie do portal. A ponte é um **passe** sem tabela nova no banco (`apps/portal/src/lib/site-preview-pass.ts`):

```
<referência>.<validade>.<assinatura>
```

- **Referência:** hash derivado do hash da sessão. O hash da sessão não sai do portal.
- **Validade:** no máximo uma hora.
- **Assinatura:** HMAC-SHA-256 com o hash da sessão como chave.

O passe só vale enquanto a sessão da secretaria que o criou estiver ativa: sair do portal, a sessão vencer ou a conta deixar de ser da secretaria encerra a prévia.

| Passo | Onde                               | O que acontece                                                                                                                                                                          |
| ----- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `POST /api/secretaria/site/previa` | Só a secretaria, da mesma origem e dentro do limite de tentativas. Devolve o passe e `SITE_PUBLIC_URL` + `/previa/entrar#<passe>`.                                                      |
| 2     | `/previa/entrar` (site)            | O passe vem no fragmento (`#`), que não vai a servidores nem a registros de acesso. A página envia o passe a `/previa/sessao` e tira o passe do endereço.                               |
| 3     | `POST /previa/sessao` (site)       | Só da própria origem. Confere o passe com o portal e guarda num cookie `HttpOnly` e `SameSite=Strict` (`__Host-` e `Secure` em HTTPS) até o fim da validade. `DELETE` encerra a prévia. |
| 4     | `GET /api/site/previa` (portal)    | O servidor do site pede o rascunho com `Authorization: Bearer <passe>` a cada página. Passe inválido ou sessão encerrada: 401.                                                          |

- Sem prévia válida, `/previa` mostra um aviso: só para a Secretaria (visitante), prévia expirada ou portal fora do ar.
- As fotos e vídeos do rascunho chegam pela rota pública do site (`/midia`), com o mesmo critério da publicação: só itens liberados e não removidos.
- A prévia não entra em buscadores (`X-Robots-Tag` e `robots`) nem em cache (`private, no-store`) e continua disponível durante a manutenção do site.
- Testes: `test:site-content` (passe, aluno, outra origem, adulteração e logout) e `site-preview.spec.ts` (de ponta a ponta com o portal e o site de teste).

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
- Playwright: `site-editor.spec.ts` (prévias, alternância Editar / Prévia e aviso ao sair, em 320 px), `courses-editor.spec.ts` e `projects-editor.spec.ts` (cartão na prévia com foto da biblioteca, em 320 px) e `site-integrado.spec.ts` (de ponta a ponta).
