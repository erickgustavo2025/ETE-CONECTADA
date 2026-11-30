import { withApiCanonicalPath } from '@/lib/api-route';
import { portalAccessEnabled } from '@/lib/portal-access';
import { publishedMedia } from '@/lib/media-library';
export const runtime = 'nodejs';

// Público: catálogo dos itens liberados para o site (EC-142), sem nome
// interno nem autoria. Os arquivos ficam em /midia/<id> e /midia/<id>/capa.
async function handleGET() {
  if (!portalAccessEnabled())
    return Response.json(
      { error: 'Indisponível no momento.' },
      { status: 503 },
    );
  try {
    return Response.json({ items: await publishedMedia() });
  } catch {
    return Response.json(
      { error: 'Indisponível no momento.' },
      { status: 503 },
    );
  }
}
export const GET = withApiCanonicalPath(handleGET);
