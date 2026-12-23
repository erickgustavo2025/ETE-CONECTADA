import { headers } from 'next/headers';
import { connection } from 'next/server';
import { sitePortalDestination } from './portal-destination';
import { parseEnrollmentTotals } from '../../../shared/enrollment-totals.mjs';
import {
  parseSiteContent,
  type SiteContent,
} from '../../../shared/site-content/site-content';

export async function portalDestination() {
  const development = process.env.NODE_ENV === 'development';
  await connection();
  return sitePortalDestination(
    development ? (await headers()).get('host') : null,
  );
}

// Tela do portal de onde a secretaria abre a prévia do site.
export async function siteEditorHref() {
  const portal = await portalDestination();
  return portal && new URL('/secretaria/site', portal.href).href;
}

export type SchoolNumbers = NonNullable<
  ReturnType<typeof parseEnrollmentTotals>
>;

// O site não acessa o banco: pede ao portal apenas os totais agregados.
// Sem resposta em 2 s, a seção mostra só os números fixos da escola.
export async function schoolNumbers(
  portalHref: string | undefined,
): Promise<SchoolNumbers | null> {
  const base = process.env.PORTAL_INTERNAL_URL?.trim() || portalHref;
  if (!base) return null;
  try {
    const response = await fetch(new URL('/api/publico/numeros', base), {
      signal: AbortSignal.timeout(2000),
      cache: 'no-store',
    });
    if (!response.ok) return null;
    return parseEnrollmentTotals(await response.json());
  } catch {
    return null;
  }
}

export type PublishedSiteContent = SiteContent;

// Conteúdo editado pela secretaria (EC-139). Sem versão publicada, sem resposta
// em 2 s ou com dados fora do contrato, o site mostra o texto próprio.
export async function publishedContent(
  portalHref: string | undefined,
): Promise<PublishedSiteContent | null> {
  const base = process.env.PORTAL_INTERNAL_URL?.trim() || portalHref;
  if (!base) return null;
  try {
    const response = await fetch(new URL('/api/publico/conteudo', base), {
      signal: AbortSignal.timeout(2000),
      cache: 'no-store',
    });
    if (response.status !== 200) return null;
    const data: unknown = await response.json();
    if (typeof data !== 'object' || data === null || !('content' in data))
      return null;
    return parseSiteContent(data.content);
  } catch {
    return null;
  }
}
