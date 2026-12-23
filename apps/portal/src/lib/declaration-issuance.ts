import { declarationMode } from './declaration-configuration';
import {
  synchronizeOwnAcademicState,
  applyStudentAcademicProgression,
  requireAcademicRequestAccess,
} from './school-academic';
import { lockStudentAccess, requireIssuanceAccess } from './student-access';
import { randomBytes, randomUUID } from 'node:crypto';
import { getDb } from './db';
import { declarationBodyParts, studentDeclarationSelect } from './declarations';
import {
  readIssuanceInput,
  issuanceContent,
  issuanceBirthplace,
} from './declaration-issuance-input';
import { createDeclarationPdf } from './declaration-pdf';
import {
  activeDeclarationModel,
  declarationModelForPdf,
} from './declaration-model';
import { fillDeclarationModel } from './declaration-model-layout';
import { preparePdfArchive } from './declaration-pdf-archive-input';
import { RequestError, validRequestId } from './declaration-requests';
import { calendarDay } from './course-calendar-input';
import { verificationLink } from './public-verification-input';

const issuedSelect = {
  id: true,
  publicCode: true,
  enrollmentId: true,
  createdAt: true,
  status: true,
  origin: true,
  snapshotVersion: true,
  terminalActions: { select: { action: true } },
} as const;
const result = (
  document: {
    id: string;
    publicCode: string;
    enrollmentId: string;
    createdAt: Date;
    status: string;
    origin: string;
    snapshotVersion: number;
    terminalActions: { action: string }[];
  },
  created: boolean,
) => ({
  created,
  document: {
    id: document.id,
    publicCode: document.publicCode,
    enrollmentId: document.enrollmentId,
    createdAt: document.createdAt.toISOString(),
    state: document.terminalActions[0]?.action ?? document.status,
    testOnly: document.snapshotVersion !== 3,
  },
});

