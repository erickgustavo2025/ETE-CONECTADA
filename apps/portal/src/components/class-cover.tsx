import type { SchoolClassSummary } from '@/lib/student-administration-types';
import styles from './class-cards.module.css';

export const courseNames: Record<string, string> = {
  DS: 'Desenvolvimento de Sistemas',
  ADM: 'Administração',
  ENF: 'Enfermagem',
};
const courseArt: Record<string, string> = {
  DS: '/images/cursos/ds.svg',
  ADM: '/images/cursos/adm.svg',
  ENF: '/images/cursos/enfermagem.svg',
};

// Capa da turma: a imagem enviada pela secretaria ou a arte do curso.
export function ClassCover({ row }: { row: SchoolClassSummary }) {
  return (
    <span className={styles.cover} data-course={row.courseLabel}>
      {row.imageId ? (
        <img
          className={styles.photo}
          src={`/api/secretaria/turmas/imagem/${row.imageId}`}
          alt=""
          loading="lazy"
        />
      ) : (
        <span className={styles.art} aria-hidden="true">
          {courseArt[row.courseLabel] && (
            <img src={courseArt[row.courseLabel]} alt="" />
          )}
        </span>
      )}
    </span>
  );
}
