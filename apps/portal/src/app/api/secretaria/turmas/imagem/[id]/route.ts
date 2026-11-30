import { currentSession } from '@/lib/session';
import { readClassImage } from '@/lib/class-images';
import { requestFailure } from '@/lib/declaration-requests';
import { privateHeaders } from '@/lib/private-request';
export const runtime = 'nodejs';

// Imagem da turma, só para a secretaria. O id é de uma versão imutável, então
// o navegador guarda a resposta por pouco tempo sem risco de mostrar imagem antiga.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await currentSession();
    if (!session)
      return Response.json(
        { error: 'Entre novamente para continuar.' },
        { status: 401, headers: privateHeaders },
      );
    if (session.role !== 'secretary')
      return Response.json(
        { error: 'Somente a secretaria pode ver esta imagem.' },
        { status: 403, headers: privateHeaders },
      );
    const { bytes, mime } = await readClassImage(
      session.accountId,
      (await params).id,
    );
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...privateHeaders,
        'Content-Type': mime,
        'Content-Length': String(bytes.length),
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (error) {
    const result = requestFailure(error);
    return Response.json(
      { error: result.error },
      { status: result.status, headers: privateHeaders },
    );
  }
}
