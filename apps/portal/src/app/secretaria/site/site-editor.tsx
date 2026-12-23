'use client';

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from 'react';
import { flushSync } from 'react-dom';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import type { siteContentOperation } from '@/lib/site-content';
import {
  SchoolNumber,
  SchoolNumbersBand,
} from '../../../../../../shared/site-content/school-numbers';
import { SpaceCard } from '../../../../../../shared/site-content/space-card';
import { SpaceDetail } from '../../../../../../shared/site-content/space-detail';
import { StructureIcon } from '../../../../../../shared/site-content/structure-icons';
import { SchoolHero } from '../../../../../../shared/site-content/school-hero';
import { SchoolAbout } from '../../../../../../shared/site-content/school-about';
import { SchoolLocation } from '../../../../../../shared/site-content/school-location';
import { SchoolTimeline } from '../../../../../../shared/site-content/school-timeline';
import type { MediaItemState } from '@/lib/media-library';
import {
  heroFields,
  initialNumbers,
  matriculasDeReferencia,
  patronName,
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
  contactMap,
  initialSiteContact,
  siteContactFields,
  type ContactField,
} from '../../../../../../shared/site-content/site-contact';
import {
  estrutura,
  initialSpace,
  spaceLimits,
  type SpaceEdit,
} from '../../../../../../shared/site-content/site-spaces';
import { useConfirm } from '@/components/confirm-dialog';
import styles from './site-editor.module.css';
import SiteMaintenancePanel from './site-maintenance-panel';
import LibraryImagePicker from './portrait-picker';
import IdentityMediaFields from './identity-media-fields';
import SpaceMediaFields from './space-media-fields';
import { libraryFile, libraryPhotos, libraryVideo } from './library-preview';

