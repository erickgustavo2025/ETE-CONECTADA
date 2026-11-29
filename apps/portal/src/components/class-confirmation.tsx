'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { SchoolClassSummary } from '@/lib/student-administration-types';
import styles from './document-registry.module.css';

type Preview = { pending: number; students: string[]; revision: string };
type Result = {
  confirmed: number;
  skipped: { name: string; reason: string }[];
};

async function send(body: object, signal?: AbortSignal) {
  const response = await fetch('/api/secretaria/alunos/confirmacao-turma', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(60000)])
      : AbortSignal.timeout(60000),
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : 'Não foi possível confirmar as matrículas.',
    );
  return data;
}

// Janela que confirma de uma vez as matrículas "a conferir" de uma turma.
export default function ClassConfirmation({
  target,
  onClose,
  onDone,
}: {
  target: SchoolClassSummary;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    back = useRef<HTMLButtonElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null),
    [loadError, setLoadError] = useState(''),
    [reason, setReason] = useState(''),
    [checked, setChecked] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [result, setResult] = useState<Result | null>(null);
  const key = {
    mode: target.mode,
    courseLabel: target.courseLabel,
    className: target.className,
    periodLabel: target.periodLabel,
  };
  useEffect(() => {
    dialog.current?.showModal();
    back.current?.focus();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    send({ operation: 'preview', ...key }, controller.signal)
      .then((data: Preview) => {
        if (!controller.signal.aborted) setPreview(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setLoadError(
            e instanceof Error ? e.message : 'Não foi possível abrir a turma.',
          );
      });
    return () => controller.abort();
    // A turma não muda enquanto a janela está aberta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function close() {
    if (busy) return;
    if (result)
      onDone(
        `${result.confirmed} matrícula(s) da turma ${target.className} confirmada(s).` +
          (result.skipped.length
            ? ` ${result.skipped.length} precisam de conferência individual.`
            : ''),
      );
    else onClose();
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview || busy) return;
    if (reason.trim().length < 3) {
      setError('Escreva o motivo da confirmação (pelo menos 3 letras).');
      return;
    }
    if (!checked) {
      setError('Marque que conferiu a lista da turma.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      setResult(
        await send({
          operation: 'confirm',
          ...key,
          reason,
          confirmed: true,
          revision: preview.revision,
        }),
      );
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'A resposta não chegou. Feche e confira a turma antes de tentar de novo.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby="class-confirmation-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <h2 id="class-confirmation-title">Confirmar matrículas da turma</h2>
      <p className={styles.identity}>
        <strong>{target.className}</strong> · {target.courseLabel} ·{' '}
        {target.periodLabel ?? 'sem período'}
      </p>
      {result ? (
        <div role="status">
          <p>
            <strong>{result.confirmed}</strong> matrícula(s) confirmada(s). O
            registro de cada aluno está no histórico.
          </p>
          {!!result.skipped.length && (
            <>
              <p>
                Estes alunos precisam de conferência individual em{' '}
                <strong>Ver aluno e bloqueios</strong>:
              </p>
              <ul>
                {result.skipped.map((s) => (
                  <li key={s.name}>
                    {s.name}: {s.reason}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : loadError ? (
        <p role="alert">{loadError}</p>
      ) : !preview ? (
        <p role="status">Consultando a turma…</p>
      ) : !preview.pending ? (
        <p role="status">Nenhuma matrícula desta turma está a conferir.</p>
      ) : (
        <form noValidate onSubmit={submit} aria-label="Confirmar turma">
          <p>
            Confere a matrícula de <strong>{preview.pending}</strong> aluno(s)
            de uma vez. Cada um recebe o próprio registro no histórico, com este
            motivo. Bloqueios e reprovações não mudam.
          </p>
          <details className={styles.studentList}>
            <summary>Ver os {preview.pending} alunos</summary>
            <ol>
              {preview.students.map((name, i) => (
                <li key={i}>{name}</li>
              ))}
            </ol>
          </details>
          <label className="declaration-field">
            Motivo
            <textarea
              name="reason"
              rows={3}
              maxLength={500}
              placeholder="Ex.: Lista conferida com o diário da turma."
              value={reason}
              disabled={busy}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={checked}
              disabled={busy}
              onChange={(e) => setChecked(e.target.checked)}
            />
            Conferi a lista desta turma e quero confirmar as matrículas.
          </label>
          {error && (
            <p role="alert" className="declaration-feedback request-error">
              {error}
            </p>
          )}
          <div className={styles.actions}>
            <button type="submit" className="ete-button" disabled={busy}>
              {busy
                ? 'Confirmando…'
                : `Confirmar ${preview.pending} matrícula(s)`}
            </button>
          </div>
        </form>
      )}
      <div className={styles.actions}>
        <button
          ref={back}
          type="button"
          className="ete-button ete-button--secondary"
          disabled={busy}
          onClick={close}
        >
          {result ? 'Fechar' : 'Voltar'}
        </button>
      </div>
    </dialog>
  );
}
