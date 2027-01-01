'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import SchoolClassList from './school-class-list';
import SchoolCompletionPanel from './school-completion-panel';
import StudentDocuments from './student-documents';
import type { AcademicDetail } from '@/lib/school-academic-types';
import AcademicEnrollmentPanel from './academic-enrollment-panel';
import { newRequestKey } from '@/lib/request-key';
import { useFormValidation } from './use-form-validation';
import type {
  AdminStudent,
  SchoolClassName,
  StudentAdminResult,
} from '@/lib/student-administration-types';
import type {
  StudentAccessKind,
  StudentSearch,
} from '@/lib/student-administration-input';
import styles from './document-registry.module.css';
import { useRouter } from 'next/navigation';
import {
  handOffSearch,
  takeHandedClass,
  takeHandedStatus,
  takeHandedSearch,
} from './search-handoff';

const initial: StudentSearch = {
  operation: 'search',
  query: '',
  mode: '',
  className: '',
  status: '',
  page: 1,
};
const time = (value: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Recife',
  }).format(new Date(value));
const schoolStatus: Record<string, string> = {
  ACTIVE: 'Matrícula ativa',
  ENDED: 'Matrícula encerrada',
  UNCONFIRMED: 'Matrícula a conferir',
};
const accountStatus: Record<string, string> = {
  active: 'Conta ativa',
  pending: 'Cadastro em confirmação',
  unclaimed: 'Cadastro ainda não ativado',
};
const accountLabel = (status: string | null) =>
  status
    ? (accountStatus[status] ?? 'Conta a conferir')
    : 'Sem conta no portal';
const kindLabel = (kind: StudentAccessKind) =>
  kind === 'LOGIN' ? 'acesso ao portal' : 'novas declarações';
const changeLabel = (kind: StudentAccessKind, blocked: boolean) =>
  kind === 'REGISTRATION'
    ? blocked
      ? 'Suspensão do primeiro acesso'
      : 'Liberação do primeiro acesso'
    : `${blocked ? 'Bloqueio de' : 'Desbloqueio de'} ${kindLabel(kind)}`;
// Sem conta ativa e sem liberação, o primeiro acesso recusa o aluno.
const registrationBlocked = (s: AdminStudent) =>
  !s.registrationAllowed && s.accountStatus !== 'active';
