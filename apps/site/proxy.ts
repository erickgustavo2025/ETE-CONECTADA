import { randomBytes } from 'node:crypto';
import { configuredOrigin, trustedOrigin } from '../../shared/request-origin';
import { NextResponse, type NextRequest } from 'next/server';
import { requestSecurityHeaders } from '../../shared/security-headers';
import { siteMaintenanceResponse } from './lib/site-maintenance';

export async function proxy(request: NextRequest) {
  const nonce = randomBytes(18).toString('base64');
  const security = requestSecurityHeaders(nonce);
  const siteOrigin = configuredOrigin(process.env.SITE_PUBLIC_URL);
  if (process.env.PUBLIC_SCHOOL_NUMBERS_ENABLED === 'true' && siteOrigin) {
    const websocket = new URL('/numeros-ao-vivo', siteOrigin);
    websocket.protocol = 'wss:';
    security['Content-Security-Policy'] = security[
      'Content-Security-Policy'
    ].replace("connect-src 'self'", `connect-src 'self' ${websocket.href}`);
  }
  // Só o site incorpora o mapa da seção "Como chegar".
  security['Content-Security-Policy'] +=
    '; frame-src https://www.openstreetmap.org';
  const headers = new Headers(request.headers);
  // Sobrescreve qualquer valor recebido; só o servidor escolhe nonce e política.
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', security['Content-Security-Policy']);
  const url = new URL(request.url);
  const path = url.pathname;
  const origin =
    path !== '/' && path.endsWith('/')
      ? trustedOrigin(
          request.url,
          request.headers.get('host'),
          process.env.SITE_PUBLIC_URL,
        )
      : null;
  const checkMaintenance =
    (request.method === 'GET' || request.method === 'HEAD') &&
    (path === '/' || /^\/estrutura\/[^/]+$/.test(path));
  const maintenance = checkMaintenance
    ? await siteMaintenanceResponse(request, nonce)
    : null;
  const response =
    maintenance ??
    (path !== '/' && path.endsWith('/')
      ? origin
        ? NextResponse.redirect(
            new URL(
              '/' + path.replace(/\/+$/, '').replace(/^\/+/, '') + url.search,
              origin,
            ),
            308,
          )
        : NextResponse.json(
            { error: 'Solicitação não autorizada.' },
            { status: 400 },
          )
      : NextResponse.next({ request: { headers } }));
  for (const [name, value] of Object.entries(security))
    response.headers.set(name, value);
  // EC-161: a prévia privada não entra em buscadores nem em cache.
  if (path === '/previa' || path.startsWith('/previa/')) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    response.headers.set('Cache-Control', 'private, no-store');
  }
  return response;
}

export const config = {
  // Não pula HTML/API por cabeçalho de prefetch. APIs usam cabeçalhos estáticos, sem buffer de corpo; recursos públicos (inclusive /midia, EC-142, e /video) ficam fora: o no-store das páginas faria o navegador baixar o vídeo de novo a cada visita.
  matcher: [
    '/((?!api(?:/|$)|_next/static/|_next/image$|images/|video/|midia/|favicon\\.ico$).*)',
  ],
};