// O ator vem da sessão; somente o local de nascimento pode ser declarado pelo aluno.
export async function issueDeclaration(
  accountId: string,
  value: unknown,
  birthplace?: unknown,
) {
  const mode = declarationMode();
  if (!mode) throw new RequestError('Recurso indisponível.', 404);
  if (!validRequestId(accountId))
    throw new RequestError('Acesso não autorizado.', 403);
  const input = readIssuanceInput(value);
  const db = getDb();
  const actor = await db.account.findFirst({
    where: { id: accountId, status: 'active', role: 'student' },
    select: {
      studentId: true,
      student: { select: { loginBlocked: true, issuanceBlocked: true } },
    },
  });
  if (!actor?.studentId || !actor.student || actor.student.loginBlocked)
    throw new RequestError('Entre novamente para continuar.', 403);
  const { studentId } = actor;
  const key = {
    createdById_requestKey: {
      createdById: accountId,
      requestKey: input.requestKey,
    },
  };
  const replay = await db.declarationDocument.findUnique({
    where: key,
    select: issuedSelect,
  });
  if (!replay) {
    requireIssuanceAccess(actor.student);
    await requireAcademicRequestAccess(db, studentId);
    await synchronizeOwnAcademicState(accountId);
  }
  // Repetição de chave não gera um novo PDF, mesmo se o cadastro mudou depois.
  const original = replay
    ? null
    : await db.student.findUniqueOrThrow({
        where: { id: studentId },
        select: studentDeclarationSelect,
      });
  const content = original
    ? issuanceContent(
        issuanceBirthplace(original, birthplace),
        input.enrollmentId,
        mode,
      )
    : null;
  const createdAt = new Date();
  const activeModel = content
    ? await activeDeclarationModel(db, content.snapshot.mode)
    : null;
  const model = activeModel ? declarationModelForPdf(activeModel) : undefined;
  const id = randomUUID(),
    publicCode = randomBytes(32).toString('base64url');
  const verification = content
    ? {
        code: publicCode,
        url: verificationLink(publicCode),
        ...(mode === 'SCHOOL' ? { purpose: 'SCHOOL' as const } : {}),
      }
    : null;
  const file = content
    ? await preparePdfArchive(
        await createDeclarationPdf(
          content.student,
          content.fields,
          verification!,
          model,
        ),
        1,
        mode === 'SCHOOL' ? 'vinculo-a4-qr-v1' : 'minuta-a4-qr-v1',
      )
    : null;
  return db.$transaction(
    async (tx) => {
      const allowed = await tx.$queryRaw<
        Array<{ id: string }>
      >`SELECT id FROM accounts WHERE id=${accountId}::uuid AND student_id=${studentId}::uuid AND status='active' AND role='student' FOR UPDATE`;
      if (!allowed.length)
        throw new RequestError('Seu acesso mudou. Entre novamente.', 403);
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(774056)::text`;
      const access = await lockStudentAccess(tx, studentId);
      const previousRequest = await tx.declarationDocument.findUnique({
        where: key,
        select: issuedSelect,
      });
      if (previousRequest) {
        if (
          previousRequest.enrollmentId !== input.enrollmentId ||
          previousRequest.status !== 'ISSUED' ||
          previousRequest.origin !== 'STUDENT_REQUEST'
        )
          throw new RequestError(
            'Esta solicitação já foi usada para outra matrícula.',
            409,
          );
        return result(previousRequest, false);
      }
      if (declarationMode() !== mode)
        throw new RequestError(
          'A configuração de emissão mudou. Tente novamente.',
          409,
        );
      requireIssuanceAccess(access);
      await requireAcademicRequestAccess(tx, studentId);
      await applyStudentAcademicProgression(tx, studentId);
      if (!content || !file)
        throw new RequestError('Atualize a página e tente novamente.', 409);
      const latestModel = await tx.declarationModelVersion.findFirst({
        where: { mode: content.snapshot.mode },
        orderBy: { version: 'desc' },
        select: { version: true },
      });
      if (latestModel?.version !== activeModel?.version)
        throw new RequestError(
          'O modelo da declaração foi atualizado. Tente novamente.',
          409,
        );
      await tx.$queryRaw`SELECT student_id FROM student_details WHERE student_id=${studentId}::uuid FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM enrollments WHERE id=${input.enrollmentId}::uuid AND student_id=${studentId}::uuid FOR UPDATE`;
      const fresh = await tx.student.findUniqueOrThrow({
        where: { id: studentId },
        select: studentDeclarationSelect,
      });
      if (
        issuanceContent(
          issuanceBirthplace(fresh, birthplace),
          input.enrollmentId,
          mode,
        ).fingerprint !== content.fingerprint ||
        calendarDay(createdAt) !== calendarDay(new Date())
      )
        throw new RequestError(
          'Os dados mudaram durante a geração. Tente novamente.',
          409,
        );
      if (
        birthplace !== undefined &&
        content.student.details?.birthplaceSource === 'STUDENT_DECLARATION'
      ) {
        const details = content.student.details;
        await tx.studentDetails.update({
          where: { studentId: studentId },
          data: {
            birthCity: details.birthCity,
            birthState: details.birthState,
            birthCountry: details.birthCountry,
            birthplaceSource: 'STUDENT_DECLARATION',
            updatedById: accountId,
          },
        });
      }
      await tx.declarationPdfArchive.createMany({
        data: [file],
        skipDuplicates: true,
      });
      const document = await tx.declarationDocument.create({
        data: {
          id,
          publicCode,
          studentId: studentId,
          enrollmentId: input.enrollmentId,
          createdById: accountId,
          createdAt,
          status: 'ISSUED',
          origin: 'STUDENT_REQUEST',
          requestKey: input.requestKey,
          snapshotVersion: mode === 'SCHOOL' ? 3 : 2,
          snapshot: {
            ...content.snapshot,
            ...(model && activeModel
              ? {
                  modelVersion: activeModel.version,
                  body: fillDeclarationModel(
                    model.layout.text.body,
                    model.layout.studentFields
                      ? declarationBodyParts(
                          content.student,
                          content.fields,
                          model.layout.studentFields,
                        )
                      : content.body,
                  ),
                  secretaryName: model.layout.text.secretaryName,
                  secretaryRegistration:
                    model.layout.text.secretaryRegistration,
                  directorName: model.layout.text.directorName,
                  directorRegistration: model.layout.text.directorRegistration,
                }
              : {}),
            verificationVersion: 1,
            verificationUrl: verification!.url,
          },
          sourcePdfSha256: file.sha256,
          archiveSha256: file.sha256,
          sourcePdfPage: 1,
        },
        select: issuedSelect,
      });
      const scope = {
        enrollmentId_documentType: {
          enrollmentId: input.enrollmentId,
          documentType: 'DECLARACAO_VINCULO',
        },
      };
      const current = await tx.declarationCurrentIssue.findUnique({
        where: scope,
        include: {
          document: {
            select: { id: true, terminalActions: { select: { action: true } } },
          },
        },
      });
      if (current && !current.document.terminalActions.length) {
        await tx.declarationDocumentAction.create({
          data: {
            documentId: current.documentId,
            studentId: studentId,
            enrollmentId: input.enrollmentId,
            action: 'SUPERSEDED',
            reason:
              mode === 'SCHOOL'
                ? 'Substituída automaticamente por nova emissão.'
                : 'Substituída automaticamente por nova emissão de teste.',
            successorId: document.id,
            createdById: accountId,
          },
        });
      }
      await tx.declarationCurrentIssue.upsert({
        where: scope,
        create: {
          studentId: studentId,
          enrollmentId: input.enrollmentId,
          documentType: 'DECLARACAO_VINCULO',
          documentId: document.id,
        },
        update: { documentId: document.id },
      });
      await tx.declarationRequest.create({
        data: {
          studentId: studentId,
          enrollmentId: input.enrollmentId,
          status: 'AVAILABLE',
          generatedAt: createdAt,
          documentId: document.id,
        },
      });
      return result(document, true);
    },
    // Sem maxWait, o Prisma desiste em 2 s quando o pool está ocupado.
    { maxWait: 15000, timeout: 15000 },
  );
}
