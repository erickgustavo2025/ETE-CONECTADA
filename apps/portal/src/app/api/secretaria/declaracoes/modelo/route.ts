import { withApiCanonicalPath } from '@/lib/api-route';
import { canManageDeclarations } from '@/lib/declaration-access';
import { declarationPortalEnabled } from '@/lib/declaration-configuration';
import { declarationModelOperation } from '@/lib/declaration-model';
import { requestFailure } from '@/lib/declaration-requests';
import { currentSession } from '@/lib/session';
import {
  privateHeaders,
  readPrivateBody,
  sameOriginRequest,
} from '@/lib/private-request';
import {
  accessLimitResponse,
  consumeAccessAttempt,
} from '@/lib/access-throttle';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';

async function handlePOST(request: Request) {
  const failure = (error: string, status: number) =>
    Response.json({ error }, { status, headers: privateHeaders });
  if (!declarationPortalEnabled()) return failure('Recurso indisponível.', 404);
  if (!sameOriginRequest(request))
    return failure('Origem não autorizada.', 403);
  try {
    const session = await currentSession();
    if (!session) return failure('Entre novamente para continuar.', 401);
    if (!canManageDeclarations(session.role))
      return failure('Acesso restrito à Secretaria.', 403);
    const input = await readPrivateBody(request, 1_650_000);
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
    if (limit) return limit;
    const result = await declarationModelOperation(
      session.accountId,
      input.body,
    );
    if (result instanceof Uint8Array)
      return new Response(Buffer.from(result), {
        headers: {
          ...privateHeaders,
          'Content-Type': 'application/pdf',
          'Content-Disposition':
            'inline; filename="previa-modelo-declaracao.pdf"',
        },
      });
    return Response.json(result, { headers: privateHeaders });
  } catch (error) {
    const result = requestFailure(error);
    return failure(result.error, result.status);
  }
}

export const POST = withApiCanonicalPath(handlePOST);
