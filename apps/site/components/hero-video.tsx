'use client';

import { useEffect, useRef, useState } from 'react';

type Connection = { saveData?: boolean };

// Vídeo de drone no fundo do topo. Sem áudio e em loop; quem prefere menos
// movimento ou economiza dados fica só com a imagem de capa e pode dar play.
export default function HeroVideo() {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const saveData = (navigator as Navigator & { connection?: Connection })
      .connection?.saveData;
    if (reduce.matches || saveData) {
      element.pause();
      setPlaying(false);
      return;
    }
    element.play().catch(() => setPlaying(false));
  }, []);

  const toggle = () => {
    const element = video.current;
    if (!element) return;
    if (element.paused) {
      element
        .play()
        .then(() => setPlaying(true))
        .catch(() => undefined);
    } else {
      element.pause();
      setPlaying(false);
    }
  };

  return (
    <>
      <video
        ref={video}
        className="hero-video"
        muted
        loop
        playsInline
        preload="metadata"
        poster="/video/drone-poster.jpg"
        aria-hidden="true"
      >
        <source
          src="/video/drone-480.mp4"
          type="video/mp4"
          media="(max-width: 700px)"
        />
        <source src="/video/drone-720.mp4" type="video/mp4" />
      </video>
      <button
        type="button"
        className="hero-video-toggle"
        onClick={toggle}
        aria-label={
          playing ? 'Pausar vídeo de fundo' : 'Reproduzir vídeo de fundo'
        }
      >
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          {playing ? (
            <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
          ) : (
            <path d="M8 5.5v13l11-6.5z" />
          )}
        </svg>
      </button>
    </>
  );
}
