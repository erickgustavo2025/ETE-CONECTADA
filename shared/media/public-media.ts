// EC-142: contrato do catálogo público da biblioteca de imagens e vídeos.
// O portal responde em /api/publico/midia; o site confere com parsePublicMedia
// e mostra os arquivos pela própria origem: /midia/<id> e /midia/<id>/capa.
export type PublicMediaItem = {
  id: string;
  kind: 'IMAGE' | 'VIDEO';
  // Muda a cada edição: use em ?v= para o navegador buscar o arquivo novo.
  version: number;
  altText: string;
  caption: string | null;
  credit: string | null;
  // Dimensões da imagem (nulas para vídeo).
  width: number | null;
  height: number | null;
  mime: string;
  // Capa do vídeo, quando houver.
  poster: { width: number; height: number } | null;
};

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const mimes = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/webm',
];

const size = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;
const optionalText = (value: unknown) =>
  value === null || typeof value === 'string';

function validItem(value: unknown): value is PublicMediaItem {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  const image = v.kind === 'IMAGE';
  return (
    typeof v.id === 'string' &&
    uuid.test(v.id) &&
    (image || v.kind === 'VIDEO') &&
    size(v.version) &&
    typeof v.altText === 'string' &&
    optionalText(v.caption) &&
    optionalText(v.credit) &&
    typeof v.mime === 'string' &&
    mimes.includes(v.mime) &&
    v.mime.startsWith(image ? 'image/' : 'video/') &&
    (image
      ? size(v.width) && size(v.height) && v.poster === null
      : v.width === null &&
        v.height === null &&
        (v.poster === null ||
          (typeof v.poster === 'object' &&
            size((v.poster as Record<string, unknown>).width) &&
            size((v.poster as Record<string, unknown>).height))))
  );
}

// Itens fora do contrato são ignorados; o resto da lista continua válido.
export function parsePublicMedia(data: unknown): PublicMediaItem[] {
  if (!data || typeof data !== 'object') return [];
  const items = (data as { items?: unknown }).items;
  return Array.isArray(items) ? items.filter(validItem) : [];
}

export const mediaSource = (item: Pick<PublicMediaItem, 'id' | 'version'>) =>
  `/midia/${item.id}?v=${item.version}`;
export const mediaPoster = (item: Pick<PublicMediaItem, 'id' | 'version'>) =>
  `/midia/${item.id}/capa?v=${item.version}`;
