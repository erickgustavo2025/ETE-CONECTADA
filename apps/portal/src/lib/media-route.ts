import { currentSession } from './session';
import { declarationPortalEnabled } from './declaration-documents';
import { requestFailure } from './declaration-requests';
import { privateHeaders, sameOriginRequest } from './private-request';
import { accessLimitResponse, consumeAccessAttempt } from './access-throttle';
import { getDb } from './db';
import type { MediaFileTarget } from './media-library';
import { videoResponse } from './media-storage';

const fail = (error: string, status: number) =>
  Response.json({ error }, { status, headers: privateHeaders });

// Conferências comuns das rotas da biblioteca (EC-142): portal ativo, sessão
// da secretaria, origem nas escritas e limite de tentativas por conta.
export async function mediaSecretary(
  request: Request,
  write: 'media-change' | 'student-admin-search' | null,
): Promise<{ response: Response } | { accountId: string }> {
  if (!declarationPortalEnabled())
    return { response: fail('Página não disponível.', 404) };
  if (write && !sameOriginRequest(request))
    return { response: fail('Origem não autorizada.', 403) };
  const session = await currentSession();
  if (!session)
    return { response: fail('Entre novamente para continuar.', 401) };
  if (session.role !== 'secretary')
    return {
      response: fail(
        'Somente a secretaria pode cuidar das imagens e vídeos.',
        403,
      ),
    };
  if (write) {
    const limit = accessLimitResponse(
      await consumeAccessAttempt(getDb(), write, session.accountId),
    );
    if (limit) {
      for (const [k, v] of Object.entries(privateHeaders))
        limit.headers.set(k, v);
      return { response: limit };
    }
  }
  return { accountId: session.accountId };
}

export function mediaFailure(error: unknown) {
  const result = requestFailure(error);
  return fail(result.error, result.status);
}

// Entrega imagem (do banco) ou vídeo (do volume, com Range).
// Sem cache aqui: o next.config aplica private, no-store a todo /api. O site
// define o cache público ao repassar em /midia.
export function mediaFileResponse(file: MediaFileTarget, request: Request) {
  const headers = { ...privateHeaders, ETag: `"${file.sha256}"` };
  if (request.headers.get('if-none-match') === headers.ETag)
    return new Response(null, { status: 304, headers });
  if (file.kind === 'video')
    return videoResponse(
      file.sha256,
      file.mime,
      request.headers.get('range'),
      headers,
    );
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      ...headers,
      'Content-Type': file.mime,
      'Content-Length': String(file.bytes.length),
    },
  });
}
