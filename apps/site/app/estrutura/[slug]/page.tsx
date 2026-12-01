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
import SpaceGallery from '../../../components/space-gallery';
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
        <div className="detail-hero">
          <div className="container detail-hero-inner">
            <div>
              <Link className="back-link" href="/#estrutura">
                <span aria-hidden="true">←</span> Toda a estrutura
              </Link>
              <span className="detail-tag">{item.categoria}</span>
              <h1>{item.nome}</h1>
              <p>{item.resumo}</p>
            </div>
            <div className="detail-visual">
              {cover ? (
                <img src={mediaSource(cover)} alt={cover.altText} />
              ) : item.imagem ? (
                <img src={item.imagem} alt={item.nome} />
              ) : (
                <StructureIcon name={item.icone} className="detail-icon" />
              )}
            </div>
          </div>
        </div>
        <section className="container detail-body">
          <div>
            <h2>Sobre o espaço</h2>
            <p>{item.descricao}</p>
          </div>
          {(item.capacidade || item.destaques.length > 0) && (
            <div className="detail-highlights">
              <h2>Destaques</h2>
              {item.capacidade && (
                <p>Capacidade para {item.capacidade} pessoas</p>
              )}
              {item.destaques.length > 0 && (
                <ul>
                  {item.destaques.map((destaque, position) => (
                    <li key={position}>{destaque}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
        {(photos.length > 0 || video) && (
          <section
            className="container detail-media"
            aria-labelledby="space-media-heading"
          >
            <h2 id="space-media-heading">Fotos e vídeo do espaço</h2>
            {photos.length > 0 && <SpaceGallery photos={photos} />}
            {video && (
              <figure className="space-gallery">
                <video
                  controls
                  playsInline
                  preload="none"
                  src={mediaSource(video)}
                  poster={video.poster ? mediaPoster(video) : undefined}
                  aria-label={video.altText}
                />
                {(video.caption || video.credit) && (
                  <figcaption>
                    {[video.caption, video.credit].filter(Boolean).join(' · ')}
                  </figcaption>
                )}
              </figure>
            )}
          </section>
        )}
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