function isStudent(value: unknown): value is AdminStudent {
  if (!value || typeof value !== 'object') return false;
  const s = value as AdminStudent;
  return (
    typeof s.id === 'string' &&
    typeof s.name === 'string' &&
    typeof s.loginBlocked === 'boolean' &&
    typeof s.issuanceBlocked === 'boolean' &&
    typeof s.registrationAllowed === 'boolean' &&
    typeof s.academicWaiting === 'boolean' &&
    Number.isSafeInteger(s.revision) &&
    Array.isArray(s.enrollments)
  );
}
class AdminHttpError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
async function send(
  body: object,
  signal?: AbortSignal,
): Promise<StudentAdminResult> {
  const response = await fetch('/api/secretaria/alunos/administracao', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(20000)])
      : AbortSignal.timeout(20000),
  });
  const result = await response.json();
  if (!response.ok)
    throw new AdminHttpError(
      typeof result.error === 'string'
        ? result.error
        : 'Não foi possível consultar os alunos.',
      response.status,
    );
  if (
    !Array.isArray(result.students) ||
    !result.students.every(isStudent) ||
    (result.student !== null && !isStudent(result.student)) ||
    !Array.isArray(result.classes) ||
    !Array.isArray(result.history) ||
    !Number.isSafeInteger(result.total) ||
    !Number.isSafeInteger(result.page)
  )
    throw new Error(
      'A resposta não pôde ser conferida. Atualize os dados e tente novamente.',
    );
  return result;
}
type Pending = {
  kind: StudentAccessKind;
  blocked: boolean;
  studentId: string;
  revision: number;
};
export default function StudentAdministration() {
  const router = useRouter();
  const searchValidation = useFormValidation('students-search-error'),
    actionValidation = useFormValidation('students-action-error');
  const [filters, setFilters] = useState(initial),
    [applied, setApplied] = useState<StudentSearch | null>(null),
    [page, setPage] = useState(1),
    [refresh, setRefresh] = useState(0);
  const [results, setResults] = useState<StudentAdminResult | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState('');
  const [selected, setSelected] = useState(''),
    [detail, setDetail] = useState<StudentAdminResult | null>(null),
    [detailLoading, setDetailLoading] = useState(false),
    [detailError, setDetailError] = useState(''),
    [historyPage, setHistoryPage] = useState(1);
  const [pending, setPending] = useState<Pending | null>(null),
    [reason, setReason] = useState(''),
    [confirmed, setConfirmed] = useState(false),
    [busy, setBusy] = useState(false),
    [uncertain, setUncertain] = useState(false),
    [conflict, setConflict] = useState(false),
    [message, setMessage] = useState('');
  // `catalogue` muda quando a secretaria inclui turma ou aluno nesta tela.
  const [classNames, setClassNames] = useState<SchoolClassName[] | null>(null),
    [classNamesFailed, setClassNamesFailed] = useState(false),
    [catalogue, setCatalogue] = useState(0);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const detailDialog = useRef<HTMLDialogElement>(null),
    detailTrigger = useRef<HTMLElement | null>(null);
  const dialog = useRef<HTMLDialogElement>(null),
    safe = useRef<HTMLButtonElement>(null),
    trigger = useRef<HTMLElement | null>(null),
    heading = useRef<HTMLHeadingElement>(null),
    lock = useRef(false),
    intent = useRef<object | null>(null),
    saveController = useRef<AbortController | null>(null),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      saveController.current?.abort();
    };
  }, []);
  // A busca rápida da página inicial chega pela memória da aba.
  useEffect(() => {
    const status = takeHandedStatus();
    if (status) {
      const next = { ...initial, status };
      setFilters(next);
      setApplied(next);
      return;
    }
    const handed = takeHandedClass();
    if (handed) {
      const next = { ...initial, ...handed };
      setFilters(next);
      setApplied(next);
      return;
    }
    const query = takeHandedSearch('alunos');
    if (!query) return;
    const next = { ...initial, query };
    setFilters(next);
    setApplied(next);
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/secretaria/alunos/administracao', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operation: 'classNames' }),
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.classes)) throw new Error();
        if (controller.signal.aborted) return;
        setClassNames(data.classes);
        setClassNamesFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setClassNamesFailed(true);
      });
    return () => controller.abort();
  }, [catalogue]);
  useEffect(() => {
    if (!applied) return;
    const controller = new AbortController();
    setResults(null);
    setLoading(true);
    setError('');
    send({ ...applied, page }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResults(data);
      })
      .catch((err) => {
        if (!controller.signal.aborted)
          setError(
            err instanceof Error
              ? err.message
              : 'Não foi possível consultar os alunos.',
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [applied, page, refresh]);
  useEffect(() => {
    if (results && !selected) resultHeading.current?.focus();
  }, [results, selected]);
  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    setDetail(null);
    setDetailLoading(true);
    setDetailError('');
    send(
      { operation: 'detail', studentId: selected, page: historyPage },
      controller.signal,
    )
      .then((data) => {
        if (!controller.signal.aborted) {
          setDetail(data);
          heading.current?.focus();
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted)
          setDetailError(
            err instanceof Error
              ? err.message
              : 'Não foi possível consultar este aluno.',
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setDetailLoading(false);
      });
    return () => controller.abort();
  }, [selected, historyPage, refresh]);
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (pending && !d.open) {
      d.showModal();
      safe.current?.focus();
    } else if (!pending && d.open) {
      d.close();
      trigger.current?.focus();
    }
  }, [pending]);
  useEffect(() => {
    const d = detailDialog.current;
    if (selected && d && !d.open) {
      d.showModal();
      heading.current?.focus();
    } else if (!selected) detailTrigger.current?.focus();
  }, [selected]);
  function closeDetail() {
    if (busy || pending) return;
    setSelected('');
    setAcademic('');
    setDetail(null);
  }
  function academicChanged(value: AcademicDetail) {
    const row = value.enrollment;
    const update = (s: AdminStudent) => ({
      ...s,
      academicWaiting: s.enrollments.some((e) => e.id === row.id)
        ? value.academicWaiting
        : s.academicWaiting,
      enrollments: s.enrollments.map((e) =>
        e.id === row.id
          ? {
              ...e,
              className: row.className,
              periodLabel: row.periodLabel,
              status: row.status,
              repetitionPending: row.repetitionPending,
              repetitionOverride: row.repetitionOverride,
              grade: row.mode === 'INTEGRADO' ? row.stage : null,
              moduleNumber: row.mode === 'SUBSEQUENTE' ? row.stage : null,
            }
          : e,
      ),
    });
    setDetail((old) =>
      old?.student ? { ...old, student: update(old.student) } : old,
    );
    setResults((old) =>
      old ? { ...old, students: old.students.map(update) } : old,
    );
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !searchValidation.ready ||
      !searchValidation.validate(event.currentTarget)
    )
      return;
    setSelected('');
    setDetail(null);
    setPage(1);
    setMessage('');
    setApplied({ ...filters });
    setRefresh((n) => n + 1);
  }
  function openAction(kind: StudentAccessKind) {
    const s = detail?.student;
    if (!s) return;
    trigger.current = document.activeElement as HTMLElement;
    intent.current = null;
    actionValidation.reset();
    setReason('');
    setConfirmed(false);
    setUncertain(false);
    setConflict(false);
    setPending({
      kind,
      studentId: s.id,
      revision: s.revision,
      blocked:
        kind === 'REGISTRATION'
          ? s.registrationAllowed
          : !(kind === 'LOGIN' ? s.loginBlocked : s.issuanceBlocked),
    });
  }
  function close() {
    if (lock.current) return;
    setPending(null);
    intent.current = null;
    if (uncertain || conflict) {
      setRefresh((n) => n + 1);
      setMessage(
        'Confira a situação atual do aluno antes de fazer outra alteração.',
      );
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !pending ||
      lock.current ||
      !actionValidation.ready ||
      !actionValidation.validate(event.currentTarget)
    )
      return;
    const form = event.currentTarget;
    lock.current = true;
    setBusy(true);
    actionValidation.reset();
    try {
      intent.current ??= {
        operation: 'change',
        ...pending,
        requestKey: newRequestKey(),
        reason,
        confirmed,
      };
      const controller = new AbortController();
      saveController.current = controller;
      const data = await send(intent.current, controller.signal);
      if (!mounted.current) return;
      setDetail(data);
      setHistoryPage(1);
      setPending(null);
      intent.current = null;
      setUncertain(false);
      setRefresh((n) => n + 1);
      setMessage(
        data.created === false
          ? 'Esta alteração já havia sido registrada. A situação atual foi consultada.'
          : pending.kind === 'REGISTRATION'
            ? pending.blocked
              ? 'Primeiro acesso suspenso. O aluno não consegue criar a conta.'
              : 'Primeiro acesso liberado. O aluno já pode criar a conta no portal.'
            : `${changeLabel(pending.kind, pending.blocked)} registrado. As declarações anteriores foram preservadas.`,
      );
    } catch (err) {
      if (mounted.current) {
        const correctable =
          err instanceof AdminHttpError && [400, 413].includes(err.status);
        const stale =
          err instanceof AdminHttpError && [401, 403, 409].includes(err.status);
        setUncertain(!correctable && !stale);
        setConflict(stale);
        if (correctable) intent.current = null;
        actionValidation.reject(
          'reason',
          (err instanceof Error ? err.message : 'A resposta não chegou.') +
            (correctable
              ? ' Confira o motivo e envie novamente.'
              : stale
                ? ' Feche e consulte a situação atual.'
                : ' Consulte a situação atual ou repita o mesmo envio.'),
          form,
        );
      }
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const [academic, setAcademic] = useState('');
  const [classNickname, setClassNickname] = useState<string | null>(null);
  const student = detail?.student;
  const hasFinalStage = results?.students.some((s) =>
    s.enrollments.some(
      (e) =>
        e.mode === applied?.mode &&
        e.courseLabel === applied.courseLabel &&
        e.className === applied.className &&
        e.periodLabel === applied.periodLabel &&
        (e.mode === 'INTEGRADO'
          ? e.grade === 3
          : e.moduleNumber === (e.courseLabel === 'ENF' ? 4 : 3)),
    ),
  );
  return (
    <section className="document-page">
      <h1>Alunos e acesso</h1>
      <p className="document-intro">
        Busque por nome, matrícula ou turma, ou abra uma turma na lista abaixo.
        A lista inclui alunos que ainda não criaram conta no portal.
      </p>
      <h2>Buscar alunos</h2>
      <form onSubmit={submit} noValidate aria-label="Buscar alunos">
        <div className={styles.filters}>
          <label className={'declaration-field ' + styles.wide}>
            Nome ou matrícula do aluno
            <input
              name="query"
              type="search"
              minLength={2}
              maxLength={180}
              placeholder="Ex.: Maria ou 3711533"
              value={filters.query}
              onChange={(e) =>
                setFilters({ ...filters, query: e.target.value })
              }
              {...searchValidation.field('query')}
            />
          </label>
          <label className="declaration-field">
            Modalidade
            <select
              value={filters.mode}
              onChange={(e) =>
                setFilters({
                  ...filters,
                  mode: e.target.value as StudentSearch['mode'],
                  className: '',
                  periodLabel: undefined,
                  courseLabel: '',
                })
              }
            >
              <option value="">Integrado e Subsequente</option>
              <option value="INTEGRADO">Integrado</option>
              <option value="SUBSEQUENTE">Subsequente</option>
            </select>
          </label>
          <label className="declaration-field">
            Turma
            <select
              value={filters.className}
              onChange={(e) =>
                setFilters({
                  ...filters,
                  className: e.target.value,
                  periodLabel: undefined,
                  courseLabel: '',
                })
              }
            >
              <option value="">Todas as turmas</option>
              {/* Turma aberta pelo cartão que ainda não está na lista. */}
              {filters.className &&
                !classNames?.some(
                  (row) =>
                    row.className === filters.className &&
                    (!filters.mode || row.mode === filters.mode),
                ) && (
                  <option value={filters.className}>{filters.className}</option>
                )}
              {(['INTEGRADO', 'SUBSEQUENTE'] as const)
                .filter((mode) => !filters.mode || mode === filters.mode)
                .map((mode) => {
                  const options = (classNames ?? [])
                    .filter((row) => row.mode === mode)
                    .map((row) => (
                      <option key={row.className} value={row.className}>
                        {row.className}
                      </option>
                    ));
                  return options.length ? (
                    <optgroup
                      key={mode}
                      label={mode === 'INTEGRADO' ? 'Integrado' : 'Subsequente'}
                    >
                      {options}
                    </optgroup>
                  ) : null;
                })}
            </select>
            {classNamesFailed && (
              <span role="status">
                A lista não carregou. Abra a turma pelos cartões abaixo ou
                atualize a página.
              </span>
            )}
          </label>
          <label className="declaration-field">
            Situação
            <select
              value={filters.status}
              onChange={(e) =>
                setFilters({
                  ...filters,
                  status: e.target.value as StudentSearch['status'],
                })
              }
            >
              <option value="">Todas as situações</option>
              <option value="UNCONFIRMED">Matrícula a conferir</option>
              <option value="REGISTRATION_BLOCKED">
                Primeiro acesso não liberado
              </option>
              <option value="UNBLOCKED">Sem bloqueios</option>
              <option value="LOGIN_BLOCKED">Acesso bloqueado</option>
              <option value="ISSUANCE_BLOCKED">
                Novas declarações bloqueadas
              </option>
            </select>
          </label>
        </div>
        {searchValidation.error && (
          <p
            id="students-search-error"
            role="alert"
            className="declaration-feedback request-error"
          >
            {searchValidation.error}
          </p>
        )}
        <div className={styles.actions}>
          <button
            type="submit"
            className="ete-button"
            disabled={!searchValidation.ready || loading}
          >
            Buscar alunos
          </button>
          {(applied ||
            filters.query ||
            filters.className ||
            filters.mode ||
            filters.status) && (
            <button
              type="button"
              className="ete-button ete-button--secondary"
              disabled={loading}
              onClick={() => {
                setFilters(initial);
                setApplied(null);
                setResults(null);
                setError('');
                setMessage('');
                searchValidation.reset();
              }}
            >
              Limpar busca
            </button>
          )}
          {loading && <span role="status">Buscando alunos…</span>}
        </div>
      </form>
      {message && (
        <p className="declaration-feedback" role="status">
          {message}
        </p>
      )}
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="ete-button ete-button--secondary"
            onClick={() => setRefresh((n) => n + 1)}
          >
            Tentar buscar novamente
          </button>
        </div>
      )}
      {!applied && (
        <p className="document-empty">
          Digite um nome ou uma matrícula e clique em Buscar alunos. Para ver
          todos, clique em Buscar alunos sem preencher nada.
        </p>
      )}
      {results && (
        <section aria-label="Resultado da busca de alunos">
          <h2 ref={resultHeading} tabIndex={-1}>
            {applied?.className
              ? `Alunos de ${classNickname && filters.className === applied.className ? `${classNickname} (${applied.className})` : applied.className}${applied.periodLabel ? ` · ${applied.periodLabel}` : ''}`
              : 'Alunos encontrados'}
          </h2>
          {results.total > 0 && (
            <p>
              {results.total === 1
                ? '1 aluno encontrado.'
                : `${results.total} alunos encontrados.`}{' '}
              Página {results.page} de{' '}
              {Math.max(1, Math.ceil(results.total / results.pageSize))}.
            </p>
          )}
          {hasFinalStage &&
            applied?.mode &&
            applied.className &&
            applied.periodLabel &&
            ['ADM', 'DS', 'ENF'].includes(applied.courseLabel ?? '') && (
              <SchoolCompletionPanel
                key={JSON.stringify([
                  applied.mode,
                  applied.courseLabel,
                  applied.className,
                  applied.periodLabel,
                ])}
                context={{
                  mode: applied.mode,
                  courseLabel: applied.courseLabel as 'ADM' | 'DS' | 'ENF',
                  className: applied.className,
                  periodLabel: applied.periodLabel,
                }}
                onChanged={(value) => {
                  setMessage(value);
                  setRefresh((n) => n + 1);
                }}
              />
            )}
          {!results.students.length ? (
            <p>
              Nenhum aluno encontrado. Confira o nome, a matrícula ou os
              filtros.
            </p>
          ) : (
            <ul className={styles.rows} aria-label="Alunos encontrados">
              {results.students.map((s) => (
                <li className={styles.studentRow} key={s.id}>
                  <div className={styles.studentInfo}>
                    <h3>{s.name}</h3>
                    <p>
                      Matrícula: {s.registration ?? 'Não informada'} ·{' '}
                      {s.enrollments
                        .map(
                          (e) =>
                            `${e.className} · ${e.mode === 'INTEGRADO' ? 'Integrado' : 'Subsequente'}${e.repetitionPending ? ' · Reprovado: aguardando nova turma' : e.status === 'ENDED' ? ' · Matrícula encerrada' : ''}`,
                        )
                        .join(' / ') || 'Sem turma cadastrada'}
                    </p>
                    <p className={styles.badges}>
                      <span
                        className={styles.badge}
                        data-tone={
                          s.accountStatus === 'active' ? 'ok' : 'neutral'
                        }
                      >
                        {accountLabel(s.accountStatus)}
                      </span>
                      {s.enrollments.some(
                        (e) =>
                          e.status === 'UNCONFIRMED' && !e.repetitionPending,
                      ) && (
                        <span className={styles.badge} data-tone="warn">
                          A conferir
                        </span>
                      )}
                      {registrationBlocked(s) && (
                        <span className={styles.badge} data-tone="warn">
                          Primeiro acesso não liberado
                        </span>
                      )}
                      {(s.loginBlocked || !registrationBlocked(s)) && (
                        <span
                          className={styles.badge}
                          data-tone={s.loginBlocked ? 'blocked' : 'ok'}
                        >
                          {s.loginBlocked
                            ? 'Acesso bloqueado'
                            : 'Acesso sem bloqueio'}
                        </span>
                      )}
                      <span
                        className={styles.badge}
                        data-tone={
                          s.issuanceBlocked || s.academicWaiting
                            ? 'blocked'
                            : 'ok'
                        }
                      >
                        {s.issuanceBlocked || s.academicWaiting
                          ? 'Novas declarações bloqueadas'
                          : 'Novas declarações sem bloqueio'}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    className="ete-button ete-button--secondary"
                    onClick={(event) => {
                      detailTrigger.current = event.currentTarget;
                      setAcademic('');
                      setSelected(s.id);
                      setHistoryPage(1);
                      setMessage('');
                    }}
                    aria-label={`Ver aluno e bloqueios de ${s.name}`}
                  >
                    Ver aluno e bloqueios
                  </button>
                </li>
              ))}
            </ul>
          )}
          {results.total > results.pageSize && (
            <div className={styles.actions}>
              <button
                type="button"
                className="ete-button ete-button--secondary"
                disabled={results.page <= 1}
                onClick={() => setPage(results.page - 1)}
              >
                Página anterior
              </button>
              <button
                type="button"
                className="ete-button ete-button--secondary"
                disabled={results.page * results.pageSize >= results.total}
                onClick={() => setPage(results.page + 1)}
              >
                Próxima página
              </button>
            </div>
          )}
        </section>
      )}
      <SchoolClassList
        onChanged={() => setCatalogue((n) => n + 1)}
        onConfirmed={() => {
          if (applied) setRefresh((n) => n + 1);
        }}
        onSelect={(row) => {
          setClassNickname(row.nickname ?? null);
          const next = {
            ...initial,
            mode: row.mode,
            className: row.className,
            periodLabel: row.periodLabel,
            courseLabel: row.courseLabel,
          };
          setFilters(next);
          setApplied(next);
          setPage(1);
          setSelected('');
          setAcademic('');
          setMessage('');
          setRefresh((n) => n + 1);
        }}
      />
      {selected && (
        <dialog
          ref={detailDialog}
          className={styles.dialog}
          aria-labelledby="student-detail-title"
          onCancel={(event) => {
            if (event.target !== event.currentTarget) return;
            event.preventDefault();
            closeDetail();
          }}
        >
          <button
            type="button"
            className={'ete-button ete-button--secondary ' + styles.closeDetail}
            onClick={closeDetail}
            disabled={busy || !!pending}
          >
            Voltar à lista de alunos
          </button>
          <h2 ref={heading} id="student-detail-title" tabIndex={-1}>
            Dados e bloqueios do aluno
          </h2>
          {detailLoading && <p role="status">Consultando o aluno…</p>}
          {detailError && (
            <div role="alert">
              <p>{detailError}</p>
              <button
                type="button"
                className="ete-button ete-button--secondary"
                onClick={() => setRefresh((n) => n + 1)}
              >
                Consultar aluno novamente
              </button>
            </div>
          )}
          {student && (
            <>
              <h3 className={styles.identity}>{student.name}</h3>
              <p>
                Matrícula: {student.registration ?? 'Não informada'} ·{' '}
                {accountLabel(student.accountStatus)}
              </p>
              <h3>Matrículas</h3>
              <p className={styles.hint}>Mostra até as 10 mais recentes.</p>
              <ul className={styles.rows}>
                {student.enrollments.map((e) => (
                  <li className={styles.row} key={e.id}>
                    {e.className} ·{' '}
                    {e.mode === 'INTEGRADO' ? 'Integrado' : 'Subsequente'} ·{' '}
                    {e.courseLabel} ·{' '}
                    {e.mode === 'INTEGRADO'
                      ? `${e.grade ?? '—'}ª série`
                      : `${e.moduleNumber ?? '—'}º módulo`}{' '}
                    · {e.periodLabel ?? 'Período não informado'}
                    <p>
                      {e.repetitionPending
                        ? 'Reprovado: aguardando nova turma'
                        : (schoolStatus[e.status] ?? 'Matrícula a conferir')}
                    </p>
                    <button
                      type="button"
                      className="ete-button ete-button--secondary"
                      onClick={() => setAcademic(e.id)}
                    >
                      Conferir situação escolar de {e.className}
                    </button>
                  </li>
                ))}
              </ul>
              {student.enrollments.some((e) => e.id === academic) && (
                <AcademicEnrollmentPanel
                  key={academic}
                  enrollmentId={academic}
                  onChanged={academicChanged}
                />
              )}
              <h3>Declarações</h3>
              <StudentDocuments studentId={student.id} />
              <p className={styles.actions}>
                <button
                  type="button"
                  className="ete-button ete-button--secondary"
                  onClick={() => {
                    handOffSearch(
                      'declaracoes',
                      student.registration ?? student.name,
                    );
                    router.push('/secretaria/declaracoes');
                  }}
                >
                  Abrir no painel de declarações
                </button>
              </p>
              <h3>Bloqueios</h3>
              <p className={styles.hint}>
                Bloquear o acesso encerra as sessões do aluno. Bloquear novas
                declarações mantém o acesso e os downloads anteriores. Nenhum
                bloqueio cancela um documento já emitido.
              </p>
              {student.academicWaiting && (
                <p className="document-notice">
                  A reprovação está bloqueando novas solicitações enquanto o
                  aluno aguarda outra turma. Alterar o bloqueio manual abaixo
                  não muda a situação escolar.
                </p>
              )}
              {student.accountStatus !== 'active' && (
                <p>
                  Primeiro acesso:{' '}
                  <strong>
                    {student.registrationAllowed ? 'Liberado' : 'Não liberado'}
                  </strong>
                </p>
              )}
              <p>
                Acesso ao portal:{' '}
                <strong>
                  {student.loginBlocked
                    ? 'Bloqueado'
                    : registrationBlocked(student)
                      ? 'Só depois do primeiro acesso'
                      : 'Sem bloqueio'}
                </strong>
              </p>
              <p>
                Bloqueio manual de novas declarações:{' '}
                <strong>
                  {student.issuanceBlocked ? 'Bloqueadas' : 'Sem bloqueio'}
                </strong>
              </p>
              <div className={styles.actions}>
                {student.accountStatus !== 'active' && (
                  <button
                    className={
                      student.registrationAllowed
                        ? 'ete-button ete-button--secondary'
                        : 'ete-button'
                    }
                    type="button"
                    onClick={() => openAction('REGISTRATION')}
                  >
                    {student.registrationAllowed
                      ? 'Suspender primeiro acesso'
                      : 'Liberar primeiro acesso'}
                  </button>
                )}
                <button
                  className="ete-button ete-button--secondary"
                  type="button"
                  onClick={() => openAction('LOGIN')}
                >
                  {student.loginBlocked
                    ? 'Desbloquear acesso'
                    : 'Bloquear acesso'}
                </button>
                <button
                  className="ete-button ete-button--secondary"
                  type="button"
                  onClick={() => openAction('ISSUANCE')}
                >
                  {student.issuanceBlocked
                    ? 'Desbloquear novas declarações'
                    : 'Bloquear novas declarações'}
                </button>
                <button
                  className="ete-button ete-button--secondary"
                  type="button"
                  onClick={() => setRefresh((n) => n + 1)}
                >
                  Atualizar dados do aluno
                </button>
              </div>
              <h3>Histórico dos bloqueios</h3>
              {detail?.history.length ? (
                <>
                  <ol className={styles.history}>
                    {detail.history.map((h) => (
                      <li key={h.revision}>
                        <strong>{changeLabel(h.kind, h.blocked)}</strong>
                        <p>
                          {time(h.date)} · {h.actor}
                        </p>
                        <p>Motivo: {h.reason}</p>
                      </li>
                    ))}
                  </ol>
                  <p>
                    Página {detail.page} de{' '}
                    {Math.max(1, Math.ceil(detail.total / detail.pageSize))} do
                    histórico.
                  </p>
                  <div className={styles.actions}>
                    <button
                      className="ete-button ete-button--secondary"
                      type="button"
                      disabled={detail.page <= 1}
                      onClick={() => setHistoryPage(detail.page - 1)}
                    >
                      Histórico anterior
                    </button>
                    <button
                      className="ete-button ete-button--secondary"
                      type="button"
                      disabled={detail.page * detail.pageSize >= detail.total}
                      onClick={() => setHistoryPage(detail.page + 1)}
                    >
                      Mais registros
                    </button>
                  </div>
                </>
              ) : (
                <p>Nenhum bloqueio registrado para este aluno.</p>
              )}
            </>
          )}
        </dialog>
      )}
      <dialog
        className={styles.dialog}
        ref={dialog}
        aria-labelledby="student-action-title"
        aria-describedby="student-action-description"
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <h2 id="student-action-title">
          {pending?.kind === 'REGISTRATION'
            ? pending.blocked
              ? 'Suspender primeiro acesso'
              : 'Liberar primeiro acesso'
            : `${pending?.blocked ? 'Bloquear' : 'Desbloquear'} ${kindLabel(pending?.kind ?? 'LOGIN')}`}
        </h2>
        <p className={styles.identity}>{student?.name}</p>
        <p id="student-action-description">
          {pending?.kind === 'REGISTRATION'
            ? pending.blocked
              ? 'O aluno não poderá criar a conta no portal até uma nova liberação.'
              : 'O aluno poderá criar a conta no portal. O primeiro acesso confere a matrícula, o nascimento e, quando houver no cadastro, a filiação.'
            : pending?.kind === 'LOGIN'
              ? pending.blocked
                ? 'O aluno será desconectado e não poderá entrar no portal até o desbloqueio.'
                : 'O aluno poderá entrar novamente com sua senha. As sessões antigas não serão recuperadas.'
              : pending?.blocked
                ? 'O aluno poderá acessar o portal e baixar documentos anteriores, mas não poderá emitir outra declaração.'
                : 'O aluno poderá solicitar novas declarações se a matrícula e os dados estiverem corretos.'}{' '}
          Documentos já emitidos serão preservados.
        </p>
        <form
          noValidate
          onSubmit={save}
          aria-label="Confirmar alteração de bloqueio"
        >
          <label className="declaration-field">
            Motivo
            <textarea
              className="resize-none"
              name="reason"
              required
              minLength={3}
              maxLength={500}
              value={reason}
              disabled={busy || uncertain || conflict}
              onChange={(e) => setReason(e.target.value)}
              {...actionValidation.field('reason')}
            />
          </label>
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              name="confirmed"
              required
              checked={confirmed}
              disabled={busy || uncertain || conflict}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            Conferi o aluno e quero registrar esta alteração.
          </label>
          {actionValidation.error && (
            <p
              className="declaration-feedback request-error"
              role="alert"
              id="students-action-error"
            >
              {actionValidation.error}
            </p>
          )}
          <div className={styles.actions}>
            <button
              className="ete-button ete-button--secondary"
              ref={safe}
              type="button"
              disabled={busy}
              onClick={close}
            >
              {uncertain || conflict ? 'Fechar e consultar situação' : 'Voltar'}
            </button>
            <button
              className="ete-button"
              type="submit"
              disabled={busy || conflict || !actionValidation.ready}
            >
              {busy
                ? 'Registrando…'
                : uncertain
                  ? 'Repetir o mesmo envio'
                  : 'Confirmar alteração'}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
