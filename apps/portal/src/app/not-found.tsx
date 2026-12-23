import type { Metadata } from 'next';
import Link from 'next/link';
import PortalFrame from '@/components/portal-frame';

export const metadata: Metadata = {
  title: 'Página não encontrada | ETE CONECTADA',
};

export default function NotFound() {
  return (
    <PortalFrame>
      <main id="conteudo" tabIndex={-1} className="confirmation-page">
        <section className="confirmation-card">
          <h1>Página não encontrada</h1>
          <p>
            O endereço pode estar errado, ou sua conta não tem acesso a esta
            página.
          </p>
          <Link className="ete-button" href="/">
            Ir para o início
          </Link>
        </section>
      </main>
    </PortalFrame>
  );
}
