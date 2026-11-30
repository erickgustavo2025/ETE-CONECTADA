import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { StructureIcon } from '../../../components/icons';
import { SiteFooter, SiteHeader } from '../../../components/site-shell';
import { estrutura } from '../../../content/escola';
import { portalDestination, publishedContent } from '../../../lib/portal';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const item = estrutura.find((entry) => entry.slug === slug);
  return item
    ? {
        title: `${item.nome} | ETE Conectada`,
        description: item.resumo,
      }
    : {};
}

export default async function StructurePage({ params }: Props) {
  const { slug } = await params;
  const index = estrutura.findIndex((entry) => entry.slug === slug);
  if (index < 0) notFound();
  const item = estrutura[index];
  const next = estrutura[(index + 1) % estrutura.length];
  const portal = await portalDestination();
  const content = await publishedContent(portal?.href);

  return (
    <div className="site-page">
      <SiteHeader portal={portal} />
      <main id="conteudo" tabIndex={-1}>
        <div className="detail-hero">
          <div className="container detail-hero-inner">
            <div>
              <Link className="back-link" href="/#estrutura">
                <span aria-hidden="true">←</span> Toda a estrutura
              </Link>
              <span className="detail-tag">{item.categoria}</span>
              <h1>{item.nome}</h1>
              <p>{item.resumo}</p>
            </div>
            <div className="detail-visual">
              {item.imagem ? (
                <img src={item.imagem} alt={item.nome} />
              ) : (
                <StructureIcon name={item.icone} className="detail-icon" />
              )}
            </div>
          </div>
        </div>
        <section className="container detail-body">
          <div>
            <h2>Sobre o espaço</h2>
            <p>{item.descricao}</p>
          </div>
          <div className="detail-highlights">
            <h2>Destaques</h2>
            <ul>
              {item.destaques.map((destaque) => (
                <li key={destaque}>{destaque}</li>
              ))}
            </ul>
          </div>
        </section>
        <nav className="container detail-next" aria-label="Próximo espaço">
          <Link href={`/estrutura/${next.slug}`} className="detail-next-link">
            <span className="muted">Próximo espaço</span>
            <strong>
              {next.nome} <span aria-hidden="true">→</span>
            </strong>
          </Link>
        </nav>
      </main>
      <SiteFooter schoolName={content?.schoolName} contact={content?.contact} />
    </div>
  );
}
