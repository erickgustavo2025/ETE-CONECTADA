import {
  parsePublicMedia,
  type PublicMediaItem,
} from '../../../shared/media/public-media';
import { portalDestination } from './portal';

// EC-142: o site não acessa o banco nem o volume. Pede ao portal o catálogo
// e repassa os arquivos pela própria origem (a política do site só aceita
// imagens e vídeos de 'self').
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function portalBase() {
  return (
    process.env.PORTAL_INTERNAL_URL?.trim() || (await portalDestination())?.href
  );
}

// Catálogo publicado. Sem resposta em 2 s: lista vazia, e a página usa as
// imagens próprias.
export async function publishedMedia(): Promise<PublicMediaItem[]> {
  const base = await portalBase();
  if (!base) return [];
  try {
    const response = await fetch(new URL('/api/publico/midia', base), {
      signal: AbortSignal.timeout(2000),
      cache: 'no-store',
    });
    if (response.status !== 200) return [];
    return parsePublicMedia(await response.json());
  } catch {
    return [];
  }
}

const passHeaders = [
  'content-type',
  'content-length',
  'content-range',
  'accept-ranges',
  'etag',
];
// O portal responde sem cache (política das APIs). Aqui é público: cinco
// minutos, e ?v=<versão> muda o endereço quando o item é editado.
const publicCache = {
  'Cache-Control': 'public, max-age=300',
  'X-Content-Type-Options': 'nosniff',
};
const types = /^(image\/(jpeg|png|webp)|video\/(mp4|webm))$/;

const notFound = () =>
  Response.json({ error: 'Arquivo não encontrado.' }, { status: 404 });

// Repassa o arquivo do portal, com Range para o vídeo avançar e voltar.
// O prazo de 10 s vale até a resposta começar; o vídeo segue sem corte.
export async function mediaFile(request: Request, id: string, poster: boolean) {
  if (!uuid.test(id)) return notFound();
  const base = await portalBase();
  if (!base) return notFound();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  request.signal.addEventListener('abort', () => controller.abort());
  try {
    const headers = new Headers();
    for (const name of ['range', 'if-none-match']) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const upstream = await fetch(
      new URL(`/api/publico/midia/${id}${poster ? '/capa' : ''}`, base),
      { headers, signal: controller.signal, cache: 'no-store' },
    );
    clearTimeout(timer);
    if (upstream.status === 304 || upstream.status === 416)
      return new Response(null, {
        status: upstream.status,
        headers: {
          ...Object.fromEntries(
            passHeaders.flatMap((name) => {
              const value = upstream.headers.get(name);
              return value && name !== 'content-type' ? [[name, value]] : [];
            }),
          ),
          ...publicCache,
        },
      });
    const type = upstream.headers.get('content-type') ?? '';
    if (![200, 206].includes(upstream.status) || !types.test(type)) {
      await upstream.body?.cancel();
      return notFound();
    }
    const out = new Headers(publicCache);
    for (const name of passHeaders) {
      const value = upstream.headers.get(name);
      if (value) out.set(name, value);
    }
    return new Response(upstream.body, {
      status: upstream.status,
      headers: out,
    });
  } catch {
    return Response.json(
      { error: 'Indisponível no momento.' },
      { status: 503 },
    );
  } finally {
    clearTimeout(timer);
  }
}
