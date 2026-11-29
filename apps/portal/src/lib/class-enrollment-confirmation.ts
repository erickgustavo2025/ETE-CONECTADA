import { createHash, randomUUID } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client';
import { getDb } from './db';
import { declarationPortalEnabled } from './declaration-documents';
import { RequestError } from './request-error';
import {
  academicInclude,
  applyStudentAcademicProgression,
} from './school-academic';
import {
  academicVersion,
  manageAcademicEnrollment,
} from './school-academic-administration';

// Confirma de uma vez as matrículas "a conferir" de uma turma. Cada aluno
// continua recebendo o próprio registro no histórico, com o mesmo motivo e a
// mesma autoria da confirmação individual. Quem não puder ser confirmado
// (datas ou calendário a conferir) fica de fora e aparece na resposta.
export const CLASS_CONFIRMATION_LIMIT = 200;

type ClassKey = {
  mode: 'INTEGRADO' | 'SUBSEQUENTE';
  courseLabel: string;
  className: string;
  periodLabel: string | null;
};
export type ClassConfirmationInput =
  | ({ operation: 'preview' } & ClassKey)
  | ({ operation: 'confirm'; reason: string; revision: string } & ClassKey);

const control = /[\p{Cc}\p{Cf}]/u;
const text = (value: unknown, max: number) =>
  typeof value === 'string' &&
  value.trim().length > 0 &&
  value.length <= max &&
  !control.test(value);

export function readClassConfirmationInput(
  value: unknown,
): ClassConfirmationInput {
  const bad = () => new RequestError('Confira a turma e a confirmação.', 400);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw bad();
  const b = value as Record<string, unknown>;
  const preview = b.operation === 'preview';
  const keys = [
    'operation',
    'mode',
    'courseLabel',
    'className',
    'periodLabel',
    ...(preview ? [] : ['reason', 'confirmed', 'revision']),
  ];
  if (
    (!preview && b.operation !== 'confirm') ||
    Object.keys(b).some((k) => !keys.includes(k)) ||
    (b.mode !== 'INTEGRADO' && b.mode !== 'SUBSEQUENTE') ||
    !text(b.courseLabel, 10) ||
    !text(b.className, 100) ||
    (b.periodLabel !== null && !text(b.periodLabel, 10))
  )
    throw bad();
  const key: ClassKey = {
    mode: b.mode,
    courseLabel: b.courseLabel as string,
    className: b.className as string,
    periodLabel: b.periodLabel as string | null,
  };
  if (preview) return { operation: 'preview', ...key };
  if (
    b.confirmed !== true ||
    typeof b.revision !== 'string' ||
    !/^[0-9a-f]{64}$/.test(b.revision) ||
    typeof b.reason !== 'string' ||
    b.reason.length > 500 ||
    control.test(b.reason.replace(/[\r\n\t]/g, ''))
  )
    throw bad();
  const reason = b.reason.trim().replace(/\s+/g, ' ');
  if (reason.length < 3) throw bad();
  return { operation: 'confirm', ...key, reason, revision: b.revision };
}

async function pendingEnrollments(tx: Prisma.TransactionClient, key: ClassKey) {
  return tx.enrollment.findMany({
    where: {
      mode: key.mode,
      courseLabel: key.courseLabel,
      className: key.className,
      periodLabel: key.periodLabel,
      status: 'UNCONFIRMED',
      repetitionPending: false,
      student: { OR: [{ account: null }, { account: { role: 'student' } }] },
    },
    select: {
      id: true,
      studentId: true,
      academicRevision: true,
      grade: true,
      moduleNumber: true,
      validFrom: true,
      validUntil: true,
      offeringId: true,
      calendarModule: true,
      calendarRevision: true,
      student: { select: { fullName: true } },
    },
    orderBy: [{ student: { fullName: 'asc' } }, { id: 'asc' }],
    take: CLASS_CONFIRMATION_LIMIT + 1,
  });
}

export async function confirmClassEnrollments(
  actorId: string,
  value: unknown,
  now = new Date(),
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
          'Somente a secretaria pode alterar a situação escolar.',
          403,
        );
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(774056)::text`;
      const rows = await pendingEnrollments(tx, input);
      if (rows.length > CLASS_CONFIRMATION_LIMIT)
        throw new RequestError(
          `Esta turma tem mais de ${CLASS_CONFIRMATION_LIMIT} matrículas a conferir. Procure o suporte.`,
          422,
        );
      const revision = createHash('sha256')
        .update(JSON.stringify(rows))
        .digest('hex');
      if (input.operation === 'preview')
        return {
          pending: rows.length,
          students: rows.map((r) => r.student.fullName ?? 'Aluno sem nome'),
          revision,
        };
      if (!rows.length || revision !== input.revision)
        throw new RequestError(
          'A lista da turma mudou enquanto você conferia. Abra a confirmação de novo.',
          409,
        );
      const confirmed: string[] = [],
        skipped: { name: string; reason: string }[] = [];
      for (const row of rows) {
        const name = row.student.fullName ?? 'Aluno sem nome';
        await applyStudentAcademicProgression(tx, row.studentId, now);
        const current = await tx.enrollment.findUniqueOrThrow({
          where: { id: row.id },
          include: academicInclude,
        });
        try {
          await manageAcademicEnrollment(
            tx,
            actorId,
            {
              operation: 'change',
              enrollmentId: row.id,
              action: 'ENABLE',
              version: academicVersion(current),
              requestKey: randomUUID(),
              reason: input.reason,
              nextClassName: null,
            },
            now,
          );
          confirmed.push(name);
        } catch (error) {
          // As recusas da confirmação acontecem antes de qualquer gravação.
          if (
            error instanceof RequestError &&
            (error.status === 409 || error.status === 422)
          )
            skipped.push({ name, reason: error.message });
          else throw error;
        }
      }
      return { confirmed: confirmed.length, skipped };
    },
    { maxWait: 5000, timeout: 60000 },
  );
}
