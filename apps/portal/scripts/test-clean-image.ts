import assert from 'node:assert/strict';
import sharp from 'sharp';
import { cleanImage } from '../src/lib/clean-image';
import { RequestError } from '../src/lib/request-error';

// Localização e aparelho fictícios não podem sobrar no arquivo guardado.
async function main() {
  const photo = () =>
    sharp({
      create: { width: 40, height: 20, channels: 3, background: '#2563eb' },
    });
  const exif = {
    IFD0: { Make: 'CelularFicticio', Copyright: 'MarcaDeTeste' },
    IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '1/1 2/1 3/1' },
  };
  for (const [mime, original] of [
    ['image/jpeg', await photo().withExif(exif).jpeg().toBuffer()],
    ['image/png', await photo().withExif(exif).png().toBuffer()],
    ['image/webp', await photo().withExif(exif).webp().toBuffer()],
  ] as const) {
    assert.ok((await sharp(original).metadata()).exif, mime);
    const clean = await cleanImage(original, mime);
    const found = await sharp(clean.bytes).metadata();
    assert.equal(found.exif, undefined, mime);
    assert.equal(found.xmp, undefined, mime);
    assert.equal(`image/${found.format}`, mime);
    assert.deepEqual([clean.width, clean.height], [40, 20]);
    assert.doesNotMatch(
      clean.bytes.toString('latin1'),
      /CelularFicticio|MarcaDeTeste/,
    );
    // O mesmo envio gera os mesmos bytes: o reenvio não cria outra versão.
    assert.deepEqual((await cleanImage(original, mime)).bytes, clean.bytes);
  }
  // Foto deitada com a rotação só anotada fica em pé, e a anotação sai.
  const turned = await photo()
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  const upright = await cleanImage(turned, 'image/jpeg');
  assert.deepEqual([upright.width, upright.height], [20, 40]);
  assert.equal((await sharp(upright.bytes).metadata()).orientation, undefined);
  // Começo de JPEG com lixo depois não é guardado.
  await assert.rejects(
    cleanImage(
      Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(200, 1)]),
      'image/jpeg',
    ),
    RequestError,
  );
  console.log('Limpeza de imagens: OK.');
}
void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
