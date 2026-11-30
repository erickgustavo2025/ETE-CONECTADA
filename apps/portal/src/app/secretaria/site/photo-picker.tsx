'use client';

import Link from 'next/link';
import type { MediaItemState } from '@/lib/media-library';
import styles from './midia/media-library.module.css';

// Escolha de fotos da biblioteca (EC-142) para cursos e projetos. Só imagens
// liberadas para o site entram; a ordem da escolha é a ordem no site.
export function PhotoPicker({
  name,
  chosen,
  photos,
  max,
  disabled,
  onChange,
}: {
  name: string;
  chosen: string[];
  photos: MediaItemState[];
  max: number;
  disabled: boolean;
  onChange: (next: string[]) => void;
}) {
  const missing = chosen.filter((p) => !photos.some((photo) => photo.id === p));
  return (
    <fieldset className={styles.form} disabled={disabled}>
      <legend>
        Fotos ({chosen.length} de {max})
      </legend>
      {missing.length > 0 && (
        <div className={styles.error}>
          <p>
            {missing.length === 1
              ? 'Uma foto escolhida saiu da biblioteca.'
              : `${missing.length} fotos escolhidas saíram da biblioteca.`}
          </p>
          <button
            type="button"
            className="ete-button ete-button--secondary"
            onClick={() => onChange(chosen.filter((p) => !missing.includes(p)))}
          >
            Tirar as fotos indisponíveis
          </button>
        </div>
      )}
      {photos.length === 0 ? (
        <p className={styles.help}>
          Nenhuma foto na biblioteca ainda.{' '}
          <Link href="/secretaria/site/midia">Adicionar fotos</Link>
        </p>
      ) : (
        <ul className={styles.grid} aria-label={`Fotos de ${name}`}>
          {photos.map((photo) => {
            const position = chosen.indexOf(photo.id);
            return (
              <li key={photo.id} className={styles.card}>
                <img
                  src={`/api/secretaria/midia/${photo.versionId}`}
                  alt={photo.altText}
                  loading="lazy"
                />
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={position >= 0}
                    disabled={
                      position < 0 && (chosen.length >= max || !photo.public)
                    }
                    onChange={(e) =>
                      onChange(
                        e.target.checked
                          ? [...chosen, photo.id]
                          : chosen.filter((p) => p !== photo.id),
                      )
                    }
                  />
                  {position >= 0
                    ? `Foto ${position + 1}: ${photo.title}`
                    : photo.title}
                </label>
                {!photo.public && (
                  <p className={styles.help}>
                    Fora do site. Libere na biblioteca para usar.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </fieldset>
  );
}
