import type { Metadata } from 'next';
import Link from 'next/link';
import { cache } from 'react';
import { resolveIdentityMedia } from '../../../../../shared/site-content/site-identity';
import {
  mediaPoster,
  mediaSource,
} from '../../../../../shared/media/public-media';
import { publishedMedia } from '../../../lib/media';
import { notFound } from 'next/navigation';
import { StructureIcon } from '../../../../../shared/site-content/structure-icons';
import { SiteFooter, SiteHeader } from '../../../components/site-shell';
import { SpaceDetail } from '../../../../../shared/site-content/space-detail';
import { visibleSpaces } from '../../../../../shared/site-content/site-spaces';
import { portalDestination, publishedContent } from '../../../lib/portal';

type Props = { params: Promise<{ slug: string }> };

const readStructure = cache(async () => {
  const portal = await portalDestination();
  const content = await publishedContent(portal?.href);
  return { portal, content, structure: visibleSpaces(content?.spaces) };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { structure } = await readStructure();
  const item = structure.find((entry) => entry.slug === slug);
  return item
    ? {
        title: `${item.nome} | ETE Conectada`,
        description: item.resumo,
      }
    : {};
}

export default async function StructurePage({ params }: Props) {
  const { slug } = await params;
  const { portal, content, structure } = await readStructure();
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
      <SiteHeader portal={portal} identity={identity} />
      <main id="conteudo" tabIndex={-1}>
        <SpaceDetail
          space={item}
          capacity={item.capacidade}
          containerClassName="container"
          back={
            <Link className="back-link" href="/#estrutura">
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
            <Link href={`/estrutura/${next.slug}`} className="detail-next-link">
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
