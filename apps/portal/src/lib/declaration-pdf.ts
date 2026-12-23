import {
  degrees,
  drawImage,
  PDFDocument,
  PDFRawStream,
  rgb,
  type PDFFont,
  type PDFPage,
  type PDFRef,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { deflate } from 'node:zlib';
import sharp from 'sharp';
import { drawDeclarationQr, type PdfVerification } from './declaration-qr';
import { declarationValidityNotice } from './declaration-expiration';
import {
  declarationPage,
  defaultModelStudentFields,
  fillDeclarationModel,
  modelBlocks,
  modelStudentDescription,
  signatureImageGeometry,
  type DeclarationBodyParts,
  type DeclarationModelLayout,
  type ModelBlock,
  type ModelImageKey,
} from './declaration-model-layout';
import {
  declarationBodyParts,
  DeclarationValidationError,
  type DeclarationStudent,
  type DeclarationFields,
} from './declarations';

type Logo = { width: number; height: number; compressed: Buffer };
let assets: Promise<[Buffer, Buffer, Logo]> | undefined;

// Comprime os pixels uma vez. O embedPng refaz isso em cada declaração.
async function compressLogo(bytes: Buffer): Promise<Logo> {
  const { data, info } = await sharp(bytes)
    .toColourspace('srgb')
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    width: info.width,
    height: info.height,
    compressed: await promisify(deflate)(data, { level: 9 }),
  };
}

function embedLogo(pdf: PDFDocument, logo: Logo) {
  return pdf.context.register(
    PDFRawStream.of(
      pdf.context.obj({
        Type: 'XObject',
        Subtype: 'Image',
        Width: logo.width,
        Height: logo.height,
        ColorSpace: 'DeviceRGB',
        BitsPerComponent: 8,
        Filter: 'FlateDecode',
        Length: logo.compressed.length,
      }),
      logo.compressed,
    ),
  );
}

function drawLogo(
  page: PDFPage,
  logo: PDFRef,
  position: { x: number; y: number; width: number; height: number },
) {
  page.pushOperators(
    ...drawImage(page.node.newXObject('Logo', logo), {
      ...position,
      rotate: degrees(0),
      xSkew: degrees(0),
      ySkew: degrees(0),
    }),
  );
}

function loadAssets() {
  assets ??= Promise.all([
    readFile(path.join(process.cwd(), 'src/assets/fonts/DejaVuSans.ttf')),
    readFile(path.join(process.cwd(), 'src/assets/fonts/DejaVuSans-Bold.ttf')),
    // A imagem fornecida tem extensão .png, mas seus bytes são WebP.
    readFile(path.join(process.cwd(), 'public/images/governo.png')).then(
      compressLogo,
    ),
  ]).catch((error) => {
    assets = undefined;
    throw error;
  });
  return assets;
}

function lines(text: string, font: PDFFont, size: number, width: number) {
  const result: string[] = [];
  let current = '';
  for (const word of text.split(/\s+/)) {
    // Quebra também nomes/identificadores excepcionalmente longos.
    const parts: string[] = [];
    let part = '';
    for (const character of word) {
      if (part && font.widthOfTextAtSize(part + character, size) > width) {
        parts.push(part);
        part = '';
      }
      part += character;
    }
    if (part) parts.push(part);
    for (const piece of parts) {
      const next = current ? `${current} ${piece}` : piece;
      if (current && font.widthOfTextAtSize(next, size) > width) {
        result.push(current);
        current = piece;
      } else current = next;
    }
  }
  if (current) result.push(current);
  return result;
}

function centered(
  page: PDFPage,
  text: string,
  y: number,
  font: PDFFont,
  size: number,
  x = 297.64,
) {
  page.drawText(text, {
    x: x - font.widthOfTextAtSize(text, size) / 2,
    y,
    font,
    size,
  });
}

export type DeclarationModelForPdf = {
  layout: DeclarationModelLayout;
  images: Record<ModelImageKey, Uint8Array | null>;
};

