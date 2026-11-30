import { withApiCanonicalPath } from '@/lib/api-route';
import { authorizeMediaActor, registerVideoFile } from '@/lib/media-library';
import { MEDIA_VIDEO_MAX_BYTES } from '@/lib/media-input';
import { mediaFailure, mediaSecretary } from '@/lib/media-route';
import { storeVideo } from '@/lib/media-storage';
import { privateHeaders } from '@/lib/private-request';
export const runtime = 'nodejs';

// EC-142: recebe o vídeo como corpo bruto (MP4 ou WebM, até 200 MB) e grava
// no volume aos poucos. Devolve o sha256 para criar ou editar o item.
async function handlePOST(request: Request) {
  try {
    const guard = await mediaSecretary(request, 'media-change');
    if ('response' in guard) return guard.response;
    const length = Number(request.headers.get('content-length'));
    if (!request.body || !Number.isSafeInteger(length) || length <= 0)
      return Response.json(
        { error: 'Escolha um vídeo MP4 ou WebM de até 200 MB.' },
        { status: 411, headers: privateHeaders },
      );
    if (length > MEDIA_VIDEO_MAX_BYTES)
      return Response.json(
        { error: 'Escolha um vídeo MP4 ou WebM de até 200 MB.' },
        { status: 413, headers: privateHeaders },
      );
    // Conta revalidada no banco antes de ocupar o disco.
    await authorizeMediaActor(guard.accountId);
    const file = await storeVideo(request.body, length);
    return Response.json(await registerVideoFile(guard.accountId, file), {
      headers: privateHeaders,
    });
  } catch (error) {
    return mediaFailure(error);
  }
}
export const POST = withApiCanonicalPath(handlePOST);
