import assert from 'node:assert/strict';
import { parseClassListPaste } from '../src/lib/class-list-paste';

// Colado do Excel/Google Planilhas: tabulação, linha de títulos e linha vazia.
const sheet = parseClassListPaste(
  'Matrícula\tNome\tNascimento\tMãe\tPai\r\n' +
    '9900306\tIvo  Barros Mota\t06/06/2008\tCésar Barros Mota\t\r\n' +
    '\r\n' +
    '9.900.307\tLuna Leal Torres\t2008-07-24\tBeatriz Leal Torres\tPai Fictício\n',
);
assert.equal(sheet.skippedHeader, true);
assert.deepEqual(sheet.problems, []);
assert.deepEqual(sheet.students, [
  {
    registration: '9900306',
    fullName: 'Ivo Barros Mota',
    birthDate: '2008-06-06',
    parentOne: 'César Barros Mota',
  },
  {
    registration: '9900307',
    fullName: 'Luna Leal Torres',
    birthDate: '2008-07-24',
    parentOne: 'Beatriz Leal Torres',
    parentTwo: 'Pai Fictício',
  },
]);

// CSV com ponto e vírgula e aspas, sem títulos.
const csv = parseClassListPaste('"9900308";"Ravi Vale Castro";"13/8/2008"');
assert.equal(csv.skippedHeader, false);
assert.deepEqual(csv.students, [
  {
    registration: '9900308',
    fullName: 'Ravi Vale Castro',
    birthDate: '2008-08-13',
  },
]);

// Problemas apontados por linha, sem enviar nada.
const wrong = parseClassListPaste(
  '123\tCurta Fictícia\t01/01/2008\n' +
    '9900309\t\t01/01/2008\n' +
    '9900310\tNoé Rocha Melo\t31/02/2008\n' +
    '9900311\tVálida Fictícia\t01/01/2008',
);
assert.deepEqual(wrong.problems, [
  'Linha 1: a matrícula precisa ter de 6 a 8 números.',
  'Linha 2: falta o nome do aluno.',
  'Linha 3: confira a data de nascimento (use dia/mês/ano, por exemplo 06/06/2008).',
]);
assert.equal(wrong.students.length, 1);
assert.deepEqual(parseClassListPaste('  \n\n').students, []);

for (const registration of ['', 'SEM MATRÍCULA']) {
  const missingRegistration = parseClassListPaste(
    `${registration}\tAluno Fictício Um\t01/01/2008\n` +
      '9900311\tAluno Fictício Dois\t02/02/2008',
  );
  assert.equal(missingRegistration.skippedHeader, false);
  assert.deepEqual(missingRegistration.problems, [
    'Linha 1: a matrícula precisa ter de 6 a 8 números.',
  ]);
  assert.equal(missingRegistration.students.length, 1);
}

const longHeader = parseClassListPaste(
  'Matrícula escolar;Nome completo do aluno;Data de nascimento\n' +
    '9900311;Aluno Fictício Dois;02/02/2008',
);
assert.equal(longHeader.skippedHeader, true);
assert.deepEqual(longHeader.problems, []);
assert.equal(longHeader.students.length, 1);

console.log(
  'OK: lista colada com tabulação, ponto e vírgula, títulos, aspas, datas e problemas por linha.',
);
