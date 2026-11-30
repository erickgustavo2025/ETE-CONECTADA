'use client';
import { useEffect, useRef, useState } from 'react';
import type { SchoolClassSummary } from '@/lib/student-administration-types';
import { ClassCover } from './class-cover';
import styles from './class-cards.module.css';

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_SIDE = 1600;

// Fotos de celular costumam passar de 2 MB: reduz no navegador antes de enviar.
async function prepare(file: File): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw new Error('Escolha uma imagem JPG, PNG ou WebP.');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Não foi possível abrir esta imagem. Escolha outra.');
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= MAX_BYTES) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.85),
  );
  if (!blob || blob.size > MAX_BYTES)
    throw new Error('A imagem continua grande demais. Escolha outra.');
  return blob;
}

async function toBase64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export default function ClassImageDialog({
  target,
  onClose,
  onDone,
}: {
  target: SchoolClassSummary & { periodLabel: string };
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    back = useRef<HTMLButtonElement>(null),
    input = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<{ blob: Blob; url: string } | null>(
      null,
    ),
    [dragging, setDragging] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [nickname, setNickname] = useState(target.nickname ?? '');
  const renamed =
    nickname.trim().replace(/\s+/g, ' ') !== (target.nickname ?? '');
  useEffect(() => {
    dialog.current?.showModal();
    back.current?.focus();
  }, []);
  useEffect(
    () => () => {
      if (chosen) URL.revokeObjectURL(chosen.url);
    },
    [chosen],
  );
  async function pick(file: File | undefined) {
    if (!file) return;
    setError('');
    try {
      const blob = await prepare(file);
      setChosen({ blob, url: URL.createObjectURL(blob) });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Escolha outra imagem.');
      if (input.current) input.current.value = '';
    }
  }
  async function post(body: object) {
    const response = await fetch('/api/secretaria/turmas/imagem', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: target.mode,
        courseLabel: target.courseLabel,
        className: target.className,
        periodLabel: target.periodLabel,
        ...body,
      }),
      signal: AbortSignal.timeout(30000),
    });
    const data = await response.json();
    if (!response.ok)
      throw new Error(
        typeof data.error === 'string'
          ? data.error
          : 'Não foi possível salvar a turma.',
      );
  }
  async function run(steps: (() => Promise<void>)[], success: string) {
    setBusy(true);
    setError('');
    try {
      for (const step of steps) await step();
      onDone(success);
    } catch (e) {
      setError(
        e instanceof Error && e.name === 'Error'
          ? e.message
          : 'A resposta não chegou. Feche a janela e confira a turma.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby="class-image-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2 id="class-image-title">Editar turma</h2>
      <p className={styles.dialogClass}>
        Código <strong>{target.className}</strong> · {target.periodLabel}
      </p>
      <label className={'declaration-field ' + styles.nameField}>
        Nome da turma
        <input
          name="nickname"
          maxLength={60}
          autoComplete="off"
          placeholder="Ex.: Monarcas"
          value={nickname}
          disabled={busy}
          onChange={(e) => setNickname(e.target.value)}
        />
        <span>
          Opcional. Aparece em destaque no cartão; o código da planilha continua
          o mesmo.
        </span>
      </label>
      <div className={styles.dialogPreview}>
        {chosen ? (
          <img src={chosen.url} alt="Prévia da nova imagem" />
        ) : (
          <ClassCover row={target} />
        )}
      </div>
      <label
        className={styles.dropArea}
        data-dragging={dragging}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!busy) void pick(event.dataTransfer.files[0]);
        }}
      >
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(event) => void pick(event.target.files?.[0])}
        />
        <span>
          <strong>Escolher imagem</strong> ou arrastar para cá
        </span>
        <small>
          JPG, PNG ou WebP. Fotos grandes são reduzidas automaticamente.
        </small>
      </label>
      {error && (
        <p role="alert" className="declaration-feedback request-error">
          {error}
        </p>
      )}
      <div className={styles.dialogActions}>
        <button
          type="button"
          className="ete-button"
          disabled={busy || (!chosen && !renamed)}
          onClick={() =>
            run(
              [
                ...(renamed
                  ? [
                      () =>
                        post({
                          operation: 'rename',
                          nickname,
                          expectedNickname: target.nickname ?? null,
                        }),
                    ]
                  : []),
                ...(chosen
                  ? [
                      async () =>
                        post({
                          operation: 'save',
                          imageBase64: await toBase64(chosen.blob),
                          expectedImageId: target.imageId ?? null,
                        }),
                    ]
                  : []),
              ],
              `Alterações salvas na turma ${target.className}.`,
            )
          }
        >
          {busy ? 'Salvando…' : 'Salvar alterações'}
        </button>
        {target.imageId && !chosen && (
          <button
            type="button"
            className="ete-button ete-button--danger-outline"
            disabled={busy}
            onClick={() =>
              run(
                [
                  () =>
                    post({
                      operation: 'remove',
                      expectedImageId: target.imageId ?? null,
                    }),
                ],
                `Imagem da turma ${target.className} removida.`,
              )
            }
          >
            Remover imagem
          </button>
        )}
        <button
          ref={back}
          type="button"
          className="ete-button ete-button--secondary"
          disabled={busy}
          onClick={onClose}
        >
          Voltar
        </button>
      </div>
    </dialog>
  );
}
