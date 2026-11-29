import { headers } from 'next/headers';
import { connection } from 'next/server';
import { crossAppDestination } from '../../../shared/navigation/cross-app-destination';
import {
  parseSiteContent,
  type SiteContent,
} from '../../../shared/site-content/site-content';

export async function portalDestination() {
  const development = process.env.NODE_ENV === 'development';
  await connection();
  const destination = crossAppDestination(
    process.env.PORTAL_LOGIN_URL || process.env.NEXT_PUBLIC_PORTAL_LOGIN_URL,
    {
      development,
      port: 3001,
      requestHost: development ? (await headers()).get('host') : null,
      lanHost: process.env.NEXT_PUBLIC_LAN_HOST,
    },
  );
  return (
    destination && {
      ...destination,
      href: new URL('/login', destination.href).href,
    }
  );
}

export type SchoolNumbers = {
  integrado: number;
  subsequente: number;
  total: number;
};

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
    const data: unknown = await response.json();
    if (
      typeof data === 'object' &&
      data !== null &&
      'integrado' in data &&
      'subsequente' in data &&
      'total' in data &&
      Number.isInteger(data.integrado) &&
      Number.isInteger(data.subsequente) &&
      Number.isInteger(data.total)
    )
      return {
        integrado: data.integrado as number,
        subsequente: data.subsequente as number,
        total: data.total as number,
      };
    return null;
  } catch {
    return null;
  }
}

export type PublishedSiteContent = Pick<SiteContent, 'schoolName' | 'history'>;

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
    const { schoolName, history } = parseSiteContent(data.content);
    return { schoolName, history };
  } catch {
    return null;
  }
}
