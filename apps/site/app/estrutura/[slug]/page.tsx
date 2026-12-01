import type { Metadata } from 'next';
import { cache } from 'react';
import SpacePage from '../../../components/space-page';
import { visibleSpaces } from '../../../../../shared/site-content/site-spaces';
import { portalDestination, publishedContent } from '../../../lib/portal';

type Props = { params: Promise<{ slug: string }> };

const readStructure = cache(async () => {
  const portal = await portalDestination();
  const content = await publishedContent(portal?.href);
  return { content, structure: visibleSpaces(content?.spaces) };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { structure } = await readStructure();
  const item = structure.find((entry) => entry.slug === slug);
  return item
    ? {
        title: `${item.nome} | ETE Conectada`,
        description: item.resumo,
      }
    : {};
}

export default async function StructurePage({ params }: Props) {
  const { slug } = await params;
  const { content } = await readStructure();
  return <SpacePage content={content} slug={slug} />;
}
