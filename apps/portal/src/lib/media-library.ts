import { createHash } from 'node:crypto';
import { Prisma } from '../generated/prisma/client';
import { cleanImage } from './clean-image';
import { getDb } from './db';
import {
  readMediaOperation,
  validUuid,
  type ImageFile,
  type MediaDetails,
} from './media-input';
import { RequestError } from './request-error';
import type { PublicMediaItem } from '../../../../shared/media/public-media';

// EC-142: biblioteca de imagens e vídeos do site. Cada mudança acrescenta uma
// versão com autoria; o estado atual é a versão de maior número do item.
type Tx = Prisma.TransactionClient;

const MEDIA_LOCK = 774142;
const LIST_LIMIT = 500;

async function authorize(tx: Tx, actorId: string) {
  if (!validUuid(actorId))
    throw new RequestError('Acesso não autorizado.', 403);
  const [actor] = await tx.$queryRaw<
    Array<{ id: string }>
  >`SELECT a.id FROM accounts a LEFT JOIN students s ON s.id=a.student_id WHERE a.id=${actorId}::uuid AND a.role='secretary' AND a.status='active' AND NOT COALESCE(s.login_blocked,false) FOR SHARE OF a`;
  if (!actor) throw new RequestError('Acesso não autorizado.', 403);
}

export async function authorizeMediaActor(actorId: string) {
  await getDb().$transaction((tx) => authorize(tx, actorId));
}

type VersionRow = {
  id: string;
  media_id: string;
  kind: 'IMAGE' | 'VIDEO';
  number: number;
  action: string;
  restored_from: number | null;
  file_sha256: string | null;
  video_sha256: string | null;
  poster_sha256: string | null;
  title: string;
  alt_text: string;
  caption: string | null;
  credit: string | null;
  public: boolean;
  removed: boolean;
  created_at: Date;
  created_by: string | null;
  file_mime: string | null;
  file_width: number | null;
  file_height: number | null;
  file_size: number | null;
  video_mime: string | null;
  video_size: string | null;
  poster_width: number | null;
  poster_height: number | null;
};

// Versões com os dados dos arquivos e o nome de quem fez a mudança.
// latestOnly: só a versão atual de cada item.
function queryVersions(
  tx: Tx,
  where: Prisma.Sql,
  latestOnly: boolean,
  limit = LIST_LIMIT,
) {
  return tx.$queryRaw<VersionRow[]>`
    SELECT ${latestOnly ? Prisma.sql`DISTINCT ON (v.media_id)` : Prisma.empty}
      v.id::text, v.media_id::text, i.kind, v.number, v.action, v.restored_from,
      v.file_sha256, v.video_sha256, v.poster_sha256, v.title, v.alt_text,
      v.caption, v.credit, v.public, v.removed, v.created_at,
      COALESCE(a.staff_name, s.full_name) AS created_by,
      f.mime AS file_mime, f.width AS file_width, f.height AS file_height,
      octet_length(f.bytes) AS file_size,
      vf.mime AS video_mime, vf.size_bytes::text AS video_size,
      p.width AS poster_width, p.height AS poster_height
    FROM media_versions v
    JOIN media_items i ON i.id=v.media_id
    LEFT JOIN accounts a ON a.id=v.created_by_id
    LEFT JOIN students s ON s.id=a.student_id
    LEFT JOIN media_files f ON f.sha256=v.file_sha256
    LEFT JOIN media_video_files vf ON vf.sha256=v.video_sha256
    LEFT JOIN media_files p ON p.sha256=v.poster_sha256
    WHERE ${where}
    ORDER BY ${latestOnly ? Prisma.sql`v.media_id,` : Prisma.empty} v.number DESC
    LIMIT ${limit}`;
}

function present(row: VersionRow) {
  return {
    id: row.media_id,
    kind: row.kind,
    version: row.number,
    versionId: row.id,
    title: row.title,
    altText: row.alt_text,
    caption: row.caption,
    credit: row.credit,
    public: row.public,
    removed: row.removed,
    updatedAt: row.created_at.toISOString(),
    updatedBy: row.created_by,
    image: row.file_sha256
      ? {
          mime: row.file_mime!,
          width: row.file_width!,
          height: row.file_height!,
          size: Number(row.file_size),
        }
      : null,
    video: row.video_sha256
      ? {
          mime: row.video_mime!,
          size: Number(row.video_size),
          poster: row.poster_sha256
            ? { width: row.poster_width!, height: row.poster_height! }
            : null,
        }
      : null,
  };
}
export type MediaItemState = ReturnType<typeof present>;

