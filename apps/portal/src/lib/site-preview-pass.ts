import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { PrismaClient } from '../generated/prisma/client';
import { findSessionRecord, type SessionRecord } from './session-record';

// EC-161: passe para a Secretaria abrir o site inteiro com o rascunho salvo.
// O site fica em outra origem e não recebe o cookie do portal; o passe faz a
// ponte sem guardar nada novo no banco:
//   <referência>.<validade>.<assinatura>
// - referência: hash derivado do hash da sessão (o hash da sessão não sai do
//   portal);
// - validade: segundos desde 1970, no máximo previewPassSeconds à frente;
// - assinatura: HMAC-SHA-256 com o hash da sessão como chave.
// O passe só vale enquanto a sessão da secretaria que o criou estiver ativa:
// sair do portal, a sessão vencer ou a conta deixar de ser da secretaria
// encerra a prévia.
export const previewPassSeconds = 60 * 60;

const passPattern = /^([0-9a-f]{64})\.([0-9]{10})\.([A-Za-z0-9_-]{43})$/;

function reference(sessionHash: string) {
  return createHash('sha256')
    .update(`ete-site-preview:${sessionHash}`)
    .digest('hex');
}

function signature(sessionHash: string, ref: string, expires: number) {
  return createHmac('sha256', sessionHash)
    .update(`${ref}.${expires}`)
    .digest('base64url');
}

export function createPreviewPass(sessionHash: string, now = Date.now()) {
  const ref = reference(sessionHash);
  const expires = Math.floor(now / 1000) + previewPassSeconds;
  return {
    pass: `${ref}.${expires}.${signature(sessionHash, ref, expires)}`,
    expiresAt: new Date(expires * 1000),
  };
}

export function parsePreviewPass(value: unknown, now = Date.now()) {
  if (typeof value !== 'string') return null;
  const match = passPattern.exec(value);
  if (!match) return null;
  const expires = Number(match[2]);
  const seconds = Math.floor(now / 1000);
  if (expires <= seconds || expires > seconds + previewPassSeconds) return null;
  return { ref: match[1], expires, mac: match[3] };
}

export type PreviewPassResult =
  | { status: 'valid'; session: SessionRecord; expiresAt: Date }
  | { status: 'invalid' };

// Procura a sessão entre as da secretaria ainda válidas (poucas) e confere a
// assinatura. Qualquer falha devolve 'invalid', sem dizer qual parte falhou.
export async function verifyPreviewPass(
  db: Pick<PrismaClient, '$queryRaw'>,
  value: unknown,
  now = Date.now(),
): Promise<PreviewPassResult> {
  const parsed = parsePreviewPass(value, now);
  if (!parsed) return { status: 'invalid' };
  const rows = await db.$queryRaw<Array<{ tokenHash: string }>>`
    SELECT se.token_hash AS "tokenHash"
    FROM sessions se JOIN accounts a ON a.id = se.account_id
    WHERE a.role = 'secretary' AND a.status = 'active'
      AND se.expires_at > ${new Date(now)}
  `;
  const match = rows.find((row) => reference(row.tokenHash) === parsed.ref);
  if (!match) return { status: 'invalid' };
  const expected = Buffer.from(
    signature(match.tokenHash, parsed.ref, parsed.expires),
  );
  const received = Buffer.from(parsed.mac);
  if (
    expected.length !== received.length ||
    !timingSafeEqual(expected, received)
  )
    return { status: 'invalid' };
  const session = await findSessionRecord(db, match.tokenHash);
  if (!session || session.role !== 'secretary') return { status: 'invalid' };
  return {
    status: 'valid',
    session,
    expiresAt: new Date(parsed.expires * 1000),
  };
}
