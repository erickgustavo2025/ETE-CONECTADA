import { withApiCanonicalPath } from '@/lib/api-route';
import { schoolNumbers } from '@/lib/public-school-numbers';
export const runtime = 'nodejs';

// Público: usado pelo site institucional para o contador de alunos.
async function handleGET() {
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
