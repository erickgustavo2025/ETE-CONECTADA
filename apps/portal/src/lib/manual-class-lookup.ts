import type { Prisma } from '../generated/prisma/client';
import type { ManualClass } from './manual-school-input';
import { schoolClassScope, SheetImportError } from './sheet-import-input';
export async function matchingManualClass(
  tx: Prisma.TransactionClient,
  target: ManualClass,
) {
  const { className, mode, courseLabel, periodLabel, stage } = target;
  const where = {
    className,
    mode,
    courseLabel,
    periodLabel,
    status: { not: 'ENDED' as const },
  };
  const stages = await tx.enrollment.findMany({
    where,
    distinct: ['grade', 'moduleNumber'],
    select: { grade: true, moduleNumber: true },
  });
  if (stages.length) {
    if (
      stages.some(
        (row) =>
          (mode === 'INTEGRADO' ? row.grade : row.moduleNumber) !== stage,
      )
    )
      throw new SheetImportError(
        'A etapa informada é diferente da etapa da turma cadastrada.',
        409,
      );
    return true;
  }
  const id = schoolClassScope(mode, courseLabel, className, periodLabel);
  const explicit = await tx.manualSchoolRecord.findUnique({ where: { id } });
  if (!explicit) return false;
  if (explicit.stage !== stage)
    throw new SheetImportError(
      'Esta turma já está cadastrada em outra etapa.',
      409,
    );
  const used = await tx.enrollment.findFirst({
    where: { schoolImportKey: { startsWith: 'school:' + id + ':' } },
    select: { id: true },
  });
  const assigned = await tx.manualSchoolRecord.findFirst({
    where: {
      mode,
      courseLabel,
      className,
      periodLabel,
      enrollmentId: { not: null },
    },
    select: { id: true },
  });
  if (used || assigned)
    throw new SheetImportError(
      'Essa turma já encerrou as atividades nesse período. Atualize a lista de turmas.',
      409,
    );
  return true;
}
