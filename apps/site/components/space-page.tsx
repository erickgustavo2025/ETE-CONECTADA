import Link from 'next/link';
import { resolveIdentityMedia } from '../../../shared/site-content/site-identity';
import { mediaPoster, mediaSource } from '../../../shared/media/public-media';
import { publishedMedia } from '../lib/media';
import { notFound } from 'next/navigation';
import { StructureIcon } from '../../../shared/site-content/structure-icons';
import { SiteFooter, SiteHeader } from './site-shell';
import { SpaceDetail } from '../../../shared/site-content/space-detail';
import { visibleSpaces } from '../../../shared/site-content/site-spaces';
import { portalDestination } from '../lib/portal';
import type { SiteContent } from '../../../shared/site-content/site-content';

// Página de um espaço. Recebe o conteúdo publicado ou o rascunho salvo
// (prévia da secretaria, EC-161); na prévia, os links ficam em /previa.
export default async function SpacePage({
  content,
  slug,
  preview = false,
}: {
  content: SiteContent | null;
  slug: string;
  preview?: boolean;
}) {
  const portal = await portalDestination();
  const structure = visibleSpaces(content?.spaces);
  const home = preview ? '/previa' : '/';
  const base = preview ? '/previa/estrutura' : '/estrutura';
  const index = structure.findIndex((entry) => entry.slug === slug);
  if (index < 0) notFound();
  const item = structure[index];
  const media =
    item.midia || content?.identityMedia ? await publishedMedia() : [];
  const identity = resolveIdentityMedia(content?.identityMedia, media);
  const image = (id?: string) =>
    media.find((entry) => entry.id === id && entry.kind === 'IMAGE');
  const cover = image(item.midia?.capa);
  const photos = (item.midia?.fotos ?? []).flatMap((id) => image(id) ?? []);
  const video = media.find(
    (entry) => entry.id === item.midia?.video && entry.kind === 'VIDEO',
  );
  const next = structure[(index + 1) % structure.length];

  return (
    <div className="site-page">
      <SiteHeader portal={portal} identity={identity} home={home} />
      <main id="conteudo" tabIndex={-1}>
        <SpaceDetail
          space={item}
          capacity={item.capacidade}
          containerClassName="container"
          back={
            <Link className="back-link" href={`${home}#estrutura`}>
              <span aria-hidden="true">←</span> Toda a estrutura
            </Link>
          }
          visual={
            cover ? (
              <img src={mediaSource(cover)} alt={cover.altText} />
            ) : item.imagem ? (
              <img src={item.imagem} alt={item.nome} />
            ) : (
              <StructureIcon name={item.icone} />
            )
          }
          photos={photos.map((photo) => ({
            id: photo.id,
            src: mediaSource(photo),
            alt: photo.altText,
            width: photo.width,
            height: photo.height,
            caption:
              [photo.caption, photo.credit].filter(Boolean).join(' · ') ||
              undefined,
          }))}
          video={
            video && {
              src: mediaSource(video),
              poster: video.poster ? mediaPoster(video) : undefined,
              alt: video.altText,
              caption:
                [video.caption, video.credit].filter(Boolean).join(' · ') ||
                undefined,
            }
          }
        />
        {structure.length > 1 && (
          <nav className="container detail-next" aria-label="Próximo espaço">
            <Link href={`${base}/${next.slug}`} className="detail-next-link">
              <span className="muted">Próximo espaço</span>
              <strong>
                {next.nome} <span aria-hidden="true">→</span>
              </strong>
            </Link>
          </nav>
        )}
      </main>
      <SiteFooter
        schoolName={content?.schoolName}
        contact={content?.contact}
        identity={identity}
      />
    </div>
  );
}
