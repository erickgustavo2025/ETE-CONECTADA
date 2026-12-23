'use client';
import { useState, type FormEvent } from 'react';
import {
  parseClassListPaste,
  type PastedStudent,
} from '@/lib/class-list-paste';
import type { SchoolClassSummary } from '@/lib/student-administration-types';
import FormDialog from './form-dialog';
import styles from './form-dialog.module.css';

type Row = {
  line: number;
  registration: string;
  fullName: string;
  action: 'create' | 'update' | 'unchanged' | 'conflict';
  problem: string | null;
};
const actionText: Record<Row['action'], string> = {
  create: 'Aluno novo: será cadastrado na turma',
  update: 'Já tem cadastro escolar: entra na turma',
  unchanged: 'Já está nesta turma',
  conflict: 'Precisa de conferência',
};

// Lista inteira para uma turma escolhida: cola, confere e inclui tudo de uma vez.
export default function ClassListImport({
  mode,
  target,
  onSaved,
  onClose,
}: {
  mode: SchoolClassSummary['mode'];
  target: SchoolClassSummary;
  onSaved: (message: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [students, setStudents] = useState<PastedStudent[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function reset(next: string) {
    setText(next);
    setRows(null);
    setToken(null);
    setProblems([]);
    setError('');
  }

  async function send(
    operation: 'previewStudents' | 'confirmStudents',
    list: PastedStudent[],
  ) {
    const response = await fetch('/api/secretaria/alunos/administracao', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify({
        operation,
        mode,
        className: target.className,
        courseLabel: target.courseLabel,
        stage: target.stage,
        periodLabel: target.periodLabel,
        students: list,
        ...(operation === 'confirmStudents' ? { token } : {}),
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(
        typeof data.error === 'string'
          ? data.error
          : 'Confira a lista e tente novamente.',
      );
    return data;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      if (rows && token) {
        await send('confirmStudents', students);
        onSaved(
          students.length === 1
            ? '1 aluno incluído na turma ' + target.className + '.'
            : `${students.length} alunos incluídos na turma ${target.className}.`,
        );
        return;
      }
      const parsed = parseClassListPaste(text);
      setStudents(parsed.students);
      setProblems(parsed.problems);
      if (parsed.problems.length) return;
      if (!parsed.students.length) {
        setError('Cole pelo menos uma linha com matrícula, nome e nascimento.');
        return;
      }
      const data = await send('previewStudents', parsed.students);
      if (!Array.isArray(data.rows))
        throw new Error('Atualize a página e confira a turma.');
      setRows(data.rows);
      setToken(typeof data.token === 'string' ? data.token : null);
    } catch (e) {
      setRows(null);
      setToken(null);
      setError(
        e instanceof Error && e.name === 'Error'
          ? e.message
          : 'A resposta demorou. Consulte a turma antes de tentar novamente.',
      );
    } finally {
      setBusy(false);
    }
  }

  const blocked = rows?.filter((row) => row.problem) ?? [];
  return (
    <FormDialog
      title="Importar lista de alunos"
      subtitle={
        <>
          <strong>{target.className}</strong> · {target.periodLabel}
        </>
      }
      busy={busy}
      onClose={onClose}
    >
      <form onSubmit={submit} aria-label="Importar lista de alunos">
        <div className={styles.help}>
          <p>
            Copie as linhas da planilha (Excel ou Google Planilhas) e cole
            abaixo, um aluno por linha, nesta ordem:
          </p>
          <ol>
            <li>Matrícula</li>
            <li>Nome completo</li>
            <li>Data de nascimento (dia/mês/ano)</li>
            <li>Pai ou mãe, se constar</li>
            <li>Outro responsável, se constar</li>
          </ol>
          <p>Até 80 alunos por vez. A linha de títulos pode vir junto.</p>
        </div>
        <fieldset disabled={busy} className={styles.fields}>
          <label className={'declaration-field ' + styles.wide}>
            Lista de alunos
            <textarea
              name="students"
              rows={8}
              value={text}
              onChange={(e) => reset(e.target.value)}
              spellCheck={false}
              autoComplete="off"
              placeholder={
                '9900306\tNome Completo do Aluno\t06/06/2008\tNome da Mãe'
              }
            />
          </label>
        </fieldset>
        {problems.length > 0 && (
          <div role="alert" className={styles.error}>
            Corrija a lista e confira de novo:
            <ul>
              {problems.slice(0, 10).map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
            {problems.length > 10 && <>E mais {problems.length - 10} linhas.</>}
          </div>
        )}
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        {rows && (
          <section aria-label="Conferência da lista">
            <p
              role="status"
              className={blocked.length ? styles.error : styles.status}
            >
              {blocked.length
                ? `${blocked.length} ${blocked.length === 1 ? 'linha precisa' : 'linhas precisam'} de conferência. Nada foi gravado: corrija e confira de novo.`
                : `${rows.length} ${rows.length === 1 ? 'aluno conferido' : 'alunos conferidos'}. Nada foi gravado ainda.`}
            </p>
            <ul className={styles.rows}>
              {rows.map((row) => (
                <li key={row.line} data-problem={!!row.problem}>
                  <strong>
                    {row.line}. {row.fullName}
                  </strong>{' '}
                  ({row.registration})
                  <span>{row.problem ?? actionText[row.action]}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className={styles.actions}>
          <button
            disabled={busy || (!!rows && !token)}
            type="submit"
            className="ete-button"
          >
            {busy
              ? 'Aguarde…'
              : rows && token
                ? `Incluir ${rows.length} ${rows.length === 1 ? 'aluno' : 'alunos'} na turma`
                : 'Conferir lista'}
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
