'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { siteContentOperation } from '@/lib/site-content';
import {
  heroFields,
  initialHero,
  initialPatron,
  initialTimeline,
  parseSiteContent,
  siteContentLimits,
  type HeroField,
  type SiteContent,
  type TimelineEntry,
} from '../../../../../../shared/site-content/site-content';
import {
  contactLinks,
  initialSiteContact,
  siteContactFields,
  type ContactField,
} from '../../../../../../shared/site-content/site-contact';
import styles from './site-editor.module.css';

type EditorState = Awaited<ReturnType<typeof siteContentOperation>>;
type Operation =
  | { operation: 'read' }
  | { operation: 'save'; revision: number; content: SiteContent }
  | { operation: 'publish'; revision: number }
  | { operation: 'restore'; revision: number; version: number };

class EditorRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function requestEditor(input: Operation, signal?: AbortSignal) {
  const response = await fetch('/api/secretaria/site', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new EditorRequestError(
      typeof body?.error === 'string'
        ? body.error
        : 'Não foi possível concluir. Tente novamente.',
      response.status,
    );
  }
  return (await response.json()) as EditorState;
}

const dateFormat = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Recife',
});

export default function SiteEditor() {
  const [state, setState] = useState<EditorState | null>(null);
  const [content, setContent] = useState<SiteContent | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    requestEditor({ operation: 'read' }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setState(result);
        setContent(result.draft.content);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(
            cause instanceof Error
              ? cause.message
              : 'Não foi possível carregar o editor.',
          );
      });
    return () => controller.abort();
  }, []);

  const dirty =
    content &&
    state &&
    JSON.stringify(content) !== JSON.stringify(state.draft.content);
  const hero = content?.hero ?? initialHero;
  const patron = content?.patron ?? initialPatron;
  const timeline = content?.timeline ?? initialTimeline;
  const contact = content?.contact ?? initialSiteContact;
  const editingDisabled = busy || conflict;

  function moveEntry(index: number, offset: number) {
    if (!content) return;
    const entries = [...timeline];
    const target = index + offset;
    [entries[index], entries[target]] = [entries[target], entries[index]];
    setContent({ ...content, timeline: entries });
  }

  async function run(input: Operation, message: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await requestEditor(input);
      setState(result);
      setContent(result.draft.content);
      setConflict(false);
      setNotice(message);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Não foi possível concluir.',
      );
      setConflict(cause instanceof EditorRequestError && cause.status === 409);
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!state || !content) return;
    try {
      const normalized = parseSiteContent(content);
      void run(
        {
          operation: 'save',
          revision: state.draft.revision,
          content: normalized,
        },
        'Rascunho salvo.',
      );
    } catch (cause) {
      setNotice('');
      setError(
        cause instanceof Error
          ? cause.message
          : 'Confira os campos do rascunho.',
      );
    }
  }

  const paragraphLimit = siteContentLimits.paragraphs;

  return (
    <section
      className={styles.editor}
      aria-labelledby="site-editor-title"
      aria-busy={busy}
    >
      <header>
        <h1 id="site-editor-title">Personalização do site</h1>
        <p>Edite o conteúdo do site e confira a prévia antes de publicar.</p>
        <p>
          <Link href="/secretaria/site/midia">Imagens e vídeos do site</Link>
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
      {(!state || conflict) && error && (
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
            )
              void run({ operation: 'read' }, 'Editor atualizado.');
          }}
        >
          Recarregar conteúdo
        </button>
      )}
      {!state || !content ? (
        !error && <p role="status">Carregando conteúdo…</p>
      ) : (
        <>
          <div className={styles.columns}>
            <form onSubmit={save} className={styles.form}>
              <h2>Nome e história</h2>
              <label htmlFor="school-name">Nome da escola</label>
              <input
                id="school-name"
                value={content.schoolName}
                required
                minLength={siteContentLimits.schoolName.min}
                maxLength={siteContentLimits.schoolName.max}
                disabled={busy || conflict}
                onChange={(event) =>
                  setContent({ ...content, schoolName: event.target.value })
                }
              />
              <fieldset className={styles.paragraph}>
                <legend>Abertura do site</legend>
                {(Object.keys(heroFields) as HeroField[]).map((field) => {
                  const { label, max } = heroFields[field];
                  const props = {
                    value: hero[field],
                    required: true,
                    disabled: editingDisabled,
                    maxLength: max,
                    onChange: (
                      event: React.ChangeEvent<
                        HTMLInputElement | HTMLTextAreaElement
                      >,
                    ) =>
                      setContent({
                        ...content,
                        hero: { ...hero, [field]: event.target.value },
                      }),
                  };
                  return (
                    <label key={field}>
                      {label}
                      {field === 'description' ? (
                        <textarea rows={4} {...props} />
                      ) : (
                        <input {...props} />
                      )}
                    </label>
                  );
                })}
              </fieldset>
              <h3>História da escola</h3>
              {content.history.map((paragraph, index) => (
                <div key={index} className={styles.paragraph}>
                  <label htmlFor={`history-${index}`}>
                    Parágrafo {index + 1}
                  </label>
                  <textarea
                    id={`history-${index}`}
                    value={paragraph}
                    required
                    rows={4}
                    maxLength={siteContentLimits.paragraph.max}
                    disabled={busy || conflict}
                    onChange={(event) =>
                      setContent({
                        ...content,
                        history: content.history.map((text, position) =>
                          position === index ? event.target.value : text,
                        ),
                      })
                    }
                  />
                  {content.history.length > paragraphLimit.min && (
                    <button
                      type="button"
                      className="ete-button ete-button--secondary"
                      disabled={busy || conflict}
                      onClick={() =>
                        setContent({
                          ...content,
                          history: content.history.filter(
                            (_, position) => position !== index,
                          ),
                        })
                      }
                    >
                      Remover parágrafo {index + 1}
                    </button>
                  )}
                </div>
              ))}
              <div className={styles.actions}>
                <button
                  type="button"
                  className="ete-button ete-button--secondary"
                  disabled={
                    busy ||
                    conflict ||
                    content.history.length >= paragraphLimit.max
                  }
                  onClick={() =>
                    setContent({
                      ...content,
                      history: [...content.history, ''],
                    })
                  }
                >
                  Adicionar parágrafo
                </button>
              </div>
              <h2>Patrono</h2>
              <label htmlFor="patron-biography">Biografia</label>
              <textarea
                id="patron-biography"
                value={patron.biography}
                required
                rows={4}
                maxLength={siteContentLimits.patron.biography}
                disabled={editingDisabled}
                onChange={(event) =>
                  setContent({
                    ...content,
                    patron: { ...patron, biography: event.target.value },
                  })
                }
              />
              {(
                [
                  ['alt', 'Texto alternativo do retrato'],
                  ['caption', 'Legenda do retrato'],
                ] as const
              ).map(([field, label]) => (
                <label key={field}>
                  {label}
                  <input
                    value={patron[field]}
                    required={field === 'alt'}
                    maxLength={siteContentLimits.patron[field]}
                    disabled={editingDisabled}
                    onChange={(event) =>
                      setContent({
                        ...content,
                        patron: { ...patron, [field]: event.target.value },
                      })
                    }
                  />
                </label>
              ))}
              <h2>Linha do tempo</h2>
              {timeline.map((entry, index) => (
                <fieldset key={index} className={styles.paragraph}>
                  <legend>Marco {index + 1}</legend>
                  {(
                    [
                      ['date', 'Data ou período'],
                      ['title', 'Título'],
                      ['description', 'Texto'],
                    ] satisfies [keyof TimelineEntry, string][]
                  ).map(([field, label]) => {
                    const props = {
                      value: entry[field],
                      required: true,
                      maxLength: siteContentLimits.timeline[field],
                      disabled: editingDisabled,
                      onChange: (
                        event: React.ChangeEvent<
                          HTMLInputElement | HTMLTextAreaElement
                        >,
                      ) => {
                        const value = event.target.value;
                        setContent({
                          ...content,
                          timeline: timeline.map((item, position) =>
                            position === index
                              ? { ...item, [field]: value }
                              : item,
                          ),
                        });
                      },
                    };
                    return (
                      <label key={field}>
                        {label}
                        {field === 'description' ? (
                          <textarea {...props} rows={3} />
                        ) : (
                          <input {...props} />
                        )}
                      </label>
                    );
                  })}
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className="ete-button ete-button--secondary"
                      aria-label={`Subir marco ${index + 1}`}
                      disabled={editingDisabled || index === 0}
                      onClick={() => moveEntry(index, -1)}
                    >
                      Subir
                    </button>
                    <button
                      type="button"
                      className="ete-button ete-button--secondary"
                      aria-label={`Descer marco ${index + 1}`}
                      disabled={
                        editingDisabled || index === timeline.length - 1
                      }
                      onClick={() => moveEntry(index, 1)}
                    >
                      Descer
                    </button>
                    <button
                      type="button"
                      className="ete-button ete-button--secondary"
                      aria-label={`Remover marco ${index + 1}`}
                      disabled={editingDisabled}
                      onClick={() =>
                        setContent({
                          ...content,
                          timeline: timeline.filter(
                            (_, position) => position !== index,
                          ),
                        })
                      }
                    >
                      Remover
                    </button>
                  </div>
                </fieldset>
              ))}
              <div className={styles.actions}>
                <button
                  type="button"
                  className="ete-button ete-button--secondary"
                  disabled={
                    editingDisabled ||
                    timeline.length >= siteContentLimits.timelineEntries
                  }
                  onClick={() =>
                    setContent({
                      ...content,
                      timeline: [
                        ...timeline,
                        { date: '', title: '', description: '' },
                      ],
                    })
                  }
                >
                  Adicionar marco
                </button>
              </div>
              <fieldset className={styles.paragraph}>
                <legend>Localização, contatos e rodapé</legend>
                <p>
                  Use ponto decimal nas coordenadas. Se o link da rota ficar
                  vazio, ele será montado a partir do mapa.
                </p>
                {(Object.keys(siteContactFields) as ContactField[]).map(
                  (field) => {
                    const { label, max, required } = siteContactFields[field];
                    return (
                      <label key={field}>
                        {label}
                        <input
                          value={contact[field]}
                          required={required}
                          maxLength={max}
                          disabled={editingDisabled}
                          onChange={(event) =>
                            setContent({
                              ...content,
                              contact: {
                                ...contact,
                                [field]: event.target.value,
                              },
                            })
                          }
                        />
                      </label>
                    );
                  },
                )}
              </fieldset>
              <div className={styles.actions}>
                <button
                  className="ete-button ete-button--primary"
                  disabled={
                    editingDisabled || (!dirty && state.draft.revision > 0)
                  }
                >
                  Salvar rascunho
                </button>
              </div>
            </form>
            <section
              className={styles.preview}
              aria-labelledby="editor-preview"
            >
              <h2 id="editor-preview">Prévia</h2>
              <p className={styles.previewName}>
                {content.schoolName || 'Nome da escola'}
              </p>
              <section aria-label="Prévia da abertura">
                <h3>
                  {hero.headline}
                  <br />
                  {hero.headlineSecond}
                  <br />
                  {hero.highlight}
                </h3>
                <p>{hero.description}</p>
                <p>
                  {hero.coursesLabel} · {hero.portalLabel}
                </p>
                <p>{hero.caption}</p>
              </section>
              {content.history
                .filter((paragraph) => paragraph.trim())
                .map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              <h3>Patrono</h3>
              <p>{patron.biography}</p>
              {patron.caption && <p>{patron.caption}</p>}
              {timeline.length > 0 && (
                <>
                  <h3>Linha do tempo</h3>
                  <ol>
                    {timeline.map((entry, index) => (
                      <li key={index}>
                        <strong>
                          {entry.date} · {entry.title}
                        </strong>
                        <p>{entry.description}</p>
                      </li>
                    ))}
                  </ol>
                </>
              )}
              <section aria-label="Prévia de localização e contatos">
                <h3>Localização e contatos</h3>
                <p>
                  {contact.address}
                  <br />
                  {contact.locality}
                  <br />
                  CEP {contact.postalCode}
                </p>
                {contact.reference && <p>{contact.reference}</p>}
                <p>
                  Mapa em {contact.latitude}, {contact.longitude}
                </p>
                {contact.routeUrl && <p>Rota {contact.routeUrl}</p>}
                {contact.hours && <p>{contact.hours}</p>}
                {contactLinks(contact).map(({ label }) => (
                  <p key={label}>{label}</p>
                ))}
                {contact.footer && <p>{contact.footer}</p>}
              </section>
              <p className={styles.version}>
                {state.published
                  ? `Versão ${state.published.number} no site`
                  : 'O site mostra o conteúdo inicial.'}
              </p>
              {dirty && <p>Salve o rascunho para publicar as alterações.</p>}
              <button
                type="button"
                className="ete-button ete-button--primary"
                disabled={
                  busy ||
                  conflict ||
                  Boolean(dirty) ||
                  state.draft.revision === 0 ||
                  !state.draft.unpublished
                }
                onClick={() => {
                  if (window.confirm('Publicar este rascunho no site?'))
                    void run(
                      { operation: 'publish', revision: state.draft.revision },
                      'Conteúdo publicado no site.',
                    );
                }}
              >
                Publicar no site
              </button>
            </section>
          </div>
          <section aria-labelledby="editor-history">
            <h2 id="editor-history">Histórico de publicações</h2>
            {state.versions.length === 0 ? (
              <p>Ainda não há versões publicadas neste painel.</p>
            ) : (
              <ul className={styles.history}>
                {state.versions.map((version) => (
                  <li key={version.number}>
                    <div>
                      <strong>
                        Versão {version.number}
                        {version.number === state.published?.number
                          ? ' · atual'
                          : ''}
                      </strong>
                      <p>
                        {dateFormat.format(new Date(version.createdAt))}
                        {version.createdBy ? ` · ${version.createdBy}` : ''}
                        {version.restoredFrom !== null
                          ? ` · restaurada da versão ${version.restoredFrom}`
                          : ''}
                      </p>
                    </div>
                    {version.number !== state.published?.number && (
                      <button
                        type="button"
                        className="ete-button ete-button--secondary"
                        disabled={busy || conflict}
                        onClick={() => {
                          if (
                            window.confirm(
                              `Publicar a versão ${version.number} e substituir o rascunho atual?`,
                            )
                          )
                            void run(
                              {
                                operation: 'restore',
                                revision: state.draft.revision,
                                version: version.number,
                              },
                              'Versão restaurada e publicada.',
                            );
                        }}
                      >
                        Restaurar versão {version.number}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </section>
  );
}
