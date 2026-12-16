import sharp from 'sharp';
import type { Prisma } from '@/generated/prisma/client';
import { getDb } from './db';
import { RequestError } from './request-error';
import {
  createDeclarationModelPreview,
  type DeclarationModelForPdf,
} from './declaration-pdf';
import {
  declarationModelImageLimit,
  declarationPage,
  defaultDeclarationModel,
  modelBlockKeys,
  modelImageKeys,
  modelLayoutError,
  modelStudentFieldKeys,
  defaultModelStudentFields,
  modelTextFields,
  modelTextKeys,
  type SignatureOptions,
  type DeclarationModelLayout,
  type DeclarationModelMode,
  type ModelBox,
} from './declaration-model-layout';

const modelSelect = {
  version: true,
  layout: true,
  secretaryPng: true,
  directorPng: true,
  createdAt: true,
} as const;

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new RequestError('Confira os dados do modelo.', 422);
  return value as Record<string, unknown>;
}

export function readDeclarationModelLayout(
  value: unknown,
): DeclarationModelLayout {
  const input = object(value);
  const blocks = object(input.blocks);
  const text = object(input.text);
  const layout = defaultDeclarationModel();
  for (const key of modelBlockKeys) {
    const box = blocks[key];
    if (
      !Array.isArray(box) ||
      box.length !== 4 ||
      !box.every((part) => typeof part === 'number')
    )
      throw new RequestError('Confira a posição e o tamanho dos blocos.', 422);
    layout.blocks[key] = box as ModelBox;
  }
  for (const key of modelTextKeys) {
    const value = text[key];
    const { initial, max, label } = modelTextFields[key];
    if (
      typeof value !== 'string' ||
      value.length > max ||
      /[^\P{Cc}\n]/u.test(value) ||
      (initial && !value.trim())
    )
      throw new RequestError(`Confira o campo “${label}”.`, 422);
    layout.text[key] = value.trim();
  }
  const error = modelLayoutError(layout);
  if (error) throw new RequestError(error, 422);
  if (input.studentFields !== undefined) {
    const fields = object(input.studentFields);
    layout.studentFields = { ...defaultModelStudentFields };
    for (const key of modelStudentFieldKeys) {
      const included = fields[key];
      if (typeof included !== 'boolean')
        throw new RequestError(
          'Confira os dados selecionados para a declaração.',
          422,
        );
      layout.studentFields[key] = included;
    }
  }
  if (input.signatures !== undefined) {
    const signatures = object(input.signatures);
    layout.signatures = {};
    for (const key of modelImageKeys) {
      if (signatures[key] === undefined) continue;
      const options = object(signatures[key]);
      if (typeof options.hideLine !== 'boolean')
        throw new RequestError('Confira a opção de linha da assinatura.', 422);
      const parsed: SignatureOptions = { hideLine: options.hideLine };
      if (options.placement !== undefined) {
        const { height, left, top } = object(options.placement);
        const valid = (
          value: unknown,
          min: number,
          max: number,
        ): value is number =>
          typeof value === 'number' &&
          Number.isFinite(value) &&
          value >= min &&
          value <= max;
        if (
          !valid(height, 8, declarationPage.height) ||
          !valid(left, 0, 100) ||
          !valid(top, 0, 100)
        )
          throw new RequestError(
            'Confira o tamanho e a posição da imagem da assinatura.',
            422,
          );
        parsed.placement = { height, left, top };
      }
      layout.signatures[key] = parsed;
    }
  }
  return layout;
}

