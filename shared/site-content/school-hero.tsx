import type { ReactNode } from 'react';
import type { HeroContent } from './site-content';
import styles from './school-hero.module.css';

// Abertura do site: nome da escola, título, chamada, botões e logo com
// legenda. A prévia da Personalização usa o mesmo componente; cada app monta
// o fundo, o logo e os links do seu jeito (vídeo e next/image no site,
// biblioteca de mídia e botões inertes na prévia).
export function SchoolHero({
  schoolName,
  hero,
  heading: Heading = 'h1',
  titleId,
  background,
  logo,
  coursesAction,
  portalAction,
  sectionClassName,
}: {
  schoolName: string;
  hero: HeroContent;
  heading?: 'h1' | 'h2' | 'h3';
  titleId: string;
  background?: ReactNode;
  logo: ReactNode;
  coursesAction: (className: string) => ReactNode;
  portalAction?: (className: string) => ReactNode;
  sectionClassName?: string;
}) {
  return (
    <div className={styles.background}>
      {background}
      <div className={styles.shade} aria-hidden="true" />
      <section
        className={[styles.hero, sectionClassName].filter(Boolean).join(' ')}
        aria-labelledby={titleId}
      >
        <div>
          <p className={styles.label}>
            {schoolName.toLocaleUpperCase('pt-BR')}
          </p>
          <Heading id={titleId} className={styles.title}>
            {hero.headline}
            <br />
            {hero.headlineSecond}
            <br />
            <em>{hero.highlight}</em>
          </Heading>
          <p className={styles.description}>{hero.description}</p>
          <div className={styles.actions}>
            {coursesAction(`${styles.primary} ete-button`)}
            {portalAction?.(styles.textLink)}
          </div>
        </div>
        <div className={styles.stage}>
          {logo}
          <p>{hero.caption}</p>
        </div>
      </section>
    </div>
  );
}
