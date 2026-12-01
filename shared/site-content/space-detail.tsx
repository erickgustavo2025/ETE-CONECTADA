import type { ReactNode } from 'react';
import type { Estrutura } from './site-spaces';
import { SpaceGallery, type GalleryPhoto } from './space-gallery';
import styles from './space-detail.module.css';

export type SpaceVideo = {
  src: string;
  poster?: string;
  alt: string;
  caption?: string;
};

// Página de um espaço: abertura com capa, "Sobre o espaço", destaques e
// fotos e vídeo. O site usa títulos h1/h2; a prévia da Personalização, que
// fica dentro do editor, usa h3/h4.
export function SpaceDetail({
  space,
  capacity,
  visual,
  back,
  photos,
  video,
  containerClassName,
  level = 1,
}: {
  space: Pick<Estrutura, 'nome' | 'categoria' | 'resumo' | 'descricao'> & {
    destaques: readonly string[];
  };
  capacity?: string | number;
  visual: ReactNode;
  back?: ReactNode;
  photos: GalleryPhoto[];
  video?: SpaceVideo;
  containerClassName?: string;
  level?: 1 | 3;
}) {
  const Title = level === 1 ? 'h1' : 'h3';
  const Section = level === 1 ? 'h2' : 'h4';
  const inner = (className: string) =>
    [className, containerClassName].filter(Boolean).join(' ');
  const mediaId = `space-media-${level}`;
  return (
    <div className={styles.detail}>
      <div className={styles.hero}>
        <div className={inner(styles.heroInner)}>
          <div>
            {back}
            <span className={styles.tag}>{space.categoria}</span>
            <Title className={styles.title}>{space.nome}</Title>
            <p>{space.resumo}</p>
          </div>
          <div className={styles.visual}>{visual}</div>
        </div>
      </div>
      <section className={inner(styles.body)}>
        <div>
          <Section>Sobre o espaço</Section>
          <p>{space.descricao}</p>
        </div>
        {(capacity || space.destaques.length > 0) && (
          <div className={styles.highlights}>
            <Section>Destaques</Section>
            {capacity && <p>Capacidade para {capacity} pessoas</p>}
            {space.destaques.length > 0 && (
              <ul>
                {space.destaques.map((item, position) => (
                  <li key={position}>{item}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
      {(photos.length > 0 || video) && (
        <section className={inner(styles.media)} aria-labelledby={mediaId}>
          <Section id={mediaId}>Fotos e vídeo do espaço</Section>
          {photos.length > 0 && <SpaceGallery photos={photos} />}
          {video && (
            <figure className={styles.gallery}>
              <video
                controls
                playsInline
                preload="none"
                src={video.src}
                poster={video.poster}
                aria-label={video.alt}
              />
              {video.caption && <figcaption>{video.caption}</figcaption>}
            </figure>
          )}
        </section>
      )}
    </div>
  );
}
