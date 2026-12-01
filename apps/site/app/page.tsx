import Image from 'next/image';
import { resolveIdentityMedia } from '../../../shared/site-content/site-identity';
import { mediaPoster, mediaSource } from '../../../shared/media/public-media';
import { publishedMedia } from '../lib/media';
import { visibleSpaces } from '../../../shared/site-content/site-spaces';
import {
  contactMap,
  initialSiteContact,
} from '../../../shared/site-content/site-contact';
import {
  initialHero,
  initialNumbers,
  initialPatron,
  initialTimeline,
} from '../../../shared/site-content/site-content';
import CrossAppLink from '../../../shared/navigation/cross-app-link';
import CountUp from '../components/count-up';
import EnrollmentNumbers from '../components/enrollment-numbers';
import HeroVideo from '../components/hero-video';
import ModalityTabs from '../components/modality-tabs';
import StructureCarousel from '../components/structure-carousel';
import { BrandImage, SiteFooter, SiteHeader } from '../components/site-shell';
import {
  escola,
  historia,
  patrono,
  simbolos,
  type Modalidade,
} from '../content/escola';
import {
  portalDestination,
  publishedContent,
  schoolNumbers,
} from '../lib/portal';
import type { PublicMediaItem } from '../../../shared/media/public-media';
import {
  courseStageLabel,
  publishedCourses,
} from '../../../shared/site-content/site-courses';
import {
  publishedProjects,
  type ProjectEdit,
} from '../../../shared/site-content/site-projects';
import type { SiteCourses } from '../../../shared/site-content/site-courses';

type CourseCard = ReturnType<typeof publishedCourses>[number] & {
  imagens: PublicMediaItem[];
  simbolo?: PublicMediaItem;
};

// EC-148: texto publicado por cima do próprio, curso a curso. Só entram fotos
// que continuam liberadas na biblioteca.
function courseCards(
  edits: SiteCourses | undefined,
  media: PublicMediaItem[],
): CourseCard[] {
  const images = new Map(
    media.filter((m) => m.kind === 'IMAGE').map((m) => [m.id, m]),
  );
  return publishedCourses(edits).map((curso) => ({
    ...curso,
    imagens: curso.fotos.flatMap((id) => images.get(id) ?? []),
    simbolo: curso.simboloMediaId
      ? images.get(curso.simboloMediaId)
      : undefined,
  }));
}

