'use client';
import { useState, type FormEvent } from 'react';
import type { SchoolClassSummary } from '@/lib/student-administration-types';
import FormDialog from './form-dialog';
import styles from './form-dialog.module.css';

type Props = {
  mode: SchoolClassSummary['mode'];
  target?: SchoolClassSummary;
  // Turma recém-cadastrada segue para nome e foto (opcionais).
  onSaved: (
    message: string,
    created?: SchoolClassSummary & { periodLabel: string },
  ) => void;
  onClose: () => void;
};
export default function ManualSchoolForm({
  mode,
  target,
  onSaved,
  onClose,
}: Props) {
  const [preview, setPreview] = useState<{
    token: string;
    action: string;
  } | null>(null);
  const [course, setCourse] = useState('DS'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const subsequent = mode === 'SUBSEQUENTE';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const body = target
      ? {
          ...fields,
          mode,
          className: target.className,
          courseLabel: target.courseLabel,
          stage: target.stage,
          periodLabel: target.periodLabel,
          operation: preview ? 'confirmStudent' : 'previewStudent',
          ...(preview ? { token: preview.token } : {}),
        }
      : {
          ...fields,
          mode,
          stage: Number(fields.stage),
          operation: 'createClass',
        };
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/secretaria/alunos/administracao', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store',
        signal: AbortSignal.timeout(30000),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || 'Confira os dados e tente novamente.');
      if (!target)
        onSaved(
          data.created
            ? 'Turma cadastrada. Ela já pode receber alunos. Se quiser, dê um nome e uma foto para ela.'
            : 'Esta turma já está cadastrada.',
          data.created
            ? {
                mode,
                className: String(fields.className)
                  .trim()
                  .replace(/\s+/g, ' ')
                  .toLocaleUpperCase('pt-BR'),
                courseLabel: String(fields.courseLabel),
                stage: Number(fields.stage),
                periodLabel: String(fields.periodLabel).trim(),
                students: 0,
                imageable: true,
                imageId: null,
                nickname: null,
              }
            : undefined,
        );
      else if (preview)
        onSaved('Cadastro conferido. O aluno está na lista da turma.');
      else if (typeof data.token === 'string')
        setPreview({ token: data.token, action: data.action });
      else throw new Error('Atualize a página e confira a turma.');
    } catch (e) {
      setError(
        e instanceof Error && e.name === 'Error'
          ? e.message
          : 'A resposta demorou. Consulte a turma antes de tentar novamente.',
      );
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }
  return (
    <FormDialog
      title={
        target
          ? 'Adicionar aluno'
          : 'Cadastrar turma do ' + (subsequent ? 'subsequente' : 'integrado')
      }
      subtitle={
        target ? (
          <>
            <strong>{target.className}</strong> · {target.periodLabel}
          </>
        ) : (
          'Depois de salvar, você pode dar um nome e uma foto para ela.'
        )
      }
      busy={busy}
      onClose={onClose}
    >
      <form
        onSubmit={submit}
        onChange={() => {
          setPreview(null);
          setError('');
        }}
        aria-label={target ? 'Cadastro individual' : 'Cadastro de turma'}
      >
        <fieldset disabled={busy} className={styles.fields}>
          {target ? (
            <>
              <label className={'declaration-field ' + styles.wide}>
                Nome completo do aluno
                <input
                  required
                  maxLength={180}
                  name="fullName"
                  autoComplete="off"
                />
              </label>
              <label className="declaration-field">
                Matrícula
                <input
                  required
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6,8}"
                  name="registration"
                  placeholder="6 a 8 dígitos"
                />
              </label>
              <label className="declaration-field">
                Data de nascimento
                <input required type="date" name="birthDate" />
              </label>
              <label className={'declaration-field ' + styles.wide}>
                Primeira filiação, se constar no registro
                <input maxLength={180} name="parentOne" />
              </label>
              <label className={'declaration-field ' + styles.wide}>
                Segunda filiação, se constar no registro
                <input maxLength={180} name="parentTwo" />
              </label>
            </>
          ) : (
            <>
              <label className={'declaration-field ' + styles.wide}>
                Nome da turma na planilha
                <input
                  name="className"
                  required
                  maxLength={100}
                  placeholder={subsequent ? 'Ex.: STDSIN1U' : 'Ex.: TDS1IN-A'}
                />
              </label>
              <label className={'declaration-field ' + styles.wide}>
                Curso
                <select
                  name="courseLabel"
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                >
                  <option value="DS">Desenvolvimento de Sistemas</option>
                  <option value="ADM">Administração</option>
                  {subsequent && <option value="ENF">Enfermagem</option>}
                </select>
              </label>
              <label className="declaration-field">
                {subsequent ? 'Módulo' : 'Série'}
                <select name="stage" key={course}>
                  {Array.from({ length: course === 'ENF' ? 4 : 3 }, (_, i) => (
                    <option value={i + 1} key={i}>
                      {i + 1}º {subsequent ? 'módulo' : 'ano'}
                    </option>
                  ))}
                </select>
              </label>
              <label className="declaration-field">
                {subsequent ? 'Ano e semestre' : 'Ano letivo'}
                <input
                  required
                  name="periodLabel"
                  placeholder={subsequent ? 'Ex.: 2026.2' : 'Ex.: 2026'}
                  maxLength={subsequent ? 6 : 4}
                  pattern={subsequent ? '20[0-9]{2}[.][12]' : '20[0-9]{2}'}
                />
              </label>
            </>
          )}
        </fieldset>
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        {preview && (
          <p role="status" className={styles.status}>
            {preview.action === 'create'
              ? 'Será criado um cadastro escolar para este aluno.'
              : preview.action === 'unchanged'
                ? 'Este aluno já está nesta turma.'
                : 'O vínculo será associado ao cadastro escolar existente.'}{' '}
            Confira os dados acima.
          </p>
        )}
        <div className={styles.actions}>
          <button disabled={busy} type="submit" className="ete-button">
            {busy
              ? 'Aguarde…'
              : !target
                ? 'Salvar turma'
                : preview
                  ? 'Confirmar cadastro'
                  : 'Conferir cadastro'}
          </button>
          <button
            disabled={busy}
            type="button"
            className="ete-button ete-button--secondary"
            onClick={onClose}
          >
            Voltar
          </button>
        </div>
      </form>
    </FormDialog>
  );
}
