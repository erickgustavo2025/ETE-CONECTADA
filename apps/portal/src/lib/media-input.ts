import { RequestError } from './request-error';

// EC-142: entradas da biblioteca de imagens e vídeos. O tipo do arquivo é
// conferido pelos primeiros bytes; o nome e o tipo enviados não contam.
export const MEDIA_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const MEDIA_VIDEO_MAX_BYTES = 200 * 1024 * 1024;
export const MEDIA_VIDEO_MIN_BYTES = 1024;

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sha = /^[0-9a-f]{64}$/;
const control = /[\p{Cc}\p{Cf}]/u;

export const validUuid = (value: unknown): value is string =>
  typeof value === 'string' && uuid.test(value);
export const validSha256 = (value: unknown): value is string =>
  typeof value === 'string' && sha.test(value);

export type ImageMime = 'image/jpeg' | 'image/png' | 'image/webp';
export type VideoMime = 'video/mp4' | 'video/webm';
export type ImageFile = {
  bytes: Buffer;
  mime: ImageMime;
  width: number;
  height: number;
};

function jpegSize(b: Buffer) {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) {
      i += 1;
      continue;
    }
    if (
      marker === 0xd8 ||
      marker === 0x01 ||
      (marker >= 0xd0 && marker <= 0xd7)
    ) {
      i += 2;
      continue;
    }
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      ![0xc4, 0xc8, 0xcc].includes(marker)
    )
      return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

function webpSize(b: Buffer) {
  if (b.length < 30) return null;
  const chunk = b.subarray(12, 16).toString('latin1');
  if (chunk === 'VP8 ')
    return {
      width: b.readUInt16LE(26) & 0x3fff,
      height: b.readUInt16LE(28) & 0x3fff,
    };
  if (chunk === 'VP8L' && b[20] === 0x2f) {
    const bits = b.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === 'VP8X')
    return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
  return null;
}

// Tipo e dimensões da imagem. Sem os dois, o arquivo é recusado.
export function readImage(bytes: Buffer): ImageFile | null {
  let mime: ImageMime | null = null;
  let size: { width: number; height: number } | null = null;
  if (
    bytes.length >= 4 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    mime = 'image/jpeg';
    size = jpegSize(bytes);
  } else if (
    bytes.length >= 24 &&
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) &&
    bytes.subarray(12, 16).toString('latin1') === 'IHDR'
  ) {
    mime = 'image/png';
    size = { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  } else if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString('latin1') === 'RIFF' &&
    bytes.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    mime = 'image/webp';
    size = webpSize(bytes);
  }
  if (
    !mime ||
    !size ||
    size.width < 1 ||
    size.height < 1 ||
    size.width > 10000 ||
    size.height > 10000
  )
    return null;
  return { bytes, mime, ...size };
}

// MP4 (caixa ftyp logo no início) ou WebM (cabeçalho EBML).
export function videoType(head: Buffer): VideoMime | null {
  if (head.length >= 12 && head.subarray(4, 8).toString('latin1') === 'ftyp')
    return 'video/mp4';
  if (
    head.length >= 4 &&
    head.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
  )
    return 'video/webm';
  return null;
}

const imageError = () =>
  new RequestError('Escolha uma imagem JPG, PNG ou WebP de até 2 MB.', 422);

export function decodeImage(encoded: unknown): ImageFile {
  if (
    typeof encoded !== 'string' ||
    !encoded.length ||
    encoded.length % 4 !== 0 ||
    encoded.length > Math.ceil(MEDIA_IMAGE_MAX_BYTES / 3) * 4 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)
  )
    throw imageError();
  const bytes = Buffer.from(encoded, 'base64');
  const image = readImage(bytes);
  if (
    bytes.toString('base64') !== encoded ||
    !image ||
    bytes.length < 100 ||
    bytes.length > MEDIA_IMAGE_MAX_BYTES
  )
    throw imageError();
  return image;
}

export type MediaDetails = {
  title: string;
  altText: string;
  caption: string | null;
  credit: string | null;
  public: boolean;
};

function textField(
  value: unknown,
  label: string,
  min: number,
  max: number,
  optional: boolean,
) {
  if (optional && (value === null || value === undefined || value === ''))
    return null;
  if (typeof value !== 'string')
    throw new RequestError(`Confira o campo ${label}.`, 400);
  const clean = value.trim().replace(/\s+/g, ' ');
  if (optional && !clean) return null;
  if (clean.length < min || clean.length > max || control.test(clean))
    throw new RequestError(
      `${label[0].toUpperCase() + label.slice(1)} precisa ter de ${min} a ${max} caracteres.`,
      422,
    );
  return clean;
}

