import type { MediaItemState } from '@/lib/media-library';
import type {
  CardPhoto,
  CardVideo,
} from '../../../../../../shared/site-content/site-cards';

// Mídias da biblioteca para as prévias dos editores. Mesmo critério do site:
// só entram itens públicos e não removidos, na ordem escolhida. Os arquivos
// vêm da rota autenticada da secretaria, com a versão atual de cada item.
const usable = (item: MediaItemState | undefined) =>
  item && item.public && !item.removed ? item : undefined;

export const libraryFile = (item: MediaItemState, poster = false) =>
  `/api/secretaria/midia/${item.versionId}${poster ? '/capa' : ''}`;

export function libraryPhotos(
  ids: readonly string[],
  items: readonly MediaItemState[],
): CardPhoto[] {
  return ids.flatMap((id) => {
    const item = usable(items.find((entry) => entry.id === id));
    return item?.image
      ? [
          {
            id: item.id,
            src: libraryFile(item),
            alt: item.altText,
            width: item.image.width,
            height: item.image.height,
          },
        ]
      : [];
  });
}

export function libraryImage(
  id: string | undefined,
  items: readonly MediaItemState[],
) {
  return id ? libraryPhotos([id], items)[0] : undefined;
}

export function libraryVideo(
  id: string | undefined,
  items: readonly MediaItemState[],
): CardVideo | undefined {
  const item = id ? usable(items.find((entry) => entry.id === id)) : undefined;
  if (!item?.video) return undefined;
  return {
    src: libraryFile(item),
    poster: item.video.poster ? libraryFile(item, true) : undefined,
    alt: item.altText,
  };
}
