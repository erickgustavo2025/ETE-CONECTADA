'use client';

import Link from 'next/link';
import { useRef } from 'react';
import type { Estrutura } from '../content/escola';
import { StructureIcon } from './icons';

export default function StructureCarousel({ items }: { items: Estrutura[] }) {
  const track = useRef<HTMLUListElement>(null);
  const move = (direction: 1 | -1) => {
    const element = track.current;
    if (!element) return;
    const card = element.querySelector('li');
    const step = card ? card.getBoundingClientRect().width + 20 : 320;
    element.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  return (
    <div className="carousel">
      <div className="carousel-controls">
        <button
          type="button"
          className="carousel-button"
          onClick={() => move(-1)}
          aria-label="Ver espaços anteriores"
        >
          ←
        </button>
        <button
          type="button"
          className="carousel-button"
          onClick={() => move(1)}
          aria-label="Ver próximos espaços"
        >
          →
        </button>
      </div>
      <ul className="carousel-track" ref={track}>
        {items.map((item) => (
          <li key={item.slug}>
            <Link className="structure-card" href={`/estrutura/${item.slug}`}>
              <span className="structure-visual">
                {item.imagem ? (
                  <img src={item.imagem} alt="" />
                ) : (
                  <StructureIcon name={item.icone} className="structure-icon" />
                )}
                <span className="structure-tag">{item.categoria}</span>
              </span>
              <span className="structure-body">
                <strong>{item.nome}</strong>
                <span>{item.resumo}</span>
                <span className="structure-more">
                  Conhecer <span aria-hidden="true">→</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
