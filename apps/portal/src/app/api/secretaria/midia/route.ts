import { withApiCanonicalPath } from '@/lib/api-route';
import { mediaLibraryOperation } from '@/lib/media-library';
import { mediaFailure, mediaSecretary } from '@/lib/media-route';
import { privateHeaders, readPrivateBody } from '@/lib/private-request';
export const runtime = 'nodejs';

// EC-142: listar, ver histórico, criar, editar, remover e restaurar itens da
// biblioteca. Imagens chegam em base64 (até 2 MB); vídeos são enviados antes
// por /api/secretaria/midia/video e entram aqui pelo sha256 devolvido.
async function handlePOST(request: Request) {
  try {
    const input = await readPrivateBody(request, 6_000_000);
    if ('response' in input) return input.response;
    const operation = String(input.body.operation);
    const guard = await mediaSecretary(
      request,
      operation === 'list' || operation === 'history'
        ? 'student-admin-search'
        : 'media-change',
    );
    if ('response' in guard) return guard.response;
    return Response.json(
      await mediaLibraryOperation(guard.accountId, input.body),
      { headers: privateHeaders },
    );
  } catch (error) {
    return mediaFailure(error);
  }
}
export const POST = withApiCanonicalPath(handlePOST);
