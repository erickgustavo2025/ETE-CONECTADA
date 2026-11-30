import { portalAccessEnabled } from '@/lib/portal-access';
import { publicMediaFile } from '@/lib/media-library';
import { mediaFileResponse } from '@/lib/media-route';
export const runtime = 'nodejs';

// Público: arquivo atual de um item liberado para o site (EC-142). O site
// repassa este endereço em /midia/<id>. Item removido ou fechado: 404.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!portalAccessEnabled())
    return Response.json(
      { error: 'Indisponível no momento.' },
      { status: 503 },
    );
  try {
    const file = await publicMediaFile((await params).id, false);
    if (!file)
      return Response.json(
        { error: 'Arquivo não encontrado.' },
        { status: 404 },
      );
    return mediaFileResponse(file, request, 'public, max-age=300');
  } catch {
    return Response.json(
      { error: 'Indisponível no momento.' },
      { status: 503 },
    );
  }
}
