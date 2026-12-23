import type { Metadata } from 'next';
import { connection } from 'next/server';
import { headers } from 'next/headers';
import { portalMaintenanceView } from '@/lib/portal-maintenance-gate';
import './globals.css';
import localFont from 'next/font/local';

const display = localFont({
  src: '../../../../shared/fonts/manrope.woff2',
  weight: '200 800',
  variable: '--font-manrope',
  display: 'swap',
});
const body = localFont({
  src: '../../../../shared/fonts/source-sans-3.woff2',
  weight: '200 900',
  variable: '--font-source',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Portal | ETE CONECTADA',
  description: 'Portal da ETE Advogado José David Gil Rodrigues.',
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Cada resposta precisa do seu próprio nonce; não compartilhar HTML entre requisições.
  await connection();
  // EC-151: durante a manutenção, alunos veem o aviso; a secretaria segue.
  const maintenance = await portalMaintenanceView(
    (await headers()).get('x-portal-path') ?? '',
  );
  return (
    <html lang="pt-BR" className={`${display.variable} ${body.variable}`}>
      <body>
        {maintenance && !maintenance.blocked && (
          <p className="portal-maintenance-banner" role="status">
            {maintenance.secretary
              ? 'O portal está em manutenção para os alunos. A secretaria continua com acesso.'
              : maintenance.message}
          </p>
        )}
        {maintenance?.blocked ? (
          <main id="conteudo" className="portal-maintenance">
            <p>ETE Conectada</p>
            <h1>Portal em manutenção</h1>
            <p>{maintenance.message}</p>
            <a className="ete-button ete-button--secondary" href="/login">
              Entrar como secretaria
            </a>
          </main>
        ) : (
          children
        )}
      </body>
    </html>
  );
}