async function currentVersion(tx: Tx, mediaId: string) {
  const [row] = await queryVersions(
    tx,
    Prisma.sql`v.media_id=${mediaId}::uuid`,
    true,
    1,
  );
  return row ?? null;
}

export async function publicLibraryImageAvailable(tx: Tx, mediaId: string) {
  const version = await currentVersion(tx, mediaId);
  return Boolean(
    version && version.kind === 'IMAGE' && version.public && !version.removed,
  );
}

// EC-150: vídeo de projeto, com o mesmo critério das imagens.
export async function publicLibraryVideoAvailable(tx: Tx, mediaId: string) {
  const version = await currentVersion(tx, mediaId);
  return Boolean(
    version && version.kind === 'VIDEO' && version.public && !version.removed,
  );
}

async function storeImage(tx: Tx, image: ImageFile) {
  const sha256 = createHash('sha256').update(image.bytes).digest('hex');
  await tx.$executeRaw`
    INSERT INTO media_files (sha256, mime, bytes, width, height)
    VALUES (${sha256}, ${image.mime}, ${new Uint8Array(image.bytes)}, ${image.width}, ${image.height})
    ON CONFLICT (sha256) DO NOTHING`;
  return sha256;
}

async function requireVideoFile(tx: Tx, sha256: string) {
  const found = await tx.mediaVideoFile.findUnique({
    where: { sha256 },
    select: { sha256: true },
  });
  if (!found) throw new RequestError('Envie o vídeo novamente.', 422);
}

type Content = {
  fileSha256: string | null;
  videoSha256: string | null;
  posterSha256: string | null;
};

const sameState = (row: VersionRow, details: MediaDetails, c: Content) =>
  row.title === details.title &&
  row.alt_text === details.altText &&
  row.caption === details.caption &&
  row.credit === details.credit &&
  row.public === details.public &&
  row.file_sha256 === c.fileSha256 &&
  row.video_sha256 === c.videoSha256 &&
  row.poster_sha256 === c.posterSha256;

const changedMeanwhile = () =>
  new RequestError(
    'Outra pessoa alterou este item enquanto você editava. Recarregue para ver a versão mais recente.',
    409,
  );

async function addVersion(
  tx: Tx,
  actorId: string,
  mediaId: string,
  number: number,
  action: 'CREATE' | 'EDIT' | 'REMOVE' | 'RESTORE',
  details: MediaDetails,
  content: Content,
  removed: boolean,
  restoredFrom: number | null = null,
) {
  await tx.mediaVersion.create({
    data: {
      mediaId,
      number,
      action,
      restoredFrom,
      ...content,
      ...details,
      removed,
      createdById: actorId,
    },
  });
}

const detailsOf = (row: VersionRow): MediaDetails => ({
  title: row.title,
  altText: row.alt_text,
  caption: row.caption,
  credit: row.credit,
  public: row.public,
});
const contentOf = (row: VersionRow): Content => ({
  fileSha256: row.file_sha256,
  videoSha256: row.video_sha256,
  posterSha256: row.poster_sha256,
});

const withoutMetadata = async (image: ImageFile): Promise<ImageFile> => ({
  mime: image.mime,
  ...(await cleanImage(image.bytes, image.mime)),
});

