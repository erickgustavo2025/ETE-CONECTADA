'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  auditCategories,
  type AuditCategory,
  type AuditPage,
} from '@/lib/audit-history-input';
import { useClientReady } from './use-client-ready';
import styles from './document-registry.module.css';
import history from './audit-history.module.css';

const categoryLabel: Record<AuditCategory, string> = {
  ACESSO: 'Acesso',
  MATRICULA: 'Matrícula',
  IMPORTACAO: 'Importação',
  CALENDARIO: 'Calendário',
  DECLARACAO: 'Declaração',
};
const actionLabel: Record<string, string> = {
  PASSWORD_CHANGED: 'Senha alterada pela pessoa titular',
  EMAIL_CHANGED: 'E-mail alterado pela pessoa titular',
  STAFF_INVITED: 'Convite de acesso à secretaria emitido',
  STAFF_REVOKED: 'Acesso à secretaria retirado',
  LOGIN_BLOCK: 'Acesso ao portal bloqueado',
  LOGIN_UNBLOCK: 'Acesso ao portal restabelecido',
  REGISTRATION_BLOCK: 'Primeiro acesso suspenso',
  REGISTRATION_UNBLOCK: 'Primeiro acesso liberado',
  ISSUANCE_BLOCK: 'Novas declarações bloqueadas',
  ISSUANCE_UNBLOCK: 'Novas declarações liberadas',
  PROGRESSION: 'Passagem de etapa',
  CONTINUITY: 'Vigência mantida até a próxima etapa',
  REPEAT: 'Repetência registrada',
  RESUME: 'Acompanhamento retomado',
  OVERRIDE: 'Exceção de atendimento registrada',
  TRANSFER: 'Mudança de turma',
  END: 'Matrícula encerrada',
  REOPEN: 'Matrícula reaberta',
  ENABLE: 'Matrícula liberada',
  METADATA_CHANGE: 'Dados da matrícula atualizados',
  IDENTITY_REVIEW: 'Identidade conferida na importação',
  CALENDAR_PROGRESSION: 'Etapa atualizada pelo calendário',
  CALENDAR_BINDING: 'Matrícula vinculada ao calendário',
  CALENDAR_HOLD: 'Passagem pelo calendário suspensa',
  CLASS_CREATED: 'Turma cadastrada',
  MANUAL_ENROLLMENT: 'Aluno vinculado à turma',
  CALENDAR_CHANGE: 'Versão do calendário registrada',
  ISSUED: 'Declaração emitida',
  DRAFTED: 'Declaração preparada',
  CANCELLED: 'Declaração cancelada',
  SUPERSEDED: 'Declaração substituída',
};
const initial = {
  aluno: '',
  responsavel: '',
  categoria: '',
  inicio: '',
  fim: '',
  pagina: '1',
};
const dateTime = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Recife',
});
function formatTime(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.valueOf())
    ? dateTime.format(date)
    : 'Data indisponível';
}

const hour = new Intl.DateTimeFormat('pt-BR', {
  timeStyle: 'short',
  timeZone: 'America/Recife',
});
function formatHour(value: AuditPage['events'][number]['at']) {
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) ? hour.format(date) : '';
}