async function drawConfiguredModel(
  pdf: PDFDocument,
  page: PDFPage,
  font: PDFFont,
  heading: PDFFont,
  logo: PDFRef,
  model: DeclarationModelForPdf,
  body: DeclarationBodyParts,
  socialName: string,
  verification: PdfVerification,
) {
  const { blocks, text } = model.layout;
  const top = (key: ModelBlock) => declarationPage.height - blocks[key][1];
  function blockText(
    key: ModelBlock,
    rows: { text: string; font: PDFFont; size: number }[],
    { offset = 0, start = 0, center = false } = {},
  ) {
    const [x, , width, height] = blocks[key];
    let depth = offset + 4;
    for (const row of rows) {
      for (const paragraph of row.text.split('\n')) {
        const wrapped = paragraph
          ? lines(paragraph, row.font, row.size, width - start - 8)
          : [''];
        for (const line of wrapped) {
          depth += row.size;
          if (depth + 3 > height)
            throw new DeclarationValidationError(
              `O texto de “${modelBlocks[key].label}” não cabe no espaço. Aumente o bloco ou reduza o texto.`,
            );
          const y = top(key) - depth;
          if (line && center)
            centered(page, line, y, row.font, row.size, x + width / 2);
          else if (line)
            page.drawText(line, {
              x: x + start + 4,
              y,
              font: row.font,
              size: row.size,
            });
          depth += 4;
        }
      }
    }
  }
  const [headerX, , headerWidth, headerHeight] = blocks.header;
  const logoSize = Math.min(
    142,
    headerHeight - 8,
    Math.floor(headerWidth * 0.29),
  );
  drawLogo(page, logo, {
    x: headerX + 4,
    y: top('header') - 4 - logoSize,
    width: logoSize,
    height: logoSize,
  });
  blockText('header', [{ text: text.header, font: heading, size: 11 }], {
    offset: 28,
    start: logoSize + 10,
  });
  blockText('title', [{ text: text.title, font: heading, size: 15 }], {
    center: true,
  });
  blockText('body', [
    ...(socialName &&
    (model.layout.studentFields ?? defaultModelStudentFields).socialName
      ? [{ text: `Nome social: ${socialName}`, font: heading, size: 11 }]
      : []),
    { text: fillDeclarationModel(text.body, body), font, size: 11 },
  ]);
  const date = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Recife',
  }).format(new Date());
  blockText('date', [{ text: `${text.city}, ${date}.`, font, size: 10 }], {
    center: true,
  });
  for (const key of ['secretary', 'director'] as const) {
    const [x, , width] = blocks[key];
    const options = model.layout.signatures?.[key];
    let lineOffset = 37;
    const signature = model.images[key];
    if (signature) {
      const image = await pdf.embedPng(signature);
      const geometry = signatureImageGeometry(
        blocks[key],
        image,
        options?.placement,
      );
      lineOffset = geometry.lineOffset;
      page.drawImage(image, {
        x: geometry.x,
        y: declarationPage.height - geometry.y - geometry.height,
        width: geometry.width,
        height: geometry.height,
      });
    }
    if (!options?.hideLine) {
      const anchor = top(key) - lineOffset;
      page.drawLine({
        start: { x: x + 4, y: anchor },
        end: { x: x + width - 4, y: anchor },
        thickness: 0.65,
      });
    }
    blockText(
      key,
      [
        {
          text: text[`${key}Name`] || 'Nome e carimbo do(a) responsável',
          font,
          size: 8,
        },
        { text: text[`${key}Role`], font: heading, size: 8 },
        ...(text[`${key}Registration`]
          ? [{ text: text[`${key}Registration`], font, size: 7 }]
          : []),
      ],
      { offset: lineOffset, center: true },
    );
  }
  const qrX = blocks.qr[0];
  const qrSize = Math.min(96, blocks.qr[3] - 8);
  drawDeclarationQr(
    page,
    verification,
    qrX + 4,
    top('qr') - qrSize - 4,
    qrSize,
  );
  blockText(
    'qr',
    [
      {
        text:
          verification.purpose === 'SCHOOL'
            ? 'Verificação:'
            : 'Verificação de teste:',
        font: heading,
        size: 7,
      },
      { text: verification.url, font, size: 6 },
      { text: `Código: ${verification.code}`, font, size: 7 },
    ],
    { start: qrSize + 10 },
  );
  blockText('footer', [
    { text: declarationValidityNotice, font: heading, size: 7 },
    { text: text.footer, font, size: 7 },
  ]);
}

