import type { ReactNode } from 'react';
import type { Estrutura } from './site-spaces';
import { StructureIcon } from './structure-icons';
import styles from './space-card.module.css';

// Cartão de um espaço no carrossel "Conheça os nossos espaços". O site monta
// o link para a página do espaço; a prévia da Personalização usa um bloco
// sem link, com a capa escolhida na biblioteca.
export function SpaceCard({
  space,
  image,
  link,
}: {
  space: Pick<Estrutura, 'nome' | 'categoria' | 'resumo' | 'icone'>;
  image?: string;
  link: (className: string, children: ReactNode) => ReactNode;
}) {
  return link(
    styles.card,
    <>
      <span className={styles.visual}>
        {image ? (
          <img src={image} alt="" />
        ) : (
          <StructureIcon name={space.icone} className={styles.icon} />
        )}
        <span className={styles.tag}>{space.categoria}</span>
      </span>
      <span className={styles.body}>
        <strong>{space.nome}</strong>
        <span>{space.resumo}</span>
        <span className={styles.more}>
          Conhecer <span aria-hidden="true">→</span>
        </span>
      </span>
    </>,
  );
}