// Datas no fuso da escola, no formato do campo de data (aaaa-mm-dd).
const isoDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Recife',
});
function recifeDay(offset: number) {
  return isoDay.format(new Date(Date.now() + offset * 86_400_000));
}
// A lista chega da ação mais nova para a mais antiga; cada dia vira um grupo.
function groupByDay(events: AuditPage['events']) {
  const groups: { day: string; events: AuditPage['events'] }[] = [];
  for (const event of events) {
    const date = new Date(event.at);
    const day = Number.isFinite(date.valueOf()) ? isoDay.format(date) : '';
    const last = groups.at(-1);
    if (last?.day === day) last.events.push(event);
    else groups.push({ day, events: [event] });
  }
  return groups;
}
const longDay = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
function dayLabel(day: string) {
  if (!day) return 'Data indisponível';
  if (day === recifeDay(0)) return 'Hoje';
  if (day === recifeDay(-1)) return 'Ontem';
  const label = longDay.format(new Date(day + 'T00:00:00Z'));
  return label[0].toLocaleUpperCase('pt-BR') + label.slice(1);
}
const categoryIcon: Record<AuditCategory, string> = {
  ACESSO:
    'M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2M8 11V7a4 4 0 0 1 8 0v4',
  MATRICULA: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0',
  IMPORTACAO: 'M12 16V5M7 10l5-5 5 5M4 16v3h16v-3',
  CALENDARIO:
    'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M3 10h18M8 3v4M16 3v4',
  DECLARACAO: 'M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h6',
};
function CategoryIcon({ category }: { category: AuditCategory }) {
  return (
    <svg
      aria-hidden="true"
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={categoryIcon[category]} />
    </svg>
  );
}
const quickRanges: [string, number][] = [
  ['Hoje', 0],
  ['Últimos 7 dias', 6],
  ['Últimos 30 dias', 29],
];

