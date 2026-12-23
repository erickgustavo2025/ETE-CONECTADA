import assert from 'node:assert/strict';
import {
  createDevicePass,
  deviceCookiePolicy,
  knownDeviceSeconds,
  parseDevicePass,
  readDevicePass,
  validDevicePass,
} from '../src/lib/known-device';

const key = 'a1'.repeat(32);
const now = 1_800_000_000_000;
const ana = { id: 'conta-ana', passwordHash: 'scrypt$um' };
const pass = createDevicePass(key, ana, undefined, now);
const parsed = parsePass(pass);

function parsePass(value: string) {
  const result = parseDevicePass(value);
  assert.ok(result);
  return result;
}

assert.equal(validDevicePass(key, ana, parsed, now), true);
// Outra conta, senha trocada, outro segredo, prazo e assinatura alterados.
assert.equal(
  validDevicePass(key, { ...ana, id: 'conta-bia' }, parsed, now),
  false,
);
assert.equal(
  validDevicePass(key, { ...ana, passwordHash: 'scrypt$dois' }, parsed, now),
  false,
);
assert.equal(
  validDevicePass(key, { ...ana, passwordHash: null }, parsed, now),
  false,
);
assert.equal(validDevicePass('b2'.repeat(32), ana, parsed, now), false);
assert.equal(
  validDevicePass(key, ana, { ...parsed, expires: parsed.expires + 1 }, now),
  false,
);
assert.equal(
  validDevicePass(key, ana, { ...parsed, mac: 'A'.repeat(43) }, now),
  false,
);
assert.equal(
  validDevicePass(key, ana, parsed, now + knownDeviceSeconds * 1000),
  false,
);
// Renovar mantém o aparelho e não leva dado da conta para o navegador.
assert.equal(
  parsePass(createDevicePass(key, ana, parsed.id, now)).id,
  parsed.id,
);
assert.doesNotMatch(pass, /conta-ana|scrypt/);
for (const bad of [null, '', 'x', `${pass}.`, `${pass}x`, pass.slice(1)])
  assert.equal(parseDevicePass(bad), null);

const { name, options } = deviceCookiePolicy();
assert.equal(name, '__Host-ete_portal_device');
assert.equal(options.httpOnly && options.secure, true);
const request = (cookie?: string) =>
  new Request('https://portal.example.invalid/api/login', {
    headers: cookie ? { cookie } : {},
  });
assert.deepEqual(readDevicePass(request(`a=1; ${name}=${pass}; b=2`)), parsed);
assert.equal(readDevicePass(request(`outro_${name}=${pass}`)), null);
assert.equal(readDevicePass(request()), null);
console.log('OK: aparelho conhecido só vale para a conta e a senha atuais.');
