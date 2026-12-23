import assert from 'node:assert/strict';
import { test } from 'node:test';
import { logUnexpectedError } from '../src/lib/unexpected-error';

function logged(error: unknown) {
  const original = console.error;
  const lines: string[] = [];
  console.error = (line: string) => lines.push(line);
  try {
    logUnexpectedError('emitir', error);
  } finally {
    console.error = original;
  }
  return lines;
}

test('registro de erro mostra o código, sem a mensagem do banco', () => {
  const error = Object.assign(new Error('Aluno Fictício, CPF 000'), {
    name: 'PrismaClientKnownRequestError',
    code: 'P2028',
  });
  assert.deepEqual(logged(error), [
    'Falha ao emitir: PrismaClientKnownRequestError P2028',
  ]);
  assert.deepEqual(logged(new Error('Aluno Fictício')), [
    'Falha ao emitir: Error',
  ]);
  assert.deepEqual(logged('Aluno Fictício'), [
    'Falha ao emitir: Erro desconhecido',
  ]);
});
