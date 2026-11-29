import { normalizeSchoolRegistration } from './registration';
import { estimateSubsequentReference } from './school-class-input';
import {
  digest,
  schoolClassScope,
  SheetImportError,
  type SheetContext,
  type SheetInput,
} from './sheet-import-input';

function field(value: unknown, max: number, label: string) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.length > max ||
    /\p{Cc}/u.test(value)
  )
    throw new SheetImportError('Confira ' + label + '.');
  return value.trim().replace(/\s+/g, ' ');
}
export function manualClassInput(body: Record<string, unknown>) {
  const mode = body.mode,
    courseLabel = body.courseLabel,
    stage = body.stage;
  if (
    (mode !== 'INTEGRADO' && mode !== 'SUBSEQUENTE') ||
    (courseLabel !== 'DS' && courseLabel !== 'ADM' && courseLabel !== 'ENF') ||
    (courseLabel === 'ENF' && mode !== 'SUBSEQUENTE') ||
    typeof stage !== 'number' ||
    !Number.isInteger(stage) ||
    stage < 1 ||
    stage > (courseLabel === 'ENF' ? 4 : 3)
  )
    throw new SheetImportError(
      'Confira a modalidade, o curso e a série ou módulo.',
    );
  const className = field(body.className, 100, 'o nome da turma');
  const periodLabel = field(body.periodLabel, 6, 'o período letivo');
  if (
    !(mode === 'INTEGRADO' ? /^20\d{2}$/ : /^20\d{2}\.[12]$/).test(periodLabel)
  )
    throw new SheetImportError(
      mode === 'INTEGRADO'
        ? 'Informe o ano. Exemplo: 2026.'
        : 'Informe o ano e o semestre. Exemplo: 2026.2.',
    );
  return { mode, courseLabel, stage, className, periodLabel } as const;
}
export type ManualClass = ReturnType<typeof manualClassInput>;
export function manualStudentInput(
  target: ManualClass,
  body: Record<string, unknown>,
): SheetInput {
  const registration =
    typeof body.registration === 'string'
      ? normalizeSchoolRegistration(body.registration)
      : null;
  if (!registration)
    throw new SheetImportError('Informe uma matrícula de 6 a 8 dígitos.');
  const fullName = field(body.fullName, 180, 'o nome do aluno');
  const birthDate = field(body.birthDate, 10, 'a data de nascimento');
  const date = new Date(birthDate + 'T00:00:00Z');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) ||
    !Number.isFinite(+date) ||
    date.toISOString().slice(0, 10) !== birthDate ||
    date > new Date()
  )
    throw new SheetImportError('Informe uma data de nascimento válida.');
  const parents = [body.parentOne, body.parentTwo]
    .filter((value) => value !== undefined && value !== '')
    .map((value) => field(value, 180, 'a filiação'));
  const scopeId = schoolClassScope(
    target.mode,
    target.courseLabel,
    target.className,
    target.periodLabel,
  );
  const context: SheetContext = {
    ...target,
    sheetName: target.className,
    scopeId,
    bindings: {},
    header: {
      classCode: target.className,
      schoolYear: Number(target.periodLabel.slice(0, 4)),
      useExisting: false,
      reference:
        target.mode === 'SUBSEQUENTE'
          ? estimateSubsequentReference(
              target.courseLabel,
              target.stage,
              target.periodLabel,
            )
          : null,
    },
  };
  const row = {
    sheet: 1,
    line: 1,
    schoolRegistration: registration,
    fullName,
    birthDate,
    parentOne: parents[0],
    parentTwo: parents[1],
    context,
    key: 'school:' + scopeId + ':' + registration,
    enrollmentId: 'new',
  };
  return {
    manual: true,
    mode: target.mode,
    contexts: [context],
    rows: [row],
    inputHash: digest(['manual-v1', target, row]),
  };
}
