import { manualSchoolOperation } from '@/lib/manual-school';
import { SheetImportError } from '@/lib/sheet-import-input';
import { currentSession } from '@/lib/session';
import { declarationPortalEnabled } from '@/lib/declaration-documents';
import { listSchoolClasses } from '@/lib/school-class-catalogue';
import {
  administerStudents,
  listClassNames,
} from '@/lib/student-administration';
import { requestFailure } from '@/lib/declaration-requests';
import {
  privateHeaders,
  sameOriginRequest,
  readPrivateBody,
} from '@/lib/private-request';
import {
  consumeAccessAttempt,
  accessLimitResponse,
} from '@/lib/access-throttle';
import { getDb } from '@/lib/db';
import { withApiCanonicalPath } from '@/lib/api-route';
export const runtime = 'nodejs';
const manualOperations = [
  'createClass',
  'previewStudent',
  'confirmStudent',
  'previewStudents',
  'confirmStudents',
];
// Lista colada de uma turma inteira cabe em 32 KB; o resto continua em 4 KB.
const listOperations = ['previewStudents', 'confirmStudents'];
async function handlePOST(request: Request) {
  if (!declarationPortalEnabled())
    return Response.json(
      { error: 'Página não disponível.' },
      { status: 404, headers: privateHeaders },
    );
  if (!sameOriginRequest(request))
    return Response.json(
      { error: 'Origem não autorizada.' },
      { status: 403, headers: privateHeaders },
    );
  try {
    const session = await currentSession();
    if (!session)
      return Response.json(
        { error: 'Entre novamente para continuar.' },
        { status: 401, headers: privateHeaders },
      );
    if (session.role !== 'secretary')
      return Response.json(
        { error: 'Somente a secretaria pode administrar alunos.' },
        { status: 403, headers: privateHeaders },
      );
    const input = await readPrivateBody(request, 32000);
    if ('response' in input) return input.response;
    if (
      !listOperations.includes(String(input.body.operation)) &&
      JSON.stringify(input.body).length > 4000
    )
      return Response.json(
        { error: 'Dados enviados excedem o limite permitido.' },
        { status: 413, headers: privateHeaders },
      );
    const limit = accessLimitResponse(
      await consumeAccessAttempt(
        getDb(),
        ['change', 'createClass', 'confirmStudent', 'confirmStudents'].includes(
          String(input.body.operation),
        )
          ? 'student-admin-change'
          : 'student-admin-search',
        session.accountId,
      ),
    );
    if (limit) {
      for (const [k, v] of Object.entries(privateHeaders))
        limit.headers.set(k, v);
      return limit;
    }
    return Response.json(
      manualOperations.includes(String(input.body.operation))
        ? await manualSchoolOperation(session.accountId, input.body)
        : input.body.operation === 'classes'
          ? await listSchoolClasses(session.accountId, input.body)
          : input.body.operation === 'classNames'
            ? await listClassNames(session.accountId, input.body)
            : await administerStudents(session.accountId, input.body),
      { headers: privateHeaders },
    );
  } catch (error) {
    const result =
      error instanceof SheetImportError
        ? { error: error.message, status: error.status }
        : requestFailure(error);
    return Response.json(
      { error: result.error },
      { status: result.status, headers: privateHeaders },
    );
  }
}
export const POST = withApiCanonicalPath(handlePOST);