function drawModelWatermark(page: PDFPage, font: PDFFont, label: string) {
  page.drawText(label, {
    x: 32,
    y: 812,
    font,
    size: 8,
    color: rgb(0.35, 0.35, 0.35),
  });
}

export async function createDeclarationModelPreview(
  mode: 'INTEGRADO' | 'SUBSEQUENTE',
  model: DeclarationModelForPdf,
) {
  const [regular, bold, government] = await loadAssets();
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(regular, { subset: true });
  const heading = await pdf.embedFont(bold, { subset: true });
  const logo = embedLogo(pdf, government);
  const page = pdf.addPage([declarationPage.width, declarationPage.height]);
  drawModelWatermark(
    page,
    heading,
    'PRÉVIA DO MODELO • DADOS FICTÍCIOS • SEM VALIDADE OFICIAL',
  );
  const course =
    mode === 'INTEGRADO'
      ? 'segundo ano do Ensino Médio Integrado ao Curso Técnico em Desenvolvimento de Sistemas'
      : 'segundo módulo do Curso Técnico em Enfermagem, na modalidade Subsequente';
  const aluno = modelStudentDescription(
    'Estudante Fictício de Teste',
    {
      schoolRegistration: 'matrícula 00000001',
      cpf: 'portador(a) do CPF 000.000.000-00',
      birthDate: 'nascido(a) em 01/01/2008',
      birthplace: 'natural de Jaboatão dos Guararapes/PE',
      parentage:
        'filho(a) de Primeira Filiação Fictícia e Segunda Filiação Fictícia',
    },
    model.layout.studentFields,
  );
  const matricula = `está regularmente matriculado(a) e cursando o ${course}, no período letivo de referência, nesta unidade escolar.`;
  const atividades =
    'As atividades escolares ocorrem de segunda a sexta-feira.';
  const body = {
    aluno,
    matricula,
    atividades,
    vinculo: `Declaramos, para os devidos fins de comprovação, que ${aluno}, ${matricula} ${atividades}`,
  };
  await drawConfiguredModel(
    pdf,
    page,
    font,
    heading,
    logo,
    model,
    body,
    'Nome Social Fictício',
    {
      code: 'A'.repeat(43),
      url: `https://portal.exemplo.invalid/validar/${'A'.repeat(43)}`,
    },
  );
  return pdf.save();
}

// Modelos de teste sem assinatura; QR opcional na emissão individual registrada.
export async function createDeclarationPdf(
  student: DeclarationStudent,
  fields: DeclarationFields,
  verification?: PdfVerification,
  model?: DeclarationModelForPdf,
) {
  return createDeclarationsPdf([{ student, fields, verification, model }]);
}

