import { cookies } from 'next/headers';
import { configuredOrigin } from '../../../shared/request-origin';
import {
  parseSiteContent,
  type SiteContent,
} from '../../../shared/site-content/site-content';
import { portalDestination } from './portal';

// EC-161: prévia privada do site inteiro, com o rascunho salvo pela
// secretaria. O portal entrega um passe (ver site-preview-pass.ts no portal);
// o site guarda o passe num cookie próprio e, a cada página, pede o rascunho
// ao portal. O passe só vale enquanto a sessão da secretaria estiver ativa.
const passPattern = /^[0-9a-f]{64}\.[0-9]{10}\.[A-Za-z0-9_-]{43}$/;

export function previewCookie() {
  const secure =
    configuredOrigin(process.env.SITE_PUBLIC_URL)?.startsWith('https://') ??
    false;
  return {
    name: secure ? '__Host-ete_site_previa' : 'ete_site_previa',
    options: {
      httpOnly: true,
      secure,
      sameSite: 'strict' as const,
      path: '/',
    },
  };
}

export type PreviewResult =
  | { status: 'ok'; content: SiteContent; expiresAt: Date }
  | { status: 'missing' | 'expired' | 'unavailable' };

export async function readPreview(pass: unknown): Promise<PreviewResult> {
  if (typeof pass !== 'string' || !passPattern.test(pass))
    return { status: 'expired' };
  const base =
    process.env.PORTAL_INTERNAL_URL?.trim() ||
    (await portalDestination())?.href;
  if (!base) return { status: 'unavailable' };
  try {
    const response = await fetch(new URL('/api/site/previa', base), {
      headers: { Authorization: `Bearer ${pass}` },
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
    });
    if (response.status === 401) return { status: 'expired' };
    if (response.status !== 200) return { status: 'unavailable' };
    const data = (await response.json()) as {
      content?: unknown;
      expiresAt?: unknown;
    };
    const content = parseSiteContent(data.content);
    const expiresAt = new Date(String(data.expiresAt));
    if (Number.isNaN(expiresAt.getTime())) return { status: 'unavailable' };
    return { status: 'ok', content, expiresAt };
  } catch {
    return { status: 'unavailable' };
  }
}

export async function currentPreview(): Promise<PreviewResult> {
  const pass = (await cookies()).get(previewCookie().name)?.value;
  return pass ? readPreview(pass) : { status: 'missing' };
}
