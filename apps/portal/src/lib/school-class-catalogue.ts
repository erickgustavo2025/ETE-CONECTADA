import { synchronizeCatalogueBatch } from './school-academic-catalogue';
import { Prisma } from '../generated/prisma/client';
import { getDb } from './db';
import { declarationPortalEnabled } from './declaration-documents';
import { RequestError, validRequestId } from './declaration-requests';
import type { SchoolClassResult } from './student-administration-types';
import {
  classImageScope,
  currentClassImages,
  currentClassNicknames,
} from './class-images';

export function readClassCatalogueInput(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new RequestError('Confira os filtros das turmas.', 400);
  const input = value as Record<string, unknown>;
  const page = input.page ?? 1;
  if (
    Object.keys(input).some(
      (k) => !['operation', 'mode', 'page', 'afterStudentId'].includes(k),
    ) ||
    input.operation !== 'classes' ||
    typeof input.mode !== 'string' ||
    !['INTEGRADO', 'SUBSEQUENTE'].includes(input.mode) ||
    (input.afterStudentId !== undefined &&
      input.afterStudentId !== null &&
      !validRequestId(input.afterStudentId)) ||
    !Number.isSafeInteger(page) ||
    Number(page) < 1 ||
    Number(page) > 10000
  )
    throw new RequestError('Confira os filtros das turmas.', 400);
  return {
    mode: input.mode as 'INTEGRADO' | 'SUBSEQUENTE',
    page: Number(page),
    afterStudentId:
      typeof input.afterStudentId === 'string' ? input.afterStudentId : null,
  };
}

export async function listSchoolClasses(
  actorId: string,
  value: unknown,
): Promise<SchoolClassResult> {
  if (!declarationPortalEnabled())
    throw new RequestError('Página não disponível.', 404);
  if (!validRequestId(actorId))
    throw new RequestError('Acesso não autorizado.', 403);
  const input = readClassCatalogueInput(value);
  return getDb().$transaction(
    async (tx) => {
      const actors = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM accounts WHERE id=${actorId}::uuid AND role='secretary' AND status='active' FOR SHARE`;
      if (!actors.length)
        throw new RequestError(
          'Seu acesso à secretaria mudou. Entre novamente.',
          403,
        );
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(774056)::text`;
      const sweep = await synchronizeCatalogueBatch(
        tx,
        input.mode,
        input.afterStudentId,
      );
      if (sweep.nextCursor)
        return {
          classes: [],
          page: input.page,
          hasNext: false,
          updating: true,
          nextCursor: sweep.nextCursor,
        };
      // A lista é agregada e paginada no banco. Não envia nomes de alunos nem
      // confunde turmas com o mesmo nome em períodos ou modalidades diferentes.
      const rows = await tx.$queryRaw<
        Array<{
          mode: 'INTEGRADO' | 'SUBSEQUENTE';
          className: string;
          periodLabel: string | null;
          courseLabel: string;
          students: bigint;
          unconfirmed: bigint;
          registrationBlocked: bigint;
          stage: number | null;
        }>
      >(Prisma.sql`
      WITH roster AS (
        SELECT e.mode, e.class_name, e.period_label, e.course_label, COALESCE(e.grade,e.module_number) AS stage, e.student_id,
          (e.status::text='UNCONFIRMED' AND NOT e.repetition_pending) AS pending,
          EXISTS (SELECT 1 FROM students s LEFT JOIN accounts a ON a.student_id=s.id
            WHERE s.id=e.student_id AND NOT s.registration_allowed AND a.status IS DISTINCT FROM 'active') AS locked
        FROM enrollments e WHERE e.mode::text=${input.mode} AND e.status::text <> 'ENDED'
          AND NOT EXISTS (SELECT 1 FROM accounts a WHERE a.student_id=e.student_id AND a.role <> 'student')
        UNION ALL
        SELECT m.mode,m.class_name,m.period_label,m.course_label,m.stage,NULL::uuid,false,false
        FROM manual_school_records m WHERE m.mode::text=${input.mode} AND m.enrollment_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM manual_school_records used WHERE used.enrollment_id IS NOT NULL AND
            (used.mode,used.course_label,used.class_name,used.period_label)=(m.mode,m.course_label,m.class_name,m.period_label))
          AND NOT EXISTS (SELECT 1 FROM enrollments old WHERE old.school_import_key LIKE ('school:' || m.id::text || ':%'))
      )
      SELECT mode::text AS mode, class_name AS "className", period_label AS "periodLabel", course_label AS "courseLabel",
        CASE WHEN min(stage)=max(stage) THEN min(stage) END AS stage, count(DISTINCT student_id) AS students,
        count(DISTINCT student_id) FILTER (WHERE pending) AS unconfirmed,
        count(DISTINCT student_id) FILTER (WHERE locked) AS "registrationBlocked"
      FROM roster GROUP BY mode,class_name,period_label,course_label
      ORDER BY class_name,period_label NULLS LAST,course_label
      LIMIT 21 OFFSET ${(input.page - 1) * 20}
    `);
      const page = rows.slice(0, 20).map((r) => ({
        ...r,
        students: Number(r.students),
        unconfirmed: Number(r.unconfirmed),
        registrationBlocked: Number(r.registrationBlocked),
        scopeId:
          r.periodLabel && ['ADM', 'DS', 'ENF'].includes(r.courseLabel)
            ? classImageScope({
                mode: r.mode,
                courseLabel: r.courseLabel as 'ADM' | 'DS' | 'ENF',
                className: r.className,
                periodLabel: r.periodLabel,
              })
            : null,
      }));
      const images = await currentClassImages(
        tx,
        page.flatMap((r) => (r.scopeId ? [r.scopeId] : [])),
      );
      const nicknames = await currentClassNicknames(
        tx,
        page.flatMap((r) => (r.scopeId ? [r.scopeId] : [])),
      );
      return {
        classes: page.map(({ scopeId, ...r }) => ({
          ...r,
          nickname: (scopeId && nicknames.get(scopeId)) || null,
          imageable: !!scopeId,
          imageId: (scopeId && images.get(scopeId)) || null,
        })),
        page: input.page,
        hasNext: rows.length > 20,
        updating: false,
        nextCursor: null,
      };
    },
    { maxWait: 5000, timeout: 15000 },
  );
}
