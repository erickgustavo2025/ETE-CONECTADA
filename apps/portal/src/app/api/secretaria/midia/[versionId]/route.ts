import { secretaryMediaFile } from '@/lib/media-library';
import {
  mediaFailure,
  mediaFileResponse,
  mediaSecretary,
} from '@/lib/media-route';
export const runtime = 'nodejs';

// Arquivo de qualquer versão da biblioteca (prévia e histórico), só para a
// secretaria.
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
    return mediaFileResponse(file, request);
  } catch (error) {
    return mediaFailure(error);
  }
}
