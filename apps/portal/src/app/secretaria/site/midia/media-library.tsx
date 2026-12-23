'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { MediaItemState } from '@/lib/media-library';
import { useConfirm } from '@/components/confirm-dialog';
import { prepareImage, toBase64 } from '@/components/image-upload';
import { MediaCrops } from './media-crops';
import styles from './media-library.module.css';

// EC-142: biblioteca de imagens e vídeos que o site pode mostrar.
type HistoryVersion = MediaItemState & {
  action: string;
  restoredFrom: number | null;
};
type Details = {
  title: string;
  altText: string;
  caption: string;
  credit: string;
  public: boolean;
};

const VIDEO_MAX = 200 * 1024 * 1024;
const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const videoTypes = ['video/mp4', 'video/webm'];
const emptyDetails: Details = {
  title: '',
  altText: '',
  caption: '',
  credit: '',
  public: false,
};
const dateFormat = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Recife',
});
const actionLabel: Record<string, string> = {
  CREATE: 'Adicionado',
  EDIT: 'Editado',
  REMOVE: 'Removido',
  RESTORE: 'Restaurado',
};

class MediaRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call<T>(body: object): Promise<T> {
  const response = await fetch('/api/secretaria/midia', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new MediaRequestError(
      typeof data?.error === 'string'
        ? data.error
        : 'Não foi possível concluir. Tente novamente.',
      response.status,
    );
  return data as T;
}

// O vídeo vai como corpo bruto e volta como sha256 para salvar o item.
async function uploadVideo(file: File) {
  if (!videoTypes.includes(file.type) || file.size > VIDEO_MAX)
    throw new Error('Escolha um vídeo MP4 ou WebM de até 200 MB.');
  const response = await fetch('/api/secretaria/midia/video', {
    method: 'POST',
    headers: { 'Content-Type': file.type },
    body: file,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(
      typeof data?.error === 'string'
        ? data.error
        : 'O envio do vídeo falhou. Tente novamente.',
    );
  return data.videoFile as string;
}

const detailsBody = (d: Details) => ({
  title: d.title,
  altText: d.altText,
  caption: d.caption.trim() || null,
  credit: d.credit.trim() || null,
  public: d.public,
});
const detailsOf = (item: MediaItemState): Details => ({
  title: item.title,
  altText: item.altText,
  caption: item.caption ?? '',
  credit: item.credit ?? '',
  public: item.public,
});
const fileUrl = (versionId: string, poster = false) =>
  `/api/secretaria/midia/${versionId}${poster ? '/capa' : ''}`;
const message = (cause: unknown) =>
  cause instanceof Error ? cause.message : 'Não foi possível concluir.';

function DetailFields({
  value,
  onChange,
  disabled,
  prefix,
  video,
}: {
  value: Details;
  onChange: (next: Details) => void;
  disabled: boolean;
  prefix: string;
  video: boolean;
}) {
  return (
    <>
      <label htmlFor={`${prefix}-title`}>Nome na biblioteca</label>
      <input
        id={`${prefix}-title`}
        value={value.title}
        required
        minLength={2}
        maxLength={100}
        disabled={disabled}
        onChange={(e) => onChange({ ...value, title: e.target.value })}
      />
      <label htmlFor={`${prefix}-alt`}>
        {video ? 'Descrição do vídeo' : 'Descrição da imagem'}
      </label>
      <textarea
        id={`${prefix}-alt`}
        value={value.altText}
        required
        minLength={5}
        maxLength={250}
        rows={2}
        disabled={disabled}
        aria-describedby={`${prefix}-alt-help`}
        onChange={(e) => onChange({ ...value, altText: e.target.value })}
      />
      <p id={`${prefix}-alt-help`} className={styles.help}>
        Lida por quem usa leitor de tela. Diga o que aparece, sem “foto de”.
      </p>
      <label htmlFor={`${prefix}-caption`}>Legenda (opcional)</label>
      <input
        id={`${prefix}-caption`}
        value={value.caption}
        maxLength={300}
        disabled={disabled}
        onChange={(e) => onChange({ ...value, caption: e.target.value })}
      />
      <label htmlFor={`${prefix}-credit`}>Crédito (opcional)</label>
      <input
        id={`${prefix}-credit`}
        value={value.credit}
        maxLength={120}
        placeholder="Ex.: Foto da secretaria"
        disabled={disabled}
        onChange={(e) => onChange({ ...value, credit: e.target.value })}
      />
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={value.public}
          disabled={disabled}
          onChange={(e) => onChange({ ...value, public: e.target.checked })}
        />
        Pode aparecer no site (uso autorizado)
      </label>
    </>
  );
}

function Preview({ item }: { item: MediaItemState }) {
  if (item.image)
    return (
      <img
        src={fileUrl(item.versionId)}
        alt={item.altText}
        width={item.image.width}
        height={item.image.height}
        loading="lazy"
      />
    );
  return (
    <video
      src={fileUrl(item.versionId)}
      poster={item.video?.poster ? fileUrl(item.versionId, true) : undefined}
      controls
      preload="none"
      aria-label={item.altText}
    />
  );
}

export default function MediaLibrary() {
  const [items, setItems] = useState<MediaItemState[] | null>(null);
  const [showRemoved, setShowRemoved] = useState(false);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [poster, setPoster] = useState<File | null>(null);
  const [details, setDetails] = useState<Details>(emptyDetails);
  // Mesma chave enquanto o formulário não é concluído: reenviar não duplica.
  const requestKey = useRef<string>('');
  const fileInput = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<MediaItemState | null>(null);

  useEffect(() => {
    const controller = { aborted: false };
    call<{ items: MediaItemState[] }>({
      operation: 'list',
      includeRemoved: showRemoved,
    })
      .then((data) => {
        if (!controller.aborted) setItems(data.items);
      })
      .catch((cause) => {
        if (!controller.aborted) setError(message(cause));
      });
    return () => {
      controller.aborted = true;
    };
  }, [showRemoved, reload]);

  const video = !!file && videoTypes.includes(file.type);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    requestKey.current ||= crypto.randomUUID();
    try {
      const base = {
        operation: 'create',
        requestKey: requestKey.current,
        ...detailsBody(details),
      };
      if (video) {
        setNotice('Enviando o vídeo. Não feche esta página.');
        const videoFile = await uploadVideo(file);
        await call({
          ...base,
          kind: 'VIDEO',
          videoFile,
          ...(poster
            ? { posterBase64: await toBase64(await prepareImage(poster)) }
            : {}),
        });
      } else {
        await call({
          ...base,
          kind: 'IMAGE',
          imageBase64: await toBase64(await prepareImage(file)),
        });
      }
      requestKey.current = '';
      setFile(null);
      setPoster(null);
      setDetails(emptyDetails);
      if (fileInput.current) fileInput.current.value = '';
      setNotice('Item adicionado à biblioteca.');
      setReload((n) => n + 1);
    } catch (cause) {
      setNotice('');
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className={styles.library}
      aria-labelledby="media-title"
      aria-busy={busy}
    >
      <header>
        <h1 id="media-title">Imagens e vídeos do site</h1>
        <p>
          Guarde aqui as fotos e os vídeos que o site pode mostrar. Cada mudança
          fica no histórico e pode ser desfeita.
        </p>
      </header>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      )}
      <form className={styles.panel} onSubmit={add}>
        <h2>Adicionar à biblioteca</h2>
        <label htmlFor="media-file">Arquivo</label>
        <input
          ref={fileInput}
          id="media-file"
          type="file"
          accept={[...imageTypes, ...videoTypes].join(',')}
          required
          disabled={busy}
          aria-describedby="media-file-help"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setPoster(null);
            requestKey.current = '';
          }}
        />
        <p id="media-file-help" className={styles.help}>
          Imagens JPG, PNG ou WebP (reduzidas para até 2 MB) ou vídeos MP4 ou
          WebM de até 200 MB.
        </p>
        {video && (
          <>
            <label htmlFor="media-poster">Imagem de capa (opcional)</label>
            <input
              id="media-poster"
              type="file"
              accept={imageTypes.join(',')}
              disabled={busy}
              onChange={(e) => setPoster(e.target.files?.[0] ?? null)}
            />
          </>
        )}
        <DetailFields
          value={details}
          onChange={(next) => {
            setDetails(next);
          }}
          disabled={busy}
          prefix="new"
          video={video}
        />
        <div className={styles.actions}>
          <button type="submit" className="ete-button" disabled={busy || !file}>
            {busy ? 'Enviando…' : 'Adicionar'}
          </button>
        </div>
      </form>
      <section className={styles.panel} aria-labelledby="media-list-title">
        <div className={styles.listHeader}>
          <h2 id="media-list-title">Na biblioteca</h2>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={showRemoved}
              onChange={(e) => {
                setItems(null);
                setShowRemoved(e.target.checked);
              }}
            />
            Mostrar removidos
          </label>
        </div>
        {!items ? (
          !error && <p role="status">Carregando a biblioteca…</p>
        ) : items.length === 0 ? (
          <p>Nenhum item ainda. Adicione a primeira foto acima.</p>
        ) : (
          <ul className={styles.grid} aria-label="Itens da biblioteca">
            {items.map((item) => (
              <li key={item.id} className={styles.card}>
                <Preview item={item} />
                <h3>{item.title}</h3>
                <p className={styles.tags}>
                  <span>{item.image ? 'Imagem' : 'Vídeo'}</span>
                  <span>
                    {item.removed
                      ? 'Removido'
                      : item.public
                        ? 'No site'
                        : 'Fora do site'}
                  </span>
                </p>
                <p className={styles.help}>
                  Versão {item.version} · {item.updatedBy ?? 'Secretaria'} ·{' '}
                  {dateFormat.format(new Date(item.updatedAt))}
                </p>
                <button
                  type="button"
                  className="ete-button ete-button--secondary"
                  onClick={() => setEditing(item)}
                  aria-label={`Editar ${item.title}`}
                >
                  Editar
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {editing && (
        <EditDialog
          item={editing}
          onClose={(changed) => {
            setEditing(null);
            if (changed) {
              setNotice(changed);
              setReload((n) => n + 1);
            }
          }}
        />
      )}
    </section>
  );
}

function EditDialog({
  item,
  onClose,
}: {
  item: MediaItemState;
  onClose: (changed: string | null) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { ask, confirmation } = useConfirm();
  const [details, setDetails] = useState(detailsOf(item));
  const [file, setFile] = useState<File | null>(null);
  const [poster, setPoster] = useState<File | null | undefined>(undefined);
  const [history, setHistory] = useState<HistoryVersion[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  const isVideo = !item.image;

  useEffect(() => {
    dialog.current?.showModal();
    let active = true;
    call<{ versions: HistoryVersion[] }>({
      operation: 'history',
      mediaId: item.id,
    })
      .then((data) => active && setHistory(data.versions))
      .catch((cause) => active && setError(message(cause)));
    return () => {
      active = false;
    };
  }, [item.id]);

  async function run(body: () => Promise<object>, done: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await call<{ changed: boolean }>(await body());
      onClose(result.changed ? done : 'Nada mudou.');
    } catch (cause) {
      if (cause instanceof MediaRequestError && cause.status === 409)
        setStale(true);
      setError(message(cause));
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => {
      const extra: Record<string, unknown> = {};
      if (file && !isVideo)
        extra.imageBase64 = await toBase64(await prepareImage(file));
      if (file && isVideo) extra.videoFile = await uploadVideo(file);
      if (poster === null) extra.posterBase64 = null;
      else if (poster)
        extra.posterBase64 = await toBase64(await prepareImage(poster));
      return {
        operation: 'update',
        mediaId: item.id,
        expectedVersion: item.version,
        ...detailsBody(details),
        ...extra,
      };
    }, 'Alterações salvas.');
  }

  const closeButton = (
    <button
      type="button"
      className="ete-button ete-button--secondary"
      disabled={busy}
      onClick={() => onClose(stale ? 'Lista atualizada.' : null)}
    >
      {stale ? 'Fechar e atualizar a lista' : 'Fechar'}
    </button>
  );

  return (
    <>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby="media-edit-title"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) onClose(stale ? 'Lista atualizada.' : null);
        }}
      >
        <h2 id="media-edit-title">Editar {item.title}</h2>
        <Preview item={item} />
        {item.image && !item.removed && (
          <MediaCrops src={fileUrl(item.versionId)} />
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        {item.removed ? (
          <p>
            Este item foi removido e não aparece no site. Restaure uma versão
            abaixo para usá-lo de novo.
          </p>
        ) : (
          <form className={styles.form} onSubmit={save}>
            <DetailFields
              value={details}
              onChange={setDetails}
              disabled={busy || stale}
              prefix="edit"
              video={isVideo}
            />
            <label htmlFor="edit-file">
              {isVideo
                ? 'Trocar o vídeo (opcional)'
                : 'Trocar a imagem (opcional)'}
            </label>
            <input
              id="edit-file"
              type="file"
              accept={(isVideo ? videoTypes : imageTypes).join(',')}
              disabled={busy || stale}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            {isVideo && (
              <>
                <label htmlFor="edit-poster">Trocar a capa (opcional)</label>
                <input
                  id="edit-poster"
                  type="file"
                  accept={imageTypes.join(',')}
                  disabled={busy || stale}
                  onChange={(e) => setPoster(e.target.files?.[0] ?? undefined)}
                />
                {item.video?.poster && (
                  <label className={styles.check}>
                    <input
                      type="checkbox"
                      checked={poster === null}
                      disabled={busy || stale}
                      onChange={(e) =>
                        setPoster(e.target.checked ? null : undefined)
                      }
                    />
                    Tirar a capa
                  </label>
                )}
              </>
            )}
            <div className={styles.actions}>
              <button
                type="submit"
                className="ete-button"
                disabled={busy || stale}
              >
                Salvar alterações
              </button>
              <button
                type="button"
                className="ete-button ete-button--secondary"
                disabled={busy || stale}
                onClick={async () => {
                  if (
                    await ask({
                      title: `Remover ${item.title}?`,
                      message:
                        'Ele sai do site, mas continua no histórico e pode ser restaurado.',
                      action: 'Remover do site',
                      danger: true,
                    })
                  )
                    void run(
                      async () => ({
                        operation: 'remove',
                        mediaId: item.id,
                        expectedVersion: item.version,
                      }),
                      'Item removido. Ele pode ser restaurado pelo histórico.',
                    );
                }}
              >
                Remover
              </button>
            </div>
          </form>
        )}
        <section aria-labelledby="media-history-title">
          <h3 id="media-history-title">Histórico</h3>
          {!history ? (
            !error && <p role="status">Carregando o histórico…</p>
          ) : (
            <ol className={styles.history}>
              {history.map((version) => (
                <li key={version.versionId}>
                  <span>
                    Versão {version.version}: {actionLabel[version.action]}
                    {version.restoredFrom
                      ? ` a partir da versão ${version.restoredFrom}`
                      : ''}{' '}
                    por {version.updatedBy ?? 'Secretaria'} em{' '}
                    {dateFormat.format(new Date(version.updatedAt))}
                    {version.public && !version.removed ? ' · no site' : ''}
                  </span>
                  {version.version !== item.version && !version.removed && (
                    <button
                      type="button"
                      className="ete-button ete-button--secondary"
                      disabled={busy || stale}
                      onClick={() =>
                        void run(
                          async () => ({
                            operation: 'restore',
                            mediaId: item.id,
                            expectedVersion: item.version,
                            version: version.version,
                          }),
                          `Versão ${version.version} restaurada.`,
                        )
                      }
                    >
                      Restaurar a versão {version.version}
                    </button>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
        <div className={styles.actions}>{closeButton}</div>
      </dialog>
      {confirmation}
    </>
  );
}
