import { withApiCanonicalPath } from '@/lib/api-route';
import { sameOriginRequest, privateHeaders } from '@/lib/private-request';
import {
  readAccessBody,
  boundedString,
  validAccessPassword,
} from '@/lib/access-input';
import { NextResponse } from 'next/server';
import {
  consumeAccessAttempt,
  accessLimitResponse,
  clearLoginAttempts,
  clearDeviceAttempts,
} from '@/lib/access-throttle';
import { randomBytes } from 'node:crypto';
import { getDb } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import { createVerifiedSession } from '@/lib/session-record';
import { hashSessionToken } from '@/lib/session';

import {
  createDevicePass,
  deviceCookiePolicy,
  deviceKey,
  readDevicePass,
  validDevicePass,
} from '@/lib/known-device';
import { sessionCookiePolicy, sessionSecondsFor } from '@/lib/session-cookie';
import { portalAccessEnabled } from '@/lib/portal-access';

export const runtime = 'nodejs';

function findAccount(value: string, cpf: string) {
  return getDb().account.findFirst({
    where: {
      status: 'active',
      ...(process.env.NODE_ENV === 'production'
        ? { OR: [{ role: 'student' }, { studentId: null }] }
        : {}),
      ...(value.includes('@')
        ? { email: { equals: value, mode: 'insensitive' as const } }
        : { role: 'student', student: { cpf } }),
    },
    select: {
      id: true,
      role: true,
      passwordHash: true,
      email: true,
      student: { select: { cpf: true } },
    },
  });
}

async function handlePOST(request: Request) {
  if (!portalAccessEnabled()) {
    return NextResponse.json(
      { error: 'Procure a Secretaria para obter ajuda com o acesso.' },
      { status: 404, headers: privateHeaders },
    );
  }

  if (!sameOriginRequest(request))
    return NextResponse.json(
      { error: 'Solicitação não autorizada.' },
      { status: 403, headers: privateHeaders },
    );

  const input = await readAccessBody(request);
  if ('response' in input) return input.response;
  const { identifier, password } = input.body;
  if (
    !boundedString(identifier, 320) ||
    !identifier.trim() ||
    !validAccessPassword(password)
  ) {
    return NextResponse.json(
      { error: 'Não foi possível entrar. Confira os dados e tente novamente.' },
      { status: 400 },
    );
  }

  const value = identifier.trim();
  const cpf = value.replace(/\D/g, '');
  try {
    const db = getDb();
    const normalizedIdentifier = value.includes('@')
      ? value.toLowerCase()
      : cpf;
    const started = performance.now();
    // Aparelho que já entrou nesta conta usa tentativas próprias. Assim, quem
    // erra a senha de propósito em outro aparelho não deixa o dono de fora.
    const device = readDevicePass(request);
    let row: Awaited<ReturnType<typeof findAccount>> | undefined;
    let known = false;
    if (device) {
      const deviceLimit = accessLimitResponse(
        await consumeAccessAttempt(db, 'login-device', device.id),
      );
      row = await findAccount(value, cpf);
      known = row ? validDevicePass(await deviceKey(db), row, device) : false;
      // Aparelho conhecido em pausa não passa para a cota comum da conta.
      if (known && deviceLimit) return deviceLimit;
    }
    if (!known) {
      const limit = accessLimitResponse(
        await consumeAccessAttempt(db, 'login', normalizedIdentifier),
      );
      if (limit) return limit;
      if (row === undefined) row = await findAccount(value, cpf);
      if (row) {
        const accountLimit = accessLimitResponse(
          await consumeAccessAttempt(db, 'login-account', row.id),
        );
        if (accountLimit) return accountLimit;
      }
    }
    const lookupFinished = performance.now();
    // Ausente/inativo também executa scrypt: a resposta não pula o trabalho de senha.
    const dummyHash = `scrypt$${'0'.repeat(32)}$${'0'.repeat(128)}`;
    const valid = await verifyPassword(
      password,
      row?.passwordHash || dummyHash,
    );
    const passwordFinished = performance.now();
    if (!row || !valid) {
      return NextResponse.json(
        {
          error: 'Não foi possível entrar. Confira os dados e tente novamente.',
        },
        { status: 401 },
      );
    }

    const token = randomBytes(32).toString('base64url');
    const sessionSeconds = sessionSecondsFor(row.role);
    const created = await createVerifiedSession(
      getDb(),
      row.id,
      row.passwordHash!,
      row.email,
      hashSessionToken(token),
      new Date(Date.now() + sessionSeconds * 1000),
    );
    if (!created)
      return NextResponse.json(
        {
          error: 'Não foi possível entrar. Confira os dados e tente novamente.',
        },
        { status: 401 },
      );
    const deviceId = known ? device?.id : undefined;
    if (deviceId) await clearDeviceAttempts(db, deviceId);
    else
      await clearLoginAttempts(db, {
        id: row.id,
        email: row.email,
        cpf: row.student?.cpf ?? null,
      });
    const devicePass = createDevicePass(await deviceKey(db), row, deviceId);
    const sessionFinished = performance.now();
    const response = NextResponse.json({ ok: true });
    const cookie = sessionCookiePolicy();
    response.cookies.set(cookie.name, token, {
      ...cookie.options,
      maxAge: sessionSeconds,
    });
    const deviceCookie = deviceCookiePolicy();
    response.cookies.set(deviceCookie.name, devicePass, deviceCookie.options);
    response.headers.set('Cache-Control', 'no-store');
    if (process.env.NODE_ENV === 'development') {
      response.headers.set(
        'Server-Timing',
        [
          `lookup;dur=${(lookupFinished - started).toFixed(1)}`,
          `password;dur=${(passwordFinished - lookupFinished).toFixed(1)}`,
          `session;dur=${(sessionFinished - passwordFinished).toFixed(1)}`,
        ].join(', '),
      );
    }
    return response;
  } catch {
    return NextResponse.json(
      { error: 'Não foi possível concluir o acesso agora. Tente novamente.' },
      { status: 503 },
    );
  }
}

export const POST = withApiCanonicalPath(handlePOST);
