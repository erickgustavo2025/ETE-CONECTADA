'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Estrutura } from '../content/escola';
import { StructureIcon } from '../../../shared/site-content/structure-icons';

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

  // Barra arrastável: o polegar acompanha o mouse/dedo e rola a trilha junto.
  const bar = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; scroll: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const scrollFromBar = (clientX: number) => {
    const element = track.current;
    const rail = bar.current;
    if (!element || !rail || !drag.current) return;
    const max = element.scrollWidth - element.clientWidth;
    const railWidth = rail.clientWidth * (1 - state.visible);
    if (railWidth <= 0) return;
    element.scrollLeft =
      drag.current.scroll + ((clientX - drag.current.x) / railWidth) * max;
  };

  const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const element = track.current;
    const rail = bar.current;
    if (!element || !rail || event.button !== 0) return;
    event.preventDefault();
    const thumb = (event.target as HTMLElement).closest('.carousel-thumb');
    if (!thumb) {
      // Clique fora do polegar: centraliza o polegar no ponto clicado.
      const box = rail.getBoundingClientRect();
      const ratio =
        (event.clientX - box.left - (box.width * state.visible) / 2) /
        (box.width * (1 - state.visible));
      const max = element.scrollWidth - element.clientWidth;
      element.scrollLeft = Math.max(0, Math.min(1, ratio)) * max;
    }
    drag.current = { x: event.clientX, scroll: element.scrollLeft };
    element.style.scrollSnapType = 'none';
    rail.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    bar.current?.releasePointerCapture(event.pointerId);
    const element = track.current;
    if (element) element.style.scrollSnapType = '';
  };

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
      <div
        ref={bar}
        className={`carousel-progress${dragging ? ' is-dragging' : ''}`}
        aria-hidden="true"
        onPointerDown={startDrag}
        onPointerMove={(event) => scrollFromBar(event.clientX)}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <span
          className="carousel-thumb"
          style={{
            width: `${state.visible * 100}%`,
            left: `${state.progress * (1 - state.visible) * 100}%`,
          }}
        />
      </div>
    </div>
  );
}
