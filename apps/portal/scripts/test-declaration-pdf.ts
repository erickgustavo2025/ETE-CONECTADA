import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  decodePDFRawStream,
  PDFArray,
  PDFDocument,
  PDFName,
  PDFRawStream,
} from 'pdf-lib';
import sharp from 'sharp';
import {
  createDeclarationModelPreview,
  createDeclarationPdf,
  createDeclarationsPdf,
} from '../src/lib/declaration-pdf';
import { readDeclarationModelLayout } from '../src/lib/declaration-model';
import {
  defaultDeclarationModel,
  defaultModelStudentFields,
  modelStudentDescription,
  signatureImageGeometry,
} from '../src/lib/declaration-model-layout';
import {
  validateDeclarationFields,
  DeclarationValidationError,
  type DeclarationStudent,
} from '../src/lib/declarations';
import { subsequentFixture } from './subsequent-declaration-fixture';
import { syntheticEnrollmentValidity } from './enrollment-fixture';
const name = (label: string, length: number) =>
  (label + ' Fictício de Teste ').repeat(20).slice(0, length);

test('modelo controla a inclusão de matrícula, CPF e outros dados do aluno', () => {
  const layout = defaultDeclarationModel();
  layout.studentFields = {
    ...defaultModelStudentFields,
    schoolRegistration: true,
    parentage: false,
    cpf: false,
  };
  assert.deepEqual(readDeclarationModelLayout(layout), layout);
  assert.equal(
    modelStudentDescription(
      'Nome Fictício',
      {
        schoolRegistration: 'matrícula 0000001',
        cpf: 'CPF 000.000.000-00',
        parentage: 'filiação fictícia',
      },
      layout.studentFields,
    ),
    'Nome Fictício, matrícula 0000001',
  );
  assert.throws(() =>
    readDeclarationModelLayout({
      ...layout,
      studentFields: { ...layout.studentFields, cpf: 'false' },
    }),
  );
});
const student: DeclarationStudent = {
  id: '00000000-0000-4000-8000-000000000001',
  fullName: name('Estudante', 180),
  birthDate: new Date('2008-01-01T00:00:00Z'),
  cpf: null,
  schoolRegistration: '0000001',
  details: null,
  enrollments: [
    {
      id: '00000000-0000-4000-8000-000000000002',
      mode: 'INTEGRADO',
      moduleNumber: null,
      offeringId: null,
      calendarModule: null,
      calendarRevision: null,
      entryStartedOn: null,
      offering: null,
      className: 'Turma fictícia',
      grade: 2,
      courseLabel: 'DS',
      schoolYear: 2026,
      ...syntheticEnrollmentValidity(),
    },
  ],
};
const fields = validateDeclarationFields({
  enrollmentId: student.enrollments[0].id,
  naturality: 'Jaboatão dos Guararapes/PE',
  parentOne: name('Primeira filiação', 180),
  parentTwo: name('Segunda filiação', 180),
  socialName: name('Nome social', 180),
  courseName: 'Desenvolvimento de Sistemas',
  schoolPeriod: student.enrollments[0].periodLabel,
  schedule: 'de segunda-feira a sexta-feira, das 07h30 às 16h40',
  secretaryName: name('Secretaria', 180),
  directorName: name('Gestão', 180),
  reviewed: true,
});
test('PDF preserva nomes longos e nome social com duas assinaturas em A4', async () => {
  const bytes = await createDeclarationPdf(student, fields);
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 1);
  assert.equal(Math.round(pdf.getPage(0).getWidth()), 595);
  assert.equal(Math.round(pdf.getPage(0).getHeight()), 842);
});
test('PDF recusa excesso de conteúdo em vez de truncar ou reduzir a fonte sem limite', async () => {
  await assert.rejects(
    createDeclarationPdf(
      { ...student, fullName: 'Nome fictício '.repeat(500) },
      fields,
    ),
    DeclarationValidationError,
  );
});

