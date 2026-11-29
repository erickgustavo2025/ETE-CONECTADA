import Image from 'next/image';
import CrossAppLink from '../../../shared/navigation/cross-app-link';
import CountUp from '../components/count-up';
import HeroVideo from '../components/hero-video';
import ModalityTabs from '../components/modality-tabs';
import StructureCarousel from '../components/structure-carousel';
import { SiteFooter, SiteHeader } from '../components/site-shell';
import {
  cursos,
  escola,
  estrutura,
  historia,
  linhaDoTempo,
  matriculasDeReferencia,
  patrono,
  projetos,
  simbolos,
  type Modalidade,
} from '../content/escola';
import {
  portalDestination,
  publishedContent,
  schoolNumbers,
} from '../lib/portal';

function CourseList({ mode }: { mode: Modalidade }) {
  return (
    <div className="course-grid">
      {cursos
        .filter((curso) => curso.modalidade === mode)
        .map((curso) => (
          <article key={curso.slug} className="course-card">
            <div className="course-head">
              <span className="course-badge">
                {simbolos[curso.sigla] ? (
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
          </article>
        ))}
    </div>
  );
}

function ProjectList({ mode }: { mode: Modalidade }) {
  const list = projetos.filter((projeto) => projeto.modalidade === mode);
  if (!list.length)
    return <p className="muted">Em breve, os projetos desta modalidade.</p>;
  return (
    <div className="project-grid">
      {list.map((projeto) => (
        <article key={projeto.titulo} className="project-card">
          <span className="project-meta">
            {projeto.ano} · {projeto.cursos}
          </span>
          <h3>{projeto.titulo}</h3>
          <p>{projeto.resumo}</p>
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
  const [liveNumbers, content] = await Promise.all([
    schoolNumbers(portal?.href),
    publishedContent(portal?.href),
  ]);
  const history = content?.history ?? historia;
  const confirmedNumbers = liveNumbers && liveNumbers.total > 0 ? liveNumbers : null;
  const numbers = confirmedNumbers ?? matriculasDeReferencia;
  const firstAccessUrl = portal
    ? new URL('/cadastro', portal.href).toString()
    : null;
  const { lat, lon } = escola.endereco;
  const mapSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${lon - 0.006}%2C${lat - 0.004}%2C${lon + 0.006}%2C${lat + 0.004}&layer=mapnik&marker=${lat}%2C${lon}`;
  const routeUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat}%2C${lon}`;

  return (
    <div className="site-page">
      <SiteHeader portal={portal} />
      <main id="conteudo" tabIndex={-1}>
        <div className="hero-background">
          <HeroVideo />
          <div className="hero-shade" aria-hidden="true" />
          <section className="hero container" aria-labelledby="intro-title">
            <div className="hero-copy">
              <p className="school-label">
                ETE ADVOGADO JOSÉ DAVID GIL RODRIGUES
              </p>
              <h1 id="intro-title">
                Nossa escola.
                <br />
                Sua história.
                <br />
                <em>Mais conectadas.</em>
              </h1>
              <p className="hero-description">
                Ensino Médio Integrado e cursos técnicos gratuitos em
                Administração, Desenvolvimento de Sistemas e Enfermagem, no
                Jardim Jordão.
              </p>
              <div className="hero-actions">
                <a className="primary-button ete-button" href="#cursos">
                  Conhecer os cursos <span aria-hidden="true">→</span>
                </a>
                {portal && (
                  <CrossAppLink
                    className="text-link"
                    href={portal.href}
                    developmentPort={portal.developmentPort}
                  >
                    Acessar meu portal <span aria-hidden="true">↗</span>
                  </CrossAppLink>
                )}
              </div>
            </div>
            <div className="stage-school">
              <Image
                src="/images/ete-jose-david-gil-rodrigues-logo.png"
                alt="Logo da escola"
                width={657}
                height={544}
              />
              <p>
                Da nossa ETE.
                <br />
                Para a nossa comunidade.
              </p>
            </div>
          </section>
        </div>

        <section className="numbers" aria-label="A escola em números">
          <ul className="container numbers-grid">
            <li className="number-main">
              <strong>
                <CountUp value={numbers.total} />
              </strong>
              <span>
                {confirmedNumbers
                  ? 'estudantes com matrícula ativa'
                  : `matrículas em ${matriculasDeReferencia.periodo}`}
              </span>
            </li>
            <li>
              <strong>
                <CountUp value={numbers.integrado} />
              </strong>
              <span>no Integrado</span>
            </li>
            <li>
              <strong>
                <CountUp value={numbers.subsequente} />
              </strong>
              <span>no Subsequente</span>
            </li>
            <li>
              <strong>
                <CountUp value={escola.salas} />
              </strong>
              <span>salas de aula</span>
            </li>
            <li>
              <strong>{escola.anoInauguracao}</strong>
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
              {patrono.foto ? (
                <Image
                  className="patron-photo"
                  src={patrono.foto}
                  alt={`Foto do ${patrono.nome}`}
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
                <p>{patrono.texto}</p>
              </div>
            </aside>
          </div>
          <ol className="timeline">
            {linhaDoTempo.map((item) => (
              <li key={item.marco}>
                <span className="timeline-mark">{item.marco}</span>
                <div>
                  <h3>{item.titulo}</h3>
                  <p>{item.texto}</p>
                </div>
              </li>
            ))}
          </ol>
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
                INTEGRADO: <CourseList mode="INTEGRADO" />,
                SUBSEQUENTE: <CourseList mode="SUBSEQUENTE" />,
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
            <StructureCarousel items={estrutura} />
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
                INTEGRADO: <ProjectList mode="INTEGRADO" />,
                SUBSEQUENTE: <ProjectList mode="SUBSEQUENTE" />,
              }}
            />
          </div>
        </section>

        <section id="localizacao" className="location container">
          <div className="location-copy">
            <span className="small-label">COMO CHEGAR</span>
            <h2>Venha nos visitar</h2>
            <p>
              {escola.endereco.linha1}
              <br />
              {escola.endereco.linha2}
              <br />
              CEP {escola.endereco.cep}
            </p>
            <p className="location-hint">{escola.endereco.referencia}.</p>
            <a
              className="ete-button"
              href={routeUrl}
              target="_blank"
              rel="noreferrer"
            >
              Traçar rota <span aria-hidden="true">↗</span>
            </a>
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
      <SiteFooter schoolName={content?.schoolName} />
    </div>
  );
}
