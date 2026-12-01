# Biblioteca de imagens e vídeos (EC-142)

A secretaria guarda no portal as fotos e os vídeos que o site pode mostrar. O site só recebe o que foi marcado como autorizado e não foi removido. Cada mudança fica no histórico e pode ser desfeita.

A tela fica em **Site → Imagens e vídeos do site** (`/secretaria/site/midia`).

## O que entra

| Tipo   | Formatos       | Limite | Onde fica                                                |
| ------ | -------------- | ------ | -------------------------------------------------------- |
| Imagem | JPG, PNG, WebP | 2 MB   | No banco (`media_files`), um registro por conteúdo       |
| Vídeo  | MP4, WebM      | 200 MB | No volume da VPS, em `MEDIA_STORAGE_DIR/videos/<sha256>` |
| Capa   | JPG, PNG, WebP | 2 MB   | No banco, como as imagens; opcional, só para vídeo       |

- O tipo é conferido pelos primeiros bytes do arquivo; o nome e o tipo informados pelo navegador não contam.
- As dimensões da imagem também vêm dos bytes.
- Fotos acima de 1600 px ou 2 MB são reduzidas no navegador antes do envio.
- O mesmo arquivo enviado duas vezes ocupa um registro só.

Cada item tem:

| Campo     | Regra                                                                                 |
| --------- | ------------------------------------------------------------------------------------- |
| Nome      | De 2 a 100 caracteres. Uso interno: não vai para o site.                              |
| Descrição | De 5 a 250 caracteres. Vira o texto alternativo da imagem ou a descrição do vídeo.    |
| Legenda   | Opcional, até 300 caracteres.                                                         |
| Crédito   | Opcional, até 120 caracteres.                                                         |
| No site   | A secretaria marca quando o uso está autorizado. Sem a marca, o item não vai ao site. |

## Recortes no site (EC-160)

Ao editar uma imagem, a biblioteca mostra como ela é recortada em cada lugar do site:

| Lugar                                                  | Recorte                                 |
| ------------------------------------------------------ | --------------------------------------- |
| Cartões de cursos e projetos, capa da página do espaço | 4:3, preenchendo o quadro               |
| Capa no carrossel de espaços                           | Faixa de 170 px de altura               |
| Retrato do patrono                                     | Círculo, um pouco acima do centro       |
| Fundo da abertura                                      | Tela inteira no computador e no celular |
| Galeria do espaço e foto da localização                | Imagem inteira, sem recorte             |

As proporções vêm dos componentes compartilhados do site (`shared/site-content/`). Se um recorte mudar lá, atualize `apps/portal/src/app/secretaria/site/midia/media-crops.tsx`.

## Histórico

`media_items` guarda a identidade do item e `media_versions` guarda o estado a cada mudança: criar, editar, remover ou restaurar. O estado atual é a versão de maior número. Nenhuma das tabelas aceita alteração ou exclusão; o papel do portal só tem `SELECT` e `INSERT`.

- **Editar** leva a versão que a secretaria viu (`expectedVersion`). Se outra pessoa mudou o item nesse meio-tempo, a resposta é 409 e nada é gravado.
- Mudanças no mesmo item passam por uma trava por item (`pg_advisory_xact_lock(774142, hashtext(id))`).
- Reenviar a mesma mudança não cria versão nova. Criar usa uma chave (`requestKey`); reenviar com a mesma chave devolve o item já criado.
- **Remover** cria uma versão marcada como removida: o item sai do site e da lista, mas continua no histórico.
- **Restaurar** copia uma versão anterior (que não seja de remoção) para uma versão nova.

## Serviço da secretaria

Todas as rotas exigem sessão da secretaria ativa. As que gravam exigem também mesma origem e usam o limite `media-change` (60 por 5 minutos por conta).

`POST /api/secretaria/midia`, com `operation`:

