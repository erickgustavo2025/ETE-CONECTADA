import { createHash, randomUUID } from 'node:crypto';
import { getDb } from './db';
import {
  CLASS_CONFIRMATION_LIMIT,
  readClassConfirmationInput,
} from './class-enrollment-confirmation';
import { declarationPortalEnabled } from './declaration-documents';
import { hasRegisteredParentage } from './registration';
import { RequestError } from './request-error';
import {
  changeStudentAccess,
  registrationBlocked,
} from './student-administration';

// Libera de uma vez o primeiro acesso dos alunos de uma turma. Cada aluno
// recebe o próprio registro no histórico, igual à liberação individual. Quem
// já tem conta ativa ou já está liberado não entra na lista.
export async function releaseClassRegistration(
  actorId: string,
  value: unknown,
) {
  if (!declarationPortalEnabled())
    throw new RequestError('Página não disponível.', 404);
  const input = readClassConfirmationInput(value);
  return getDb().$transaction(
    async (tx) => {
      const [actor] = await tx.$queryRaw<
        Array<{ id: string }>
      >`SELECT a.id FROM accounts a LEFT JOIN students s ON s.id=a.student_id WHERE a.id=${actorId}::uuid AND a.role='secretary' AND a.status='active' AND NOT COALESCE(s.login_blocked,false) FOR SHARE OF a`;
      if (!actor)
        throw new RequestError(
          'Somente a secretaria pode liberar o primeiro acesso.',
          403,
        );
      const rows = await tx.student.findMany({
        where: {
          AND: [
            registrationBlocked,
            {
              OR: [
                { account: { is: null } },
                { account: { is: { role: 'student' } } },
              ],
            },
          ],
          enrollments: {
            some: {
              mode: input.mode,
              courseLabel: input.courseLabel,
              className: input.className,
              periodLabel: input.periodLabel,
              status: { not: 'ENDED' },
            },
          },
        },
        select: {
          id: true,
          fullName: true,
          accessRevision: true,
          details: {
            select: { parentOne: true, parentTwo: true, parentageSource: true },
          },
        },
        orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
        take: CLASS_CONFIRMATION_LIMIT + 1,
      });
      if (rows.length > CLASS_CONFIRMATION_LIMIT)
        throw new RequestError(
          `Esta turma tem mais de ${CLASS_CONFIRMATION_LIMIT} alunos para liberar. Procure o suporte.`,
          422,
        );
      const revision = createHash('sha256')
        .update(JSON.stringify(rows))
        .digest('hex');
      if (input.operation === 'preview')
        return {
          pending: rows.length,
          students: rows.map((r) => r.fullName ?? 'Aluno sem nome'),
          // Sem filiação, o primeiro acesso confere só matrícula e nascimento.
          withoutParentage: rows.filter(
            (r) => !hasRegisteredParentage(r.details),
          ).length,
          revision,
        };
      if (!rows.length || revision !== input.revision)
        throw new RequestError(
          'A lista da turma mudou enquanto você conferia. Abra a liberação de novo.',
          409,
        );
      for (const row of rows)
        await changeStudentAccess(tx, actorId, {
          operation: 'change',
          studentId: row.id,
          requestKey: randomUUID(),
          kind: 'REGISTRATION',
          blocked: false,
          revision: row.accessRevision,
          reason: input.reason,
        });
      return { confirmed: rows.length, skipped: [] };
    },
    { maxWait: 5000, timeout: 60000 },
  );
}
