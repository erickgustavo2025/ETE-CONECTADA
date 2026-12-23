import type { Metadata } from 'next';
import { SiteFooter, SiteHeader } from '../components/site-shell';
import { portalDestination } from '../lib/portal';

export const metadata: Metadata = {
  title: 'Página não encontrada | ETE Conectada',
};

// Não consulta o conteúdo publicado: endereço errado, inclusive de robôs, não
// deve acordar o portal nem o banco.
export default async function NotFound() {
  const portal = await portalDestination();
  return (
    <div className="site-page">
      <SiteHeader portal={portal} />
      <main id="conteudo" tabIndex={-1} className="preview-notice container">
        <h1>Página não encontrada</h1>
        <p>
          O endereço pode estar errado ou a página pode ter mudado de lugar. Na
          página inicial você encontra os cursos, os espaços e os projetos da
          escola.
        </p>
        <div className="preview-notice-actions">
          <a className="ete-button" href="/">
            Ir para a página inicial
          </a>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
