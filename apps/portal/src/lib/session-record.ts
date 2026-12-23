import type { PrismaClient } from '../generated/prisma/client';
import { secretarySessionSeconds } from './session-cookie';

export type SessionRecord = {
  accountId: string;
  email: string;
  fullName: string | null;
} & (
  | { role: 'student'; studentId: string }
  | { role: 'secretary'; studentId: null }
);

// Reconfere o mesmo e-mail e a mesma senha sob o lock das alterações da conta.
export async function createVerifiedSession(
  db: PrismaClient,
  accountId: string,
  passwordHash: string,
  email: string | null,
  tokenHash: string,
  expiresAt: Date,
) {
  return db.$transaction(
    async (tx) => {
      const current = await tx.$queryRaw<
        Array<{ id: string; studentId: string | null; role: string }>
      >`
      SELECT id, student_id AS "studentId", role FROM accounts WHERE id = ${accountId}::uuid
      AND status = 'active' AND password_hash = ${passwordHash}
      AND (${process.env.NODE_ENV !== 'production'} OR role = 'student' OR student_id IS NULL)
      AND email IS NOT DISTINCT FROM ${email}::text FOR UPDATE
    `;
      if (!current.length) return false;
      if (current[0].role === 'student') {
        if (!current[0].studentId) return false;
        const allowed = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM students WHERE id=${current[0].studentId}::uuid AND NOT login_blocked FOR SHARE
        `;
        if (!allowed.length) return false;
      }
      await tx.session.create({ data: { accountId, tokenHash, expiresAt } });
      return true;
    },
    { maxWait: 15000, timeout: 15000 },
  );
}

// Uma única ida ao banco, sem carregar dados de senha. O prazo da secretaria
// conta do login, então vale também para sessões abertas antes desta regra.
export async function findSessionRecord(
  db: Pick<PrismaClient, '$queryRaw'>,
  tokenHash: string,
): Promise<SessionRecord | null> {
  const now = Date.now();
  const rows = await db.$queryRaw<SessionRecord[]>`
    SELECT a.id AS "accountId",
           CASE WHEN a.role = 'student' THEN s.id END AS "studentId",
           a.email, a.role, COALESCE(a.staff_name, s.full_name) AS "fullName"
    FROM sessions se
    JOIN accounts a ON a.id = se.account_id
    LEFT JOIN students s ON s.id = a.student_id
    WHERE se.token_hash = ${tokenHash}
      AND se.expires_at > ${new Date(now)}
      AND a.status = 'active'
      AND (
        (a.role = 'secretary' AND se.created_at > ${new Date(now - secretarySessionSeconds * 1000)}
          AND (${process.env.NODE_ENV !== 'production'} OR a.student_id IS NULL))
        OR (a.role = 'student' AND NOT s.login_blocked)
      )
      AND a.email IS NOT NULL AND a.email <> ''
    LIMIT 1
  `;
  return rows[0] ?? null;
}
