import { getDb } from './db';
import {
  manualClassInput,
  manualStudentInput,
  manualStudentsInput,
} from './manual-school-input';
import { schoolClassScope, SheetImportError } from './sheet-import-input';
import {
  authorizeSchoolImport,
  previewSheetImport,
  confirmSheetImport,
} from './sheet-import';

import { matchingManualClass } from './manual-class-lookup';
export async function manualSchoolOperation(
  actorId: string,
  body: Record<string, unknown>,
) {
  const isClass = body.operation === 'createClass';
  const isList =
    body.operation === 'previewStudents' ||
    body.operation === 'confirmStudents';
  if (
    !isClass &&
    !isList &&
    body.operation !== 'previewStudent' &&
    body.operation !== 'confirmStudent'
  )
    throw new SheetImportError('Escolha a operação.', 400);
  const allowed = [
    'operation',
    'mode',
    'courseLabel',
    'className',
    'periodLabel',
    'stage',
    ...(isClass
      ? []
      : isList
        ? ['students']
        : ['fullName', 'registration', 'birthDate', 'parentOne', 'parentTwo']),
    ...(body.operation === 'confirmStudent' ||
    body.operation === 'confirmStudents'
      ? ['token']
      : []),
  ];
  if (Object.keys(body).some((k) => !allowed.includes(k)))
    throw new SheetImportError('Confira os campos enviados.', 400);
  const target = manualClassInput(body),
    db = getDb();
  if (isClass) {
    const normalized = {
      ...target,
      className: target.className.toLocaleUpperCase('pt-BR'),
    };
    return db.$transaction(async (tx) => {
      await authorizeSchoolImport(tx, actorId);
      if (await matchingManualClass(tx, normalized)) return { created: false };
      await tx.manualSchoolRecord.create({
        data: {
          ...normalized,
          id: schoolClassScope(
            normalized.mode,
            normalized.courseLabel,
            normalized.className,
            normalized.periodLabel,
          ),
          actorId,
        },
      });
      return { created: true };
    });
  }
  if (isList) {
    const list = manualStudentsInput(target, body.students);
    if (body.operation === 'confirmStudents') {
      await confirmSheetImport(db, actorId, list, body.token, true);
      return { confirmed: true, students: list.rows.length };
    }
    const preview = await previewSheetImport(db, actorId, list);
    // Sem token enquanto houver linha com conflito ou dados diferentes do cadastro:
    // a lista entra inteira ou não entra.
    const rows = preview.entries.map((entry) => ({
      line: entry.line,
      registration: entry.incoming.schoolRegistration,
      fullName: entry.incoming.fullName,
      action: entry.action,
      problem:
        entry.action === 'conflict'
          ? entry.conflictReason
          : entry.identityChange
            ? 'Essa matrícula já possui dados diferentes. Confira o cadastro do aluno ou a opção de transferência.'
            : null,
    }));
    return {
      token: rows.some((row) => row.problem) ? null : preview.token,
      rows,
    };
  }
  const input = manualStudentInput(target, body);
  if (body.operation === 'previewStudent') {
    const preview = await previewSheetImport(db, actorId, input);
    const entry = preview.entries[0];
    if (preview.counts.conflicts || entry.identityChange)
      throw new SheetImportError(
        'Essa matrícula já possui dados diferentes. Confira o cadastro do aluno ou a opção de transferência antes de continuar.',
        409,
      );
    return { token: preview.token, action: entry.action };
  }
  await confirmSheetImport(db, actorId, input, body.token, true);
  return { confirmed: true };
}
