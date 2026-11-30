'use client';

import { useEffect, useState } from 'react';
import {
  identityMediaFields,
  identityMediaKeys,
  type SiteIdentityMedia,
} from '../../../../../../shared/site-content/site-identity';
import type { MediaItemState } from '@/lib/media-library';
import styles from './site-editor.module.css';

export default function IdentityMediaFields({
  value,
  onChange,
  disabled,
}: {
  value: SiteIdentityMedia;
  onChange: (value: SiteIdentityMedia) => void;
  disabled: boolean;
}) {
  const [items, setItems] = useState<MediaItemState[] | null>(null);
  const [error, setError] = useState(false);
  const [request, setRequest] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/secretaria/midia', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operation: 'list' }),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const { items: list }: { items: MediaItemState[] } =
          await response.json();
        if (!controller.signal.aborted)
          setItems(list.filter((item) => item.public && !item.removed));
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [request]);

  return (
    <details className={styles.paragraph}>
      <summary>Mídias e marcas do site</summary>
      <button
        type="button"
        className="ete-button ete-button--secondary"
        disabled={disabled || (!items && !error)}
        onClick={() => {
          setItems(null);
          setError(false);
          setRequest((value) => value + 1);
        }}
      >
        Atualizar mídias da identidade
      </button>
      {error ? (
        <p role="alert">Não foi possível consultar a biblioteca.</p>
      ) : !items ? (
        <p role="status">Consultando a biblioteca…</p>
      ) : (
        identityMediaKeys.map((field) => {
          const { label, kind } = identityMediaFields[field];
          const compatible = items.filter((item) => item.kind === kind);
          const selected = compatible.find((item) => item.id === value[field]);
          const unavailable = value[field] && !selected;
          const source =
            selected && `/api/secretaria/midia/${selected.versionId}`;
          return (
            <div key={field} className={styles.paragraph}>
              <label htmlFor={`identity-${field}`}>{label}</label>
              <select
                id={`identity-${field}`}
                value={value[field] ?? ''}
                disabled={disabled}
                onChange={(event) => {
                  const next = { ...value };
                  if (event.target.value) next[field] = event.target.value;
                  else delete next[field];
                  onChange(next);
                }}
              >
                <option value="">Usar mídia original</option>
                {unavailable && (
                  <option value={value[field]} disabled>
                    Mídia selecionada indisponível
                  </option>
                )}
                {compatible.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>
              {selected && source && (
                <figure className={styles.portrait}>
                  {kind === 'VIDEO' ? (
                    <video
                      controls
                      preload="none"
                      width={160}
                      src={source}
                      aria-label={selected.altText}
                      poster={
                        selected.video?.poster ? source + '/capa' : undefined
                      }
                    />
                  ) : (
                    <img
                      src={source}
                      alt={selected.altText}
                      width={160}
                      height={120}
                    />
                  )}
                </figure>
              )}
            </div>
          );
        })
      )}
    </details>
  );
}
