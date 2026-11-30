import { secretaryMediaFile } from '@/lib/media-library';
import {
  mediaFailure,
  mediaFileResponse,
  mediaSecretary,
} from '@/lib/media-route';
export const runtime = 'nodejs';

// Arquivo de uma versão da biblioteca, só para a secretaria. A versão não
// muda, então o navegador pode guardar a resposta.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ versionId: string }> },
) {
  try {
    const guard = await mediaSecretary(request, null);
    if ('response' in guard) return guard.response;
    const file = await secretaryMediaFile(
      guard.accountId,
      (await params).versionId,
      false,
    );
    return mediaFileResponse(file, request, 'private, max-age=3600');
  } catch (error) {
    return mediaFailure(error);
  }
}
