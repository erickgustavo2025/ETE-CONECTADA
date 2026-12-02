'use client';

import { useState } from 'react';
import styles from './space-detail.module.css';

export type GalleryPhoto = {
  id: string;
  src: string;
  alt: string;
  width?: number | null;
  height?: number | null;
  caption?: string;
};

// Fotos de um espaço, uma por vez, na ordem escolhida pela Secretaria.
export function SpaceGallery({ photos }: { photos: GalleryPhoto[] }) {
  const [position, setPosition] = useState(0);
  const photo = photos[Math.min(position, photos.length - 1)];
  if (!photo) return null;
  const current = photos.indexOf(photo);
  return (
    <div className={styles.gallery}>
      <figure>
        <img
          src={photo.src}
          alt={photo.alt}
          width={photo.width ?? undefined}
          height={photo.height ?? undefined}
          loading="lazy"
        />
        {photo.caption && <figcaption>{photo.caption}</figcaption>}
      </figure>
      {photos.length > 1 && (
        <div className={styles.galleryControls}>
          <button
            type="button"
            className="ete-button ete-button--secondary"
            onClick={() => setPosition(current - 1)}
            disabled={current === 0}
          >
            Foto anterior
          </button>
          <p role="status">
            Foto {current + 1} de {photos.length}
          </p>
          <button
            type="button"
            className="ete-button ete-button--secondary"
            onClick={() => setPosition(current + 1)}
            disabled={current === photos.length - 1}
          >
            Próxima foto
          </button>
        </div>
      )}
    </div>
  );
}
