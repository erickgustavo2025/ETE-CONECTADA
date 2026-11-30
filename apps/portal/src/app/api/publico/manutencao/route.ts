import { withApiCanonicalPath } from '@/lib/api-route';
import { portalAccessEnabled } from '@/lib/portal-access';
import { privateHeaders } from '@/lib/private-request';
import { publicSiteMaintenance } from '@/lib/site-maintenance';
export const runtime = 'nodejs';

async function handleGET() {
  if (!portalAccessEnabled())
    return new Response(null, { status: 503, headers: privateHeaders });
  try {
    return Response.json(await publicSiteMaintenance(), {
      headers: privateHeaders,
    });
  } catch {
    return new Response(null, { status: 503, headers: privateHeaders });
  }
}

export const GET = withApiCanonicalPath(handleGET);
