'use client';

import { useState } from 'react';
import type { MediaItemState } from '@/lib/media-library';
import {
  spaceLimits,
  type SpaceMedia,
} from '../../../../../../shared/site-content/site-spaces';
import { PhotoPicker } from './photo-picker';
import styles from './site-editor.module.css';

type Catalog = { items: MediaItemState[] } | 'loading' | 'error';

export default function SpaceMediaFields({
  spaceName,
  value = { fotos: [] },
  disabled,
  onChange,
}: {
  spaceName: string;
  value?: SpaceMedia;
  disabled: boolean;
  onChange: (media: SpaceMedia) => void;
}) {
  const [catalog, setCatalog] = useState<Catalog>();

  async function load() {
    setCatalog('loading');
    try {
      const response = await fetch('/api/secretaria/midia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operation: 'list' }),
      });
      if (!response.ok) throw new Error();
      const { items }: { items: MediaItemState[] } = await response.json();
      setCatalog({
        items: items.filter((item) => !item.removed && item.public),
      });
    } catch {
      setCatalog('error');
    }
  }

  function movePhoto(index: number, offset: -1 | 1) {
    const fotos = [...value.fotos];
    const [id] = fotos.splice(index, 1);
    fotos.splice(index + offset, 0, id);
    onChange({ ...value, fotos });
  }

  const items = typeof catalog === 'object' ? catalog.items : null;
  const photos = items?.filter((item) => item.kind === 'IMAGE') ?? [];
  const videos = items?.filter((item) => item.kind === 'VIDEO') ?? [];

  return (
    <details
      className={styles.paragraph}
      onToggle={(event) => {
        if (event.currentTarget.open && !catalog) void load();
      }}
    >
      <summary>Capa, fotos e vídeo do espaço</summary>
      {catalog === 'error' && (
        <p role="alert">Não foi possível carregar a biblioteca.</p>
      )}
      {catalog === 'loading' && <p role="status">Consultando biblioteca…</p>}
      <button
        type="button"
        className="ete-button ete-button--secondary"
        disabled={disabled || catalog === 'loading'}
        onClick={() => void load()}
      >
        Atualizar mídias do espaço
      </button>
      {items && (
        <fieldset disabled={disabled} className={styles.paragraph}>
          <legend>Mídias para {spaceName}</legend>
          <SpaceMediaSelect
            label="Imagem de capa do espaço"
            empty="Usar a imagem original"
            items={photos}
            selected={value.capa}
            onChange={(capa) => onChange({ ...value, capa })}
          />
          <PhotoPicker
            name={spaceName}
            chosen={value.fotos}
            photos={photos}
            max={spaceLimits.fotos}
            disabled={disabled}
            onChange={(fotos) => onChange({ ...value, fotos })}
          />
          {value.fotos.length > 0 && (
            <ol aria-label="Ordem das fotos no site">
              {value.fotos.map((id, index) => {
                const photo = photos.find((item) => item.id === id);
                const name = photo?.title ?? 'Foto indisponível';
                return (
                  <li key={id}>
                    {name}
                    {photo?.caption && <p>{photo.caption}</p>}
                    <div className={styles.actions}>
                      <button
                        type="button"
                        aria-label={`Subir foto ${index + 1}: ${name}`}
                        className="ete-button ete-button--secondary"
                        disabled={index === 0}
                        onClick={() => movePhoto(index, -1)}
                      >
                        Subir
                      </button>
                      <button
                        type="button"
                        aria-label={`Descer foto ${index + 1}: ${name}`}
                        className="ete-button ete-button--secondary"
                        disabled={index === value.fotos.length - 1}
                        onClick={() => movePhoto(index, 1)}
                      >
                        Descer
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          <SpaceMediaSelect
            label="Vídeo do espaço"
            empty="Sem vídeo"
            items={videos}
            selected={value.video}
            onChange={(video) => onChange({ ...value, video })}
          />
        </fieldset>
      )}
    </details>
  );
}

function SpaceMediaSelect({
  label,
  empty,
  items,
  selected,
  onChange,
}: {
  label: string;
  empty: string;
  items: MediaItemState[];
  selected?: string;
  onChange: (id?: string) => void;
}) {
  return (
    <label>
      {label}
      <select
        value={selected ?? ''}
        onChange={(event) => onChange(event.target.value || undefined)}
      >
        <option value="">{empty}</option>
        {selected && !items.some((item) => item.id === selected) && (
          <option value={selected} disabled>
            Mídia selecionada indisponível
          </option>
        )}
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.title}
          </option>
        ))}
      </select>
    </label>
  );
}
