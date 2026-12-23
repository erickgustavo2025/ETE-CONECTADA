'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { siteContentOperation } from '@/lib/site-content';
import type { MediaItemState } from '@/lib/media-library';
import { parseSiteContent } from '../../../../../../../shared/site-content/site-content';
import {
  courseLimits,
  courseStageCount,
  courseStageLabel,
  cursos,
  courseSymbols,
  initialCourse,
  publishedCourses,
  type Curso,
  type CourseEdit,
  type SiteCourses,
} from '../../../../../../../shared/site-content/site-courses';
import {
  CardGrid,
  CourseCard,
} from '../../../../../../../shared/site-content/site-cards';
import { useConfirm } from '@/components/confirm-dialog';
import styles from '../midia/media-library.module.css';
import preview from '../site-preview.module.css';
import { libraryImage, libraryPhotos } from '../library-preview';
import { PhotoPicker } from '../photo-picker';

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
  const { ask, confirmation } = useConfirm();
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
            onClick={async () => {
              if (
                !dirty ||
                (await ask({
                  title: 'Descartar suas alterações?',
                  message:
                    'A versão mais recente será carregada no lugar do que você editou.',
                  action: 'Descartar e recarregar',
                  danger: true,
                }))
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
      {confirmation}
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
                definition={curso}
                course={courses[curso.slug]}
                photos={photos}
                disabled={busy || stale}
                onChange={(change) => update(curso.slug, change)}
              />
              <CoursePreview
                definition={curso}
                course={courses[curso.slug]}
                photos={photos}
              />
            </details>
          ))}
          <p className={styles.help}>
            {state.draft.unpublished
              ? 'O rascunho tem mudanças que o site ainda não mostra. Publicar envia todo o rascunho do site, inclusive as outras partes do editor.'
              : state.draft.revision === 0
                ? 'Nenhum rascunho salvo. O site já mostra este conteúdo.'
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
  definition,
  course,
  photos,
  disabled,
  onChange,
}: {
  definition: Curso;
  course: CourseEdit;
  photos: MediaItemState[];
  disabled: boolean;
  onChange: (change: Partial<CourseEdit>) => void;
}) {
  const id = (field: string) => `${definition.slug}-${field}`;
  const logos = photos.filter((photo) => photo.public && !photo.removed);
  const logo = logos.find((photo) => photo.id === course.simboloMediaId);
  const stages = Array.from(
    { length: courseStageCount(definition) },
    (_, index) => course.ementas?.[index] ?? '',
  );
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
      <PhotoPicker
        name={course.nome}
        chosen={course.fotos}
        photos={photos}
        max={courseLimits.fotos}
        disabled={disabled}
        onChange={(fotos) => onChange({ fotos })}
      />
      <label htmlFor={id('simbolo')}>Símbolo do curso (opcional)</label>
      <select
        id={id('simbolo')}
        value={course.simboloMediaId ?? ''}
        disabled={disabled}
        onChange={(event) =>
          onChange({ simboloMediaId: event.target.value || undefined })
        }
      >
        <option value="">Usar símbolo original</option>
        {course.simboloMediaId && !logo && (
          <option value={course.simboloMediaId} disabled>
            Símbolo selecionado indisponível
          </option>
        )}
        {logos.map((photo) => (
          <option key={photo.id} value={photo.id}>
            {photo.title}
          </option>
        ))}
      </select>
      {logo && (
        <img
          src={`/api/secretaria/midia/${logo.versionId}`}
          alt={logo.altText}
          width={80}
          height={80}
        />
      )}
      <fieldset className={styles.form} disabled={disabled}>
        <legend>Ementas (opcional)</legend>
        {stages.map((stage, index) => (
          <label key={index}>
            {courseStageLabel(definition.modalidade, index + 1)}
            <textarea
              rows={3}
              value={stage}
              maxLength={courseLimits.ementa}
              onChange={(event) => {
                const ementas = [...stages];
                ementas[index] = event.target.value;
                onChange({ ementas });
              }}
            />
          </label>
        ))}
        <label>
          Link HTTPS do documento oficial (opcional)
          <input
            type="url"
            value={course.documentoUrl ?? ''}
            maxLength={courseLimits.documentoUrl}
            onChange={(event) =>
              onChange({ documentoUrl: event.target.value || undefined })
            }
          />
        </label>
      </fieldset>
    </div>
  );
}

// O curso como o site vai mostrar, com o mesmo cartão: fotos na ordem
// escolhida e com o mesmo recorte, símbolo, ementas e documento.
function CoursePreview({
  definition,
  course,
  photos,
}: {
  definition: Curso;
  course: CourseEdit;
  photos: MediaItemState[];
}) {
  const published = publishedCourses({
    [definition.slug]: {
      ...course,
      aprende: course.aprende.map((item) => item.trim()).filter(Boolean),
    },
  }).find((item) => item.slug === definition.slug)!;
  const logo = libraryImage(course.simboloMediaId, photos);
  const original = courseSymbols[definition.sigla];
  return (
    <section
      className={preview.frame}
      aria-label={`Prévia de ${course.nome || definition.nome} no site`}
    >
      <h3>Como fica no site</h3>
      <CardGrid>
        <CourseCard
          course={published}
          photos={libraryPhotos(course.fotos, photos)}
          symbol={
            logo ? (
              <img src={logo.src} alt={logo.alt} />
            ) : original ? (
              <img src={original} alt="" />
            ) : (
              definition.sigla
            )
          }
        />
      </CardGrid>
      <p>Fotos privadas ou removidas da biblioteca não aparecem no site.</p>
    </section>
  );
}
