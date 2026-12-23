import { createHmac } from 'node:crypto';
import { Prisma, type PrismaClient } from '../generated/prisma/client';

export const accessPolicies = {
  'account-change': { limit: 7, windowMs: 10 * 60_000 },
  'student-admin-search': { limit: 60, windowMs: 5 * 60_000 },
  'student-admin-change': { limit: 20, windowMs: 5 * 60_000 },
  // Biblioteca de imagens e vídeos: a secretaria costuma enviar várias fotos seguidas.
  'media-change': { limit: 60, windowMs: 5 * 60_000 },
  login: { limit: 10, windowMs: 5 * 60_000 },
  registration: { limit: 20, windowMs: 15 * 60_000 },
  'email-verification': { limit: 10, windowMs: 5 * 60_000 },
  'password-recovery': { limit: 5, windowMs: 15 * 60_000 },
  'password-reset-token': { limit: 10, windowMs: 5 * 60_000 },
  'login-account': { limit: 10, windowMs: 5 * 60_000 },
  'document-lookup': { limit: 60, windowMs: 5 * 60_000 },
  'document-name': { limit: 10, windowMs: 5 * 60_000 },
  issuance: { limit: 10, windowMs: 5 * 60_000 },
  'issued-file': { limit: 60, windowMs: 5 * 60_000 },
} as const;
const globalPolicy = { limit: 600, windowMs: 60_000 };
const documentGlobalPolicy = { limit: 300, windowMs: 60_000 };
const adminPolicy = { limit: 120, windowMs: 60_000 };
const privateDocumentPolicy = { limit: 120, windowMs: 60_000 };
export const accessBucketCapacity = 20_000;
export type AccessAction = keyof typeof accessPolicies;
export type AccessDecision =
  { allowed: true } | { allowed: false; retryAfter: number };
type Database = Pick<PrismaClient, '$queryRaw' | '$executeRaw'>;
type Policy = { limit: number; windowMs: number };

// A chave nasce na migração e não muda. Cada admissão confere se ainda é a do banco.
let knownKey: string | undefined;
async function keyMaterial(db: Database) {
  if (knownKey) return knownKey;
  const rows = await db.$queryRaw<Array<{ keyMaterial: string }>>`
    SELECT key_material AS "keyMaterial" FROM access_throttle_state WHERE id = 1
  `;
  if (rows.length !== 1 || !/^[a-f0-9]{64}$/.test(rows[0].keyMaterial))
    throw new Error('Controle de tentativas indisponível.');
  return (knownKey = rows[0].keyMaterial);
}
const fingerprint = (secret: string, action: string, identifier: string) =>
  createHmac('sha256', Buffer.from(secret, 'hex'))
    .update(JSON.stringify([action, identifier]))
    .digest('hex');
const blocked = (milliseconds: number): AccessDecision => ({
  allowed: false,
  retryAfter: Math.max(1, Math.ceil(milliseconds / 1000)),
});

function globalBudget(action: AccessAction): [string, Policy] | null {
  // A entrada HTTP já consumiu o orçamento global antes da consulta da conta.
  if (action === 'login-account') return null;
  if (action.startsWith('student-admin-'))
    return ['global-student-admin', adminPolicy];
  if (action === 'issuance' || action === 'issued-file')
    return ['global-private-document', privateDocumentPolicy];
  // Consultas públicas têm orçamento separado: não gastam admissões de login.
  if (action.startsWith('document-'))
    return ['global-public-document', documentGlobalPolicy];
  return ['global', globalPolicy];
}

// Só devolve linha quando a tentativa coube no limite; recusada, nada é gravado.
// clock_timestamp() vale mesmo depois de esperar outra tentativa da mesma chave.
const charge = (
  key: string | null,
  policy: Policy,
  condition: Prisma.Sql,
) => Prisma.sql`
  INSERT INTO access_attempt_buckets AS bucket (key, used, window_started_at, expires_at)
  SELECT ${key}::char(64), 1, clock_timestamp(),
    clock_timestamp() + ${policy.windowMs}::double precision * interval '1 millisecond'
  WHERE ${condition}
    -- Limita também a quantidade de identificadores inventados.
    AND (EXISTS (SELECT 1 FROM access_attempt_buckets WHERE key = ${key}::char(64))
      OR (SELECT count(*) FROM access_attempt_buckets) < ${accessBucketCapacity}::integer)
  ON CONFLICT (key) DO UPDATE SET
    used = CASE WHEN bucket.expires_at <= clock_timestamp()
      THEN 1 ELSE bucket.used + 1 END,
    window_started_at = CASE WHEN bucket.expires_at <= clock_timestamp()
      THEN clock_timestamp() ELSE bucket.window_started_at END,
    expires_at = CASE WHEN bucket.expires_at <= clock_timestamp()
      THEN clock_timestamp() + ${policy.windowMs}::double precision * interval '1 millisecond'
      ELSE bucket.expires_at END
  WHERE bucket.expires_at <= clock_timestamp()
    OR bucket.used < ${policy.limit}::integer
  RETURNING 1`;