export async function mediaLibraryOperation(actorId: string, value: unknown) {
  const input = readMediaOperation(value);
  // Fora da transação: regravar a imagem não deve segurar conexão do banco.
  if (input.operation === 'create' || input.operation === 'update') {
    if (input.image) input.image = await withoutMetadata(input.image);
    if (input.poster) input.poster = await withoutMetadata(input.poster);
  }
  const result = await getDb().$transaction(
    async (tx) => {
      await authorize(tx, actorId);
      if (input.operation === 'list') {
        const rows = await queryVersions(tx, Prisma.sql`true`, true);
        return {
          items: rows
            .filter((r) => input.includeRemoved || !r.removed)
            .sort((a, b) => b.created_at.valueOf() - a.created_at.valueOf())
            .map(present),
        };
      }
      if (input.operation === 'history') {
        const rows = await queryVersions(
          tx,
          Prisma.sql`v.media_id=${input.mediaId}::uuid`,
          false,
        );
        if (!rows.length) throw new RequestError('Item não encontrado.', 404);
        return {
          versions: rows.map((r) => ({
            ...present(r),
            action: r.action,
            restoredFrom: r.restored_from,
          })),
        };
      }
      if (input.operation === 'create') {
        const kind = input.image ? 'IMAGE' : 'VIDEO';
        // Reenvio com a mesma chave devolve o item já criado.
        const [created] = await tx.$queryRaw<Array<{ id: string }>>`
          INSERT INTO media_items (kind, request_key, created_by_id)
          VALUES (${kind}, ${input.requestKey}::uuid, ${actorId}::uuid)
          ON CONFLICT (request_key) DO NOTHING RETURNING id::text`;
        if (!created) {
          const existing = await tx.mediaItem.findUnique({
            where: { requestKey: input.requestKey },
            select: { id: true, kind: true, createdById: true },
          });
          if (
            !existing ||
            existing.kind !== kind ||
            existing.createdById !== actorId
          )
            throw new RequestError(
              'Recarregue a página e tente novamente.',
              409,
            );
          return {
            item: present((await currentVersion(tx, existing.id))!),
            changed: false,
          };
        }
        const content: Content = {
          fileSha256: input.image ? await storeImage(tx, input.image) : null,
          videoSha256: input.videoFile,
          posterSha256: input.poster
            ? await storeImage(tx, input.poster)
            : null,
        };
        if (input.videoFile) await requireVideoFile(tx, input.videoFile);
        await addVersion(
          tx,
          actorId,
          created.id,
          1,
          'CREATE',
          input.details,
          content,
          false,
        );
        return {
          item: present((await currentVersion(tx, created.id))!),
          changed: true,
        };
      }
      // Mudanças no mesmo item entram uma de cada vez.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(${MEDIA_LOCK}, hashtext(${input.mediaId}))::text`;
      const current = await currentVersion(tx, input.mediaId);
      if (!current) throw new RequestError('Item não encontrado.', 404);
      const next = current.number + 1;
      const unchanged = () => ({ item: present(current), changed: false });
      if (input.operation === 'remove') {
        if (current.removed) return unchanged();
        if (current.number !== input.expectedVersion) throw changedMeanwhile();
        await addVersion(
          tx,
          actorId,
          input.mediaId,
          next,
          'REMOVE',
          detailsOf(current),
          contentOf(current),
          true,
        );
      } else if (input.operation === 'restore') {
        if (
          current.action === 'RESTORE' &&
          current.restored_from === input.version &&
          current.number === input.expectedVersion + 1
        )
          return unchanged();
        if (current.number !== input.expectedVersion) throw changedMeanwhile();
        const [source] = await queryVersions(
          tx,
          Prisma.sql`v.media_id=${input.mediaId}::uuid AND v.number=${input.version}`,
          false,
          1,
        );
        if (!source) throw new RequestError('Versão não encontrada.', 404);
        if (source.number === current.number)
          throw new RequestError('Essa já é a versão atual.', 409);
        if (source.removed)
          throw new RequestError(
            'Escolha uma versão de antes da remoção.',
            422,
          );
        await addVersion(
          tx,
          actorId,
          input.mediaId,
          next,
          'RESTORE',
          detailsOf(source),
          contentOf(source),
          false,
          source.number,
        );
      } else {
        if (current.removed)
          throw new RequestError(
            'Este item foi removido. Restaure uma versão antes de editar.',
            409,
          );
        const image = current.kind === 'IMAGE';
        if (
          (image &&
            (input.videoFile !== undefined || input.poster !== undefined)) ||
          (!image && input.image !== undefined)
        )
          throw new RequestError('Confira os campos enviados.', 400);
        const content: Content = {
          fileSha256: input.image
            ? createHash('sha256').update(input.image.bytes).digest('hex')
            : current.file_sha256,
          videoSha256: input.videoFile ?? current.video_sha256,
          posterSha256:
            input.poster === undefined
              ? current.poster_sha256
              : input.poster &&
                createHash('sha256').update(input.poster.bytes).digest('hex'),
        };
        if (sameState(current, input.details, content)) return unchanged();
        if (current.number !== input.expectedVersion) throw changedMeanwhile();
        if (input.image) await storeImage(tx, input.image);
        if (input.poster) await storeImage(tx, input.poster);
        if (input.videoFile) await requireVideoFile(tx, input.videoFile);
        await addVersion(
          tx,
          actorId,
          input.mediaId,
          next,
          'EDIT',
          input.details,
          content,
          false,
        );
      }
      return {
        item: present((await currentVersion(tx, input.mediaId))!),
        changed: true,
      };
    },
    { timeout: 20_000 },
  );
  if ('changed' in result && result.changed) clearPublishedMediaCache();
  return result;
}

