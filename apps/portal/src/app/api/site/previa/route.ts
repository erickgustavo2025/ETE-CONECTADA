import { portalAccessEnabled } from '@/lib/portal-access';
import { privateHeaders } from '@/lib/private-request';
import { getDb } from '@/lib/db';
import { withApiCanonicalPath } from '@/lib/api-route';
import { siteContentOperation } from '@/lib/site-content';
import { verifyPreviewPass } from '@/lib/site-preview-pass';
export const runtime = 'nodejs';

// EC-161: o servidor do site pede o rascunho salvo com o passe da prévia
// (cabeçalho Authorization: Bearer). Sem passe válido, ou com a sessão da
// secretaria encerrada, a resposta é 401 e o site mostra o aviso.
async function handleGET(request: Request) {
  if (!portalAccessEnabled())
    return Response.json(
      { error: 'Prévia indisponível no momento.' },
      { status: 503, headers: privateHeaders },
    );
  const header = request.headers.get('authorization') ?? '';
  const pass = header.startsWith('Bearer ') ? header.slice(7) : null;
  try {
    const result = await verifyPreviewPass(getDb(), pass);
    if (result.status !== 'valid')
      return Response.json(
        { error: 'Prévia expirada. Abra de novo pelo portal.' },
        { status: 401, headers: privateHeaders },
      );
    const { draft } = await siteContentOperation(result.session.accountId, {
      operation: 'read',
    });
    return Response.json(
      {
        content: draft.content,
        revision: draft.revision,
        updatedAt: draft.updatedAt,
        expiresAt: result.expiresAt.toISOString(),
      },
      { headers: privateHeaders },
    );
  } catch {
    return Response.json(
      { error: 'Prévia indisponível no momento.' },
      { status: 503, headers: privateHeaders },
    );
  }
}
export const GET = withApiCanonicalPath(handleGET);
