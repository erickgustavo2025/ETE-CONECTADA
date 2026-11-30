'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { siteContentOperation } from '@/lib/site-content';
import type { MediaItemState } from '@/lib/media-library';
import {
  courseCatalogue,
  courseLimits,
  initialCourses,
  parseSiteContent,
  type SiteCourse,
} from '../../../../../../../shared/site-content/site-content';
import styles from '../midia/media-library.module.css';

// EC-148: a secretaria edita o texto dos cinco cursos e escolhe fotos da
// biblioteca. Usa o mesmo rascunho e a mesma publicação do conteúdo do site.
type EditorState = Awaited<ReturnType<typeof siteContentOperation>>;

class EditorError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function post<T>(url: string, body: object) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new EditorError(
      typeof data?.error === 'string'
        ? data.error
        : 'Não foi possível concluir. Tente novamente.',
      response.status,
    );
  return data as T;
}

const site = (body: object) => post<EditorState>('/api/secretaria/site', body);
const label = (slug: string) => {
  const base = courseCatalogue.find((c) => c.slug === slug)!;
  return `${base.mode === 'INTEGRADO' ? 'Integrado' : 'Subsequente'} · ${base.code}`;
};
const message = (cause: unknown) =>
  cause instanceof Error ? cause.message : 'Não foi possível concluir.';

export default function CoursesEditor() {
  const [state, setState] = useState<EditorState | null>(null);
  const [courses, setCourses] = useState<SiteCourse[] | null>(null);
  const [photos, setPhotos] = useState<MediaItemState[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [stale, setStale] = useState(false);

  function load(result: EditorState) {
    setState(result);
    setCourses(structuredClone(result.draft.content.courses ?? initialCourses));
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      site({ operation: 'read' }),
      post<{ items: MediaItemState[] }>('/api/secretaria/midia', {
        operation: 'list',
      }),
    ])
      .then(([result, library]) => {
        if (!active) return;
        load(result);
        setPhotos(library.items.filter((item) => item.image));
      })
      .catch((cause) => active && setError(message(cause)));
    return () => {
      active = false;
    };
  }, []);

  const saved = state?.draft.content.courses ?? initialCourses;
  const dirty = !!courses && JSON.stringify(courses) !== JSON.stringify(saved);

  async function run(body: () => object, done: string, keepCourses = false) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await site(body());
      if (keepCourses) setState(result);
      else load(result);
      setNotice(done);
    } catch (cause) {
      if (cause instanceof EditorError && cause.status === 409) setStale(true);
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!state || !courses) return;
    try {
      // Mesmas regras do portal, antes de enviar.
      const content = parseSiteContent({ ...state.draft.content, courses });
      void run(
        () => ({
          operation: 'save',
          revision: state.draft.revision,
          content,
        }),
        'Rascunho salvo. Publique para o site mostrar.',
      );
    } catch (cause) {
      setError(message(cause));
    }
  }

  const update = (index: number, change: Partial<SiteCourse>) =>
    setCourses((list) =>
      list!.map((course, i) =>
        i === index ? { ...course, ...change } : course,
      ),
    );

  return (
    <section
      className={styles.library}
      aria-labelledby="courses-title"
      aria-busy={busy}
    >
      <header>
        <h1 id="courses-title">Cursos do site</h1>
        <p>
          Edite o que o site conta sobre cada curso e escolha fotos da{' '}
          <Link href="/secretaria/site/midia">biblioteca</Link>. Salve o
          rascunho e publique quando estiver pronto.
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
      {stale && (
        <div className={styles.actions}>
          <button
            type="button"
            className="ete-button ete-button--secondary"
            disabled={busy}
            onClick={() => {
              if (
                !dirty ||
                window.confirm(
                  'Descartar suas alterações e carregar a versão mais recente?',
                )
              ) {
                setStale(false);
                void run(() => ({ operation: 'read' }), 'Cursos atualizados.');
              }
            }}
          >
            Recarregar cursos
          </button>
        </div>
      )}
      {!state || !courses ? (
        !error && <p role="status">Carregando os cursos…</p>
      ) : (
        <form onSubmit={save} className={styles.form}>
          {courses.map((course, index) => (
            <details
              key={course.slug}
              className={styles.panel}
              open={index === 0}
            >
              <summary>
                <strong>{course.name}</strong> ({label(course.slug)})
              </summary>
              <CourseFields
                course={course}
                photos={photos}
                disabled={busy || stale}
                onChange={(change) => update(index, change)}
              />
            </details>
          ))}
          <p className={styles.help}>
            {state.draft.unpublished
              ? 'O rascunho tem mudanças que o site ainda não mostra. Publicar envia todo o rascunho do site, inclusive nome e história.'
              : 'O site mostra o rascunho salvo.'}
          </p>
          <div className={styles.actions}>
            <button
              type="submit"
              className="ete-button"
              disabled={busy || stale || !dirty}
            >
              Salvar rascunho
            </button>
            <button
              type="button"
              className="ete-button ete-button--secondary"
              disabled={busy || stale || dirty || !state.draft.unpublished}
              onClick={() =>
                void run(
                  () => ({
                    operation: 'publish',
                    revision: state.draft.revision,
                  }),
                  'Publicado. O site mostra os cursos em até um minuto.',
                )
              }
            >
              Publicar no site
            </button>
          </div>
          {dirty && (
            <p className={styles.help}>Salve o rascunho antes de publicar.</p>
          )}
        </form>
      )}
    </section>
  );
}