function readDetails(b: Record<string, unknown>): MediaDetails {
  if (typeof b.public !== 'boolean')
    throw new RequestError('Diga se o item pode aparecer no site.', 400);
  return {
    title: textField(b.title, 'nome', 2, 100, false)!,
    altText: textField(b.altText, 'descrição', 5, 250, false)!,
    caption: textField(b.caption, 'legenda', 1, 300, true),
    credit: textField(b.credit, 'crédito', 1, 120, true),
    public: b.public,
  };
}

const detailKeys = ['title', 'altText', 'caption', 'credit', 'public'];

export type MediaOperation =
  | { operation: 'list'; includeRemoved: boolean }
  | { operation: 'history'; mediaId: string }
  | {
      operation: 'create';
      requestKey: string;
      details: MediaDetails;
      image: ImageFile | null;
      videoFile: string | null;
      poster: ImageFile | null;
    }
  | {
      operation: 'update';
      mediaId: string;
      expectedVersion: number;
      details: MediaDetails;
      image: ImageFile | undefined;
      videoFile: string | undefined;
      poster: ImageFile | null | undefined;
    }
  | { operation: 'remove'; mediaId: string; expectedVersion: number }
  | {
      operation: 'restore';
      mediaId: string;
      expectedVersion: number;
      version: number;
    };

const allowed: Record<MediaOperation['operation'], string[]> = {
  list: ['includeRemoved'],
  history: ['mediaId'],
  create: [
    'requestKey',
    'kind',
    'imageBase64',
    'videoFile',
    'posterBase64',
    ...detailKeys,
  ],
  update: [
    'mediaId',
    'expectedVersion',
    'imageBase64',
    'videoFile',
    'posterBase64',
    ...detailKeys,
  ],
  remove: ['mediaId', 'expectedVersion'],
  restore: ['mediaId', 'expectedVersion', 'version'],
};

const positive = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

export function readMediaOperation(value: unknown): MediaOperation {
  const bad = () => new RequestError('Confira os campos enviados.', 400);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw bad();
  const b = value as Record<string, unknown>;
  const operation = b.operation as MediaOperation['operation'];
  if (!Object.hasOwn(allowed, operation)) throw bad();
  if (
    Object.keys(b).some(
      (k) => k !== 'operation' && !allowed[operation].includes(k),
    )
  )
    throw bad();
  if (operation === 'list') {
    if (b.includeRemoved !== undefined && typeof b.includeRemoved !== 'boolean')
      throw bad();
    return { operation, includeRemoved: b.includeRemoved === true };
  }
  if (operation !== 'create' && !validUuid(b.mediaId)) throw bad();
  if (operation === 'history')
    return { operation, mediaId: b.mediaId as string };
  if (operation !== 'create' && !positive(b.expectedVersion))
    throw new RequestError('Recarregue a página e tente novamente.', 400);
  const mediaId = b.mediaId as string,
    expectedVersion = b.expectedVersion as number;
  if (operation === 'remove') return { operation, mediaId, expectedVersion };
  if (operation === 'restore') {
    if (!positive(b.version))
      throw new RequestError('Escolha a versão a restaurar.', 400);
    return {
      operation,
      mediaId,
      expectedVersion,
      version: b.version as number,
    };
  }
  const details = readDetails(b);
  const poster =
    b.posterBase64 === undefined
      ? undefined
      : b.posterBase64 === null
        ? null
        : decodeImage(b.posterBase64);
  if (b.videoFile !== undefined && !validSha256(b.videoFile))
    throw new RequestError('Envie o vídeo novamente.', 422);
  if (operation === 'create') {
    if (!validUuid(b.requestKey)) throw bad();
    if (b.kind === 'IMAGE') {
      if (b.videoFile !== undefined || b.posterBase64 !== undefined)
        throw bad();
      return {
        operation,
        requestKey: b.requestKey,
        details,
        image: decodeImage(b.imageBase64),
        videoFile: null,
        poster: null,
      };
    }
    if (b.kind !== 'VIDEO' || b.imageBase64 !== undefined) throw bad();
    if (b.videoFile === undefined)
      throw new RequestError('Envie o vídeo antes de salvar.', 422);
    return {
      operation,
      requestKey: b.requestKey,
      details,
      image: null,
      videoFile: b.videoFile as string,
      poster: poster ?? null,
    };
  }
  return {
    operation,
    mediaId,
    expectedVersion,
    details,
    image: b.imageBase64 === undefined ? undefined : decodeImage(b.imageBase64),
    videoFile: b.videoFile as string | undefined,
    poster,
  };
}
