import { maintenanceMessage } from '../../../shared/site-content/site-maintenance';
import { sitePortalDestination } from './portal-destination';

function htmlText(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function siteMaintenanceResponse(request: Request, nonce: string) {
  const portal = sitePortalDestination(request.headers.get('host'));
  const base = process.env.PORTAL_INTERNAL_URL?.trim() || portal?.href;
  if (!base) return null;
  try {
    const response = await fetch(new URL('/api/publico/manutencao', base), {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(1000),
    });
    if (!response.ok) return null;
    const state: unknown = await response.json();
    if (
      typeof state !== 'object' ||
      state === null ||
      !('enabled' in state) ||
      state.enabled !== true ||
      !('message' in state)
    )
      return null;
    const message = maintenanceMessage(state.message);
    if (!message) return null;
    const link = portal
      ? `<a href="${htmlText(portal.href)}">Acessar o portal</a>`
      : '';
    const content = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Site em manutenção | ETE Conectada</title>
<style nonce="${nonce}">
*{box-sizing:border-box}body{margin:0;background:#f3f5fa;color:#0b2551;font:1rem/1.55 system-ui,sans-serif}
main{max-width:40rem;margin:clamp(2rem,12vw,8rem) auto;padding:1.5rem;overflow-wrap:anywhere}
h1{font-size:clamp(1.8rem,7vw,3rem);line-height:1.15}a{display:inline-flex;align-items:center;min-height:44px;color:#123477}
a:focus-visible{outline:3px solid #1859a6;outline-offset:4px}
</style>
</head>
<body><main><p>ETE Conectada</p><h1>Site em manutenção</h1><p>${htmlText(message)}</p>${link}</main></body>
</html>`;
    return new Response(request.method === 'HEAD' ? null : content, {
      status: 503,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Retry-After': '300',
        'X-Robots-Tag': 'noindex',
      },
    });
  } catch {
    return null;
  }
}
