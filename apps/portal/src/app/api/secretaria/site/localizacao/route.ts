import { withApiCanonicalPath } from '@/lib/api-route';
import {
  accessLimitResponse,
  consumeAccessAttempt,
} from '@/lib/access-throttle';
import { getDb } from '@/lib/db';
import { portalAccessEnabled } from '@/lib/portal-access';
import {
  privateHeaders,
  readPrivateBody,
  sameOriginRequest,
} from '@/lib/private-request';
import { readSchoolLocationResults } from '@/lib/school-location-input';
import { currentSession } from '@/lib/session';

export const runtime = 'nodejs';

async function handlePOST(request: Request) {
  const reply = (body: object, status = 200) =>
    Response.json(body, { status, headers: privateHeaders });
  if (!portalAccessEnabled())
    return reply({ error: 'Recurso indisponível.' }, 404);
  if (!sameOriginRequest(request))
    return reply({ error: 'Origem não autorizada.' }, 403);
  try {
    const session = await currentSession();
    if (!session)
      return reply({ error: 'Entre novamente para continuar.' }, 401);
    if (session.role !== 'secretary')
      return reply({ error: 'Acesso restrito à Secretaria.' }, 403);
    const input = await readPrivateBody(request, 1500);
    if ('response' in input) return input.response;
    const query =
      typeof input.body.query === 'string'
        ? input.body.query.trim().replace(/\s+/g, ' ')
        : '';
    if (query.length < 4 || query.length > 180)
      return reply(
        { error: 'Informe um endereço ou lugar com 4 a 180 caracteres.' },
        422,
      );
    const key = process.env.SCHOOL_GEOAPIFY_API_KEY?.trim();
    if (!key) return reply({ available: false, results: [] });
    const limit = accessLimitResponse(
      await consumeAccessAttempt(
        getDb(),
        'student-admin-search',
        session.accountId,
      ),
    );
    if (limit) return limit;
    const endpoint = new URL('https://api.geoapify.com/v1/geocode/search');
    endpoint.search = new URLSearchParams({
      text: query,
      lang: 'pt',
      limit: '5',
      format: 'json',
      filter: 'countrycode:br',
      apiKey: key,
    }).toString();
    const response = await fetch(endpoint, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok)
      return reply(
        { error: 'A busca por endereço está indisponível agora.' },
        502,
      );
    return reply({
      available: true,
      results: readSchoolLocationResults(await response.json()),
    });
  } catch {
    return reply(
      { error: 'A busca por endereço está indisponível agora.' },
      503,
    );
  }
}

export const POST = withApiCanonicalPath(handlePOST);
