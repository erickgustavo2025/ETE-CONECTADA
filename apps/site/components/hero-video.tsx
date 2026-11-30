'use client';

import { useEffect, useRef, useState } from 'react';

type Connection = { saveData?: boolean };

// Vídeo de drone no fundo do topo. Sem áudio e em loop; quem prefere menos
// movimento ou economiza dados fica só com a imagem de capa e pode dar play.
export default function HeroVideo({
  cover,
  poster = '/video/drone-poster.jpg',
  source,
}: {
  cover?: string;
  poster?: string;
  source?: { src: string; mime: string };
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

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
    element
      .play()
      .then(() => setPlaying(true))
      .catch(() => setPlaying(false));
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

  if (failed)
    return <img className="hero-video" src={cover ?? poster} alt="" />;

  return (
    <>
      <video
        ref={video}
        className="hero-video"
        muted
        loop
        playsInline
        preload="none"
        poster={poster}
        onError={() => setFailed(true)}
        aria-hidden="true"
      >
        {source ? (
          <source
            src={source.src}
            type={source.mime}
            onError={() => setFailed(true)}
          />
        ) : (
          <>
            <source
              src="/video/drone-480.mp4"
              type="video/mp4"
              media="(max-width: 700px)"
            />
            <source
              src="/video/drone-720.mp4"
              type="video/mp4"
              onError={() => setFailed(true)}
            />
          </>
        )}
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