test('modelo antigo preserva o tamanho e aceita configurar uma assinatura de cada vez', () => {
  const layout = defaultDeclarationModel();
  assert.deepEqual(readDeclarationModelLayout(layout), layout);
  const block = layout.blocks.director;
  const dimensions = { width: 400, height: 200 };
  const legacy = signatureImageGeometry(block, dimensions);
  assert.equal(legacy.height, 33);
  assert.equal(legacy.x, block[0] + (block[2] - legacy.width) / 2);
  assert.equal(legacy.y + legacy.height, block[1] + 35);

  layout.signatures = {
    director: {
      hideLine: true,
      placement: { height: 50, left: 100, top: 100 },
    },
  };
  assert.deepEqual(readDeclarationModelLayout(layout), layout);
  const edited = signatureImageGeometry(
    block,
    dimensions,
    layout.signatures.director?.placement,
  );
  assert.equal(edited.height, 50);
  assert.equal(edited.width, 100);
  assert.equal(edited.x + edited.width, block[0] + block[2] - 8);
  assert.ok(edited.y + edited.height < block[1] + edited.lineOffset);
  assert.throws(
    () =>
      readDeclarationModelLayout({
        ...layout,
        signatures: {
          director: {
            hideLine: true,
            placement: { height: 50, left: 130, top: 0 },
          },
        },
      }),
    /posição da imagem/,
  );
});

test('ocultar a linha da Gestão preserva o desenho da imagem e a linha da Secretaria', async () => {
  const layout = defaultDeclarationModel();
  const director = await sharp({
    create: { width: 100, height: 50, channels: 4, background: '#164892' },
  })
    .png()
    .toBuffer();
  const images = { director, secretary: null };
  const operations = async () => {
    const pdf = await PDFDocument.load(
      await createDeclarationModelPreview('INTEGRADO', { layout, images }),
    );
    const streams = pdf.getPage(0).node.Contents();
    assert.ok(streams instanceof PDFArray);
    return streams
      .asArray()
      .map((reference) => {
        const stream = pdf.context.lookup(reference);
        assert.ok(stream instanceof PDFRawStream);
        return Buffer.from(decodePDFRawStream(stream).decode()).toString();
      })
      .join('\n');
  };
  const both = await operations();
  layout.signatures = { director: { hideLine: true } };
  const hidden = await operations();
  assert.equal(
    [...both.matchAll(/ l\n/g)].length - [...hidden.matchAll(/ l\n/g)].length,
    1,
  );
  assert.equal(
    [...both.matchAll(/ Do\n/g)].length,
    [...hidden.matchAll(/ Do\n/g)].length,
  );
});

for (const mode of ['INTEGRADO', 'SUBSEQUENTE'] as const) {
  test(`PDF ${mode} aceita filiação única e nome social longo em A4`, async () => {
    const person = mode === 'INTEGRADO' ? student : subsequentFixture().student;
    const singleParent = validateDeclarationFields({
      ...fields,
      enrollmentId: person.enrollments[0].id,
      schoolPeriod: person.enrollments[0].periodLabel,
      parentTwo: '',
    });
    const pdf = await PDFDocument.load(
      await createDeclarationPdf(person, singleParent),
    );
    assert.equal(pdf.getPageCount(), 1);
    assert.equal(Math.round(pdf.getPage(0).getWidth()), 595);
    assert.equal(Math.round(pdf.getPage(0).getHeight()), 842);
  });
}
test('lote máximo gera100 páginas A4 e recusa101 antes de gerar', async () => {
  const item = { student, fields };
  const pdf = await PDFDocument.load(
    await createDeclarationsPdf(Array.from({ length: 100 }, () => item)),
  );
  assert.equal(pdf.getPageCount(), 100);
  for (const page of pdf.getPages()) {
    assert.equal(Math.round(page.getWidth()), 595);
    assert.equal(Math.round(page.getHeight()), 842);
  }
  await assert.rejects(
    createDeclarationsPdf(Array.from({ length: 101 }, () => item)),
    DeclarationValidationError,
  );
});
test('falha de conteúdo no segundo PDF identifica o item e não entrega lote parcial', async () => {
  await assert.rejects(
    createDeclarationsPdf([
      { student, fields },
      {
        student: { ...student, fullName: 'Nome fictício '.repeat(500) },
        fields,
      },
    ]),
    (error: unknown) =>
      error instanceof DeclarationValidationError && error.itemIndex === 1,
  );
});
test('logo do governo entra no PDF sem perder nenhum pixel', async () => {
  const pdf = await PDFDocument.load(
    await createDeclarationPdf(student, fields),
  );
  const images = pdf.context
    .enumerateIndirectObjects()
    .map(([, object]) => object)
    .filter(
      (object): object is PDFRawStream =>
        object instanceof PDFRawStream &&
        object.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'),
    );
  assert.equal(images.length, 1);
  const { data } = await sharp('public/images/governo.png')
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.ok(Buffer.from(decodePDFRawStream(images[0]).decode()).equals(data));
});
