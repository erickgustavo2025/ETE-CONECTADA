import type { CSSProperties } from 'react';
import styles from './media-library.module.css';

// Como a foto é recortada em cada lugar do site. As proporções vêm dos
// componentes compartilhados (site-cards, space-card, space-detail,
// school-about e school-hero); a galeria do espaço e a foto da localização
// mostram a imagem inteira.
const crops: Array<{ label: string; style: CSSProperties; round?: boolean }> = [
  {
    label: 'Cursos, projetos e página do espaço',
    style: { aspectRatio: '4 / 3', width: '10rem' },
  },
  {
    label: 'Capa no carrossel de espaços',
    style: { aspectRatio: '288 / 170', width: '10rem' },
  },
  {
    label: 'Retrato do patrono',
    style: { aspectRatio: '1', width: '6rem', objectPosition: 'center 40%' },
    round: true,
  },
  {
    label: 'Fundo da abertura no computador',
    style: { aspectRatio: '1440 / 646', width: '14rem' },
  },
  {
    label: 'Fundo da abertura no celular',
    style: { aspectRatio: '320 / 560', width: '5.5rem' },
  },
];

export function MediaCrops({ src }: { src: string }) {
  return (
    <section className={styles.crops} aria-labelledby="media-crops-title">
      <h3 id="media-crops-title">Como a foto aparece no site</h3>
      <ul>
        {crops.map((crop) => (
          <li key={crop.label}>
            <img
              src={src}
              alt=""
              style={crop.style}
              className={crop.round ? styles.round : undefined}
              loading="lazy"
            />
            <span>{crop.label}</span>
          </li>
        ))}
      </ul>
      <p>
        Na galeria de um espaço e na foto da localização, a imagem aparece
        inteira. Se o recorte cortar algo importante, troque por uma foto com o
        assunto mais ao centro.
      </p>
    </section>
  );
}
