'use client';
import ManualSchoolForm from './manual-school-form';
import ClassConfirmation from './class-confirmation';
import { useEffect, useState } from 'react';
import type {
  SchoolClassResult,
  SchoolClassSummary,
} from '@/lib/student-administration-types';
import styles from './document-registry.module.css';
export default function SchoolClassList({
  onSelect,
  onConfirmed,
}: {
  onSelect: (row: SchoolClassSummary) => void;
  onConfirmed?: () => void;
}) {
  const [confirming, setConfirming] = useState<SchoolClassSummary | null>(null);
  const [mode, setMode] = useState<'INTEGRADO' | 'SUBSEQUENTE'>('INTEGRADO');
  const [cursor, setCursor] = useState<string | null>(null);
  const [page, setPage] = useState(1),
    [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<SchoolClassResult | null>(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<'class' | SchoolClassSummary | null>(
    null,
  );
  const [notice, setNotice] = useState('');
  function saved(message: string) {
    setNotice(message);
    setEditing(null);
    setCursor(null);
    setRefresh((n) => n + 1);
  }
  useEffect(() => {
    const c = new AbortController();
    const timer = setTimeout(() => c.abort(), 20000);
    let active = true;
    setLoading(true);
    setError('');
    setResult(null);
    void (async () => {
      try {
        const response = await fetch('/api/secretaria/alunos/administracao', {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          signal: c.signal,
          body: JSON.stringify({
            operation: 'classes',
            mode,
            page,
            afterStudentId: cursor,
          }),
        });
        const data = await response.json();
        if (!response.ok)
          throw new Error(
            typeof data.error === 'string'
              ? data.error
              : 'Não foi possível consultar as turmas.',
          );
        if (
          !Array.isArray(data.classes) ||
          data.classes.length > 20 ||
          !data.classes.every(
            (r: SchoolClassSummary) =>
              r.mode === mode &&
              typeof r.className === 'string' &&
              typeof r.courseLabel === 'string' &&
              (r.periodLabel === null || typeof r.periodLabel === 'string') &&
              Number.isSafeInteger(r.students) &&
              r.students >= 0,
          ) ||
          data.page !== page ||
          typeof data.hasNext !== 'boolean' ||
          typeof data.updating !== 'boolean' ||
          (data.nextCursor !== null && typeof data.nextCursor !== 'string')
        )
          throw new Error(
            'A lista de turmas não chegou completa. Tente novamente.',
          );
        if (active && data.updating) {
          if (!data.nextCursor || data.nextCursor === cursor)
            throw new Error(
              'Não foi possível concluir a atualização das turmas. Tente novamente.',
            );
          setCursor(data.nextCursor);
        } else if (active) setResult(data);
      } catch (e) {
        if (active)
          setError(
            e instanceof Error && e.name === 'Error'
              ? e.message
              : 'A consulta demorou ou foi interrompida. Tente novamente.',
          );
      } finally {
        clearTimeout(timer);
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      clearTimeout(timer);
      c.abort();
    };
  }, [mode, page, refresh, cursor]);
  return (
    <section
      aria-labelledby="school-classes-title"
      className={styles.classSection}
    >
      <h2 id="school-classes-title">Turmas</h2>
      <p>Escolha a modalidade e abra uma turma para consultar os alunos.</p>
      <div className={styles.toolbar}>
        <div
          className={styles.actions}
          role="group"
          aria-label="Modalidade das turmas"
        >
          {(['INTEGRADO', 'SUBSEQUENTE'] as const).map((m) => (
            <button
              type="button"
              key={m}
              className={
                'ete-button' + (mode === m ? '' : ' ete-button--secondary')
              }
              aria-pressed={mode === m}
              onClick={() => {
                setCursor(null);
                setMode(m);
                setEditing(null);
                setNotice('');
                setPage(1);
              }}
            >
              {m === 'INTEGRADO' ? 'Integrado' : 'Subsequente'}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="ete-button ete-button--secondary"
          onClick={() => {
            setEditing('class');
            setNotice('');
          }}
        >
          <span aria-hidden="true">+</span> Cadastrar turma
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {confirming && (
        <ClassConfirmation
          target={confirming}
          onClose={() => setConfirming(null)}
          onDone={(message) => {
            setConfirming(null);
            setNotice(message);
            setCursor(null);
            setRefresh((n) => n + 1);
            onConfirmed?.();
          }}
        />
      )}
      {editing === 'class' && (
        <ManualSchoolForm
          key={mode}
          mode={mode}
          onClose={() => setEditing(null)}
          onSaved={saved}
        />
      )}
      {loading && (
        <p role="status">Atualizando séries e módulos e consultando turmas…</p>
      )}
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="ete-button ete-button--secondary"
            onClick={() => {
              setCursor(null);
              setRefresh((n) => n + 1);
            }}
          >
            Tentar consultar turmas novamente
          </button>
        </div>
      )}
      {result && (
        <>
          {!result.classes.length ? (
            <p>Nenhuma turma encontrada nesta página.</p>
          ) : (
            <ul className={styles.classGrid}>
              {result.classes.map((row) => (
                <li
                  className={styles.classCard}
                  data-editing={editing === row}
                  key={JSON.stringify([
                    row.className,
                    row.periodLabel,
                    row.courseLabel,
                  ])}
                >
                  <h3>{row.className}</h3>
                  <p>
                    {row.courseLabel} ·{' '}
                    {row.periodLabel ?? 'Período não informado'} ·{' '}
                    {row.students} aluno(s)
                  </p>
                  {!!row.unconfirmed && (
                    <p className={styles.badges}>
                      <span className={styles.badge} data-tone="warn">
                        {row.unconfirmed} matrícula(s) a conferir
                      </span>
                    </p>
                  )}
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className="ete-button"
                      onClick={() => onSelect(row)}
                      aria-label={`Ver alunos da turma ${row.className} · ${row.periodLabel ?? 'sem período'}`}
                    >
                      Ver alunos
                    </button>
                    {row.periodLabel && row.stage && (
                      <button
                        type="button"
                        className="ete-button ete-button--secondary"
                        onClick={() => {
                          setEditing(row);
                          setNotice('');
                        }}
                        aria-label={`Adicionar aluno à turma ${row.className}`}
                      >
                        Adicionar aluno
                      </button>
                    )}
                    {!!row.unconfirmed && (
                      <button
                        type="button"
                        className="ete-button ete-button--secondary"
                        onClick={() => {
                          setConfirming(row);
                          setNotice('');
                        }}
                        aria-label={`Confirmar matrículas da turma ${row.className}`}
                      >
                        Confirmar matrículas
                      </button>
                    )}
                  </div>
                  {editing === row && (
                    <ManualSchoolForm
                      mode={mode}
                      target={row}
                      onClose={() => setEditing(null)}
                      onSaved={saved}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className={styles.actions}>
            {(page > 1 || result.hasNext) && (
              <>
                <button
                  type="button"
                  className="ete-button ete-button--secondary"
                  disabled={page === 1}
                  onClick={() => {
                    setCursor(null);
                    setPage((p) => p - 1);
                  }}
                >
                  Turmas anteriores
                </button>
                <span>Página {page}</span>
                <button
                  type="button"
                  className="ete-button ete-button--secondary"
                  disabled={!result.hasNext}
                  onClick={() => {
                    setCursor(null);
                    setPage((p) => p + 1);
                  }}
                >
                  Próximas turmas
                </button>
              </>
            )}
            <button
              type="button"
              className="ete-button ete-button--secondary"
              onClick={() => {
                setCursor(null);
                setRefresh((n) => n + 1);
              }}
            >
              Atualizar turmas
            </button>
          </div>
        </>
      )}
    </section>
  );
}
