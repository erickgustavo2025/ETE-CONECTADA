import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// A checagem de saúde da VPS roda a cada 30 segundos. Ela precisa apontar para
// um arquivo público que existe: uma página consultaria o banco e um arquivo
// ausente faria o Docker marcar o serviço como parado.
const root = new URL('../', import.meta.url);
const compose = readFileSync(new URL('compose.vps.yaml', root), 'utf8');

for (const service of ['site', 'portal']) {
  const block = compose.match(
    new RegExp(`^  ${service}:\\n(?:(?:    .*)?\\n)+`, 'm'),
  )?.[0];
  assert.ok(block, `Serviço ${service} no Compose da VPS`);
  const path = block.match(/^ +HEALTHCHECK_PATH: (\/\S+)$/m)?.[1];
  assert.ok(path, `${service}: defina HEALTHCHECK_PATH`);
  const file = new URL(`apps/${service}/public${path}`, root);
  assert.ok(
    statSync(file, { throwIfNoEntry: false })?.isFile(),
    `${service}: ${path} precisa existir em ${fileURLToPath(new URL(`apps/${service}/public`, root))}`,
  );
}
console.log('OK: checagens de saúde da VPS usam arquivos públicos existentes.');