export async function createDeclarationsPdf(
  items: {
    student: DeclarationStudent;
    fields: DeclarationFields;
    verification?: PdfVerification;
    model?: DeclarationModelForPdf;
  }[],
) {
  if (!items.length || items.length > 100)
    throw new DeclarationValidationError(
      'Selecione de 1 a 100 declarações por PDF.',
    );
  const bodies = items.map((item, index) => {
    try {
      return declarationBodyParts(
        item.student,
        item.fields,
        item.model?.layout.studentFields,
      );
    } catch (error) {
      if (error instanceof DeclarationValidationError) error.itemIndex = index;
      throw error;
    }
  });
  const [regular, bold, government] = await loadAssets();
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(regular, { subset: true });
  const heading = await pdf.embedFont(bold, { subset: true });
  const logo = embedLogo(pdf, government);
  const margin = 45;
  const width = 505.28;
  const school = items.every((item) => item.verification?.purpose === 'SCHOOL');
  pdf.setTitle(
    school
      ? 'Declaração de vínculo'
      : items.some((item) => item.verification)
        ? 'Declaração de vínculo - documento de teste'
        : 'Declaração de vínculo - minuta para revisão',
  );
  pdf.setAuthor('ETE Conectada');
  pdf.setSubject(
    school
      ? 'Declaração de vínculo escolar com consulta ao registro de emissão.'
      : 'Minuta não assinada; modelo sujeito à validação da escola/GRE.',
  );
  for (let index = 0; index < items.length; index++) {
    const fields = items[index].fields;
    const body = bodies[index];
    const page = pdf.addPage([595.28, 841.89]);
    try {
      const { model, verification: configuredVerification } = items[index];
      if (model && configuredVerification) {
        if (configuredVerification.purpose !== 'SCHOOL')
          drawModelWatermark(
            page,
            heading,
            'DOCUMENTO DE TESTE - SEM VALIDADE OFICIAL',
          );
        await drawConfiguredModel(
          pdf,
          page,
          font,
          heading,
          logo,
          model,
          body,
          fields.socialName,
          configuredVerification,
        );
        continue;
      }
      if (items[index].verification?.purpose !== 'SCHOOL')
        page.drawText(
          items[index].verification
            ? 'DOCUMENTO DE TESTE - SEM VALIDADE OFICIAL'
            : 'MINUTA PARA REVISÃO - NÃO É DOCUMENTO EMITIDO',
          {
            x: margin,
            y: 807,
            size: 8,
            font,
            color: rgb(0.35, 0.35, 0.35),
          },
        );
      drawLogo(page, logo, { x: 35, y: 641, width: 145, height: 145 });
      page.drawText('Secretaria de Educação', {
        x: 190,
        y: 742,
        size: 11,
        font: heading,
      });
      page.drawText('Escola Técnica Estadual', {
        x: 190,
        y: 721,
        size: 10,
        font,
      });
      page.drawText('Advogado José David Gil Rodrigues', {
        x: 190,
        y: 704,
        size: 10,
        font,
      });
      page.drawText('www.pe.gov.br', { x: 467, y: 647, size: 9, font });
      centered(page, 'DECLARAÇÃO DE VÍNCULO', 602, heading, 15);
      const socialLines = fields.socialName
        ? lines(`Nome social: ${fields.socialName}`, heading, 11, width)
        : [];
      socialLines.forEach((line, index) =>
        page.drawText(line, {
          x: margin,
          y: 553 - index * 18,
          size: 11,
          font: heading,
        }),
      );
      const bodyStart =
        553 - socialLines.length * 18 - (socialLines.length ? 9 : 0);
      const layout = [
        { size: 11, leading: 21 },
        { size: 10.5, leading: 19 },
        { size: 10, leading: 17.5 },
      ]
        .map((option) => ({
          ...option,
          rows: lines(body.vinculo, font, option.size, width),
        }))
        .find(
          (option) =>
            bodyStart - (option.rows.length - 1) * option.leading >= 280,
        );
      if (!layout)
        throw new DeclarationValidationError(
          'O conteúdo excede uma página A4. Confira os campos; o modelo precisa ser ajustado para preservar os dados completos e as assinaturas.',
        );
      for (let i = 0; i < layout.rows.length; i++)
        page.drawText(layout.rows[i], {
          x: margin,
          y: bodyStart - i * layout.leading,
          size: layout.size,
          font,
        });
      const date = new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        timeZone: 'America/Recife',
      }).format(new Date());
      centered(page, `Jaboatão dos Guararapes, ${date}.`, 250, font, 10);
      const signatures = [
        {
          x: 45,
          name: fields.secretaryName,
          role: 'Secretário(a) Escolar',
          registration: fields.secretaryRegistration,
        },
        {
          x: 315,
          name: fields.directorName,
          role: 'Gestor(a) / Diretor(a)',
          registration: fields.directorRegistration,
        },
      ];
      for (const signature of signatures) {
        page.drawLine({
          start: { x: signature.x, y: 214 },
          end: { x: signature.x + 235, y: 214 },
          thickness: 0.7,
        });
        const nameLines = lines(
          signature.name || 'Nome e carimbo do(a) responsável',
          font,
          8,
          235,
        );
        if (nameLines.length > 4)
          throw new DeclarationValidationError(
            'O nome completo do signatário não cabe no espaço. É necessário ajustar o modelo, sem abreviar o nome.',
          );
        nameLines.forEach((line, index) =>
          centered(page, line, 201 - index * 10, font, 8, signature.x + 117.5),
        );
        centered(page, signature.role, 151, heading, 8, signature.x + 117.5);
        if (signature.registration)
          centered(
            page,
            signature.registration,
            140,
            font,
            7,
            signature.x + 117.5,
          );
      }
      const verification = items[index].verification;
      const footerX = verification ? 153 : margin;
      if (verification) {
        if (font.widthOfTextAtSize(verification.url, 6) > 550 - footerX)
          throw new DeclarationValidationError(
            'O endereço de verificação não cabe no modelo. Configure um endereço mais curto.',
          );
        drawDeclarationQr(page, verification, margin, 45, 92);
        page.drawText(
          verification.purpose === 'SCHOOL'
            ? 'Verificação:'
            : 'Verificação de teste:',
          {
            x: footerX,
            y: 125,
            font,
            size: 7,
          },
        );
        page.drawText(verification.url, { x: footerX, y: 113, font, size: 6 });
        page.drawText('Código: ' + verification.code, {
          x: footerX,
          y: 101,
          font,
          size: 7,
        });
        page.drawText(
          verification.purpose === 'SCHOOL'
            ? 'Consulte a situação atual pelo QR code ou endereço acima.'
            : 'Consulte a situação atual. Sem validade oficial.',
          {
            x: footerX,
            y: 89,
            font,
            size: 7,
          },
        );
      } else {
        // A preparação antiga mantém a reserva visual, sem promover minutas.
        page.drawRectangle({
          x: margin,
          y: 86,
          width: 42,
          height: 42,
          borderWidth: 0.6,
          borderColor: rgb(0.6, 0.6, 0.6),
        });
        centered(page, 'Espaço para', 111, font, 5.5, margin + 21);
        centered(page, 'QR code', 101, font, 5.5, margin + 21);
        page.drawText('Validação: endereço institucional a definir', {
          x: 99,
          y: 116,
          font,
          size: 7,
        });
        page.drawText('Código: reservado para a futura emissão', {
          x: 99,
          y: 103,
          font,
          size: 7,
        });
        page.drawText('Minuta sem QR code funcional e sem assinatura.', {
          x: 99,
          y: 90,
          font,
          size: 7,
        });
      }
      page.drawLine({
        start: { x: footerX, y: 80 },
        end: { x: 550, y: 80 },
        thickness: 0.5,
        color: rgb(0.6, 0.6, 0.6),
      });
      page.drawText(
        'Escola Técnica Estadual Advogado José David Gil Rodrigues',
        { x: footerX, y: 65, font, size: 8 },
      );
      page.drawText(
        'BR 101 Sul, km 78, Jardim Jordão, Jaboatão dos Guararapes-PE.',
        { x: footerX, y: 51, font, size: 8 },
      );
      page.drawText('Informações e Serviços: (81) 3181-2971', {
        x: footerX,
        y: 37,
        font,
        size: 8,
      });
      if (items[index].verification?.purpose === 'SCHOOL')
        page.drawText(declarationValidityNotice, {
          x: margin,
          y: 23,
          font: heading,
          size: 8,
        });
      if (items.length > 1)
        page.drawText(`${index + 1} / ${items.length}`, {
          x: 515,
          y: 20,
          font,
          size: 7,
        });
    } catch (error) {
      if (error instanceof DeclarationValidationError) error.itemIndex = index;
      throw error;
    }
  }
  return pdf.save();
}
