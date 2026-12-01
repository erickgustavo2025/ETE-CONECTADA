import type { Metadata } from 'next';

// EC-161: a prévia nunca entra em buscadores.
export const metadata: Metadata = {
  title: 'Prévia do site | ETE Conectada',
  robots: { index: false, follow: false },
};

export default function PreviewLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
