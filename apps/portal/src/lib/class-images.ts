import { createHash } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client';
import { cleanImage } from './clean-image';
import { getDb } from './db';
import type { ImageMime } from './media-input';
import { declarationPortalEnabled } from './declaration-documents';
import { RequestError } from './request-error';
import { schoolClassScope } from './sheet-import-input';

// Imagem de capa das turmas. Cada troca ou remoção acrescenta uma versão
// imutável com autoria; a imagem atual é a versão mais recente da turma.
export const CLASS_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const control = /[\p{Cc}\p{Cf}]/u;

type Tx = Prisma.TransactionClient;
export type ClassKey = {
  mode: 'INTEGRADO' | 'SUBSEQUENTE';
  courseLabel: 'ADM' | 'DS' | 'ENF';
  className: string;
  periodLabel: string;
};

// Confere o tipo pelos primeiros bytes; a extensão e o tipo enviado não contam.
export function imageType(bytes: Buffer): ImageMime | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  )
    return 'image/jpeg';
  if (
    bytes.length >= 8 &&
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return 'image/png';
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString('latin1') === 'RIFF' &&
    bytes.subarray(8, 12).toString('latin1') === 'WEBP'
  )
    return 'image/webp';
  return null;
}

const text = (value: unknown, max: number) =>
  typeof value === 'string' &&
  value.trim().length > 0 &&
  value.length <= max &&
  !control.test(value);

export function readClassImageInput(value: unknown) {
  const bad = () => new RequestError('Confira a turma e a imagem.', 400);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw bad();
  const b = value as Record<string, unknown>;
  const save = b.operation === 'save',
    rename = b.operation === 'rename';
  const keys = [
    'operation',
    'mode',
    'courseLabel',
    'className',
    'periodLabel',
    ...(save
      ? ['imageBase64', 'expectedImageId']
      : rename
        ? ['nickname', 'expectedNickname']
        : ['expectedImageId']),
  ];
  if (
    (!save && !rename && b.operation !== 'remove') ||
    Object.keys(b).some((k) => !keys.includes(k)) ||
    (b.mode !== 'INTEGRADO' && b.mode !== 'SUBSEQUENTE') ||
    !['ADM', 'DS', 'ENF'].includes(String(b.courseLabel)) ||
    !text(b.className, 100) ||
    !text(b.periodLabel, 10)
  )
    throw bad();
  const key: ClassKey = {
    mode: b.mode,
    courseLabel: b.courseLabel as ClassKey['courseLabel'],
    className: b.className as string,
    periodLabel: b.periodLabel as string,
  };
  // O que a secretaria viu ao abrir a turma: se mudou, a gravação é recusada.
  if (rename) {
    if (
      (b.nickname !== null && typeof b.nickname !== 'string') ||
      (b.expectedNickname !== null &&
        (typeof b.expectedNickname !== 'string' ||
          b.expectedNickname.length > 60))
    )
      throw bad();
    const nickname =
      typeof b.nickname === 'string'
        ? b.nickname.trim().replace(/\s+/g, ' ')
        : '';
    if (
      nickname &&
      (nickname.length < 2 || nickname.length > 60 || control.test(nickname))
    )
      throw new RequestError(
        'O nome da turma precisa ter de 2 a 60 caracteres.',
        422,
      );
    return {
      operation: 'rename' as const,
      key,
      nickname: nickname || null,
      expectedNickname: b.expectedNickname as string | null,
    };
  }
  if (
    b.expectedImageId !== null &&
    (typeof b.expectedImageId !== 'string' || !uuid.test(b.expectedImageId))
  )
    throw bad();
  const expectedImageId = b.expectedImageId as string | null;
  if (!save) return { operation: 'remove' as const, key, expectedImageId };
  const encoded = b.imageBase64;
  if (
    typeof encoded !== 'string' ||
    !encoded.length ||
    encoded.length % 4 !== 0 ||
    encoded.length > Math.ceil(CLASS_IMAGE_MAX_BYTES / 3) * 4 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)
  )
    throw new RequestError(
      'Escolha uma imagem JPG, PNG ou WebP de até 2 MB.',
      422,
    );
  const bytes = Buffer.from(encoded, 'base64');
  const mime = imageType(bytes);
  if (
    bytes.toString('base64') !== encoded ||
    !mime ||
    bytes.length < 100 ||
    bytes.length > CLASS_IMAGE_MAX_BYTES
  )
    throw new RequestError(
      'Escolha uma imagem JPG, PNG ou WebP de até 2 MB.',
      422,
    );
  return { operation: 'save' as const, key, bytes, mime, expectedImageId };
}

async function authorize(tx: Tx, actorId: string) {
  if (!uuid.test(actorId))
    throw new RequestError('Acesso não autorizado.', 403);
  const [actor] = await tx.$queryRaw<
    Array<{ id: string }>
  >`SELECT a.id FROM accounts a LEFT JOIN students s ON s.id=a.student_id WHERE a.id=${actorId}::uuid AND a.role='secretary' AND a.status='active' AND NOT COALESCE(s.login_blocked,false) FOR SHARE OF a`;
  if (!actor) throw new RequestError('Acesso não autorizado.', 403);
}

