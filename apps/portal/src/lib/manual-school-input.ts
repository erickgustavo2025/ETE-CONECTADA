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
// Uma lista colada pela secretaria cabe numa turma; o limite segura o corpo da requisição.
export const manualListLimit = 80;

function manualContext(target: ManualClass): SheetContext {
  const scopeId = schoolClassScope(
    target.mode,
    target.courseLabel,
    target.className,
    target.periodLabel,
  );
  return {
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
}

function manualRow(
  body: Record<string, unknown>,
  line: number,
  context: SheetContext,
) {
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
  return {
    sheet: 1,
    line,
    schoolRegistration: registration,
    fullName,
    birthDate,
    parentOne: parents[0],
    parentTwo: parents[1],
    context,
    key: 'school:' + context.scopeId + ':' + registration,
    enrollmentId: 'new',
  };
}

export function manualStudentInput(
  target: ManualClass,
  body: Record<string, unknown>,
): SheetInput {
  const context = manualContext(target);
  const row = manualRow(body, 1, context);
  return {
    manual: true,
    mode: target.mode,
    contexts: [context],
    rows: [row],
    inputHash: digest(['manual-v1', target, row]),
  };
}

const listFields = [
  'registration',
  'fullName',
  'birthDate',
  'parentOne',
  'parentTwo',
];
// Vários alunos para uma turma escolhida. Cada linha passa pelas mesmas regras
// do cadastro individual; o erro informa a linha para a secretaria corrigir.
export function manualStudentsInput(
  target: ManualClass,
  list: unknown,
): SheetInput {
  if (!Array.isArray(list) || !list.length)
    throw new SheetImportError('Cole pelo menos um aluno na lista.');
  if (list.length > manualListLimit)
    throw new SheetImportError(
      `Envie até ${manualListLimit} alunos por vez. Divida a lista e repita.`,
    );
  const context = manualContext(target);
  const seen = new Set<string>();
  const rows = list.map((item, index) => {
    const line = index + 1;
    if (
      typeof item !== 'object' ||
      item === null ||
      Array.isArray(item) ||
      Object.keys(item).some((key) => !listFields.includes(key))
    )
      throw new SheetImportError(`Linha ${line}: confira os campos.`);
    try {
      const row = manualRow(item as Record<string, unknown>, line, context);
      if (seen.has(row.schoolRegistration))
        throw new SheetImportError(
          'esta matrícula aparece mais de uma vez na lista.',
        );
      seen.add(row.schoolRegistration);
      return row;
    } catch (error) {
      if (error instanceof SheetImportError)
        throw new SheetImportError(`Linha ${line}: ${error.message}`);
      throw error;
    }
  });
  return {
    manual: true,
    mode: target.mode,
    contexts: [context],
    rows,
    inputHash: digest(['manual-list-v1', target, rows]),
  };
}
