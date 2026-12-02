import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  createPreviewPass,
  parsePreviewPass,
  previewPassSeconds,
  verifyPreviewPass,
} from '../src/lib/site-preview-pass';

// EC-161: formato, validade e assinatura do passe da prévia do site.
const now = Date.UTC(2026, 11, 1, 12);
const sessionHash = createHash('sha256')
  .update('sessao ficticia')
  .digest('hex');
const other = createHash('sha256').update('outra sessao').digest('hex');

const { pass, expiresAt } = createPreviewPass(sessionHash, now);
assert.match(pass, /^[0-9a-f]{64}\.[0-9]{10}\.[A-Za-z0-9_-]{43}$/);
assert.equal(expiresAt.getTime(), now + previewPassSeconds * 1000);
assert.ok(!pass.includes(sessionHash), 'o hash da sessão não vai no passe');
assert.ok(parsePreviewPass(pass, now));

// Vencido, longo demais, malformado ou de outro tipo: recusado.
assert.equal(parsePreviewPass(pass, expiresAt.getTime()), null);
const [ref, , mac] = pass.split('.');
const far = Math.floor(now / 1000) + previewPassSeconds + 60;
assert.equal(parsePreviewPass(`${ref}.${far}.${mac}`, now), null);
for (const bad of ['', 'x', `${pass}.`, pass.toUpperCase(), 42, null])
  assert.equal(parsePreviewPass(bad, now), null);

// Banco de mentira: só a sessão fictícia existe e pertence à secretaria.
function fakeDb(hashes: string[]) {
  return {
    $queryRaw: async (strings: TemplateStringsArray) => {
      const sql = strings.join('?');
      if (sql.includes('FROM sessions se JOIN accounts a'))
        return hashes.map((tokenHash) => ({ tokenHash }));
      return [
        {
          accountId: '00000000-0000-4000-8000-000000000001',
          studentId: null,
          email: 'secretaria@example.invalid',
          role: 'secretary',
          fullName: 'Secretaria fictícia',
        },
      ];
    },
  } as never;
}

async function main() {
  const valid = await verifyPreviewPass(
    fakeDb([other, sessionHash]),
    pass,
    now,
  );
  assert.equal(valid.status, 'valid');
  // Sessão encerrada (fora da lista de ativas): passe recusado.
  assert.equal(
    (await verifyPreviewPass(fakeDb([other]), pass, now)).status,
    'invalid',
  );
  // Assinatura trocada ou validade alterada: recusado.
  const forged = `${ref}.${Math.floor(now / 1000) + 60}.${mac}`;
  assert.equal(
    (await verifyPreviewPass(fakeDb([sessionHash]), forged, now)).status,
    'invalid',
  );
  const tampered = `${ref}.${pass.split('.')[1]}.${mac.slice(0, -1)}${mac.endsWith('A') ? 'B' : 'A'}`;
  assert.equal(
    (await verifyPreviewPass(fakeDb([sessionHash]), tampered, now)).status,
    'invalid',
  );

  console.log('OK: passe da prévia do site.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