export function AuditHistory() {
  const ready = useClientReady();
  const [filters, setFilters] = useState(initial);
  const [submitted, setSubmitted] = useState(initial);
  const [result, setResult] = useState<AuditPage | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/secretaria/historico', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          cache: 'no-store',
          body: JSON.stringify(submitted),
          signal: controller.signal,
        });
        const body = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok)
          setError(body.error ?? 'Não foi possível consultar o histórico.');
        else setResult(body);
      } catch {
        if (!controller.signal.aborted)
          setError('Sem conexão com o histórico. Tente novamente.');
      } finally {
        if (!controller.signal.aborted) setPending(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [submitted]);

  function search(next: typeof initial) {
    setPending(true);
    setError('');
    setResult(null);
    setSubmitted({ ...next });
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    search({ ...filters, pagina: '1' });
  }
  const page = Number(submitted.pagina);
  const activeFilters = [
    filters.responsavel,
    filters.categoria,
    filters.inicio,
    filters.fim,
  ].filter(Boolean).length;

  return (
    <section className="document-page" aria-labelledby="audit-title">
      <h1 id="audit-title">Histórico de ações</h1>
      <p>Consulte quando uma ação aconteceu e quem foi responsável.</p>
      <form onSubmit={submit} aria-label="Filtrar histórico">
        <fieldset disabled={!ready || pending} className={history.filters}>
          <label className="declaration-field">
            Nome ou matrícula do aluno
            <input
              type="search"
              maxLength={100}
              value={filters.aluno}
              onChange={(event) =>
                setFilters({ ...filters, aluno: event.target.value })
              }
            />
          </label>
          <div
            className={history.quick}
            role="group"
            aria-label="Períodos rápidos"
          >
            {quickRanges.map(([label, days]) => {
              const active =
                submitted.inicio === recifeDay(-days) &&
                submitted.fim === recifeDay(0);
              return (
                <button
                  key={label}
                  type="button"
                  className="ete-button ete-button--secondary"
                  aria-pressed={active}
                  onClick={() => {
                    // Tocar de novo no período escolhido tira o filtro.
                    const next = {
                      ...filters,
                      inicio: active ? '' : recifeDay(-days),
                      fim: active ? '' : recifeDay(0),
                      pagina: '1',
                    };
                    setFilters(next);
                    search(next);
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <details className={history.more}>
            <summary>
              Mais filtros
              {activeFilters > 0 && (
                <span className={history.count}>
                  {activeFilters === 1 ? '1 em uso' : `${activeFilters} em uso`}
                </span>
              )}
            </summary>
            <div className={styles.filters}>
              <label className="declaration-field">
                Categoria
                <select
                  value={filters.categoria}
                  onChange={(event) =>
                    setFilters({ ...filters, categoria: event.target.value })
                  }
                >
                  <option value="">Todas as categorias</option>
                  {auditCategories.map((category) => (
                    <option key={category} value={category}>
                      {categoryLabel[category]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="declaration-field">
                Responsável
                <input
                  type="search"
                  maxLength={100}
                  value={filters.responsavel}
                  onChange={(event) =>
                    setFilters({ ...filters, responsavel: event.target.value })
                  }
                />
              </label>
              <label className="declaration-field">
                Data inicial
                <input
                  type="date"
                  value={filters.inicio}
                  max={filters.fim || undefined}
                  onChange={(event) =>
                    setFilters({ ...filters, inicio: event.target.value })
                  }
                />
              </label>
              <label className="declaration-field">
                Data final
                <input
                  type="date"
                  value={filters.fim}
                  min={filters.inicio || undefined}
                  onChange={(event) =>
                    setFilters({ ...filters, fim: event.target.value })
                  }
                />
              </label>
            </div>
          </details>
          <div className={history.actions}>
            <button type="submit" className="ete-button">
              Buscar
            </button>
            <button
              type="button"
              className="ete-button ete-button--secondary"
              onClick={() => {
                setFilters(initial);
                search(initial);
              }}
            >
              Limpar filtros
            </button>
          </div>
        </fieldset>
      </form>
      <div role="status">
        {pending && <p>Consultando histórico…</p>}
        {result && !result.events.length && (
          <p>Nenhuma ação encontrada. Ajuste os filtros e busque novamente.</p>
        )}
      </div>
      {error && (
        <div className="document-notice" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="ete-button ete-button--secondary"
            onClick={() => search(submitted)}
          >
            Tentar novamente
          </button>
        </div>
      )}
      {result && (
        <>
          <ol className={history.days} aria-label="Ações registradas">
            {groupByDay(result.events).map((group) => (
              <li key={group.day}>
                <h2 className={history.day}>{dayLabel(group.day)}</h2>
                <ol className={history.events}>
                  {group.events.map((event) => (
                    <li
                      className={history.event}
                      key={`${event.category}:${event.id}:${event.action}`}
                    >
                      <span
                        className={history.icon}
                        data-category={event.category}
                        title={categoryLabel[event.category]}
                      >
                        <CategoryIcon category={event.category} />
                      </span>
                      <div>
                        <div className={history.head}>
                          <h3>
                            {actionLabel[event.action] ?? 'Ação registrada'}
                          </h3>
                          <time dateTime={String(event.at)}>
                            {formatHour(event.at)}
                          </time>
                        </div>
                        <p>
                          {[
                            event.student,
                            event.registration
                              ? `Matrícula ${event.registration}`
                              : null,
                            event.subject,
                          ]
                            .filter(Boolean)
                            .join(' · ') || categoryLabel[event.category]}
                        </p>
                        <p className={history.actor}>
                          {event.automatic
                            ? 'Execução automática.'
                            : event.actor
                              ? `Responsável: ${event.actor}`
                              : 'Responsável indisponível.'}
                          {event.automatic && event.confirmedAt && (
                            <>
                              {' '}
                              Confirmação anterior{' '}
                              {event.confirmedBy
                                ? `por ${event.confirmedBy} `
                                : ''}
                              em {formatTime(event.confirmedAt)}.
                            </>
                          )}
                        </p>
                        {event.reason && (
                          <p className={history.reason}>{event.reason}</p>
                        )}
                        <details className={history.reference}>
                          <summary>Referência do registro</summary>
                          <p>Registro {event.id}</p>
                          {event.operation !== event.id && (
                            <p>Operação {event.operation}</p>
                          )}
                          {event.correctsEventId && (
                            <p>Corrige o registro {event.correctsEventId}.</p>
                          )}
                        </details>
                      </div>
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ol>
          {(page > 1 || result.hasNext) && (
            <nav aria-label="Páginas do histórico" className={history.pages}>
              <button
                type="button"
                className="ete-button ete-button--secondary"
                disabled={page <= 1}
                onClick={() =>
                  search({ ...submitted, pagina: String(page - 1) })
                }
              >
                Página anterior
              </button>
              <span>Página {page}</span>
              <button
                type="button"
                className="ete-button ete-button--secondary"
                disabled={!result.hasNext || page >= 999}
                onClick={() =>
                  search({ ...submitted, pagina: String(page + 1) })
                }
              >
                Próxima página
              </button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
