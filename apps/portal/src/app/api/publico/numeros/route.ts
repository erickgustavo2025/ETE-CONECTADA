import { withApiCanonicalPath } from '@/lib/api-route';
import { portalAccessEnabled } from '@/lib/portal-access';
import { schoolNumbers } from '@/lib/public-school-numbers';
export const runtime = 'nodejs';

// Público: usado pelo site institucional para o contador de alunos.
async function handleGET() {
  if (
    process.env.PUBLIC_SCHOOL_NUMBERS_ENABLED !== 'true' ||
    !portalAccessEnabled()
  )
    return Response.json(
      { error: 'Números indisponíveis no momento.' },
      { status: 503 },
    );
  try {
    return Response.json(await schoolNumbers());
  } catch {
    return Response.json(
      { error: 'Números indisponíveis no momento.' },
      { status: 503 },
    );
  }
}
export const GET = withApiCanonicalPath(handleGET);
