import { NextResponse } from 'next/server';
import { trustedOrigin } from '../../../../../shared/request-origin';
import { apiSecurityHeaders } from '../../../../../shared/security-headers';
import { previewCookie, readPreview } from '../../../lib/preview';

// EC-161: troca o passe da prévia (vindo do fragmento do endereço) por um
// cookie do site, e encerra a prévia. Só aceita pedidos da própria origem.
function sameOrigin(request: Request) {
  const origin = trustedOrigin(
    request.url,
    request.headers.get('host'),
    process.env.SITE_PUBLIC_URL,
  );
  return Boolean(origin && request.headers.get('origin') === origin);
}

const reply = (status: number, error?: string) =>
  NextResponse.json(error ? { error } : { ok: true }, {
    status,
    headers: apiSecurityHeaders,
  });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply(403, 'Origem não autorizada.');
  const text = await request.text();
  if (text.length > 512) return reply(413, 'Pedido grande demais.');
  let pass: unknown;
  try {
    pass = (JSON.parse(text) as { pass?: unknown }).pass;
  } catch {
    return reply(400, 'Pedido inválido.');
  }
  const preview = await readPreview(pass);
  if (preview.status === 'unavailable')
    return reply(503, 'Prévia indisponível no momento.');
  if (preview.status !== 'ok')
    return reply(401, 'Prévia expirada. Abra de novo pelo portal.');
  const cookie = previewCookie();
  const response = reply(200);
  response.cookies.set(cookie.name, pass as string, {
    ...cookie.options,
    expires: preview.expiresAt,
  });
  return response;
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return reply(403, 'Origem não autorizada.');
  const cookie = previewCookie();
  const response = reply(200);
  response.cookies.set(cookie.name, '', {
    ...cookie.options,
    maxAge: 0,
    expires: new Date(0),
  });
  return response;
}