function CourseList({
  mode,
  courses,
}: {
  mode: Modalidade;
  courses: CourseCard[];
}) {
  return (
    <div className="course-grid">
      {courses
        .filter((curso) => curso.modalidade === mode)
        .map((curso) => (
          <article key={curso.slug} className="course-card">
            <div className="course-head">
              <span className="course-badge">
                {curso.simbolo ? (
                  <img
                    src={mediaSource(curso.simbolo)}
                    alt={curso.simbolo.altText}
                  />
                ) : simbolos[curso.sigla] ? (
                  <img src={simbolos[curso.sigla]} alt="" />
                ) : (
                  curso.sigla
                )}
              </span>
              <div>
                <h3>{curso.nome}</h3>
                <p className="muted">{curso.resumo}</p>
              </div>
            </div>
            {curso.imagens.length > 0 && (
              <ul
                className="course-photos"
                aria-label={`Fotos de ${curso.nome}`}
              >
                {curso.imagens.map((foto) => (
                  <li key={foto.id}>
                    <img
                      src={mediaSource(foto)}
                      alt={foto.altText}
                      width={foto.width ?? undefined}
                      height={foto.height ?? undefined}
                      loading="lazy"
                      decoding="async"
                    />
                  </li>
                ))}
              </ul>
            )}
            <dl className="course-facts">
              <div>
                <dt>Turno</dt>
                <dd>{curso.turno}</dd>
              </div>
              <div>
                <dt>Horário</dt>
                <dd>{curso.horario}</dd>
              </div>
              <div>
                <dt>Duração</dt>
                <dd>{curso.duracao}</dd>
              </div>
              {curso.vagas && (
                <div>
                  <dt>Vagas</dt>
                  <dd>{curso.vagas}</dd>
                </div>
              )}
            </dl>
            <details className="course-more">
              <summary>O que você aprende</summary>
              <ul>
                {curso.aprende.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <p>
                <strong>Onde atuar:</strong> {curso.atuacao}
              </p>
            </details>
            {(curso.ementas?.some(Boolean) || curso.documentoUrl) && (
              <details className="course-more">
                <summary>Ementas e documento oficial</summary>
                <dl className="course-syllabus">
                  {curso.ementas?.map((syllabus, index) =>
                    syllabus ? (
                      <div key={index}>
                        <dt>{courseStageLabel(mode, index + 1)}</dt>
                        <dd>{syllabus}</dd>
                      </div>
                    ) : null,
                  )}
                </dl>
                {curso.documentoUrl && (
                  <a href={curso.documentoUrl} rel="noreferrer">
                    Abrir documento oficial
                  </a>
                )}
              </details>
            )}
          </article>
        ))}
    </div>
  );
}

type ProjectCard = ReturnType<typeof publishedProjects>[number] & {
  imagens: PublicMediaItem[];
  filme: PublicMediaItem | undefined;
};

// EC-150: lista publicada pela secretaria (só os visíveis) ou a do site.
function projectCards(
  edits: ProjectEdit[] | undefined,
  media: PublicMediaItem[],
): ProjectCard[] {
  const images = new Map(
    media.filter((m) => m.kind === 'IMAGE').map((m) => [m.id, m]),
  );
  const videos = new Map(
    media.filter((m) => m.kind === 'VIDEO').map((m) => [m.id, m]),
  );
  return publishedProjects(edits).map((projeto) => ({
    ...projeto,
    imagens: projeto.fotos.flatMap((id) => images.get(id) ?? []),
    filme: projeto.video ? videos.get(projeto.video) : undefined,
  }));
}

function ProjectList({
  mode,
  projects,
}: {
  mode: Modalidade;
  projects: ProjectCard[];
}) {
  const list = projects.filter((projeto) => projeto.modalidade === mode);
  if (!list.length)
    return <p className="muted">Em breve, os projetos desta modalidade.</p>;
  return (
    <div className="project-grid">
      {list.map((projeto) => (
        <article key={projeto.id} className="project-card">
          {projeto.imagens.length > 0 && (
            <ul
              className="course-photos"
              aria-label={`Fotos de ${projeto.titulo}`}
            >
              {projeto.imagens.map((foto) => (
                <li key={foto.id}>
                  <img
                    src={mediaSource(foto)}
                    alt={foto.altText}
                    width={foto.width ?? undefined}
                    height={foto.height ?? undefined}
                    loading="lazy"
                    decoding="async"
                  />
                </li>
              ))}
            </ul>
          )}
          {projeto.filme && (
            <video
              className="project-video"
              src={mediaSource(projeto.filme)}
              poster={
                projeto.filme.poster ? mediaPoster(projeto.filme) : undefined
              }
              controls
              preload="none"
              aria-label={projeto.filme.altText}
            />
          )}
          <span className="project-meta">
            {projeto.destaque && (
              <strong className="project-highlight">Destaque · </strong>
            )}
            {projeto.ano} · {projeto.cursos}
          </span>
          <h3>{projeto.titulo}</h3>
          <p>{projeto.resumo}</p>
          {projeto.descricao && (
            <details className="course-more">
              <summary>Saiba mais</summary>
              <p>{projeto.descricao}</p>
            </details>
          )}
          {projeto.link && (
            <a href={projeto.link} rel="noreferrer">
              Ler mais <span aria-hidden="true">↗</span>
            </a>
          )}
        </article>
      ))}
    </div>
  );
}

export default async function Home() {
  const portal = await portalDestination();
  const showLiveNumbers = process.env.PUBLIC_SCHOOL_NUMBERS_ENABLED === 'true';
  const [liveNumbers, content] = await Promise.all([
    showLiveNumbers ? schoolNumbers(portal?.href) : null,
    publishedContent(portal?.href),
  ]);
  const hero = content?.hero ?? initialHero;
  const numeros = content?.numeros ?? initialNumbers;
  const history = content?.history ?? historia;
  // Uma ida ao catálogo da biblioteca, só quando o conteúdo usa alguma imagem.
  const media =
    content?.identityMedia ||
    content?.portraitMediaId ||
    content?.contact?.photoMediaId ||
    Object.values(content?.spaces ?? {}).some(
      (space) => space.visivel && space.midia?.capa,
    ) ||
    Object.values(content?.cursos ?? {}).some(
      (c) => c.fotos.length || c.simboloMediaId,
    ) ||
    content?.projetos?.some((p) => p.fotos.length || p.video)
      ? await publishedMedia()
      : [];
  const courses = courseCards(content?.cursos, media);
  const projects = projectCards(content?.projetos, media);
  const patron = content?.patron ?? initialPatron;
  const identity = resolveIdentityMedia(content?.identityMedia, media);
  const cover = identity.cover && mediaSource(identity.cover);
  const poster = identity.poster
    ? mediaSource(identity.poster)
    : identity.video?.poster
      ? mediaPoster(identity.video)
      : cover;
  const portrait = content?.portraitMediaId
    ? media.find(
        (item) => item.id === content.portraitMediaId && item.kind === 'IMAGE',
      )
    : undefined;
  const portraitText =
    content?.portraitMediaId && !portrait ? initialPatron : patron;
  const timeline = content?.timeline ?? initialTimeline;
  const firstAccessUrl = portal
    ? new URL('/cadastro', portal.href).toString()
    : null;
  const spaces = visibleSpaces(content?.spaces).map((space) => {
    const cover = media.find(
      (item) => item.id === space.midia?.capa && item.kind === 'IMAGE',
    );
    return cover ? { ...space, imagem: mediaSource(cover) } : space;
  });
  const contact = content?.contact ?? initialSiteContact;
  const locationPhoto = media.find(
    (item) => item.id === contact.photoMediaId && item.kind === 'IMAGE',
  );
  const { mapSrc, routeUrl } = contactMap(contact);

  return (
    <div className="site-page">
      <SiteHeader portal={portal} identity={identity} />
      <main id="conteudo" tabIndex={-1}>
        <div className="hero-background">
          <HeroVideo
            cover={cover}
            poster={poster}
            source={
              identity.video
                ? {
                    src: mediaSource(identity.video),
                    mime: identity.video.mime,
                  }
                : undefined
            }
          />
          <div className="hero-shade" aria-hidden="true" />
          <section className="hero container" aria-labelledby="intro-title">
            <div className="hero-copy">
              <p className="school-label">
                {(content?.schoolName ?? escola.nome).toLocaleUpperCase(
                  'pt-BR',
                )}
              </p>
              <h1 id="intro-title">
                {hero.headline}
                <br />
                {hero.headlineSecond}
                <br />
                <em>{hero.highlight}</em>
              </h1>
              <p className="hero-description">{hero.description}</p>
              <div className="hero-actions">
                <a className="primary-button ete-button" href="#cursos">
                  {hero.coursesLabel} <span aria-hidden="true">→</span>
                </a>
                {portal && (
                  <CrossAppLink
                    className="text-link"
                    href={portal.href}
                    developmentPort={portal.developmentPort}
                  >
                    {hero.portalLabel} <span aria-hidden="true">↗</span>
                  </CrossAppLink>
                )}
              </div>
            </div>
            <div className="stage-school">
              <BrandImage
                item={identity.schoolLogo}
                src="/images/ete-jose-david-gil-rodrigues-logo.png"
                alt="Logo da escola"
                width={657}
                height={544}
              />
              <p>{hero.caption}</p>
            </div>
          </section>
        </div>

        <section className="numbers" aria-label="A escola em números">
          <ul className="container numbers-grid">
            <EnrollmentNumbers initial={liveNumbers} live={showLiveNumbers} />
            <li>
              <strong>
                <CountUp value={numeros.classrooms} />
              </strong>
              <span>salas de aula</span>
            </li>
            <li>
              <strong>{numeros.foundedYear}</strong>
              <span>ano de inauguração</span>
            </li>
          </ul>
        </section>

        <section id="sobre" className="about container">
          <div className="about-intro">
            <span className="small-label">NOSSA HISTÓRIA</span>
            <h2>Uma escola técnica feita para a comunidade.</h2>
            {history.map((paragraph, index) => (
              <p key={index} className="about-lead">
                {paragraph}
              </p>
            ))}
            <aside className="patron">
              {portrait ? (
                <img
                  className="patron-photo"
                  src={mediaSource(portrait)}
                  alt={portraitText.alt}
                  width={200}
                  height={200}
                />
              ) : patrono.foto ? (
                <Image
                  className="patron-photo"
                  src={patrono.foto}
                  alt={portraitText.alt}
                  width={200}
                  height={200}
                />
              ) : (
                <span className="patron-mark" aria-hidden="true">
                  JD
                </span>
              )}
              <div>
                <span className="patron-label">QUEM DÁ NOME À ESCOLA</span>
                <h3>{patrono.nome}</h3>
                <p>{patron.biography}</p>
                {portraitText.caption && (portrait || patrono.foto) && (
                  <p>{portraitText.caption}</p>
                )}
              </div>
            </aside>
          </div>
          {timeline.length > 0 && (
            <ol className="timeline">
              {timeline.map((item, index) => (
                <li key={index}>
                  <span className="timeline-mark">{item.date}</span>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section id="cursos" className="band">
          <div className="container">
            <div className="section-head">
              <span className="small-label">CURSOS</span>
              <h2>Escolha o seu caminho</h2>
              <p className="muted">
                No <strong>Integrado</strong>, você faz o Ensino Médio e o curso
                técnico juntos, em jornada integral. No{' '}
                <strong>Subsequente</strong>, para quem já terminou o Ensino
                Médio, as aulas são à noite.
              </p>
            </div>
            <ModalityTabs
              label="Cursos por modalidade"
              panels={{
                INTEGRADO: <CourseList mode="INTEGRADO" courses={courses} />,
                SUBSEQUENTE: (
                  <CourseList mode="SUBSEQUENTE" courses={courses} />
                ),
              }}
            />
          </div>
        </section>

        <section id="estrutura" className="structure">
          <div className="container">
            <div className="section-head">
              <span className="small-label">ESTRUTURA</span>
              <h2>Conheça os nossos espaços</h2>
              <p className="muted">
                Laboratórios, Espaço 4.0, Espaço Cria e muito mais. Clique em um
                espaço para ver os detalhes.
              </p>
            </div>
            {spaces.length > 0 ? (
              <StructureCarousel items={spaces} />
            ) : (
              <p className="muted">Nenhum espaço publicado.</p>
            )}
          </div>
        </section>

        <section id="projetos" className="band">
          <div className="container">
            <div className="section-head">
              <span className="small-label">PROJETOS</span>
              <h2>O que os nossos estudantes fazem</h2>
              <p className="muted">
                Projetos que levam o que se aprende em sala para a comunidade.
              </p>
            </div>
            <ModalityTabs
              label="Projetos por modalidade"
              panels={{
                INTEGRADO: <ProjectList mode="INTEGRADO" projects={projects} />,
                SUBSEQUENTE: (
                  <ProjectList mode="SUBSEQUENTE" projects={projects} />
                ),
              }}
            />
          </div>
        </section>

        <section id="localizacao" className="location container">
          <div className="location-copy">
            <span className="small-label">COMO CHEGAR</span>
            <h2>Venha nos visitar</h2>
            <p>
              {contact.address}
              <br />
              {contact.locality}
              <br />
              CEP {contact.postalCode}
            </p>
            {contact.reference && (
              <p className="location-hint">{contact.reference}</p>
            )}
            {contact.hours && <p>Atendimento {contact.hours}</p>}
            <a
              className="ete-button"
              href={routeUrl}
              target="_blank"
              rel="noreferrer"
            >
              Traçar rota <span aria-hidden="true">↗</span>
            </a>
            {locationPhoto && (
              <figure className="location-photo">
                <img
                  src={mediaSource(locationPhoto)}
                  alt={locationPhoto.altText}
                  width={locationPhoto.width ?? undefined}
                  height={locationPhoto.height ?? undefined}
                  loading="lazy"
                />
                {(locationPhoto.caption || locationPhoto.credit) && (
                  <figcaption>
                    {[locationPhoto.caption, locationPhoto.credit]
                      .filter(Boolean)
                      .join(' · ')}
                  </figcaption>
                )}
              </figure>
            )}
          </div>
          <iframe
            className="location-map"
            title="Mapa com a localização da escola"
            src={mapSrc}
            loading="lazy"
            referrerPolicy="no-referrer"
          />
        </section>

        {portal && firstAccessUrl && (
          <section
            className="school-access container"
            aria-label="Primeiro acesso ao portal"
          >
            <div>
              <h3>Já é aluno? Acesse o portal.</h3>
              <p>
                Peça sua declaração pela internet. No primeiro acesso, tenha sua
                matrícula e data de nascimento em mãos.
              </p>
            </div>
            <CrossAppLink
              className="ete-button ete-button--secondary"
              href={firstAccessUrl}
              developmentPort={portal.developmentPort}
            >
              Primeiro acesso <span aria-hidden="true">→</span>
            </CrossAppLink>
          </section>
        )}
      </main>
      <SiteFooter
        schoolName={content?.schoolName}
        contact={contact}
        identity={identity}
      />
    </div>
  );
}
