import { Prisma } from '../generated/prisma/client';
import {
  initialSiteContent,
  parseSiteContent,
  SiteContentError,
  type SiteContent,
} from '../../../../shared/site-content/site-content';
import {
  identityMediaFields,
  identityMediaKeys,
  type SiteIdentityMedia,
} from '../../../../shared/site-content/site-identity';
import type { SiteSpaces } from '../../../../shared/site-content/site-spaces';
import type { SiteCourses } from '../../../../shared/site-content/site-courses';
import { getDb } from './db';
import {
  publicLibraryImageAvailable,
  publicLibraryVideoAvailable,
} from './media-library';
import { RequestError } from './request-error';

type Tx = Prisma.TransactionClient;
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HISTORY_LIMIT = 30;

// Publicações e restaurações da secretaria entram uma de cada vez.
const SITE_CONTENT_LOCK = 774139;

async function authorize(tx: Tx, actorId: string) {
  if (!uuid.test(actorId))
    throw new RequestError('Acesso não autorizado.', 403);
  const allowed = await tx.$queryRaw<
    Array<{ id: string }>
  >`SELECT a.id FROM accounts a LEFT JOIN students s ON s.id=a.student_id WHERE a.id=${actorId}::uuid AND a.role='secretary' AND a.status='active' AND NOT COALESCE(s.login_blocked,false)`;
  if (!allowed.length) throw new RequestError('Acesso não autorizado.', 403);
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(${SITE_CONTENT_LOCK})::text`;
}

function storedContent(value: Prisma.JsonValue): SiteContent {
  return parseSiteContent(value);
}

function sameContent(a: SiteContent, b: SiteContent) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function revisionInput(value: unknown) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0)
    throw new RequestError('Recarregue a página e tente novamente.', 400);
  return value;
}

async function latestVersion(tx: Tx) {
  return tx.siteContentVersion.findFirst({ orderBy: { number: 'desc' } });
}

async function currentDraft(tx: Tx) {
  return tx.siteContentDraft.findUnique({ where: { id: 1 } });
}

// Sem rascunho salvo, a secretaria parte do que está publicado ou, na primeira
// vez, do texto que o site já mostra hoje.
async function editorState(tx: Tx) {
  const [draft, published, versions] = await Promise.all([
    tx.siteContentDraft.findUnique({
      where: { id: 1 },
      include: { updatedBy: { select: { staffName: true } } },
    }),
    tx.siteContentVersion.findFirst({
      orderBy: { number: 'desc' },
      include: { createdBy: { select: { staffName: true } } },
    }),
    tx.siteContentVersion.findMany({
      orderBy: { number: 'desc' },
      take: HISTORY_LIMIT,
      select: {
        number: true,
        kind: true,
        restoredFrom: true,
        createdAt: true,
        createdBy: { select: { staffName: true } },
      },
    }),
  ]);
  const publishedContent = published && storedContent(published.content);
  const draftContent = draft
    ? storedContent(draft.content)
    : (publishedContent ?? initialSiteContent);
  return {
    draft: {
      content: draftContent,
      revision: draft?.revision ?? 0,
      basedOnVersion: draft
        ? draft.basedOnVersion
        : (published?.number ?? null),
      updatedAt: draft?.updatedAt.toISOString() ?? null,
      updatedBy: draft?.updatedBy.staffName ?? null,
      // Sem rascunho salvo não há o que publicar: o site já mostra este texto.
      unpublished:
        draft !== null &&
        (!publishedContent || !sameContent(draftContent, publishedContent)),
    },
    published: published && {
      number: published.number,
      content: publishedContent,
      publishedAt: published.createdAt.toISOString(),
      publishedBy: published.createdBy.staffName,
    },
    versions: versions.map((v) => ({
      number: v.number,
      kind: v.kind,
      restoredFrom: v.restoredFrom,
      createdAt: v.createdAt.toISOString(),
      createdBy: v.createdBy.staffName,
    })),
  };
}

function checkRevision(draft: { revision: number } | null, expected: number) {
  if ((draft?.revision ?? 0) !== expected)
    throw new RequestError(
      'Outra pessoa alterou o conteúdo enquanto você editava. Recarregue para ver a versão mais recente.',
      409,
    );
}

async function writeDraft(
  tx: Tx,
  actorId: string,
  content: SiteContent,
  revision: number,
  basedOnVersion: number | null,
) {
  const data = {
    content,
    revision: revision + 1,
    basedOnVersion,
    updatedById: actorId,
    updatedAt: new Date(),
  };
  await tx.siteContentDraft.upsert({
    where: { id: 1 },
    create: { id: 1, ...data },
    update: data,
  });
}

const operations = ['read', 'save', 'publish', 'restore'] as const;
type Operation = (typeof operations)[number];
const allowedFields: Record<Operation, string[]> = {
  read: [],
  save: ['revision', 'content'],
  publish: ['revision'],
  restore: ['revision', 'version'],
};

export async function siteContentOperation(
  actorId: string,
  body: Record<string, unknown>,
) {
  const operation = body.operation as Operation;
  if (!operations.includes(operation))
    throw new RequestError('Escolha a operação.', 400);
  if (
    Object.keys(body).some(
      (k) => k !== 'operation' && !allowedFields[operation].includes(k),
    )
  )
    throw new RequestError('Confira os campos enviados.', 400);
  const content =
    operation === 'save' ? parseEditorContent(body.content) : null;
  const revision = operation === 'read' ? 0 : revisionInput(body.revision);
  const result = await getDb().$transaction(async (tx) => {
    await authorize(tx, actorId);
    if (operation === 'read') return editorState(tx);
    const draft = await currentDraft(tx);
    checkRevision(draft, revision);
    const latest = await latestVersion(tx);
    if (operation === 'save') {
      const previous = draft ? storedContent(draft.content) : undefined;
      const portrait = content?.portraitMediaId;
      if (
        portrait &&
        portrait !== previous?.portraitMediaId &&
        !(await publicLibraryImageAvailable(tx, portrait))
      )
        throw new RequestError(
          'Escolha uma imagem autorizada da biblioteca.',
          422,
        );
      await checkIdentityMedia(
        tx,
        content?.identityMedia,
        previous?.identityMedia,
      );
      await checkContactPhoto(
        tx,
        content?.contact?.photoMediaId,
        previous?.contact?.photoMediaId,
      );
      await checkSpaceMedia(tx, content?.spaces, previous?.spaces);
      await checkCourseLogos(tx, content?.cursos, previous?.cursos);
      await writeDraft(
        tx,
        actorId,
        content!,
        revision,
        draft ? draft.basedOnVersion : (latest?.number ?? null),
      );
    } else if (operation === 'publish') {
      if (!draft)
        throw new RequestError('Salve o rascunho antes de publicar.', 409);
      const draftContent = storedContent(draft.content);
      const previous = latest ? storedContent(latest.content) : undefined;
      if (previous && sameContent(draftContent, previous))
        throw new RequestError('O site já mostra este conteúdo.', 409);
      const portrait = draftContent.portraitMediaId;
      if (
        portrait &&
        portrait !== previous?.portraitMediaId &&
        !(await publicLibraryImageAvailable(tx, portrait))
      )
        throw new RequestError(
          'O retrato selecionado não está disponível. Escolha outra imagem.',
          409,
        );
      await checkContactPhoto(
        tx,
        draftContent.contact?.photoMediaId,
        previous?.contact?.photoMediaId,
      );
      await checkCoursePhotos(tx, draftContent);
      await checkIdentityMedia(
        tx,
        draftContent.identityMedia,
        previous?.identityMedia,
      );
      await checkSpaceMedia(tx, draftContent.spaces, previous?.spaces);
      await checkCourseLogos(tx, draftContent.cursos, previous?.cursos);
      const number = (latest?.number ?? 0) + 1;
      await tx.siteContentVersion.create({
        data: {
          number,
          content: draftContent,
          kind: 'PUBLISH',
          createdById: actorId,
        },
      });
      await writeDraft(tx, actorId, draftContent, revision, number);
    } else {
      const wanted = body.version;
      if (typeof wanted !== 'number' || !Number.isInteger(wanted))
        throw new RequestError('Escolha a versão a restaurar.', 400);
      const source = await tx.siteContentVersion.findUnique({
        where: { number: wanted },
      });
      if (!source) throw new RequestError('Versão não encontrada.', 404);
      if (!latest || source.number === latest.number)
        throw new RequestError('Essa já é a versão publicada.', 409);
      const restored = storedContent(source.content);
      const number = latest.number + 1;
      await tx.siteContentVersion.create({
        data: {
          number,
          content: restored,
          kind: 'RESTORE',
          restoredFrom: source.number,
          createdById: actorId,
        },
      });
      await writeDraft(tx, actorId, restored, revision, number);
    }
    return editorState(tx);
  });
  if (operation === 'publish' || operation === 'restore') cached = null;
  return result;
}

async function checkContactPhoto(tx: Tx, selected?: string, previous?: string) {
  if (
    selected &&
    selected !== previous &&
    !(await publicLibraryImageAvailable(tx, selected))
  )
    throw new RequestError(
      'Escolha uma foto liberada para o site na biblioteca.',
      422,
    );
}

async function checkSpaceMedia(
  tx: Tx,
  spaces?: SiteSpaces,
  previous?: SiteSpaces,
) {
  for (const [slug, { nome, midia }] of Object.entries(spaces ?? {})) {
    if (!midia) continue;
    const before = previous?.[slug]?.midia;
    const images = new Set(
      midia.capa ? [midia.capa, ...midia.fotos] : midia.fotos,
    );
    for (const id of images) {
      if (id === before?.capa || before?.fotos.includes(id)) continue;
      if (!(await publicLibraryImageAvailable(tx, id)))
        throw new RequestError(
          `Escolha fotos liberadas para ${nome} na biblioteca.`,
          422,
        );
    }
    if (
      midia.video &&
      midia.video !== before?.video &&
      !(await publicLibraryVideoAvailable(tx, midia.video))
    )
      throw new RequestError(
        `Escolha um vídeo liberado para ${nome} na biblioteca.`,
        422,
      );
  }
}

async function checkCourseLogos(
  tx: Tx,
  courses?: SiteCourses,
  previous?: SiteCourses,
) {
  for (const [slug, { nome, simboloMediaId }] of Object.entries(courses ?? {}))
    if (
      simboloMediaId &&
      simboloMediaId !== previous?.[slug]?.simboloMediaId &&
      !(await publicLibraryImageAvailable(tx, simboloMediaId))
    )
      throw new RequestError(
        `Escolha um símbolo liberado para ${nome} na biblioteca.`,
        422,
      );
}

// EC-148: as fotos dos cursos precisam estar liberadas na biblioteca (EC-142)
// no momento da publicação. Depois, se uma sair, o site simplesmente a omite.
// EC-148 e EC-150: fotos de cursos e projetos precisam estar liberadas na
// biblioteca na hora de publicar. Mesmo critério do retrato.
async function checkCoursePhotos(tx: Tx, content: SiteContent) {
  const owners = [
    ...Object.values(content.cursos ?? {}).map(
      (c) => [c.nome, c.fotos] as const,
    ),
    ...(content.projetos ?? []).map((p) => [p.titulo, p.fotos] as const),
  ];
  for (const [name, photos] of owners)
    for (const id of photos)
      if (!(await publicLibraryImageAvailable(tx, id)))
        throw new RequestError(
          `Uma foto de ${name} não está liberada para o site na biblioteca. Libere a foto ou tire-a antes de publicar.`,
          422,
        );
  for (const project of content.projetos ?? [])
    if (
      project.video &&
      !(await publicLibraryVideoAvailable(tx, project.video))
    )
      throw new RequestError(
        `O vídeo de ${project.titulo} não está liberado para o site na biblioteca. Libere o vídeo ou tire-o antes de publicar.`,
        422,
      );
}

async function checkIdentityMedia(
  tx: Tx,
  selected?: SiteIdentityMedia,
  previous?: SiteIdentityMedia,
) {
  for (const key of identityMediaKeys) {
    const id = selected?.[key];
    if (!id || id === previous?.[key]) continue;
    const { kind, label } = identityMediaFields[key];
    const available =
      kind === 'VIDEO'
        ? publicLibraryVideoAvailable
        : publicLibraryImageAvailable;
    if (!(await available(tx, id)))
      throw new RequestError(
        `${label}: selecione uma mídia liberada para o site na biblioteca.`,
        422,
      );
  }
}

function parseEditorContent(value: unknown) {
  try {
    return parseSiteContent(value);
  } catch (error) {
    if (error instanceof SiteContentError)
      throw new RequestError(error.message, 422);
    throw error;
  }
}

// Leitura pública: somente a última versão publicada, sem autoria.
const CACHE_MS = 30 * 1000;
let cached: {
  at: number;
  value: { version: number; publishedAt: string; content: SiteContent } | null;
} | null = null;

export async function publishedSiteContent(now = Date.now()) {
  if (cached && now - cached.at < CACHE_MS) return cached.value;
  const latest = await getDb().siteContentVersion.findFirst({
    orderBy: { number: 'desc' },
    select: { number: true, content: true, createdAt: true },
  });
  const value = latest && {
    version: latest.number,
    publishedAt: latest.createdAt.toISOString(),
    content: storedContent(latest.content),
  };
  cached = { at: now, value };
  return value;
}

export function clearPublishedSiteContentCache() {
  cached = null;
}
