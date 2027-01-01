'use client';
import ManualSchoolForm from './manual-school-form';
import ClassConfirmation, { type ClassAction } from './class-confirmation';
import { useEffect, useState } from 'react';
import type {
  SchoolClassResult,
  SchoolClassSummary,
} from '@/lib/student-administration-types';
import cards from './class-cards.module.css';
import ClassImageDialog from './class-image-dialog';
import ClassListImport from './class-list-import';
import { ClassCover, courseNames } from './class-cover';
export default function SchoolClassList({
  onSelect,
  onChanged,
  onConfirmed,
}: {
  onSelect: (row: SchoolClassSummary) => void;
  onChanged?: () => void;
  onConfirmed?: () => void;
}) {
  const [confirming, setConfirming] = useState<{
    row: SchoolClassSummary;
    action: ClassAction;
  } | null>(null);
  const [picture, setPicture] = useState<
    (SchoolClassSummary & { periodLabel: string }) | null
  >(null);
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
  const [importing, setImporting] = useState<SchoolClassSummary | null>(null);
  const [notice, setNotice] = useState('');
  function saved(
    message: string,
    created?: SchoolClassSummary & { periodLabel: string },
  ) {
    setNotice(message);
    setEditing(null);
    setImporting(null);
    setCursor(null);
    setRefresh((n) => n + 1);
    if (created) setPicture(created);
    onChanged?.();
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
  const stageLabel = (row: SchoolClassSummary) =>
    row.stage
      ? `${row.stage}º ${row.mode === 'INTEGRADO' ? 'ano' : 'módulo'}`
      : null;
  return (
    <section aria-labelledby="school-classes-title" className={cards.section}>
      <div className={cards.header}>
        <div>
          <h2 id="school-classes-title">Turmas</h2>
          <p>Escolha a modalidade e abra uma turma para consultar os alunos.</p>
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
      <div
        className={cards.segmented}
        role="group"
        aria-label="Modalidade das turmas"
      >
        {(['INTEGRADO', 'SUBSEQUENTE'] as const).map((m) => (
          <button
            type="button"
            key={m}
            className={'ete-button ' + cards.segmentedButton}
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
      {notice && (
        <p role="status" className={cards.notice}>
          {notice}
        </p>
      )}
      {confirming && (
        <ClassConfirmation
          action={confirming.action}
          target={confirming.row}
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
      {picture && (
        <ClassImageDialog
          target={picture}
          onClose={() => setPicture(null)}
          onDone={(message) => {
            setPicture(null);
            setNotice(message);
            setCursor(null);
            setRefresh((n) => n + 1);
          }}
        />
      )}
      {importing && (
        <ClassListImport
          mode={mode}
          target={importing}
          onClose={() => setImporting(null)}
          onSaved={saved}
        />
      )}
      {editing && (
        <ManualSchoolForm
          mode={mode}
          target={editing === 'class' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={saved}
        />
      )}
      {loading && (
        <p role="status" className={cards.loading}>
          Atualizando séries e módulos e consultando turmas…
        </p>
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
            <p className={cards.empty}>
              Nenhuma turma do{' '}
              {mode === 'INTEGRADO' ? 'integrado' : 'subsequente'} nesta página.
              Importe a planilha ou use Cadastrar turma.
            </p>
          ) : (
            <ul className={cards.grid}>
              {result.classes.map((row) => (
                <li
                  className={cards.card}
                  key={JSON.stringify([
                    row.className,
                    row.periodLabel,
                    row.courseLabel,
                  ])}
                >
                  <div className={cards.coverWrap}>
                    <ClassCover row={row} />
                    <span
                      className={cards.course}
                      data-course={row.courseLabel}
                    >
                      {courseNames[row.courseLabel] ?? row.courseLabel}
                    </span>
                    {row.imageable && row.periodLabel && (
                      <button
                        type="button"
                        className={'ete-button ' + cards.coverButton}
                        onClick={() =>
                          setPicture({ ...row, periodLabel: row.periodLabel! })
                        }
                        aria-label={`Editar nome e imagem da turma ${row.className}`}
                      >
                        <svg
                          aria-hidden="true"
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M4 20h4L19 9l-4-4L4 16z" />
                          <path d="m13.5 6.5 4 4" />
                        </svg>
                        Editar turma
                      </button>
                    )}
                  </div>
                  <div className={cards.body}>
                    <h3>{row.nickname ?? row.className}</h3>
                    {row.nickname && (
                      <span className={cards.code}>{row.className}</span>
                    )}
                    <p className={cards.meta}>
                      {[
                        stageLabel(row),
                        row.periodLabel ?? 'Período não informado',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p className={cards.stats}>
                      <span className={cards.stat}>
                        <strong>{row.students}</strong>{' '}
                        {row.students === 1 ? 'aluno' : 'alunos'}
                      </span>
                      {!!row.unconfirmed && (
                        <span className={cards.stat} data-tone="warn">
                          <strong>{row.unconfirmed}</strong> a conferir
                        </span>
                      )}
                      {!!row.registrationBlocked && (
                        <span className={cards.stat} data-tone="warn">
                          <strong>{row.registrationBlocked}</strong> sem
                          primeiro acesso
                        </span>
                      )}
                    </p>
                  </div>
                  <div className={cards.cardActions}>
                    <button
                      type="button"
                      className="ete-button"
                      onClick={() => onSelect(row)}
                      aria-label={`Ver alunos da turma ${row.className} · ${row.periodLabel ?? 'sem período'}`}
                    >
                      Ver alunos
                    </button>
                    {!!row.unconfirmed && (
                      <button
                        type="button"
                        className="ete-button ete-button--secondary"
                        onClick={() => {
                          setConfirming({ row, action: 'confirm' });
                          setNotice('');
                        }}
                        aria-label={`Confirmar matrículas da turma ${row.className}`}
                      >
                        Confirmar matrículas
                      </button>
                    )}
                    {!!row.registrationBlocked && (
                      <button
                        type="button"
                        className="ete-button ete-button--secondary"
                        onClick={() => {
                          setConfirming({ row, action: 'release' });
                          setNotice('');
                        }}
                        aria-label={`Liberar primeiro acesso da turma ${row.className}`}
                      >
                        Liberar primeiro acesso
                      </button>
                    )}
                    {row.periodLabel && row.stage && (
                      <button
                        type="button"
                        className={'ete-button ' + cards.linkButton}
                        onClick={() => {
                          setEditing(row);
                          setImporting(null);
                          setNotice('');
                        }}
                        aria-label={`Adicionar aluno à turma ${row.className}`}
                      >
                        + Adicionar aluno
                      </button>
                    )}
                    {row.periodLabel && row.stage && (
                      <button
                        type="button"
                        className={'ete-button ' + cards.linkButton}
                        onClick={() => {
                          setImporting(row);
                          setEditing(null);
                          setNotice('');
                        }}
                        aria-label={`Importar lista de alunos para a turma ${row.className}`}
                      >
                        Importar lista de alunos
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className={cards.footer}>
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
