import { headers } from 'next/headers';
import { currentSession, currentSessionHash } from '@/lib/session';
import { portalAccessEnabled } from '@/lib/portal-access';
import { privateHeaders, sameOriginRequest } from '@/lib/private-request';
import {
  accessLimitResponse,
  consumeAccessAttempt,
} from '@/lib/access-throttle';
import { getDb } from '@/lib/db';
import { withApiCanonicalPath } from '@/lib/api-route';
import { createPreviewPass } from '@/lib/site-preview-pass';
import { crossAppDestination } from '../../../../../../../../shared/navigation/cross-app-destination';
export const runtime = 'nodejs';

// EC-161: a Secretaria pede um passe para abrir o site inteiro com o
// rascunho salvo. O passe vai no fragmento do endereço (#), que o navegador
// não envia a servidores nem a registros de acesso.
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
  const session = await currentSession();
  const sessionHash = await currentSessionHash();
  if (!session || !sessionHash)
    return Response.json(
      { error: 'Entre novamente para continuar.' },
      { status: 401, headers: privateHeaders },
    );
  if (session.role !== 'secretary')
    return Response.json(
      { error: 'Somente a secretaria pode abrir a prévia do site.' },
      { status: 403, headers: privateHeaders },
    );
  const limit = accessLimitResponse(
    await consumeAccessAttempt(
      getDb(),
      'student-admin-search',
      session.accountId,
    ),
  );
  if (limit) {
    for (const [k, v] of Object.entries(privateHeaders))
      limit.headers.set(k, v);
    return limit;
  }
  const development = process.env.NODE_ENV === 'development';
  const site = crossAppDestination(
    process.env.SITE_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL,
    {
      development,
      port: 3000,
      requestHost: development ? (await headers()).get('host') : null,
      lanHost: process.env.NEXT_PUBLIC_LAN_HOST,
    },
  );
  const { pass, expiresAt } = createPreviewPass(sessionHash);
  return Response.json(
    {
      pass,
      expiresAt: expiresAt.toISOString(),
      url: site ? new URL(`/previa/entrar#${pass}`, site.href).href : null,
    },
    { headers: privateHeaders },
  );
}
export const POST = withApiCanonicalPath(handlePOST);
