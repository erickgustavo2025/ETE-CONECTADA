import type { ReactNode } from 'react';
import styles from './school-about.module.css';

// História e patrono como aparecem no site. A prévia da Personalização usa o
// mesmo componente, então o que a Secretaria vê é o que o visitante verá.
export function SchoolAbout({
  history,
  patronName,
  biography,
  caption,
  photo,
  mark,
}: {
  history: readonly string[];
  patronName: string;
  biography: string;
  caption?: string;
  // Imagem já montada por cada app (next/image no site, biblioteca no portal).
  photo?: ReactNode;
  mark: string;
}) {
  return (
    <div className={styles.about}>
      <span className={styles.label}>NOSSA HISTÓRIA</span>
      <h2>Uma escola técnica feita para a comunidade.</h2>
      {history
        .filter((paragraph) => paragraph.trim())
        .map((paragraph, index) => (
          <p key={index} className={styles.lead}>
            {paragraph}
          </p>
        ))}
      <aside className={styles.patron}>
        {photo ? (
          <span className={styles.photo}>{photo}</span>
        ) : (
          <span className={styles.mark} aria-hidden="true">
            {mark}
          </span>
        )}
        <div>
          <span className={styles.patronLabel}>QUEM DÁ NOME À ESCOLA</span>
          <h3>{patronName}</h3>
          <p>{biography}</p>
          {caption && photo && <p>{caption}</p>}
        </div>
      </aside>
    </div>
  );
}
