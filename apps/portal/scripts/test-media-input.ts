import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  decodeImage,
  readImage,
  readMediaOperation,
  videoType,
} from '../src/lib/media-input';
import { parseRange } from '../src/lib/media-storage';
import { RequestError } from '../src/lib/request-error';
import {
  mediaSource,
  parsePublicMedia,
} from '../../../shared/media/public-media';

// EC-142: tipo e dimensões pelos bytes, intervalos de vídeo, entradas e o
// contrato público lido pelo site.
const pad = (head: Buffer) => Buffer.concat([head, Buffer.alloc(120, 1)]);

const jpeg = pad(
  Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc2, 0x00, 0x11,
    0x08, 0x02, 0x58, 0x03, 0x20, 0x03,
  ]),
);
assert.deepEqual(
  { ...readImage(jpeg), bytes: undefined },
  { bytes: undefined, mime: 'image/jpeg', width: 800, height: 600 },
);
const vp8x = Buffer.alloc(30);
vp8x.write('RIFF', 0, 'latin1');
vp8x.write('WEBPVP8X', 8, 'latin1');
vp8x.writeUIntLE(1919, 24, 3);
vp8x.writeUIntLE(1079, 27, 3);
assert.equal(readImage(pad(vp8x))?.width, 1920);
assert.equal(readImage(pad(vp8x))?.height, 1080);
const vp8l = Buffer.alloc(30);
vp8l.write('RIFF', 0, 'latin1');
vp8l.write('WEBPVP8L', 8, 'latin1');
vp8l[20] = 0x2f;
vp8l.writeUInt32LE(99 | (49 << 14), 21);
assert.deepEqual(
  [readImage(pad(vp8l))?.width, readImage(pad(vp8l))?.height],
  [100, 50],
);
// JPEG sem marcador de tamanho, PNG de 0 px e texto qualquer são recusados.
assert.equal(readImage(pad(Buffer.from([0xff, 0xd8, 0xff, 0xd9]))), null);
const zero = Buffer.alloc(24);
Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(zero);
zero.write('IHDR', 12, 'latin1');
assert.equal(readImage(pad(zero)), null);
assert.equal(readImage(Buffer.from('<svg></svg>'.repeat(20))), null);
assert.throws(() => decodeImage('não é base64'), RequestError);
assert.throws(() =>
  decodeImage(Buffer.from('GIF89a'.repeat(30)).toString('base64')),
);

assert.equal(
  videoType(Buffer.from('\0\0\0\x18ftypisom', 'latin1')),
  'video/mp4',
);
assert.equal(
  videoType(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0, 0, 0, 0, 0])),
  'video/webm',
);
assert.equal(videoType(Buffer.from('RIFF0000AVI LIST', 'latin1')), null);

assert.equal(parseRange(null, 100), null);
assert.deepEqual(parseRange('bytes=0-9', 100), { start: 0, end: 9 });
assert.deepEqual(parseRange('bytes=90-', 100), { start: 90, end: 99 });
assert.deepEqual(parseRange('bytes=-10', 100), { start: 90, end: 99 });
assert.deepEqual(parseRange('bytes=95-500', 100), { start: 95, end: 99 });
for (const bad of [
  'bytes=100-',
  'bytes=5-1',
  'bytes=-',
  'bytes=0-1,5-6',
  'items=0-1',
  'bytes=-0',
])
  assert.equal(parseRange(bad, 100), 'invalid', bad);

const id = randomUUID();
const base = {
  operation: 'update',
  mediaId: id,
  expectedVersion: 1,
  title: '  Biblioteca   da escola ',
  altText: 'Estantes com livros',
  caption: '',
  credit: null,
  public: false,
};
const update = readMediaOperation(base);
assert.equal(update.operation, 'update');
if (update.operation === 'update') {
  assert.equal(update.details.title, 'Biblioteca da escola');
  assert.equal(update.details.caption, null);
  assert.equal(update.image, undefined);
  assert.equal(update.poster, undefined);
}
const rejects = (body: object, status: number) =>
  assert.throws(
    () => readMediaOperation(body),
    (error) => error instanceof RequestError && error.status === status,
    JSON.stringify(body),
  );
rejects({ ...base, expectedVersion: 0 }, 400);
rejects({ ...base, mediaId: 'x' }, 400);
rejects({ ...base, owner: 'outra' }, 400);
rejects({ ...base, altText: 'abc' }, 422);
rejects({ ...base, title: 'a'.repeat(101) }, 422);
rejects({ ...base, videoFile: 'nao-e-hash' }, 422);
rejects({ operation: 'restore', mediaId: id, expectedVersion: 2 }, 400);
rejects({ operation: 'list', includeRemoved: 'sim' }, 400);
rejects({ ...base, operation: 'create', kind: 'AUDIO', requestKey: id }, 400);
rejects(
  {
    operation: 'create',
    kind: 'VIDEO',
    requestKey: id,
    title: 'Vídeo',
    altText: 'Vista aérea da escola',
    public: true,
  },
  422,
);
assert.deepEqual(readMediaOperation({ operation: 'list' }), {
  operation: 'list',
  includeRemoved: false,
});
assert.throws(
  () => readMediaOperation({ operation: '__proto__' }),
  RequestError,
);

const good = {
  id,
  kind: 'IMAGE',
  version: 3,
  altText: 'Fachada da escola',
  caption: null,
  credit: 'Secretaria',
  width: 1600,
  height: 900,
  mime: 'image/jpeg',
  poster: null,
};
const video = {
  ...good,
  id: randomUUID(),
  kind: 'VIDEO',
  width: null,
  height: null,
  mime: 'video/mp4',
  poster: { width: 1280, height: 720 },
};
const parsed = parsePublicMedia({
  items: [
    good,
    video,
    { ...good, mime: 'image/svg+xml' },
    { ...good, kind: 'VIDEO' },
    { ...good, id: '../../etc' },
    null,
  ],
});
assert.deepEqual(
  parsed.map((item) => item.id),
  [good.id, video.id],
);
assert.deepEqual(parsePublicMedia({ items: 'x' }), []);
assert.equal(mediaSource(good), `/midia/${id}?v=3`);
console.log(
  'OK: tipo e dimensões das imagens pelos bytes, vídeo MP4/WebM, intervalos, entradas da biblioteca e contrato público.',
);