async function normalizeSignature(value: unknown) {
  if (
    typeof value !== 'string' ||
    value.length > Math.ceil(declarationModelImageLimit / 3) * 4 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(value) ||
    value.length % 4 !== 0
  )
    throw new RequestError('Envie uma imagem JPEG ou PNG de até 600 KB.', 422);
  const bytes = Buffer.from(value, 'base64');
  if (bytes.length > declarationModelImageLimit)
    throw new RequestError('A assinatura excede o limite de 600 KB.', 422);
  try {
    const image = sharp(bytes, { limitInputPixels: 4_000_000 });
    const metadata = await image.metadata();
    if (
      !['jpeg', 'png'].includes(metadata.format ?? '') ||
      (metadata.pages ?? 1) > 1
    )
      throw new Error('Formato incompatível.');
    const png = await image
      .rotate()
      .resize({
        width: 640,
        height: 240,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .png()
      .toBuffer();
    if (png.length > 350_000) throw new Error('Imagem grande após conversão.');
    return png;
  } catch {
    throw new RequestError(
      'Não foi possível ler a assinatura. Use um PNG ou JPEG estático, com até 4 megapixels.',
      422,
    );
  }
}

export function activeDeclarationModel(
  db: Pick<Prisma.TransactionClient, 'declarationModelVersion'>,
  mode: DeclarationModelMode,
) {
  return db.declarationModelVersion.findFirst({
    where: { mode },
    orderBy: { version: 'desc' },
    select: modelSelect,
  });
}

export function declarationModelForPdf(
  active: NonNullable<Awaited<ReturnType<typeof activeDeclarationModel>>>,
): DeclarationModelForPdf {
  return {
    layout: readDeclarationModelLayout(active.layout),
    images: { secretary: active.secretaryPng, director: active.directorPng },
  };
}

function editorState(
  active: Awaited<ReturnType<typeof activeDeclarationModel>>,
) {
  return {
    version: active?.version ?? 0,
    layout: active
      ? readDeclarationModelLayout(active.layout)
      : defaultDeclarationModel(),
    hasImage: {
      secretary: Boolean(active?.secretaryPng),
      director: Boolean(active?.directorPng),
    },
    imagePreviews: {
      secretary:
        active?.secretaryPng &&
        Buffer.from(active.secretaryPng).toString('base64'),
      director:
        active?.directorPng &&
        Buffer.from(active.directorPng).toString('base64'),
    },
    updatedAt: active?.createdAt.toISOString() ?? null,
  };
}

export async function declarationModelOperation(
  accountId: string,
  input: Record<string, unknown>,
) {
  const mode = input.mode;
  if (mode !== 'INTEGRADO' && mode !== 'SUBSEQUENTE')
    throw new RequestError('Selecione a modalidade do modelo.', 422);
  const db = getDb();
  const active = await activeDeclarationModel(db, mode);
  if (input.operation === 'read') return editorState(active);
  if (input.operation !== 'preview' && input.operation !== 'activate')
    throw new RequestError('Operação inválida.', 400);
  const revision = active?.version ?? 0;
  const stale = () =>
    new RequestError(
      'O modelo mudou em outra sessão. Reabra a modalidade para carregar a versão atual.',
      409,
    );
  if (input.version !== revision) throw stale();
  const layout = readDeclarationModelLayout(input.layout);
  const updates = object(input.images);
  const images = {
    secretary: active?.secretaryPng ?? null,
    director: active?.directorPng ?? null,
  };
  for (const key of modelImageKeys) {
    if (updates[key] === null) images[key] = null;
    else if (updates[key] !== undefined)
      images[key] = await normalizeSignature(updates[key]);
    if (images[key] && !layout.text[`${key}Name`])
      throw new RequestError(
        'Preencha o nome da responsável pela assinatura.',
        422,
      );
  }
  const pdf = await createDeclarationModelPreview(mode, { layout, images });
  if (input.operation === 'preview') return pdf;
  return db.$transaction(async (tx) => {
    const actors = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM accounts WHERE id=${accountId}::uuid AND role='secretary' AND status='active' FOR UPDATE
    `;
    if (!actors.length) throw new RequestError('Acesso não autorizado.', 403);
    // Serializa a ativação com a finalização da emissão.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(774056)::text`;
    const latest = await tx.declarationModelVersion.findFirst({
      where: { mode },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    if ((latest?.version ?? 0) !== revision) throw stale();
    const row = await tx.declarationModelVersion.create({
      data: {
        mode,
        version: revision + 1,
        layout,
        secretaryPng: images.secretary,
        directorPng: images.director,
        createdById: accountId,
      },
      select: modelSelect,
    });
    return editorState(row);
  });
}
