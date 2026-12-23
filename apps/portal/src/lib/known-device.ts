import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { PrismaClient } from '../generated/prisma/client';
import { sessionCookiePolicy } from './session-cookie';

export const knownDeviceSeconds = 60 * 60 * 24 * 180;

type Account = { id: string; passwordHash: string | null };
export type DevicePass = { id: string; expires: number; mac: string };

// Aparelho que já entrou nesta conta com a senha certa. O cookie não autentica:
// só separa as tentativas dele das tentativas de aparelhos desconhecidos.
export function deviceCookiePolicy(
  env: Record<string, string | undefined> = process.env,
) {
  const { name, options } = sessionCookiePolicy(env);
  return {
    name: name.replace(/session$/, 'device'),
    options: { ...options, maxAge: knownDeviceSeconds },
  };
}

export function parseDevicePass(value: unknown): DevicePass | null {
  if (typeof value !== 'string') return null;
  const match = /^([A-Za-z0-9_-]{22})\.(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(
    value,
  );
  return match
    ? { id: match[1], expires: Number(match[2]), mac: match[3] }
    : null;
}

export function readDevicePass(request: Request) {
  const { name } = deviceCookiePolicy();
  const pair = (request.headers.get('cookie') ?? '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return parseDevicePass(pair?.slice(name.length + 1));
}

// A senha guardada entra na assinatura: trocar a senha esquece os aparelhos.
const sign = (key: string, account: Account, id: string, expires: number) =>
  createHmac('sha256', Buffer.from(key, 'hex'))
    .update(
      JSON.stringify([
        'known-device',
        account.id,
        account.passwordHash,
        id,
        expires,
      ]),
    )
    .digest('base64url');

export function createDevicePass(
  key: string,
  account: Account,
  id = randomBytes(16).toString('base64url'),
  now = Date.now(),
) {
  const expires = Math.floor(now / 1000) + knownDeviceSeconds;
  return `${id}.${expires}.${sign(key, account, id, expires)}`;
}

export function validDevicePass(
  key: string,
  account: Account,
  pass: DevicePass,
  now = Date.now(),
) {
  if (!account.passwordHash || pass.expires * 1000 <= now) return false;
  const expected = Buffer.from(sign(key, account, pass.id, pass.expires));
  const received = Buffer.from(pass.mac);
  return (
    expected.length === received.length && timingSafeEqual(expected, received)
  );
}

// Mesmo segredo persistente dos contadores de tentativas; nunca sai do servidor.
export async function deviceKey(db: PrismaClient) {
  const state = await db.accessThrottleState.findUnique({
    where: { id: 1 },
    select: { keyMaterial: true },
  });
  if (!state || !/^[a-f0-9]{64}$/.test(state.keyMaterial))
    throw new Error('Controle de tentativas indisponível.');
  return state.keyMaterial;
}
