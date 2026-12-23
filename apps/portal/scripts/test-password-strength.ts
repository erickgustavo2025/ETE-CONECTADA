import assert from 'node:assert/strict';
import { weakPassword } from '../src/lib/password-strength';

for (const password of [
  '12345678',
  '87654321',
  '15012008',
  '452.781.963-19',
  'aaaaaaaa',
  'abababab',
  'abc1abc1',
  'abcdefgh',
  'qwertyui',
  '1q2w3e4r',
  'senha123',
  'Senha@2026',
  'SENHA#123',
  's3nh4123',
  'S3nh@2026',
  '123senha',
  'Escola2026!',
  'Flamengo10',
  'Eteconectada1',
  'iloveyou',
  'Abcd1234',
  '        ',
])
  assert.equal(weakPassword(password), true, password);
for (const password of [
  'Fruta-Azul-82',
  'cachorro come pão',
  'minha escola tem 3 pátios',
  'Zk9-mQ2w',
  'PortalSintetico#123',
  'senhaDaBicicletaVerde',
  'ç~ã açaí 9',
])
  assert.equal(weakPassword(password), false, password);

// Dados fictícios da própria pessoa.
const owner = {
  email: 'joana.ficticia@example.invalid',
  cpf: '45278196319',
  schoolRegistration: '7654321',
  birthDate: '2008-01-15',
};
for (const password of [
  'joana.ficticia1',
  'JoanaFicticia#24',
  'a45278196319',
  'mat7654321',
  'jo15012008',
  '15/01/2008jo',
])
  assert.equal(weakPassword(password, owner), true, password);
assert.equal(
  weakPassword('jo15012008', {
    birthDate: new Date('2008-01-15T00:00:00Z'),
  }),
  true,
);
assert.equal(weakPassword('Fruta-Azul-82', owner), false);
assert.equal(weakPassword('jo15012008'), false);
console.log('OK: senha nova comum, em sequência ou com dados da pessoa.');
