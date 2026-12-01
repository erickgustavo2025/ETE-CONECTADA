import type { ReactNode } from 'react';
import { courseStageLabel, type publishedCourses } from './site-courses';
import type { publishedProjects } from './site-projects';
import styles from './site-cards.module.css';

// Cartões de curso e de projeto como aparecem no site. Os editores de cursos
// e de projetos usam os mesmos componentes na prévia, então fotos, recortes,
// vídeo, ordem e ementas aparecem para a Secretaria como o visitante verá.
// Cada app resolve os endereços das mídias (site: /midia; portal: biblioteca).

export type CardPhoto = {
  id: string;
  src: string;
  alt: string;
  width?: number | null;
  height?: number | null;
};

export type CardVideo = { src: string; poster?: string; alt: string };

type PublishedCourse = ReturnType<typeof publishedCourses>[number];
type PublishedProject = ReturnType<typeof publishedProjects>[number];

export function CardGrid({ children }: { children: ReactNode }) {
  return (
    <div className={styles.wrap}>
      <div className={styles.grid}>{children}</div>
    </div>
  );
}

function Photos({ label, photos }: { label: string; photos: CardPhoto[] }) {
  if (!photos.length) return null;
  return (
    <ul className={styles.photos} aria-label={label}>
      {photos.map((photo) => (
        <li key={photo.id}>
          <img
            src={photo.src}
            alt={photo.alt}
            width={photo.width ?? undefined}
            height={photo.height ?? undefined}
            loading="lazy"
            decoding="async"
          />
        </li>
      ))}
    </ul>
  );
}

export function CourseCard({
  course,
  symbol,
  photos,
}: {
  course: PublishedCourse;
  // Símbolo do curso já montado: imagem da biblioteca, SVG próprio ou sigla.
  symbol: ReactNode;
  photos: CardPhoto[];
}) {
  return (
    <article className={styles.card}>
      <div className={styles.courseHead}>
        <span className={styles.badge}>{symbol}</span>
        <div>
          <h3>{course.nome}</h3>
          <p className={styles.muted}>{course.resumo}</p>
        </div>
      </div>
      <Photos label={`Fotos de ${course.nome}`} photos={photos} />
      <dl className={styles.facts}>
        <div>
          <dt>Turno</dt>
          <dd>{course.turno}</dd>
        </div>
        <div>
          <dt>Horário</dt>
          <dd>{course.horario}</dd>
        </div>
        <div>
          <dt>Duração</dt>
          <dd>{course.duracao}</dd>
        </div>
        {course.vagas && (
          <div>
            <dt>Vagas</dt>
            <dd>{course.vagas}</dd>
          </div>
        )}
      </dl>
      <details className={styles.more}>
        <summary>O que você aprende</summary>
        <ul>
          {course.aprende.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p>
          <strong>Onde atuar:</strong> {course.atuacao}
        </p>
      </details>
      {(course.ementas?.some(Boolean) || course.documentoUrl) && (
        <details className={styles.more}>
          <summary>Ementas e documento oficial</summary>
          <dl className={styles.syllabus}>
            {course.ementas?.map((syllabus, index) =>
              syllabus ? (
                <div key={index}>
                  <dt>{courseStageLabel(course.modalidade, index + 1)}</dt>
                  <dd>{syllabus}</dd>
                </div>
              ) : null,
            )}
          </dl>
          {course.documentoUrl && (
            <a href={course.documentoUrl} rel="noreferrer">
              Abrir documento oficial
            </a>
          )}
        </details>
      )}
    </article>
  );
}

export function ProjectCard({
  project,
  photos,
  video,
}: {
  project: PublishedProject;
  photos: CardPhoto[];
  video?: CardVideo;
}) {
  return (
    <article className={`${styles.card} ${styles.project}`}>
      <Photos label={`Fotos de ${project.titulo}`} photos={photos} />
      {video && (
        <video
          className={styles.video}
          src={video.src}
          poster={video.poster}
          controls
          preload="none"
          aria-label={video.alt}
        />
      )}
      <span className={styles.projectMeta}>
        {project.destaque && (
          <strong className={styles.highlight}>Destaque · </strong>
        )}
        {project.ano} · {project.cursos}
      </span>
      <h3>{project.titulo}</h3>
      <p>{project.resumo}</p>
      {project.descricao && (
        <details className={styles.more}>
          <summary>Saiba mais</summary>
          <p>{project.descricao}</p>
        </details>
      )}
      {project.link && (
        <a href={project.link} rel="noreferrer">
          Ler mais <span aria-hidden="true">↗</span>
        </a>
      )}
    </article>
  );
}
