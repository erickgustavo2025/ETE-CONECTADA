import { withApiCanonicalPath } from '@/lib/api-route';
import { portalAccessEnabled } from '@/lib/portal-access';
import { sameOriginRequest, privateHeaders } from '@/lib/private-request';
import {
  consumeAccessAttempt,
  accessLimitResponse,
} from '@/lib/access-throttle';
import { readAccessBody, boundedString } from '@/lib/access-input';
import { getDb } from '@/lib/db';
import { registrationWithoutEmail } from '@/lib/verification-delivery';
import {
  databaseErrorResponse,
  disabledResponse,
  normalizeSchoolRegistration,
  normalizeParentName,
  hasRegisteredParentage,
  matchesRegisteredParent,
  validBirthDate,
} from '@/lib/registration';

export const runtime = 'nodejs';

async function handlePOST(request: Request) {
  if (!portalAccessEnabled()) return disabledResponse();
  if (!sameOriginRequest(request))
    return Response.json(
      { error: 'Solicitação não autorizada.' },
      { status: 403, headers: privateHeaders },
    );
  const input = await readAccessBody(request);
  if ('response' in input) return input.response;
  const body = input.body;
  if (
    !boundedString(body.schoolRegistration, 32) ||
    !boundedString(body.birthDate, 10) ||
    // Primeiro passo vem sem filiação; o segundo traz o nome a conferir.
    (body.parentName !== undefined && !normalizeParentName(body.parentName))
  )
    return Response.json({ error: 'Dados inválidos.' }, { status: 400 });
  const schoolRegistration = normalizeSchoolRegistration(
    body.schoolRegistration,
  );
  if (!schoolRegistration || !validBirthDate(body.birthDate))
    return Response.json({ result: 'unmatched' });
  try {
    const limit = accessLimitResponse(
      await consumeAccessAttempt(getDb(), 'registration', schoolRegistration),
    );
    if (limit) return limit;
    const found = await getDb().student.findFirst({
      where: {
        schoolRegistration,
        birthDate: new Date(`${body.birthDate}T00:00:00Z`),
        registrationAllowed: true,
      },
      select: {
        account: { select: { status: true } },
        details: {
          select: { parentOne: true, parentTwo: true, parentageSource: true },
        },
      },
    });
    // Mesmo resultado público para ausente, bloqueado e filiação divergente.
    if (!found)
      return Response.json(
        { result: 'unmatched' },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    // Com filiação registrada, o formulário pede o nome num segundo passo.
    if (hasRegisteredParentage(found.details)) {
      if (body.parentName === undefined)
        return Response.json(
          { result: 'parentage' },
          { headers: { 'Cache-Control': 'no-store' } },
        );
      if (!matchesRegisteredParent(body.parentName, found.details))
        return Response.json(
          { result: 'unmatched' },
          { headers: { 'Cache-Control': 'no-store' } },
        );
    }
    const status = found.account?.status;
    return Response.json(
      {
        ...(status !== 'active' && registrationWithoutEmail()
          ? { directActivation: true }
          : {}),
        result:
          status === 'active'
            ? 'created'
            : status === 'pending'
              ? 'pending'
              : 'eligible',
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return databaseErrorResponse();
  }
}

export const POST = withApiCanonicalPath(handlePOST);
