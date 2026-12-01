import type { ReactNode } from 'react';
import type { IconeEstrutura } from './site-spaces';

// Ícones dos espaços: usados pelo site e pela prévia da Personalização.

const paths: Record<IconeEstrutura, ReactNode> = {
  sala: (
    <>
      <rect x="6" y="8" width="36" height="22" rx="3" />
      <path d="M14 38h20M24 30v8M14 15h12M14 21h18" />
    </>
  ),
  livro: (
    <>
      <path d="M8 10c6-2 11-1 16 3v26c-5-4-10-5-16-3z" />
      <path d="M40 10c-6-2-11-1-16 3v26c5-4 10-5 16-3z" />
    </>
  ),
  computador: (
    <>
      <rect x="7" y="8" width="34" height="23" rx="3" />
      <path d="M17 39h14M24 31v8M18 17l-4 3.5 4 3.5M30 17l4 3.5-4 3.5" />
    </>
  ),
  notebook: (
    <>
      <rect x="10" y="10" width="28" height="19" rx="2.5" />
      <path d="M5 35h38l-3-6H8z" />
    </>
  ),
  cria: (
    <>
      <path d="M24 6l15 8.5v17L24 40 9 31.5v-17z" />
      <path d="M9 14.5 24 23l15-8.5M24 23v17" />
    </>
  ),
  saude: (
    <>
      <rect x="7" y="7" width="34" height="34" rx="8" />
      <path d="M24 15v18M15 24h18" />
    </>
  ),
  ciencia: (
    <>
      <path d="M19 7h10M21 7v12L10 37a3 3 0 0 0 2.6 4.5h22.8A3 3 0 0 0 38 37L27 19V7" />
      <path d="M15 30h18" />
    </>
  ),
  auditorio: (
    <>
      <path d="M6 12h36v14H6z" />
      <path d="M10 34h6M21 34h6M32 34h6M10 40h6M21 40h6M32 40h6" />
    </>
  ),
  quadra: (
    <>
      <rect x="5" y="10" width="38" height="28" rx="2" />
      <path d="M24 10v28" />
      <circle cx="24" cy="24" r="5" />
      <path d="M5 18h5v12H5M43 18h-5v12h5" />
    </>
  ),
};

export function StructureIcon({
  name,
  className,
}: {
  name: IconeEstrutura;
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
