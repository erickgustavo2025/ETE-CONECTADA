import Image from 'next/image';
import { resolveIdentityMedia } from '../../../shared/site-content/site-identity';
import {
  SchoolNumber,
  SchoolNumbersBand,
} from '../../../shared/site-content/school-numbers';
import {
  CardGrid,
  CourseCard,
  ProjectCard,
  type CardPhoto,
} from '../../../shared/site-content/site-cards';
import { SchoolHero } from '../../../shared/site-content/school-hero';
import { SchoolAbout } from '../../../shared/site-content/school-about';
import { SchoolLocation } from '../../../shared/site-content/school-location';
import { SchoolTimeline } from '../../../shared/site-content/school-timeline';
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
import CountUp from './count-up';
import EnrollmentNumbers from './enrollment-numbers';
import HeroVideo from './hero-video';
import ModalityTabs from './modality-tabs';
import StructureCarousel from './structure-carousel';
import { BrandImage, SiteFooter, SiteHeader } from './site-shell';
import {
  escola,
  historia,
  patrono,
  simbolos,
  type Modalidade,
} from '../content/escola';
import { portalDestination, schoolNumbers } from '../lib/portal';
import type { SiteContent } from '../../../shared/site-content/site-content';
import type { PublicMediaItem } from '../../../shared/media/public-media';
import { publishedCourses } from '../../../shared/site-content/site-courses';
import {
  publishedProjects,
  type ProjectEdit,
} from '../../../shared/site-content/site-projects';
import type { SiteCourses } from '../../../shared/site-content/site-courses';

type CourseCardData = ReturnType<typeof publishedCourses>[number] & {
  imagens: PublicMediaItem[];
  simbolo?: PublicMediaItem;
};

// EC-148: texto publicado por cima do próprio, curso a curso. Só entram fotos
// que continuam liberadas na biblioteca.
function courseCards(
  edits: SiteCourses | undefined,
  media: PublicMediaItem[],
): CourseCardData[] {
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

function photosOf(images: PublicMediaItem[]): CardPhoto[] {
  return images.map((foto) => ({
    id: foto.id,
    src: mediaSource(foto),
    alt: foto.altText,
    width: foto.width,
    height: foto.height,
  }));
}

function CourseList({
  mode,
  courses,
}: {
  mode: Modalidade;
  courses: CourseCardData[];
}) {
  return (
    <CardGrid>
      {courses
        .filter((curso) => curso.modalidade === mode)
        .map((curso) => (
          <CourseCard
            key={curso.slug}
            course={curso}
            photos={photosOf(curso.imagens)}
            symbol={
              curso.simbolo ? (
                <img
                  src={mediaSource(curso.simbolo)}
                  alt={curso.simbolo.altText}
                />
              ) : simbolos[curso.sigla] ? (
                <img src={simbolos[curso.sigla]} alt="" />
              ) : (
                curso.sigla
              )
            }
          />
        ))}
    </CardGrid>
  );
}

type ProjectCardData = ReturnType<typeof publishedProjects>[number] & {
  imagens: PublicMediaItem[];
  filme: PublicMediaItem | undefined;
};

// EC-150: lista publicada pela secretaria (só os visíveis) ou a do site.
function projectCards(
  edits: ProjectEdit[] | undefined,
  media: PublicMediaItem[],
): ProjectCardData[] {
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
  projects: ProjectCardData[];
}) {
  const list = projects.filter((projeto) => projeto.modalidade === mode);
  if (!list.length)
    return <p className="muted">Em breve, os projetos desta modalidade.</p>;
  return (
    <CardGrid>
      {list.map((projeto) => (
        <ProjectCard
          key={projeto.id}
          project={projeto}
          photos={photosOf(projeto.imagens)}
          video={
            projeto.filme && {
              src: mediaSource(projeto.filme),
              poster: projeto.filme.poster
                ? mediaPoster(projeto.filme)
                : undefined,
              alt: projeto.filme.altText,
            }
          }
        />
      ))}
    </CardGrid>
  );
}

// Página inicial do site. Recebe o conteúdo publicado (/) ou o rascunho
// salvo (prévia privada da secretaria, /previa, EC-161); na prévia, os links
// internos continuam dentro de /previa.
export default async function HomePage({
  content,
  preview = false,
}: {
  content: SiteContent | null;
  preview?: boolean;
}) {
  const portal = await portalDestination();
  const showLiveNumbers = process.env.PUBLIC_SCHOOL_NUMBERS_ENABLED === 'true';
  const liveNumbers = showLiveNumbers
    ? await schoolNumbers(portal?.href)
    : null;
  const home = preview ? '/previa' : '/';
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
      <SiteHeader portal={portal} identity={identity} home={home} />
      <main id="conteudo" tabIndex={-1}>
        <SchoolHero
          schoolName={content?.schoolName ?? escola.nome}
          hero={hero}
          titleId="intro-title"
          sectionClassName="container"
          background={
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
          }
          logo={
            <BrandImage
              item={identity.schoolLogo}
              src="/images/ete-jose-david-gil-rodrigues-logo.png"
              alt="Logo da escola"
              width={657}
              height={544}
            />
          }
          coursesAction={(className) => (
            <a className={className} href="#cursos">
              {hero.coursesLabel} <span aria-hidden="true">→</span>
            </a>
          )}
          portalAction={
            portal
              ? (className) => (
                  <CrossAppLink
                    className={className}
                    href={portal.href}
                    developmentPort={portal.developmentPort}
                  >
                    {hero.portalLabel} <span aria-hidden="true">↗</span>
                  </CrossAppLink>
                )
              : undefined
          }
        />

        <SchoolNumbersBand listClassName="container">
          <EnrollmentNumbers initial={liveNumbers} live={showLiveNumbers} />
          <SchoolNumber
            value={<CountUp value={numeros.classrooms} />}
            label="salas de aula"
          />
          <SchoolNumber
            value={numeros.foundedYear}
            label="ano de inauguração"
          />
        </SchoolNumbersBand>

        <section id="sobre" className="about container">
          <div className="about-intro">
            <SchoolAbout
              history={history}
              patronName={patrono.nome}
              biography={patron.biography}
              caption={portraitText.caption}
              mark="JD"
              photo={
                portrait ? (
                  <img
                    src={mediaSource(portrait)}
                    alt={portraitText.alt}
                    width={200}
                    height={200}
                  />
                ) : patrono.foto ? (
                  <Image
                    src={patrono.foto}
                    alt={portraitText.alt}
                    width={200}
                    height={200}
                  />
                ) : null
              }
            />
          </div>
          <SchoolTimeline entries={timeline} />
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
              <StructureCarousel
                items={spaces}
                basePath={preview ? '/previa/estrutura' : '/estrutura'}
              />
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
          <SchoolLocation
            contact={contact}
            routeUrl={routeUrl}
            photo={
              locationPhoto && {
                image: (
                  <img
                    src={mediaSource(locationPhoto)}
                    alt={locationPhoto.altText}
                    width={locationPhoto.width ?? undefined}
                    height={locationPhoto.height ?? undefined}
                    loading="lazy"
                  />
                ),
                caption: [locationPhoto.caption, locationPhoto.credit]
                  .filter(Boolean)
                  .join(' · '),
              }
            }
            map={(className) => (
              <iframe
                className={className}
                title="Mapa com a localização da escola"
                src={mapSrc}
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            )}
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