const LocationPicker = dynamic(() => import('./location-picker'), {
  ssr: false,
  loading: () => <p role="status">Carregando seletor de localização…</p>,
});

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
  const { ask, confirmation } = useConfirm();
  const [state, setState] = useState<EditorState | null>(null);
  const [content, setContent] = useState<SiteContent | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [spaceIndex, setSpaceIndex] = useState(0);
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const timelineFocus = useRef<string | null>(null);
  // No celular, formulário e prévia se alternam; em tela larga ficam lado a lado.
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit');
  const columnsRef = useRef<HTMLDivElement>(null);
  const viewSwitchRef = useRef<HTMLDivElement>(null);
  const scrollAfterSwitch = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const previewRef = useRef<HTMLElement>(null);
  // Biblioteca com a versão atual de cada item, para a prévia mostrar as
  // mesmas fotos e vídeos do site.
  const [library, setLibrary] = useState<MediaItemState[]>([]);
  const [previewLink, setPreviewLink] = useState<string | null>(null);
  const libraryImages = useMemo(
    () =>
      Object.fromEntries(
        library
          .filter(
            (item) => item.kind === 'IMAGE' && item.public && !item.removed,
          )
          .map((item) => [item.id, libraryFile(item)]),
      ),
    [library],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/secretaria/midia', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operation: 'list' }),
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : { items: [] }))
      .then(({ items }: { items?: MediaItemState[] }) => {
        if (controller.signal.aborted || !Array.isArray(items)) return;
        setLibrary(items);
      })
      .catch(() => {
        // Sem a lista, a prévia mostra a marca no lugar da foto.
      });
    return () => controller.abort();
  }, []);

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
  // Saída já confirmada por um link: o aviso do navegador não repete a pergunta.
  const leaveConfirmed = useRef(false);
  useEffect(() => {
    if (!dirty) return;
    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      if (leaveConfirmed.current) return;
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [dirty]);

  // Qualquer link que saia do editor (menu da secretaria, "Página inicial",
  // atalhos do topo) pede confirmação enquanto houver alterações por salvar.
  // O beforeunload só cobre recarregar ou fechar a aba; a navegação interna
  // do Next.js não passa por ele.
  useEffect(() => {
    if (!dirty) return;
    let answered = false;
    function confirmLeaving(event: globalThis.MouseEvent) {
      if (
        answered ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = (event.target as Element | null)?.closest?.('a[href]');
      if (!(link instanceof HTMLAnchorElement)) return;
      if (link.target && link.target !== '_self') return;
      if (link.hasAttribute('download')) return;
      const destination = new URL(link.href, location.href);
      if (
        destination.origin === location.origin &&
        destination.pathname === location.pathname &&
        destination.search === location.search
      )
        return;
      // O clique para aqui e é repetido se a pessoa confirmar.
      event.preventDefault();
      event.stopPropagation();
      void ask({
        title: 'Sair sem salvar?',
        message: 'As alterações que ainda não foram salvas serão perdidas.',
        action: 'Sair do editor',
        danger: true,
      }).then((accepted) => {
        if (!accepted) return;
        leaveConfirmed.current = true;
        answered = true;
        link.click();
        answered = false;
      });
    }
    window.addEventListener('click', confirmLeaving, true);
    return () => window.removeEventListener('click', confirmLeaving, true);
  }, [ask, dirty]);

  const hero = content?.hero ?? initialHero;
  const identityMedia = content?.identityMedia ?? {};
  // Fundo da abertura na prévia: a capa ou o pôster escolhidos na biblioteca.
  // O vídeo só toca no site; sem imagem, a prévia fica no azul da escola.
  const heroImage =
    (identityMedia.cover && libraryImages[identityMedia.cover]) ||
    (identityMedia.poster && libraryImages[identityMedia.poster]) ||
    undefined;
  const numeros = content?.numeros ?? initialNumbers;
  const patron = content?.patron ?? initialPatron;
  const timeline = content?.timeline ?? initialTimeline;
  const contact = content?.contact ?? initialSiteContact;
  const editingDisabled = busy || conflict;
  const space = estrutura[spaceIndex];
  const spaceEdit = content?.spaces?.[space.slug] ?? initialSpace(space);
  const spaceCover = spaceEdit.midia?.capa
    ? libraryPhotos([spaceEdit.midia.capa], library)[0]
    : undefined;

  useLayoutEffect(() => {
    if (timelineFocus.current !== null) {
      document.getElementById(timelineFocus.current)?.focus();
      timelineFocus.current = null;
    }
  }, [timeline]);

  function updateSpace(fields: Partial<SpaceEdit>) {
    setContent(
      (current) =>
        current && {
          ...current,
          spaces: {
            ...current.spaces,
            [space.slug]: { ...spaceEdit, ...fields },
          },
        },
    );
  }

  function moveEntry(index: number, offset: number) {
    if (!content) return;
    const entries = [...timeline];
    const target = index + offset;
    [entries[index], entries[target]] = [entries[target], entries[index]];
    const canMoveAgain =
      target + offset >= 0 && target + offset < entries.length;
    timelineFocus.current = canMoveAgain
      ? `editor-move-${target}-${offset}`
      : `editor-entry-${target}`;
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
      return true;
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Não foi possível concluir.',
      );
      setConflict(cause instanceof EditorRequestError && cause.status === 409);
      return false;
    } finally {
      setBusy(false);
    }
  }

  // Mesmas regras do portal, antes de enviar.
  function normalizedContent(edited: SiteContent) {
    const spaces =
      edited.spaces &&
      Object.fromEntries(
        Object.entries(edited.spaces).map(([slug, edit]) => [
          slug,
          {
            ...edit,
            destaques: edit.destaques.filter((item) => item.trim()),
          },
        ]),
      );
    return parseSiteContent({ ...edited, spaces });
  }

  function showFieldError(cause: unknown) {
    setNotice('');
    setError(
      cause instanceof Error ? cause.message : 'Confira os campos do rascunho.',
    );
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!state || !content) return;
    try {
      void run(
        {
          operation: 'save',
          revision: state.draft.revision,
          content: normalizedContent(content),
        },
        'Rascunho salvo.',
      );
    } catch (cause) {
      showFieldError(cause);
    }
  }

  // EC-161: salva o que estiver por salvar e abre o site inteiro com o
  // rascunho numa aba nova. A aba abre já no clique, para o navegador não a
  // bloquear; se bloquear, o link fica na tela.
  async function saveAndPreview() {
    if (!state || !content) return;
    setPreviewLink(null);
    let input: Operation | null = null;
    if (dirty) {
      try {
        input = {
          operation: 'save',
          revision: state.draft.revision,
          content: normalizedContent(content),
        };
      } catch (cause) {
        showFieldError(cause);
        return;
      }
    }
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    if (input && !(await run(input, 'Rascunho salvo.'))) {
      tab?.close();
      return;
    }
    setBusy(true);
    try {
      const response = await fetch('/api/secretaria/site/previa', {
        method: 'POST',
      });
      const data = (await response.json().catch(() => ({}))) as {
        url?: string | null;
        error?: string;
      };
      if (!response.ok || !data.url)
        throw new Error(data.error ?? 'Não foi possível abrir a prévia.');
      if (tab) {
        tab.location.href = data.url;
        setNotice('Prévia aberta em outra aba.');
      } else {
        setPreviewLink(data.url);
      }
    } catch (cause) {
      tab?.close();
      setError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível abrir a prévia.',
      );
    } finally {
      setBusy(false);
    }
  }

  const paragraphLimit = siteContentLimits.paragraphs;

  function showMobileView(view: 'edit' | 'preview') {
    scrollAfterSwitch.current = true;
    setMobileView(view);
  }

  // Depois da troca, o painel começa logo abaixo da barra Editar / Prévia,
  // e não no meio da página onde estava o outro painel.
  useLayoutEffect(() => {
    if (!scrollAfterSwitch.current) return;
    scrollAfterSwitch.current = false;
    const columns = columnsRef.current;
    const bar = viewSwitchRef.current?.getBoundingClientRect().height ?? 0;
    const top = columns?.getBoundingClientRect().top;
    if (top !== undefined && top < bar)
      window.scrollTo({ top: window.scrollY + top - bar - 8 });
  }, [mobileView]);

  // Um link para o painel escondido (atalhos do topo, "Ver prévia da linha do
  // tempo", "Voltar à edição") troca o painel antes de o navegador rolar até ele.
  function revealLinkTarget(event: MouseEvent<HTMLElement>) {
    const link = (event.target as Element).closest('a[href^="#"]');
    const id = link?.getAttribute('href')?.slice(1);
    const target = id ? document.getElementById(id) : null;
    if (!target) return;
    const view = previewRef.current?.contains(target)
      ? 'preview'
      : formRef.current?.contains(target)
        ? 'edit'
        : null;
    if (view && view !== mobileView) flushSync(() => setMobileView(view));
  }

  return (
    <section
      className={styles.editor}
      aria-labelledby="site-editor-title"
      aria-busy={busy}
      onClickCapture={revealLinkTarget}
    >
      <header className={styles.dashboardHeader}>
        <div>
          <h1 id="site-editor-title">Personalização do site</h1>
          <p>
            Edite o conteúdo, confira a prévia e publique quando estiver pronto.
          </p>
        </div>
        {state && (
          <dl className={styles.publicationStatus}>
            <div>
              <dt>No site</dt>
              <dd>
                {state.published
                  ? `Versão ${state.published.number}`
                  : 'Conteúdo inicial'}
              </dd>
            </div>
            <div>
              <dt>Rascunho</dt>
              <dd>
                {dirty
                  ? 'Alterações por salvar'
                  : state.draft.revision === 0
                    ? 'Nenhum rascunho salvo'
                    : state.draft.unpublished
                      ? 'Salvo para publicar'
                      : 'Igual ao site'}
              </dd>
            </div>
          </dl>
        )}
      </header>
      <nav className={styles.editorNavigation} aria-label="Editores do site">
        <a href="#editor-content">Identidade e conteúdo</a>
        <a href="#editor-timeline">Linha do tempo</a>
        {[
          ['/secretaria/site/cursos', 'Cursos do site'],
          ['/secretaria/site/projetos', 'Projetos do site'],
          ['/secretaria/site/midia', 'Imagens e vídeos do site'],
        ].map(([href, label]) => (
          <Link key={href} href={href}>
            {label}
          </Link>
        ))}
        <a href="#editor-history">Histórico</a>
      </nav>
      <div className={styles.maintenance}>
        <SiteMaintenancePanel />
        <SiteMaintenancePanel kind="portal" />
      </div>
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
            )
              void run({ operation: 'read' }, 'Editor atualizado.');
          }}
        >
          Recarregar conteúdo
        </button>
      )}
      {confirmation}
      {!state || !content ? (
        !error && <p role="status">Carregando conteúdo…</p>
      ) : (
        <>
          <div
            ref={viewSwitchRef}
            className={styles.viewSwitch}
            role="group"
            aria-label="Mostrar no celular"
          >
            <button
              type="button"
              aria-pressed={mobileView === 'edit'}
              onClick={() => showMobileView('edit')}
            >
              Editar
            </button>
            <button
              type="button"
              aria-pressed={mobileView === 'preview'}
              onClick={() => showMobileView('preview')}
            >
              Prévia
            </button>
          </div>
          <div
            ref={columnsRef}
            className={styles.columns}
            data-mobile-view={mobileView}
          >
            <form ref={formRef} onSubmit={save} className={styles.form}>
              <div className={styles.timelineHeader}>
                <h2 id="editor-timeline" tabIndex={-1}>
                  Linha do tempo
                </h2>
                <a href="#editor-timeline-preview">
                  Ver prévia da linha do tempo
                </a>
              </div>
              {timeline.map((entry, index) => (
                <fieldset
                  key={index}
                  id={`editor-entry-${index}`}
                  tabIndex={-1}
                  className={`${styles.paragraph} ${styles.timelineEntry}`}
                >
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
                      id={`editor-move-${index}--1`}
                      disabled={editingDisabled || index === 0}
                      onClick={() => moveEntry(index, -1)}
                    >
                      Subir
                    </button>
                    <button
                      type="button"
                      className="ete-button ete-button--secondary"
                      aria-label={`Descer marco ${index + 1}`}
                      id={`editor-move-${index}-1`}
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
              <h2 id="editor-content" tabIndex={-1}>
                Nome e história
              </h2>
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
              <fieldset className={styles.paragraph}>
                <legend>A escola em números</legend>
                <p>
                  Os totais de alunos vêm das matrículas. Aqui ficam os outros
                  números da faixa da página inicial.
                </p>
                <label>
                  Salas de aula
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={500}
                    required
                    disabled={editingDisabled}
                    value={
                      Number.isFinite(numeros.classrooms)
                        ? numeros.classrooms
                        : ''
                    }
                    onChange={(event) =>
                      setContent({
                        ...content,
                        numeros: {
                          ...numeros,
                          classrooms: event.target.valueAsNumber,
                        },
                      })
                    }
                  />
                </label>
                <label>
                  Ano de inauguração
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1900}
                    max={new Date().getFullYear()}
                    required
                    disabled={editingDisabled}
                    value={
                      Number.isFinite(numeros.foundedYear)
                        ? numeros.foundedYear
                        : ''
                    }
                    onChange={(event) =>
                      setContent({
                        ...content,
                        numeros: {
                          ...numeros,
                          foundedYear: event.target.valueAsNumber,
                        },
                      })
                    }
                  />
                </label>
              </fieldset>
              <IdentityMediaFields
                value={content.identityMedia ?? {}}
                disabled={editingDisabled}
                onChange={(identityMedia) =>
                  setContent({ ...content, identityMedia })
                }
              />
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
              <LibraryImagePicker
                selected={content.portraitMediaId}
                onSelect={(portraitMediaId) =>
                  setContent({ ...content, portraitMediaId })
                }
                disabled={editingDisabled}
                alt={patron.alt}
                caption={patron.caption}
              />
              <fieldset className={styles.paragraph}>
                <legend>Localização, contatos e rodapé</legend>
                <p>
                  Se o link da rota ficar vazio, ele será montado a partir do
                  ponto marcado no mapa.
                </p>
                {(Object.keys(siteContactFields) as ContactField[]).map(
                  (field) => {
                    if (field === 'latitude' || field === 'longitude')
                      return null;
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
                <div>
                  <button
                    type="button"
                    className="ete-button ete-button--secondary"
                    disabled={editingDisabled}
                    aria-expanded={locationPickerOpen}
                    onClick={() => setLocationPickerOpen(!locationPickerOpen)}
                  >
                    {locationPickerOpen
                      ? 'Fechar seletor de mapa'
                      : 'Escolher ponto no mapa'}
                  </button>
                </div>
                {locationPickerOpen && (
                  <LocationPicker
                    current={contact}
                    suggestion={[contact.address, contact.locality]
                      .filter(Boolean)
                      .join(', ')}
                    disabled={editingDisabled}
                    onConfirm={(point) => {
                      setContent((previous) =>
                        previous
                          ? {
                              ...previous,
                              contact: {
                                ...(previous.contact ?? initialSiteContact),
                                latitude: point.latitude,
                                longitude: point.longitude,
                              },
                            }
                          : previous,
                      );
                      setLocationPickerOpen(false);
                      setNotice(
                        'Ponto selecionado. Use Salvar rascunho para guardar a alteração.',
                      );
                    }}
                  />
                )}
                <details>
                  <summary>Coordenadas avançadas</summary>
                  {(['latitude', 'longitude'] as const).map((field) => (
                    <label key={field}>
                      {siteContactFields[field].label}
                      <input
                        value={contact[field]}
                        inputMode="decimal"
                        maxLength={siteContactFields[field].max}
                        disabled={editingDisabled}
                        onChange={(event) => {
                          const value = event.target.value;
                          setContent((previous) =>
                            previous
                              ? {
                                  ...previous,
                                  contact: {
                                    ...(previous.contact ?? initialSiteContact),
                                    [field]: value,
                                  },
                                }
                              : previous,
                          );
                        }}
                      />
                    </label>
                  ))}
                </details>
                <LibraryImagePicker
                  locationPhoto
                  selected={contact.photoMediaId}
                  disabled={editingDisabled}
                  onSelect={(photoMediaId) =>
                    setContent({
                      ...content,
                      contact: { ...contact, photoMediaId },
                    })
                  }
                />
              </fieldset>
              <fieldset className={styles.paragraph}>
                <legend>Espaços da escola</legend>
                <label htmlFor="space-selection">Espaço a editar</label>
                <select
                  id="space-selection"
                  value={spaceIndex}
                  onChange={(event) =>
                    setSpaceIndex(Number(event.target.value))
                  }
                >
                  {estrutura.map((item, index) => (
                    <option key={item.slug} value={index}>
                      {item.nome}
                    </option>
                  ))}
                </select>
                <label className={styles.spaceVisibility}>
                  <input
                    type="checkbox"
                    checked={spaceEdit.visivel}
                    disabled={editingDisabled}
                    onChange={(event) =>
                      updateSpace({ visivel: event.target.checked })
                    }
                  />
                  Mostrar o espaço no site
                </label>
                {(
                  [
                    ['nome', 'Título do espaço'],
                    ['resumo', 'Resumo do espaço'],
                    ['descricao', 'Descrição do espaço'],
                  ] as const
                ).map(([field, label]) => {
                  const props = {
                    value: spaceEdit[field],
                    required: true,
                    maxLength: spaceLimits[field],
                    disabled: editingDisabled,
                    onChange: (
                      event: React.ChangeEvent<
                        HTMLInputElement | HTMLTextAreaElement
                      >,
                    ) => updateSpace({ [field]: event.target.value }),
                  };
                  return (
                    <label key={field}>
                      {label}
                      {field === 'nome' ? (
                        <input {...props} />
                      ) : (
                        <textarea
                          rows={field === 'resumo' ? 2 : 4}
                          {...props}
                        />
                      )}
                    </label>
                  );
                })}
                <label>
                  Capacidade em pessoas (opcional)
                  <input
                    type="number"
                    min={1}
                    max={spaceLimits.capacidade}
                    step={1}
                    value={spaceEdit.capacidade}
                    disabled={editingDisabled}
                    onChange={(event) =>
                      updateSpace({ capacidade: event.target.value })
                    }
                  />
                </label>
                <label>
                  Equipamentos e destaques
                  <textarea
                    rows={5}
                    value={spaceEdit.destaques.join('\n')}
                    disabled={editingDisabled}
                    maxLength={
                      (spaceLimits.destaque + 1) * spaceLimits.destaques
                    }
                    aria-describedby="space-inventory-help"
                    onChange={(event) =>
                      updateSpace({ destaques: event.target.value.split('\n') })
                    }
                  />
                </label>
                <p id="space-inventory-help">
                  Um item por linha. Até {spaceLimits.destaques} itens, com{' '}
                  {spaceLimits.destaque} caracteres por item.
                </p>
                <SpaceMediaFields
                  spaceName={spaceEdit.nome}
                  value={spaceEdit.midia}
                  disabled={editingDisabled}
                  onChange={(midia) => updateSpace({ midia })}
                />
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
              ref={previewRef}
              className={styles.preview}
              aria-labelledby="editor-preview"
            >
              <h2 id="editor-preview">Prévia</h2>
              <section
                aria-labelledby="editor-timeline-preview"
                className={styles.timelinePreview}
              >
                <h3 id="editor-timeline-preview" tabIndex={-1}>
                  Linha do tempo no site
                </h3>
                <a href="#editor-timeline">Voltar à edição da linha do tempo</a>
                {timeline.length > 0 ? (
                  <SchoolTimeline entries={timeline} />
                ) : (
                  <p>
                    A linha do tempo fica oculta enquanto não houver marcos.
                  </p>
                )}
              </section>
              <section
                aria-label="Prévia da abertura"
                className={`${styles.sitePreview} ${styles.fullFrame}`}
              >
                <SchoolHero
                  schoolName={content.schoolName || 'Nome da escola'}
                  hero={hero}
                  heading="h3"
                  titleId="editor-hero-preview"
                  sectionClassName={styles.heroPreview}
                  background={
                    heroImage ? (
                      <img
                        className={styles.heroImage}
                        src={heroImage}
                        alt=""
                      />
                    ) : null
                  }
                  logo={
                    <img
                      src={
                        (identityMedia.schoolLogo &&
                          libraryImages[identityMedia.schoolLogo]) ||
                        '/images/ete-jose-david-gil-rodrigues-logo.png'
                      }
                      alt="Logo da escola"
                      width={657}
                      height={544}
                    />
                  }
                  coursesAction={(className) => (
                    <span className={className}>
                      {hero.coursesLabel} <span aria-hidden="true">→</span>
                    </span>
                  )}
                  portalAction={(className) => (
                    <span className={className}>
                      {hero.portalLabel} <span aria-hidden="true">↗</span>
                    </span>
                  )}
                />
              </section>
              <section
                aria-label="Prévia dos números da escola"
                className={`${styles.sitePreview} ${styles.fullFrame}`}
              >
                <SchoolNumbersBand listClassName={styles.numbersPreview}>
                  <SchoolNumber
                    main
                    value={matriculasDeReferencia.total.toLocaleString('pt-BR')}
                    label={`matrículas em ${matriculasDeReferencia.periodo}`}
                  />
                  <SchoolNumber
                    value={matriculasDeReferencia.integrado.toLocaleString(
                      'pt-BR',
                    )}
                    label="no Integrado"
                  />
                  <SchoolNumber
                    value={matriculasDeReferencia.subsequente.toLocaleString(
                      'pt-BR',
                    )}
                    label="no Subsequente"
                  />
                  <SchoolNumber
                    value={
                      Number.isFinite(numeros.classrooms)
                        ? numeros.classrooms.toLocaleString('pt-BR')
                        : '—'
                    }
                    label="salas de aula"
                  />
                  <SchoolNumber
                    value={
                      Number.isFinite(numeros.foundedYear)
                        ? numeros.foundedYear
                        : '—'
                    }
                    label="ano de inauguração"
                  />
                </SchoolNumbersBand>
                <p className={styles.numbersNote}>
                  Os totais de alunos são de referência; com os números ao vivo
                  ligados, o site mostra as matrículas atuais.
                </p>
              </section>
              <section
                aria-label="Prévia da história e do patrono"
                className={styles.sitePreview}
              >
                <SchoolAbout
                  history={content.history}
                  patronName={patronName}
                  biography={patron.biography}
                  caption={patron.caption}
                  mark="JD"
                  photo={
                    content.portraitMediaId &&
                    libraryImages[content.portraitMediaId] ? (
                      <img
                        src={libraryImages[content.portraitMediaId]}
                        alt={patron.alt}
                        width={200}
                        height={200}
                      />
                    ) : null
                  }
                />
              </section>
              <section
                aria-label="Prévia de localização e contatos"
                className={styles.sitePreview}
              >
                <SchoolLocation
                  contact={contact}
                  routeUrl={contactMap(contact).routeUrl}
                  photo={
                    contact.photoMediaId && libraryImages[contact.photoMediaId]
                      ? {
                          image: (
                            <img
                              src={libraryImages[contact.photoMediaId]}
                              alt=""
                              loading="lazy"
                            />
                          ),
                        }
                      : null
                  }
                  map={(className) => (
                    <div className={`${className} ${styles.mapStandIn}`}>
                      <p>
                        O mapa aparece no site, centrado em {contact.latitude},{' '}
                        {contact.longitude}.
                      </p>
                    </div>
                  )}
                />
                {contactLinks(contact).length > 0 && (
                  <p>
                    No rodapé:{' '}
                    {contactLinks(contact)
                      .map(({ label }) => label)
                      .join(' · ')}
                  </p>
                )}
                {contact.footer && <p>{contact.footer}</p>}
              </section>
              <section
                aria-label="Prévia do espaço"
                className={`${styles.sitePreview} ${styles.fullFrame}`}
              >
                {!spaceEdit.visivel && (
                  <p className={styles.numbersNote}>
                    Oculto no site: o espaço não aparece no carrossel nem tem
                    página. A prévia mostra como ele ficaria.
                  </p>
                )}
                <div className={styles.spaceCardPreview}>
                  <SpaceCard
                    space={{ ...space, ...spaceEdit }}
                    image={spaceCover?.src}
                    link={(className, children) => (
                      <div className={className}>{children}</div>
                    )}
                  />
                </div>
                <SpaceDetail
                  level={3}
                  space={{
                    ...space,
                    ...spaceEdit,
                    destaques: spaceEdit.destaques.filter((item) =>
                      item.trim(),
                    ),
                  }}
                  capacity={spaceEdit.capacidade}
                  containerClassName={styles.heroPreview}
                  visual={
                    spaceCover ? (
                      <img src={spaceCover.src} alt={spaceCover.alt} />
                    ) : (
                      <StructureIcon name={space.icone} />
                    )
                  }
                  photos={libraryPhotos(spaceEdit.midia?.fotos ?? [], library)}
                  video={libraryVideo(spaceEdit.midia?.video, library)}
                />
              </section>
              <p className={styles.version}>
                {state.published
                  ? `Versão ${state.published.number} no site`
                  : 'O site mostra o conteúdo inicial.'}
              </p>
              {dirty && <p>Salve o rascunho para publicar as alterações.</p>}
              <button
                type="button"
                className="ete-button ete-button--secondary"
                disabled={busy || conflict}
                onClick={() => void saveAndPreview()}
              >
                {dirty ? 'Salvar e abrir prévia' : 'Abrir prévia do site'}
              </button>
              {previewLink && (
                <a href={previewLink} target="_blank" rel="noopener">
                  Abrir a prévia em nova aba
                </a>
              )}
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
                onClick={async () => {
                  if (
                    await ask({
                      title: 'Publicar este rascunho no site?',
                      message:
                        'Quem abrir o site já verá o conteúdo novo. A versão anterior fica no histórico.',
                      action: 'Publicar',
                    })
                  )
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
            <h2 id="editor-history" tabIndex={-1}>
              Histórico de publicações
            </h2>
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
                        onClick={async () => {
                          if (
                            await ask({
                              title: `Voltar o site para a versão ${version.number}?`,
                              message:
                                'Ela será publicada agora e substituirá o rascunho atual.',
                              action: 'Restaurar e publicar',
                              danger: true,
                            })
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
