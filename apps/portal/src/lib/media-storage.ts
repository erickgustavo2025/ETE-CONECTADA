import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, rename, rm, stat } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { Readable } from 'node:stream';
import {
  MEDIA_VIDEO_MAX_BYTES,
  MEDIA_VIDEO_MIN_BYTES,
  validSha256,
  videoType,
  type VideoMime,
} from './media-input';
import { RequestError } from './request-error';

// Vídeos da biblioteca (EC-142) ficam no volume da VPS, fora do banco:
// MEDIA_STORAGE_DIR/videos/<sha256>. O nome é o conteúdo, então um arquivo
// gravado nunca muda; o mesmo vídeo enviado duas vezes ocupa um arquivo só.
export function mediaStorageDir() {
  const dir = process.env.MEDIA_STORAGE_DIR?.trim();
  return dir && isAbsolute(dir) ? dir : null;
}

function requireDir() {
  const dir = mediaStorageDir();
  if (!dir)
    throw new RequestError(
      'O envio de vídeos não está configurado neste servidor.',
      503,
    );
  return dir;
}

const videoPath = (dir: string, sha256: string) => join(dir, 'videos', sha256);

const videoError = () =>
  new RequestError('Escolha um vídeo MP4 ou WebM de até 200 MB.', 422);

// Grava o corpo do envio aos poucos, calculando o hash. Recusa antes de
// terminar se o tipo não confere ou se passa do tamanho informado ou do limite.
export async function storeVideo(
  body: ReadableStream<Uint8Array>,
  declaredLength: number,
): Promise<{ sha256: string; mime: VideoMime; size: number }> {
  if (
    !Number.isSafeInteger(declaredLength) ||
    declaredLength < MEDIA_VIDEO_MIN_BYTES ||
    declaredLength > MEDIA_VIDEO_MAX_BYTES
  )
    throw videoError();
  const dir = requireDir();
  await mkdir(join(dir, 'videos'), { recursive: true, mode: 0o750 });
  await mkdir(join(dir, 'tmp'), { recursive: true, mode: 0o700 });
  const temporary = join(dir, 'tmp', randomUUID());
  const file = await open(temporary, 'wx', 0o640);
  const hash = createHash('sha256');
  let size = 0;
  let head = Buffer.alloc(0);
  let mime: VideoMime | null = null;
  let kept = false;
  try {
    const reader = body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > declaredLength) {
        await reader.cancel();
        throw videoError();
      }
      if (!mime) {
        head = Buffer.concat([head, value]).subarray(0, 16);
        if (head.length >= 12) {
          mime = videoType(head);
          if (!mime) {
            await reader.cancel();
            throw videoError();
          }
        }
      }
      hash.update(value);
      await file.write(value);
    }
    if (size !== declaredLength || !mime)
      throw new RequestError(
        'O envio do vídeo foi interrompido. Tente novamente.',
        422,
      );
    await file.sync();
    await file.close();
    const sha256 = hash.digest('hex');
    const target = videoPath(dir, sha256);
    const existing = await stat(target).catch(() => null);
    if (existing?.size === size) await rm(temporary, { force: true });
    else await rename(temporary, target);
    kept = true;
    return { sha256, mime, size };
  } finally {
    if (!kept) {
      await file.close().catch(() => undefined);
      await rm(temporary, { force: true });
    }
  }
}

type Range = { start: number; end: number } | null;

// Um único intervalo (bytes=a-b, bytes=a- ou bytes=-n). Sem cabeçalho: tudo.
export function parseRange(
  header: string | null,
  size: number,
): Range | 'invalid' {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (!match[1] && !match[2])) return 'invalid';
  let start: number, end: number;
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (!suffix) return 'invalid';
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  }
  if (!Number.isSafeInteger(start) || start >= size || end < start)
    return 'invalid';
  return { start, end };
}

// Resposta do vídeo com suporte a avançar e voltar (Range).
export async function videoResponse(
  sha256: string,
  mime: string,
  rangeHeader: string | null,
  headers: Record<string, string>,
) {
  const dir = mediaStorageDir();
  const path = dir && validSha256(sha256) ? videoPath(dir, sha256) : null;
  const info = path ? await stat(path).catch(() => null) : null;
  if (!path || !info?.isFile())
    return Response.json(
      { error: 'Vídeo indisponível.' },
      { status: 404, headers },
    );
  const size = info.size;
  const range = parseRange(rangeHeader, size);
  if (range === 'invalid')
    return new Response(null, {
      status: 416,
      headers: { ...headers, 'Content-Range': `bytes */${size}` },
    });
  const start = range?.start ?? 0,
    end = range?.end ?? size - 1;
  const stream = Readable.toWeb(
    createReadStream(path, { start, end }),
  ) as ReadableStream<Uint8Array>;
  return new Response(stream, {
    status: range ? 206 : 200,
    headers: {
      ...headers,
      'Content-Type': mime,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
      ...(range ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}),
    },
  });
}
