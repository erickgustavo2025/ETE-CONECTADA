'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Estrutura } from '../content/escola';
import { StructureIcon } from './icons';

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={direction === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
    </svg>
  );
}

export default function StructureCarousel({ items }: { items: Estrutura[] }) {
  const track = useRef<HTMLUListElement>(null);
  const [state, setState] = useState({
    start: true,
    end: false,
    progress: 0,
    visible: 0.3,
  });

  const update = useCallback(() => {
    const element = track.current;
    if (!element) return;
    const max = element.scrollWidth - element.clientWidth;
    setState({
      start: element.scrollLeft <= 4,
      end: element.scrollLeft >= max - 4,
      progress: max > 0 ? element.scrollLeft / max : 1,
      visible: element.clientWidth / element.scrollWidth,
    });
  }, []);

  useEffect(() => {
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [update]);

  const move = (direction: 1 | -1) => {
    const element = track.current;
    if (!element) return;
    const card = element.querySelector('li');
    const step = card ? card.getBoundingClientRect().width + 20 : 320;
    element.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  return (
    <div className="carousel">
      <button
        type="button"
        className="carousel-button carousel-button--prev"
        onClick={() => move(-1)}
        disabled={state.start}
        aria-label="Ver espaços anteriores"
      >
        <Chevron direction="left" />
      </button>
      <ul className="carousel-track" ref={track} onScroll={update}>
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
      <button
        type="button"
        className="carousel-button carousel-button--next"
        onClick={() => move(1)}
        disabled={state.end}
        aria-label="Ver próximos espaços"
      >
        <Chevron direction="right" />
      </button>
      <div className="carousel-progress" aria-hidden="true">
        <span
          style={{
            width: `${Math.min(100, (state.visible + (1 - state.visible) * state.progress) * 100)}%`,
          }}
        />
      </div>
    </div>
  );
}
