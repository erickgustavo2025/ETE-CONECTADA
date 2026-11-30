'use client';

import { useState } from 'react';
import {
  mediaSource,
  type PublicMediaItem,
} from '../../../shared/media/public-media';

export default function SpaceGallery({
  photos,
}: {
  photos: PublicMediaItem[];
}) {
  const [position, setPosition] = useState(0);
  const photo = photos[position];
  if (!photo) return null;
  return (
    <div className="space-gallery">
      <figure>
        <img
          src={mediaSource(photo)}
          alt={photo.altText}
          width={photo.width ?? undefined}
          height={photo.height ?? undefined}
          loading="lazy"
        />
        {(photo.caption || photo.credit) && (
          <figcaption>
            {[photo.caption, photo.credit].filter(Boolean).join(' · ')}
          </figcaption>
        )}
      </figure>
      {photos.length > 1 && (
        <div className="space-gallery-controls">
          <button
            type="button"
            className="ete-button ete-button--secondary"
            onClick={() => setPosition(position - 1)}
            disabled={position === 0}
          >
            Foto anterior
          </button>
          <p role="status">
            Foto {position + 1} de {photos.length}
          </p>
          <button
            type="button"
            className="ete-button ete-button--secondary"
            onClick={() => setPosition(position + 1)}
            disabled={position === photos.length - 1}
          >
            Próxima foto
          </button>
        </div>
      )}
    </div>
  );
}
