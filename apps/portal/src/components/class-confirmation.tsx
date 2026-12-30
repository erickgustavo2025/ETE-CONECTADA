'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { SchoolClassSummary } from '@/lib/student-administration-types';
import styles from './document-registry.module.css';

type Preview = {
  pending: number;
  students: string[];
  revision: string;
  withoutParentage?: number;
};
type Result = {
  confirmed: number;
  skipped: { name: string; reason: string }[];
};

// As duas ações usam a mesma conferência: prévia, motivo e lista marcada.
const actions = {
  confirm: {
    path: '/api/secretaria/alunos/confirmacao-turma',
    title: 'Confirmar matrículas da turma',
    form: 'Confirmar turma',
    empty: 'Nenhuma matrícula desta turma está a conferir.',
    intro: 'Confere a matrícula de',
    effect: 'Bloqueios e reprovações não mudam.',
    placeholder: 'Ex.: Lista conferida com o diário da turma.',
    checked: 'Conferi a lista desta turma e quero confirmar as matrículas.',
    reasonError: 'Escreva o motivo da confirmação (pelo menos 3 letras).',
    submit: (n: number) => `Confirmar ${n} matrícula(s)`,
    busy: 'Confirmando…',
    result: 'matrícula(s) confirmada(s)',
    done: (n: number, name: string) =>
      `${n} matrícula(s) da turma ${name} confirmada(s).`,
    failure: 'Não foi possível confirmar as matrículas.',
  },
  release: {
    path: '/api/secretaria/alunos/primeiro-acesso',
    title: 'Liberar primeiro acesso da turma',
    form: 'Liberar turma',
    empty: 'Nenhum aluno desta turma está esperando a liberação.',
    intro: 'Libera a criação da conta no portal para',
    effect: 'Quem já tem conta não muda.',
    placeholder: 'Ex.: Lista conferida, turma liberada para o portal.',
    checked: 'Conferi a lista desta turma e quero liberar o primeiro acesso.',
    reasonError: 'Escreva o motivo da liberação (pelo menos 3 letras).',
    submit: (n: number) => `Liberar ${n} aluno(s)`,
    busy: 'Liberando…',
    result: 'aluno(s) liberado(s) para o primeiro acesso',
    done: (n: number, name: string) =>
      `Primeiro acesso liberado para ${n} aluno(s) da turma ${name}.`,
    failure: 'Não foi possível liberar o primeiro acesso.',
  },
};
export type ClassAction = keyof typeof actions;

async function send(action: ClassAction, body: object, signal?: AbortSignal) {
  const response = await fetch(actions[action].path, {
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
      typeof data.error === 'string' ? data.error : actions[action].failure,
    );
  return data;
}

// Janela que confirma as matrículas "a conferir" ou libera o primeiro acesso
// de uma turma de uma vez.
export default function ClassConfirmation({
  action = 'confirm',
  target,
  onClose,
  onDone,
}: {
  action?: ClassAction;
  target: SchoolClassSummary;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const text = actions[action];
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
    send(action, { operation: 'preview', ...key }, controller.signal)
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
        text.done(result.confirmed, target.className) +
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
      setError(text.reasonError);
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
        await send(action, {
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
      <h2 id="class-confirmation-title">{text.title}</h2>
      <p className={styles.identity}>
        <strong>{target.className}</strong> · {target.courseLabel} ·{' '}
        {target.periodLabel ?? 'sem período'}
      </p>
      {result ? (
        <div role="status">
          <p>
            <strong>{result.confirmed}</strong> {text.result}. O registro de
            cada aluno está no histórico.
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
        <p role="status">{text.empty}</p>
      ) : (
        <form noValidate onSubmit={submit} aria-label={text.form}>
          <p>
            {text.intro} <strong>{preview.pending}</strong> aluno(s) de uma vez.
            Cada um recebe o próprio registro no histórico, com este motivo.{' '}
            {text.effect}
          </p>
          {!!preview.withoutParentage && (
            <p className="document-notice">
              {preview.withoutParentage} aluno(s) desta lista não têm filiação
              no cadastro. Para eles, o primeiro acesso confere só a matrícula e
              a data de nascimento.
            </p>
          )}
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
              placeholder={text.placeholder}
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
            {text.checked}
          </label>
          {error && (
            <p role="alert" className="declaration-feedback request-error">
              {error}
            </p>
          )}
          <div className={styles.actions}>
            <button type="submit" className="ete-button" disabled={busy}>
              {busy ? text.busy : text.submit(preview.pending)}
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
