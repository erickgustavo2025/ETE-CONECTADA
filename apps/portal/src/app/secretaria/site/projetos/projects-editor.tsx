'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { siteContentOperation } from '@/lib/site-content';
import type { MediaItemState } from '@/lib/media-library';
import { parseSiteContent } from '../../../../../../../shared/site-content/site-content';
import {
  initialProjects,
  projectLimits,
  publishedProjects,
  type ProjectEdit,
} from '../../../../../../../shared/site-content/site-projects';
import {
  CardGrid,
  ProjectCard,
} from '../../../../../../../shared/site-content/site-cards';
import { useConfirm } from '@/components/confirm-dialog';
import styles from '../midia/media-library.module.css';
import preview from '../site-preview.module.css';
import { libraryPhotos, libraryVideo } from '../library-preview';
import { PhotoPicker } from '../photo-picker';

// EC-150: a secretaria cuida da lista de projetos das duas modalidades.
// Usa o mesmo rascunho e a mesma publicação do conteúdo do site.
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
const projectsOf = (state: EditorState) =>
  state.draft.content.projetos ?? initialProjects();
const modeLabel = (mode: ProjectEdit['modalidade']) =>
  mode === 'INTEGRADO' ? 'Integrado' : 'Subsequente';

export default function ProjectsEditor() {
  const { ask, confirmation } = useConfirm();
  const [state, setState] = useState<EditorState | null>(null);
  const [projects, setProjects] = useState<ProjectEdit[] | null>(null);
  const [photos, setPhotos] = useState<MediaItemState[]>([]);
  const [videos, setVideos] = useState<MediaItemState[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [stale, setStale] = useState(false);

  function load(result: EditorState) {
    setState(result);
    setProjects(structuredClone(projectsOf(result)));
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
        setVideos(library.items.filter((item) => item.video));
      })
      .catch((cause) => active && setError(message(cause)));
    return () => {
      active = false;
    };
  }, []);

  const dirty =
    !!projects &&
    !!state &&
    JSON.stringify(projects) !== JSON.stringify(projectsOf(state));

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
    if (!state || !projects) return;
    try {
      const content = parseSiteContent({
        ...state.draft.content,
        projetos: projects,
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

  const update = (id: string, change: Partial<ProjectEdit>) =>
    setProjects((list) =>
      list!.map((p) => (p.id === id ? { ...p, ...change } : p)),
    );
  const move = (index: number, step: number) =>
    setProjects((list) => {
      const next = [...list!];
      [next[index], next[index + step]] = [next[index + step], next[index]];
      return next;
    });
  function add() {
    const id = crypto.randomUUID();
    setProjects((list) => [
      ...list!,
      {
        id,
        titulo: 'Novo projeto',
        modalidade: 'INTEGRADO',
        cursos: '',
        ano: String(new Date().getFullYear()),
        resumo: '',
        descricao: '',
        destaque: false,
        link: '',
        fotos: [],
        video: '',
        visivel: false,
      },
    ]);
    setOpen(id);
  }

  return (
    <section
      className={styles.library}
      aria-labelledby="projects-title"
      aria-busy={busy}
    >
      <header>
        <h1 id="projects-title">Projetos do site</h1>
        <p>
          Cadastre os projetos do Integrado e do Subsequente, escolha fotos da{' '}
          <Link href="/secretaria/site/midia">biblioteca</Link> e marque o que
          pode aparecer no site. Projetos novos começam fora do site.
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
                void run(
                  () => ({ operation: 'read' }),
                  'Projetos atualizados.',
                );
              }
            }}
          >
            Recarregar projetos
          </button>
        </div>
      )}
      {confirmation}
      {!state || !projects ? (
        !error && <p role="status">Carregando os projetos…</p>
      ) : (
        <form onSubmit={save} className={styles.form}>
          {projects.length === 0 && <p>Nenhum projeto cadastrado.</p>}
          {projects.map((project, index) => (
            <details
              key={project.id}
              className={styles.panel}
              open={open === project.id}
              onToggle={(e) => {
                if (e.currentTarget.open) setOpen(project.id);
              }}
            >
              <summary>
                <strong>{project.titulo || 'Projeto sem título'}</strong> (
                {modeLabel(project.modalidade)} ·{' '}
                {project.visivel ? 'no site' : 'fora do site'})
              </summary>
              <ProjectFields
                project={project}
                photos={photos}
                videos={videos}
                disabled={busy || stale}
                onChange={(change) => update(project.id, change)}
              />
              <ProjectPreview
                project={project}
                photos={photos}
                videos={videos}
              />
              <div className={styles.actions}>
                <button
                  type="button"
                  className="ete-button ete-button--secondary"
                  disabled={busy || stale || index === 0}
                  onClick={() => move(index, -1)}
                >
                  Subir
                </button>
                <button
                  type="button"
                  className="ete-button ete-button--secondary"
                  disabled={busy || stale || index === projects.length - 1}
                  onClick={() => move(index, 1)}
                >
                  Descer
                </button>
                <button
                  type="button"
                  className="ete-button ete-button--secondary"
                  disabled={busy || stale}
                  onClick={async () => {
                    if (
                      await ask({
                        title: `Apagar ${project.titulo || 'este projeto'}?`,
                        message:
                          'A versão publicada continua no histórico do site.',
                        action: 'Apagar',
                        danger: true,
                      })
                    )
                      setProjects((list) =>
                        list!.filter((p) => p.id !== project.id),
                      );
                  }}
                >
                  Apagar projeto
                </button>
              </div>
            </details>
          ))}
          <div className={styles.actions}>
            <button
              type="button"
              className="ete-button ete-button--secondary"
              disabled={
                busy || stale || projects.length >= projectLimits.projetos
              }
              onClick={add}
            >
              Adicionar projeto
            </button>
          </div>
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
                  'Publicado. O site mostra os projetos em até um minuto.',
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

function ProjectFields({
  project,
  photos,
  videos,
  disabled,
  onChange,
}: {
  project: ProjectEdit;
  photos: MediaItemState[];
  videos: MediaItemState[];
  disabled: boolean;
  onChange: (change: Partial<ProjectEdit>) => void;
}) {
  const id = (field: string) => `${project.id}-${field}`;
  return (
    <div className={styles.form}>
      <label htmlFor={id('titulo')}>Título</label>
      <input
        id={id('titulo')}
        value={project.titulo}
        required
        maxLength={projectLimits.titulo}
        disabled={disabled}
        onChange={(e) => onChange({ titulo: e.target.value })}
      />
      <label htmlFor={id('modalidade')}>Modalidade</label>
      <select
        id={id('modalidade')}
        value={project.modalidade}
        disabled={disabled}
        onChange={(e) =>
          onChange({
            modalidade: e.target.value as ProjectEdit['modalidade'],
          })
        }
      >
        <option value="INTEGRADO">Integrado</option>
        <option value="SUBSEQUENTE">Subsequente</option>
      </select>
      <label htmlFor={id('cursos')}>Cursos envolvidos</label>
      <input
        id={id('cursos')}
        value={project.cursos}
        required
        maxLength={projectLimits.cursos}
        placeholder="Ex.: Administração e Desenvolvimento de Sistemas"
        disabled={disabled}
        onChange={(e) => onChange({ cursos: e.target.value })}
      />
      <label htmlFor={id('ano')}>Ano</label>
      <input
        id={id('ano')}
        value={project.ano}
        required
        inputMode="numeric"
        pattern="(19|20)[0-9]{2}"
        maxLength={4}
        disabled={disabled}
        onChange={(e) => onChange({ ano: e.target.value })}
      />
      <label htmlFor={id('resumo')}>Resumo</label>
      <textarea
        id={id('resumo')}
        value={project.resumo}
        required
        rows={4}
        maxLength={projectLimits.resumo}
        disabled={disabled}
        onChange={(e) => onChange({ resumo: e.target.value })}
      />
      <label htmlFor={id('descricao')}>Descrição (opcional)</label>
      <textarea
        id={id('descricao')}
        value={project.descricao}
        rows={6}
        maxLength={projectLimits.descricao}
        aria-describedby={id('descricao-help')}
        disabled={disabled}
        onChange={(e) => onChange({ descricao: e.target.value })}
      />
      <p id={id('descricao-help')} className={styles.help}>
        Aparece em “Saiba mais”, abaixo do resumo.
      </p>
      <label htmlFor={id('link')}>Link para saber mais (opcional)</label>
      <input
        id={id('link')}
        type="url"
        value={project.link}
        maxLength={projectLimits.link}
        placeholder="https://"
        disabled={disabled}
        onChange={(e) => onChange({ link: e.target.value })}
      />
      <PhotoPicker
        name={project.titulo}
        chosen={project.fotos}
        photos={photos}
        max={projectLimits.fotos}
        disabled={disabled}
        onChange={(fotos) => onChange({ fotos })}
      />
      <label htmlFor={id('video')}>Vídeo (opcional)</label>
      <select
        id={id('video')}
        value={project.video}
        disabled={disabled}
        aria-describedby={id('video-help')}
        onChange={(e) => onChange({ video: e.target.value })}
      >
        <option value="">Sem vídeo</option>
        {videos.map((video) => (
          <option key={video.id} value={video.id} disabled={!video.public}>
            {video.title}
            {video.public ? '' : ' (fora do site)'}
          </option>
        ))}
        {project.video && !videos.some((v) => v.id === project.video) && (
          <option value={project.video}>Vídeo que saiu da biblioteca</option>
        )}
      </select>
      <p id={id('video-help')} className={styles.help}>
        Envie o vídeo na <Link href="/secretaria/site/midia">biblioteca</Link> e
        libere para o site antes de escolher.
      </p>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={project.destaque}
          disabled={disabled}
          onChange={(e) => onChange({ destaque: e.target.checked })}
        />
        Destacar (aparece primeiro na aba da modalidade)
      </label>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={project.visivel}
          disabled={disabled}
          onChange={(e) => onChange({ visivel: e.target.checked })}
        />
        Mostrar no site (fotos e participantes autorizados)
      </label>
    </div>
  );
}

// O projeto como o site vai mostrar, com o mesmo cartão: fotos na ordem e no
// recorte do site, vídeo com pôster, destaque e "Saiba mais".
function ProjectPreview({
  project,
  photos,
  videos,
}: {
  project: ProjectEdit;
  photos: MediaItemState[];
  videos: MediaItemState[];
}) {
  const [published] = publishedProjects([{ ...project, visivel: true }]);
  const title = project.titulo || 'Projeto sem título';
  return (
    <section
      className={preview.frame}
      aria-label={`Prévia de ${title} no site`}
    >
      <h3>Como fica no site</h3>
      {!project.visivel && (
        <p>Este projeto está fora do site; a prévia mostra como ele ficaria.</p>
      )}
      <CardGrid>
        <ProjectCard
          project={published}
          photos={libraryPhotos(project.fotos, photos)}
          video={libraryVideo(project.video, videos)}
        />
      </CardGrid>
      <p>
        Fotos e vídeos privados ou removidos da biblioteca não aparecem no site.
      </p>
    </section>
  );
}