// Um processo por minuto apaga os vencidos, sem esperar contadores em uso.
const sweepExpired = (db: Database) => db.$executeRaw`
  WITH due AS (
    UPDATE access_throttle_state SET last_sweep_at = clock_timestamp()
    WHERE id = 1 AND last_sweep_at <= clock_timestamp() - interval '1 minute'
    RETURNING 1
  )
  DELETE FROM access_attempt_buckets WHERE key IN (
    SELECT key FROM access_attempt_buckets
    WHERE expires_at <= clock_timestamp() AND EXISTS (SELECT 1 FROM due)
    FOR UPDATE SKIP LOCKED
  )`;

// Uma única instrução cobra a escola e depois a pessoa. É atômica, e a linha
// global fica travada só dentro do banco, nunca durante a viagem pela rede.
// O relógio é do PostgreSQL e o contador é compartilhado entre processos/reinícios.
export async function consumeAccessAttempt(
  db: PrismaClient,
  action: AccessAction,
  identifier: string,
): Promise<AccessDecision> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const secret = await keyMaterial(db);
    const own = fingerprint(secret, action, identifier);
    const global = globalBudget(action);
    const shared = global ? fingerprint(secret, global[0], '') : null;
    const ready = Prisma.sql`EXISTS (SELECT 1 FROM state)`;
    const [row] = await db.$queryRaw<
      Array<{ allowed: boolean; waitMs: number | null; sweepDue: boolean }>
    >`
      WITH state AS (
        SELECT last_sweep_at FROM access_throttle_state
        WHERE id = 1 AND key_material = ${secret}::char(64)
      ), school AS (
        ${charge(shared, global?.[1] ?? globalPolicy, Prisma.sql`${ready} AND ${shared}::char(64) IS NOT NULL`)}
      ), person AS (
        ${charge(own, accessPolicies[action], Prisma.sql`${ready} AND (${shared}::char(64) IS NULL OR EXISTS (SELECT 1 FROM school))`)}
      )
      SELECT EXISTS (SELECT 1 FROM person) AS allowed,
        (SELECT (extract(epoch FROM expires_at - clock_timestamp()) * 1000)::double precision
          FROM access_attempt_buckets
          WHERE key = CASE WHEN ${shared}::char(64) IS NULL OR EXISTS (SELECT 1 FROM school)
            THEN ${own}::char(64) ELSE ${shared}::char(64) END) AS "waitMs",
        last_sweep_at <= clock_timestamp() - interval '1 minute' AS "sweepDue"
      FROM state
    `;
    if (!row) {
      // Sem estado ou com outra chave: lê de novo; se persistir, recusa com erro.
      knownKey = undefined;
      continue;
    }
    if (row.sweepDue) await sweepExpired(db);
    if (row.allowed) return { allowed: true };
    // Sem contador próprio, faltou espaço: a coleta pode ter liberado.
    if (row.waitMs === null && row.sweepDue) continue;
    return blocked(row.waitMs ?? globalPolicy.windowMs);
  }
  throw new Error('Controle de tentativas indisponível.');
}

export function accessLimitResponse(decision: AccessDecision): Response | null {
  return decision.allowed
    ? null
    : Response.json(
        {
          error: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(decision.retryAfter),
            'Cache-Control': 'no-store',
          },
        },
      );
}

export async function clearLoginAttempts(
  db: Database,
  account: { id: string; email: string | null; cpf: string | null },
) {
  const secret = await keyMaterial(db);
  const keys = [fingerprint(secret, 'login-account', account.id)];
  if (account.email)
    keys.push(fingerprint(secret, 'login', account.email.trim().toLowerCase()));
  if (account.cpf)
    keys.push(fingerprint(secret, 'login', account.cpf.replace(/\D/g, '')));
  // Autenticação ou recuperação já conferida; mantém o orçamento global contra abuso.
  // A ordem fixa evita que dois logins da mesma conta travem um ao outro.
  await db.$executeRaw`
    DELETE FROM access_attempt_buckets WHERE key IN (
      SELECT key FROM access_attempt_buckets
      WHERE key IN (${Prisma.join(keys.map((key) => Prisma.sql`${key}::char(64)`))}) ORDER BY key FOR UPDATE
    )`;
}
