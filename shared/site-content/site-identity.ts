import type { PublicMediaItem } from '../media/public-media';

export const identityMediaFields = {
  siteLogo: { label: 'Logotipo do site', kind: 'IMAGE' },
  schoolLogo: { label: 'Logotipo da escola na abertura', kind: 'IMAGE' },
  governmentLogo: { label: 'Marca institucional no rodapé', kind: 'IMAGE' },
  stateFlag: { label: 'Bandeira institucional', kind: 'IMAGE' },
  cover: { label: 'Imagem de capa da abertura', kind: 'IMAGE' },
  poster: { label: 'Pôster do vídeo de abertura', kind: 'IMAGE' },
  video: { label: 'Vídeo de fundo da abertura', kind: 'VIDEO' },
} as const;

export type IdentityMediaField = keyof typeof identityMediaFields;
export type SiteIdentityMedia = Partial<Record<IdentityMediaField, string>>;
export type PublishedIdentityMedia = Partial<
  Record<IdentityMediaField, PublicMediaItem>
>;

export const identityMediaKeys = Object.keys(
  identityMediaFields,
) as IdentityMediaField[];

export function resolveIdentityMedia(
  ids: SiteIdentityMedia | undefined,
  items: PublicMediaItem[],
): PublishedIdentityMedia {
  const result: PublishedIdentityMedia = {};
  for (const field of identityMediaKeys) {
    const selected = ids?.[field];
    if (!selected) continue;
    const item = items.find(
      (entry) =>
        entry.id === selected && entry.kind === identityMediaFields[field].kind,
    );
    if (item) result[field] = item;
  }
  return result;
}
