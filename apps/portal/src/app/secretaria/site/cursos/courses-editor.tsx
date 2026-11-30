'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { siteContentOperation } from '@/lib/site-content';
import type { MediaItemState } from '@/lib/media-library';
import { parseSiteContent } from '../../../../../../../shared/site-content/site-content';
import {
  courseLimits,
  cursos,
  initialCourse,
  type CourseEdit,
  type SiteCourses,
} from '../../../../../../../shared/site-content/site-courses';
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
const message = (cause: unknown) =>
  cause instanceof Error ? cause.message : 'Não foi possível concluir.';

// Os cinco cursos com o que já foi editado ou, sem edição, o texto do site.
const allCourses = (edits?: SiteCourses): SiteCourses =>
  Object.fromEntries(
    cursos.map((curso) => [
      curso.slug,
      edits?.[curso.slug] ?? initialCourse(curso),
    ]),
  );

export default function CoursesEditor() {
  const [state, setState] = useState<EditorState | null>(null);
  const [courses, setCourses] = useState<SiteCourses | null>(null);
  const [photos, setPhotos] = useState<MediaItemState[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [stale, setStale] = useState(false);

  function load(result: EditorState) {
    setState(result);
    setCourses(structuredClone(allCourses(result.draft.content.cursos)));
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

  const dirty =
    !!courses &&
    !!state &&
    JSON.stringify(courses) !==
      JSON.stringify(allCourses(state.draft.content.cursos));

  async function run(body: () => object, done: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      load(await site(body()));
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
      const content = parseSiteContent({
        ...state.draft.content,
        cursos: courses,
      });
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

  const update = (slug: string, change: Partial<CourseEdit>) =>
    setCourses((all) => ({ ...all!, [slug]: { ...all![slug], ...change } }));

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
          {cursos.map((curso, index) => (
            <details
              key={curso.slug}
              className={styles.panel}
              open={index === 0}
            >
              <summary>
                <strong>{courses[curso.slug].nome}</strong> (
                {curso.modalidade === 'INTEGRADO' ? 'Integrado' : 'Subsequente'}{' '}
                · {curso.sigla})
              </summary>
              <CourseFields
                slug={curso.slug}
                course={courses[curso.slug]}
                photos={photos}
                disabled={busy || stale}
                onChange={(change) => update(curso.slug, change)}
              />
            </details>
          ))}
          <p className={styles.help}>
            {state.draft.unpublished
              ? 'O rascunho tem mudanças que o site ainda não mostra. Publicar envia todo o rascunho do site, inclusive as outras partes do editor.'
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
  slug,
  course,
  photos,
  disabled,
  onChange,
}: {
  slug: string;
  course: CourseEdit;
  photos: MediaItemState[];
  disabled: boolean;
  onChange: (change: Partial<CourseEdit>) => void;
}) {
  const id = (field: string) => `${slug}-${field}`;
  const input = (
    field: 'nome' | 'turno' | 'horario' | 'duracao' | 'vagas',
    title: string,
    required = true,
  ) => (
    <>
      <label htmlFor={id(field)}>{title}</label>
      <input
        id={id(field)}
        value={course[field]}
        required={required}
        maxLength={courseLimits[field]}
        disabled={disabled}
        onChange={(e) => onChange({ [field]: e.target.value })}
      />
    </>
  );
  const chosen = course.fotos;
  const missing = chosen.filter((p) => !photos.some((photo) => photo.id === p));
  return (
    <div className={styles.form}>
      {input('nome', 'Nome do curso')}
      <label htmlFor={id('resumo')}>Resumo</label>
      <textarea
        id={id('resumo')}
        value={course.resumo}
        required
        rows={3}
        maxLength={courseLimits.resumo}
        disabled={disabled}
        onChange={(e) => onChange({ resumo: e.target.value })}
      />
      {input('turno', 'Turno')}
      {input('horario', 'Horário')}
      {input('duracao', 'Duração')}
      {input('vagas', 'Vagas (opcional)', false)}
      <label htmlFor={id('aprende')}>O que se aprende</label>
      <textarea
        id={id('aprende')}
        value={course.aprende.join('\n')}
        required
        rows={6}
        disabled={disabled}
        aria-describedby={id('aprende-help')}
        onChange={(e) => onChange({ aprende: e.target.value.split('\n') })}
        onBlur={(e) =>
          onChange({
            aprende: e.target.value
              .split('\n')
              .map((line) => line.trim())
              .filter(Boolean),
          })
        }
      />
      <p id={id('aprende-help')} className={styles.help}>
        Um item por linha, até {courseLimits.aprende} itens.
      </p>
      <label htmlFor={id('atuacao')}>Onde atuar</label>
      <textarea
        id={id('atuacao')}
        value={course.atuacao}
        required
        rows={3}
        maxLength={courseLimits.atuacao}
        disabled={disabled}
        onChange={(e) => onChange({ atuacao: e.target.value })}
      />
      <fieldset className={styles.form} disabled={disabled}>
        <legend>
          Fotos ({chosen.length} de {courseLimits.fotos})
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
                onChange({ fotos: chosen.filter((p) => !missing.includes(p)) })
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
          <ul className={styles.grid} aria-label={`Fotos de ${course.nome}`}>
            {photos.map((photo) => {
              const position = chosen.indexOf(photo.id);
              const full = chosen.length >= courseLimits.fotos;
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
                          fotos: e.target.checked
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
