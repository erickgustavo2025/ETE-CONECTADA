import { withApiCanonicalPath } from '@/lib/api-route';
import { portalAccessEnabled } from '@/lib/portal-access';
import { publishedSiteContent } from '@/lib/site-content';
export const runtime = 'nodejs';

// Público: o site institucional lê só a última versão publicada (EC-139).
// 204 quando a secretaria ainda não publicou nada: o site usa o texto próprio.
async function handleGET() {
  if (!portalAccessEnabled())
    return Response.json(
      { error: 'Conteúdo indisponível no momento.' },
      { status: 503 },
    );
  try {
    const published = await publishedSiteContent();
    if (!published) return new Response(null, { status: 204 });
    return Response.json(published);
  } catch {
    return Response.json(
      { error: 'Conteúdo indisponível no momento.' },
      { status: 503 },
    );
  }
}
export const GET = withApiCanonicalPath(handleGET);
