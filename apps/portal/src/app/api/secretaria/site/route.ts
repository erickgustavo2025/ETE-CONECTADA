import { currentSession } from '@/lib/session';
import { requestFailure } from '@/lib/declaration-requests';
import { portalAccessEnabled } from '@/lib/portal-access';
import {
  privateHeaders,
  sameOriginRequest,
  readPrivateBody,
} from '@/lib/private-request';
import {
  consumeAccessAttempt,
  accessLimitResponse,
} from '@/lib/access-throttle';
import { getDb } from '@/lib/db';
import { withApiCanonicalPath } from '@/lib/api-route';
import { siteContentOperation } from '@/lib/site-content';
export const runtime = 'nodejs';

// EC-139: rascunho, prévia, publicação e restauração do conteúdo do site.
async function handlePOST(request: Request) {
  if (!portalAccessEnabled())
    return Response.json(
      { error: 'Página não disponível.' },
      { status: 404, headers: privateHeaders },
    );
  if (!sameOriginRequest(request))
    return Response.json(
      { error: 'Origem não autorizada.' },
      { status: 403, headers: privateHeaders },
    );
  try {
    const session = await currentSession();
    if (!session)
      return Response.json(
        { error: 'Entre novamente para continuar.' },
        { status: 401, headers: privateHeaders },
      );
    if (session.role !== 'secretary')
      return Response.json(
        { error: 'Somente a secretaria pode editar o site.' },
        { status: 403, headers: privateHeaders },
      );
    const input = await readPrivateBody(request, 192 * 1024);
    if ('response' in input) return input.response;
    const limit = accessLimitResponse(
      await consumeAccessAttempt(
        getDb(),
        input.body.operation === 'read'
          ? 'student-admin-search'
          : 'student-admin-change',
        session.accountId,
      ),
    );
    if (limit) {
      for (const [k, v] of Object.entries(privateHeaders))
        limit.headers.set(k, v);
      return limit;
    }
    return Response.json(
      await siteContentOperation(session.accountId, input.body),
      { headers: privateHeaders },
    );
  } catch (error) {
    const result = requestFailure(error);
    return Response.json(
      { error: result.error },
      { status: result.status, headers: privateHeaders },
    );
  }
}
export const POST = withApiCanonicalPath(handlePOST);