// Imagem atual (id da versão) de cada turma pedida. Sem imagem: ausente.
export async function currentClassImages(tx: Tx, scopeIds: string[]) {
  if (!scopeIds.length) return new Map<string, string>();
  const rows = await tx.$queryRaw<
    Array<{ scope: string; id: string; has: boolean }>
  >`SELECT DISTINCT ON (scope_id) scope_id::text AS scope, id::text AS id, bytes IS NOT NULL AS has
    FROM class_image_versions WHERE scope_id = ANY(${scopeIds}::uuid[])
    ORDER BY scope_id, created_at DESC, id DESC`;
  return new Map(rows.filter((r) => r.has).map((r) => [r.scope, r.id]));
}

// Nome próprio atual de cada turma pedida. Sem nome: ausente.
export async function currentClassNicknames(tx: Tx, scopeIds: string[]) {
  if (!scopeIds.length) return new Map<string, string>();
  const rows = await tx.$queryRaw<
    Array<{ scope: string; nickname: string | null }>
  >`SELECT DISTINCT ON (scope_id) scope_id::text AS scope, nickname
    FROM class_nickname_versions WHERE scope_id = ANY(${scopeIds}::uuid[])
    ORDER BY scope_id, created_at DESC, id DESC`;
  return new Map(
    rows.flatMap((r) => (r.nickname ? [[r.scope, r.nickname] as const] : [])),
  );
}

const changedMeanwhile = () =>
  new RequestError(
    'Outra pessoa alterou esta turma enquanto você editava. Feche a janela e abra de novo.',
    409,
  );

export function classImageScope(key: ClassKey) {
  return schoolClassScope(
    key.mode,
    key.courseLabel,
    key.className,
    key.periodLabel,
  );
}

export async function classImageOperation(actorId: string, value: unknown) {
  if (!declarationPortalEnabled())
    throw new RequestError('Página não disponível.', 404);
  const input = readClassImageInput(value);
  // Fora da transação: regravar a imagem não deve segurar conexão do banco.
  if (input.operation === 'save')
    input.bytes = (await cleanImage(input.bytes, input.mime)).bytes;
  return getDb().$transaction(async (tx) => {
    await authorize(tx, actorId);
    const { key } = input;
    const scopeId = classImageScope(key);
    // Gravações da mesma turma entram uma de cada vez.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(774300, hashtext(${scopeId}))::text`;
    // Só turmas que existem: com matrícula em andamento ou cadastradas à mão.
    const [exists] = await tx.$queryRaw<Array<{ ok: boolean }>>`
      SELECT EXISTS (
        SELECT 1 FROM enrollments e WHERE e.mode::text=${key.mode} AND e.course_label=${key.courseLabel}
          AND e.class_name=${key.className} AND e.period_label=${key.periodLabel} AND e.status::text <> 'ENDED'
      ) OR EXISTS (
        SELECT 1 FROM manual_school_records m WHERE m.mode::text=${key.mode} AND m.course_label=${key.courseLabel}
          AND m.class_name=${key.className} AND m.period_label=${key.periodLabel}
      ) AS ok`;
    if (!exists?.ok)
      throw new RequestError('Turma não encontrada. Atualize a lista.', 404);
    if (input.operation === 'rename') {
      const before =
        (await currentClassNicknames(tx, [scopeId])).get(scopeId) ?? null;
      if (before === input.nickname)
        return { nickname: before, changed: false };
      if (before !== input.expectedNickname) throw changedMeanwhile();
      await tx.classNicknameVersion.create({
        data: {
          scopeId,
          ...key,
          nickname: input.nickname,
          createdById: actorId,
        },
      });
      return { nickname: input.nickname, changed: true };
    }
    const current =
      (await currentClassImages(tx, [scopeId])).get(scopeId) ?? null;
    if (input.operation === 'remove') {
      if (!current) return { imageId: null, changed: false };
      if (current !== input.expectedImageId) throw changedMeanwhile();
      await tx.classImageVersion.create({
        data: { scopeId, ...key, createdById: actorId },
      });
      return { imageId: null, changed: true };
    }
    const sha256 = createHash('sha256').update(input.bytes).digest('hex');
    if (current) {
      const same = await tx.classImageVersion.findUnique({
        where: { id: current },
        select: { sha256: true },
      });
      if (same?.sha256 === sha256) return { imageId: current, changed: false };
    }
    if (current !== input.expectedImageId) throw changedMeanwhile();
    const created = await tx.classImageVersion.create({
      data: {
        scopeId,
        ...key,
        mime: input.mime,
        bytes: new Uint8Array(input.bytes),
        sha256,
        createdById: actorId,
      },
      select: { id: true },
    });
    return { imageId: created.id, changed: true };
  });
}

export async function readClassImage(actorId: string, imageId: string) {
  if (!declarationPortalEnabled())
    throw new RequestError('Página não disponível.', 404);
  if (!uuid.test(imageId))
    throw new RequestError('Imagem não encontrada.', 404);
  return getDb().$transaction(async (tx) => {
    await authorize(tx, actorId);
    const row = await tx.classImageVersion.findUnique({
      where: { id: imageId },
      select: { bytes: true, mime: true },
    });
    if (!row?.bytes || !row.mime)
      throw new RequestError('Imagem não encontrada.', 404);
    return { bytes: Buffer.from(row.bytes), mime: row.mime };
  });
}