| Operação  | Campos                                                                                                            |
| --------- | ----------------------------------------------------------------------------------------------------------------- |
| `list`    | `includeRemoved` (opcional)                                                                                       |
| `history` | `mediaId`                                                                                                         |
| `create`  | `requestKey`, `kind` (`IMAGE` ou `VIDEO`), detalhes e `imageBase64`; ou `videoFile` e `posterBase64` (opcional)   |
| `update`  | `mediaId`, `expectedVersion`, detalhes e, para trocar, `imageBase64`, `videoFile` ou `posterBase64` (`null` tira) |
| `remove`  | `mediaId`, `expectedVersion`                                                                                      |
| `restore` | `mediaId`, `expectedVersion`, `version`                                                                           |

Os detalhes são `title`, `altText`, `caption`, `credit` e `public`.

`POST /api/secretaria/midia/video` recebe o vídeo como corpo bruto (`Content-Type: video/mp4` ou `video/webm`, com `Content-Length`). O portal grava aos poucos numa pasta temporária, calcula o sha256 e recusa no meio do envio se o tipo não confere ou se passa do tamanho. A resposta traz `videoFile` (o sha256), que vai no `create` ou no `update`.

`GET /api/secretaria/midia/<versão>` e `/capa` devolvem o arquivo de qualquer versão, inclusive removida, para a prévia e o histórico.

## O que o site recebe

`GET /api/publico/midia` devolve só itens autorizados e não removidos, sem nome interno nem autoria. O contrato e a validação ficam em [`shared/media/public-media.ts`](../../shared/media/public-media.ts).

```json
{
  "items": [
    {
      "id": "6f1c…",
      "kind": "IMAGE",
      "version": 3,
      "altText": "Alunos no laboratório de informática",
      "caption": "Aula prática de DS",
      "credit": "Secretaria",
      "width": 1600,
      "height": 900,
      "mime": "image/jpeg",
      "poster": null
    }
  ]
}
```

No site, use `publishedMedia()` de `apps/site/lib/media.ts` e os endereços da própria origem:

```tsx
import { mediaPoster, mediaSource } from '../../../shared/media/public-media';

// Imagem
<img src={mediaSource(item)} alt={item.altText} width={item.width!} height={item.height!} />

// Vídeo
<video src={mediaSource(item)} poster={item.poster ? mediaPoster(item) : undefined} controls preload="none" aria-label={item.altText} />
```

- `/midia/<id>` e `/midia/<id>/capa` são rotas do site que repassam o arquivo do portal, com `Range` para o vídeo avançar e voltar. A política do site só aceita imagens e vídeos da própria origem.
- O site guarda a resposta por 5 minutos (`public, max-age=300`). O `?v=<versão>` muda o endereço quando o item é editado.
- Item removido ou tirado do site passa a responder 404, inclusive pelos endereços antigos.
- Sem resposta do portal em 2 s, `publishedMedia()` devolve lista vazia: a página usa as imagens próprias.

## Na VPS

O `compose.vps.yaml` monta o volume `midia` em `/data/midia` no portal e define `MEDIA_STORAGE_DIR=/data/midia`. A imagem do portal cria essa pasta com dono `node`.

Sem `MEDIA_STORAGE_DIR`, o envio de vídeos responde 503; as imagens continuam funcionando, porque ficam no banco.

**Backup:** os vídeos não estão no dump do banco. O backup precisa copiar também o volume `midia` (só a pasta `videos/`; `tmp/` guarda envios em andamento). Um vídeo registrado no banco cujo arquivo falte no volume responde 404 até o arquivo voltar. Ver [backup e restauração](../operacao/backup-restauracao.md).

Envios abandonados depois do upload (o vídeo subiu, mas o item não foi salvo) deixam o arquivo no volume sem item. Não aparecem em lugar nenhum e podem ser apagados numa manutenção.

## Verificação

- `npm run test:media-library --workspace @ete-conectada/portal`: acesso, tipos e dimensões, reenvio, 409, duas secretarias ao mesmo tempo, troca, remoção, restauração, catálogo sem autoria, vídeo com `Range` e capa, histórico imutável.
- `test:unit`: `test-media-input` (bytes, intervalos e contrato) e `test-site-media` (rota `/midia` do site com portal falso).
- Playwright: `media-library.spec.ts`, em 320 px.
