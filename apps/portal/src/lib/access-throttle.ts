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
  // Aparelho que já entrou na conta: tentativas próprias, fora das de estranhos.
  'login-device': { limit: 10, windowMs: 5 * 60_000 },
  'document-lookup': { limit: 60, windowMs: 5 * 60_000 },
  'document-name': { limit: 10, windowMs: 5 * 60_000 },
  issuance: { limit: 10, windowMs: 5 * 60_000 },
  'issued-file': { limit: 60, windowMs: 5 * 60_000 },
} as const;
const minute = 60_000;
// Cada fluxo tem sua cota da escola inteira: cadastro cheio não derruba o login.
const sharedPolicies = {
  global: { limit: 600, windowMs: minute },
  'global-registration': { limit: 600, windowMs: minute },
  'global-recovery': { limit: 300, windowMs: minute },
  'global-account': { limit: 300, windowMs: minute },
  'global-public-document': { limit: 300, windowMs: minute },
  'global-student-admin': { limit: 120, windowMs: minute },
  'global-private-document': { limit: 120, windowMs: minute },
} as const;
export const accessBucketCapacity = 20_000;
// Perto do teto, contador novo só entra um por vez. A folga cobre as tentativas
// que já estavam em andamento: no máximo duas linhas por conexão do banco.
export const accessBucketReserve = 1_000;
// Número fixo que identifica a trava de vagas entre todos os processos.
const capacityLock = 5_060_166;
export type AccessAction = keyof typeof accessPolicies;
const sharedBudget: Record<AccessAction, keyof typeof sharedPolicies> = {
  login: 'global',
  'login-account': 'global',
  'login-device': 'global',
  registration: 'global-registration',
  'email-verification': 'global-registration',
  'password-recovery': 'global-recovery',
  'password-reset-token': 'global-recovery',
  'account-change': 'global-account',
  'media-change': 'global-account',
  'document-lookup': 'global-public-document',
  'document-name': 'global-public-document',
  'student-admin-search': 'global-student-admin',
  'student-admin-change': 'global-student-admin',
  issuance: 'global-private-document',
  'issued-file': 'global-private-document',
};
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
  const budget = sharedBudget[action];
  return [budget, sharedPolicies[budget]];
}

// Só devolve linha quando a tentativa coube no limite; recusada, nada é gravado.
// clock_timestamp() vale mesmo depois de esperar outra tentativa da mesma chave.
const charge = (
  key: string | null,
  policy: Policy,
  condition: Prisma.Sql,
  capacity: number,
  added: Prisma.Sql,
) => Prisma.sql`
  INSERT INTO access_attempt_buckets AS bucket (key, used, window_started_at, expires_at)
  SELECT ${key}::char(64), 1, clock_timestamp(),
    clock_timestamp() + ${policy.windowMs}::double precision * interval '1 millisecond'
  WHERE ${condition}
    -- Limita também a quantidade de identificadores inventados.
    AND (EXISTS (SELECT 1 FROM access_attempt_buckets WHERE key = ${key}::char(64))
      OR (SELECT count(*) FROM access_attempt_buckets) + ${added} < ${capacity}::integer)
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

type Charge = { allowed: boolean; waitMs: number | null; sweepDue: boolean };

// Uma única instrução cobra a escola e depois a pessoa. É atômica, e a linha
// global fica travada só dentro do banco, nunca durante a viagem pela rede.
// O relógio é do PostgreSQL e o contador é compartilhado entre processos/reinícios.
async function chargeAttempt(
  db: Database,
  secret: string,
  action: AccessAction,
  identifier: string,
  exclusive: boolean,
): Promise<Charge | undefined> {
  const own = fingerprint(secret, action, identifier);
  const global = globalBudget(action);
  const shared = global ? fingerprint(secret, global[0], '') : null;
  const ready = Prisma.sql`EXISTS (SELECT 1 FROM state)`;
  // Quem já tem a trava exclusiva pode usar as últimas vagas. Os demais avisam
  // que estão gravando, para a contagem exclusiva esperar por eles.
  const capacity = exclusive
    ? accessBucketCapacity
    : accessBucketCapacity - accessBucketReserve;
  const writing = exclusive
    ? Prisma.sql`true`
    : Prisma.sql`pg_advisory_xact_lock_shared(${capacityLock}::bigint) IS NOT NULL`;
  // A contagem é uma foto do início: inclui à parte o contador global recém-criado.
  const createdGlobal = Prisma.sql`(CASE WHEN ${shared}::char(64) IS NULL OR EXISTS (
    SELECT 1 FROM access_attempt_buckets WHERE key = ${shared}::char(64)) THEN 0 ELSE 1 END)`;
  const [row] = await db.$queryRaw<Charge[]>`
    WITH state AS MATERIALIZED (
      SELECT last_sweep_at, ${writing} AS writing FROM access_throttle_state
      WHERE id = 1 AND key_material = ${secret}::char(64)
    ), school AS (
      ${charge(shared, global?.[1] ?? sharedPolicies.global, Prisma.sql`${ready} AND ${shared}::char(64) IS NOT NULL`, capacity, Prisma.sql`0`)}
    ), person AS (
      ${charge(own, accessPolicies[action], Prisma.sql`${ready} AND (${shared}::char(64) IS NULL OR EXISTS (SELECT 1 FROM school))`, capacity, createdGlobal)}
    )
    SELECT EXISTS (SELECT 1 FROM person) AS allowed,
      (SELECT (extract(epoch FROM expires_at - clock_timestamp()) * 1000)::double precision
        FROM access_attempt_buckets
        WHERE key = CASE WHEN ${shared}::char(64) IS NULL OR EXISTS (SELECT 1 FROM school)
          THEN ${own}::char(64) ELSE ${shared}::char(64) END) AS "waitMs",
      last_sweep_at <= clock_timestamp() - interval '1 minute' AS "sweepDue"
    FROM state
  `;
  return row;
}

// Só roda com a tabela quase cheia. A trava vem em uma instrução própria: a
// contagem seguinte já enxerga tudo o que foi gravado antes dela.
const chargeLastSlots = (
  db: PrismaClient,
  secret: string,
  action: AccessAction,
  identifier: string,
) =>
  db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${capacityLock}::bigint)`;
      return chargeAttempt(tx, secret, action, identifier, true);
    },
    { maxWait: 3000, timeout: 5000 },
  );

export async function consumeAccessAttempt(
  db: PrismaClient,
  action: AccessAction,
  identifier: string,
): Promise<AccessDecision> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const secret = await keyMaterial(db);
    let row = await chargeAttempt(db, secret, action, identifier, false);
    if (row?.sweepDue) await sweepExpired(db);
    // Recusa sem contador próprio é falta de vaga, não limite atingido.
    if (row && !row.allowed && row.waitMs === null)
      row = await chargeLastSlots(db, secret, action, identifier);
    if (!row) {
      // Sem estado ou com outra chave: lê de novo; se persistir, recusa com erro.
      knownKey = undefined;
      continue;
    }
    if (row.allowed) return { allowed: true };
    return blocked(row.waitMs ?? minute);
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

// Entrada por aparelho conhecido: não devolve tentativas a quem está tentando de fora.
export async function clearDeviceAttempts(db: Database, deviceId: string) {
  const key = fingerprint(await keyMaterial(db), 'login-device', deviceId);
  await db.$executeRaw`
    DELETE FROM access_attempt_buckets WHERE key = ${key}::char(64)`;
}