// Registro do vídeo recebido. O arquivo já está no volume.
export async function registerVideoFile(
  actorId: string,
  file: { sha256: string; mime: string; size: number },
) {
  await getDb().$transaction(async (tx) => {
    await authorize(tx, actorId);
    await tx.$executeRaw`
      INSERT INTO media_video_files (sha256, mime, size_bytes, created_by_id)
      VALUES (${file.sha256}, ${file.mime}, ${file.size}, ${actorId}::uuid)
      ON CONFLICT (sha256) DO NOTHING`;
  });
  return { videoFile: file.sha256, mime: file.mime, size: file.size };
}

export type MediaFileTarget =
  | { kind: 'image'; mime: string; bytes: Buffer; sha256: string }
  | { kind: 'video'; mime: string; sha256: string };

async function versionFile(
  tx: Tx,
  where: Prisma.Sql,
  poster: boolean,
): Promise<MediaFileTarget | null> {
  const [row] = await tx.$queryRaw<
    Array<{
      sha256: string | null;
      mime: string | null;
      bytes: Uint8Array | null;
      video_sha256: string | null;
      video_mime: string | null;
    }>
  >`
    SELECT f.sha256, f.mime, f.bytes, vf.sha256 AS video_sha256, vf.mime AS video_mime
    FROM media_versions v
    LEFT JOIN media_files f ON f.sha256 = ${
      poster ? Prisma.sql`v.poster_sha256` : Prisma.sql`v.file_sha256`
    }
    LEFT JOIN media_video_files vf ON vf.sha256=v.video_sha256
    WHERE ${where}
    LIMIT 1`;
  if (!row) return null;
  if (row.sha256 && row.bytes && row.mime)
    return {
      kind: 'image',
      mime: row.mime,
      bytes: Buffer.from(row.bytes),
      sha256: row.sha256,
    };
  if (!poster && row.video_sha256 && row.video_mime)
    return { kind: 'video', mime: row.video_mime, sha256: row.video_sha256 };
  return null;
}

// Arquivo de qualquer versão, só para a secretaria (prévia e histórico).
export async function secretaryMediaFile(
  actorId: string,
  versionId: string,
  poster: boolean,
) {
  if (!validUuid(versionId))
    throw new RequestError('Arquivo não encontrado.', 404);
  const file = await getDb().$transaction(async (tx) => {
    await authorize(tx, actorId);
    return versionFile(tx, Prisma.sql`v.id=${versionId}::uuid`, poster);
  });
  if (!file) throw new RequestError('Arquivo não encontrado.', 404);
  return file;
}

// Público: só a versão atual de itens liberados para o site e não removidos.
export async function publicMediaFile(mediaId: string, poster: boolean) {
  if (!validUuid(mediaId)) return null;
  return getDb().$transaction(async (tx) =>
    versionFile(
      tx,
      Prisma.sql`v.id = (SELECT c.id FROM media_versions c WHERE c.media_id=${mediaId}::uuid ORDER BY c.number DESC LIMIT 1)
        AND v.public AND NOT v.removed`,
      poster,
    ),
  );
}

const CACHE_MS = 30 * 1000;
let cached: { at: number; value: PublicMediaItem[] } | null = null;

// Catálogo público, sem nome interno nem autoria.
export async function publishedMedia(now = Date.now()) {
  if (cached && now - cached.at < CACHE_MS) return cached.value;
  const rows = await getDb().$transaction((tx) =>
    queryVersions(tx, Prisma.sql`true`, true),
  );
  const value: PublicMediaItem[] = rows
    .filter((r) => r.public && !r.removed)
    .sort((a, b) => b.created_at.valueOf() - a.created_at.valueOf())
    .map((r) => ({
      id: r.media_id,
      kind: r.kind,
      version: r.number,
      altText: r.alt_text,
      caption: r.caption,
      credit: r.credit,
      width: r.file_width,
      height: r.file_height,
      mime: (r.file_mime ?? r.video_mime)!,
      poster: r.poster_sha256
        ? { width: r.poster_width!, height: r.poster_height! }
        : null,
    }));
  cached = { at: now, value };
  return value;
}

export function clearPublishedMediaCache() {
  cached = null;
}
