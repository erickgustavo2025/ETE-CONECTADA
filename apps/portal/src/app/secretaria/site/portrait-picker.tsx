'use client';

import { useState } from 'react';
import type { MediaItemState } from '@/lib/media-library';
import styles from './site-editor.module.css';

export default function PortraitPicker({
  selected,
  onSelect,
  disabled,
  alt,
  caption,
}: {
  selected?: string;
  onSelect: (id?: string) => void;
  disabled: boolean;
  alt: string;
  caption: string;
}) {
  const [images, setImages] = useState<MediaItemState[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/secretaria/midia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operation: 'list' }),
      });
      if (!response.ok)
        throw new Error('Não foi possível carregar a biblioteca de mídia.');
      const { items }: { items: MediaItemState[] } = await response.json();
      setImages(
        items.filter(
          (item) => item.kind === 'IMAGE' && item.public && !item.removed,
        ),
      );
    } catch {
      setError('Não foi possível carregar a biblioteca de mídia.');
    } finally {
      setBusy(false);
    }
  }

  const image = images?.find((item) => item.id === selected);
  return (
    <details
      className={styles.paragraph}
      onToggle={(event) => {
        if (event.currentTarget.open && !images && !busy && !error) void load();
      }}
    >
      <summary>Retrato do patrono</summary>
      <p>A lista mostra as imagens autorizadas para o site.</p>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Consultando biblioteca…</p>}
      <label htmlFor="portrait-library">Foto da biblioteca</label>
      <select
        id="portrait-library"
        value={selected ?? ''}
        disabled={disabled || busy || !images}
        onChange={(event) => onSelect(event.target.value || undefined)}
      >
        <option value="">Retrato original do site</option>
        {selected && !image && (
          <option value={selected} disabled>
            Retrato selecionado indisponível
          </option>
        )}
        {images?.map((item) => (
          <option key={item.id} value={item.id}>
            {item.title}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="ete-button ete-button--secondary"
        disabled={busy || disabled}
        onClick={() => void load()}
      >
        Atualizar lista de imagens
      </button>
      {image && (
        <figure className={styles.portrait}>
          <img
            src={`/api/secretaria/midia/${image.versionId}`}
            alt={alt || image.altText}
            width={160}
            height={160}
          />
          {caption && <figcaption>{caption}</figcaption>}
        </figure>
      )}
    </details>
  );
}