function CourseFields({
  course,
  photos,
  disabled,
  onChange,
}: {
  course: SiteCourse;
  photos: MediaItemState[];
  disabled: boolean;
  onChange: (change: Partial<SiteCourse>) => void;
}) {
  const id = (field: string) => `${course.slug}-${field}`;
  const input = (
    field: 'name' | 'shift' | 'schedule' | 'duration',
    title: string,
  ) => (
    <>
      <label htmlFor={id(field)}>{title}</label>
      <input
        id={id(field)}
        value={course[field]}
        required
        minLength={courseLimits[field].min}
        maxLength={courseLimits[field].max}
        disabled={disabled}
        onChange={(e) => onChange({ [field]: e.target.value })}
      />
    </>
  );
  const chosen = course.photos;
  const missing = chosen.filter((p) => !photos.some((photo) => photo.id === p));
  return (
    <div className={styles.form}>
      {input('name', 'Nome do curso')}
      <label htmlFor={id('summary')}>Resumo</label>
      <textarea
        id={id('summary')}
        value={course.summary}
        required
        rows={3}
        maxLength={courseLimits.summary.max}
        disabled={disabled}
        onChange={(e) => onChange({ summary: e.target.value })}
      />
      {input('shift', 'Turno')}
      {input('schedule', 'Horário')}
      {input('duration', 'Duração')}
      <label htmlFor={id('seats')}>Vagas (opcional)</label>
      <input
        id={id('seats')}
        value={course.seats ?? ''}
        maxLength={courseLimits.seats.max}
        disabled={disabled}
        onChange={(e) => onChange({ seats: e.target.value || null })}
      />
      <label htmlFor={id('learn')}>O que se aprende</label>
      <textarea
        id={id('learn')}
        value={course.learn.join('\n')}
        required
        rows={6}
        disabled={disabled}
        aria-describedby={id('learn-help')}
        onChange={(e) => onChange({ learn: e.target.value.split('\n') })}
        onBlur={(e) =>
          onChange({
            learn: e.target.value
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean),
          })
        }
      />
      <p id={id('learn-help')} className={styles.help}>
        Um item por linha, de {courseLimits.learn.min} a{' '}
        {courseLimits.learn.max} itens.
      </p>
      <label htmlFor={id('careers')}>Onde atuar</label>
      <textarea
        id={id('careers')}
        value={course.careers}
        required
        rows={3}
        maxLength={courseLimits.careers.max}
        disabled={disabled}
        onChange={(e) => onChange({ careers: e.target.value })}
      />
      <fieldset className={styles.form} disabled={disabled}>
        <legend>
          Fotos ({chosen.length} de {courseLimits.photos.max})
        </legend>
        {missing.length > 0 && (
          <div className={styles.error}>
            <p>
              {missing.length === 1
                ? 'Uma foto escolhida saiu da biblioteca.'
                : `${missing.length} fotos escolhidas saíram da biblioteca.`}
            </p>
            <button
              type="button"
              className="ete-button ete-button--secondary"
              onClick={() =>
                onChange({ photos: chosen.filter((p) => !missing.includes(p)) })
              }
            >
              Tirar do curso
            </button>
          </div>
        )}
        {photos.length === 0 ? (
          <p className={styles.help}>
            Nenhuma foto na biblioteca ainda.{' '}
            <Link href="/secretaria/site/midia">Adicionar fotos</Link>
          </p>
        ) : (
          <ul className={styles.grid} aria-label={`Fotos de ${course.name}`}>
            {photos.map((photo) => {
              const position = chosen.indexOf(photo.id);
              const full = chosen.length >= courseLimits.photos.max;
              return (
                <li key={photo.id} className={styles.card}>
                  <img
                    src={`/api/secretaria/midia/${photo.versionId}`}
                    alt={photo.altText}
                    loading="lazy"
                  />
                  <label className={styles.check}>
                    <input
                      type="checkbox"
                      checked={position >= 0}
                      disabled={position < 0 && (full || !photo.public)}
                      onChange={(e) =>
                        onChange({
                          photos: e.target.checked
                            ? [...chosen, photo.id]
                            : chosen.filter((p) => p !== photo.id),
                        })
                      }
                    />
                    {position >= 0
                      ? `Foto ${position + 1}: ${photo.title}`
                      : photo.title}
                  </label>
                  {!photo.public && (
                    <p className={styles.help}>
                      Fora do site. Libere na biblioteca para usar.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>
    </div>
  );
}
