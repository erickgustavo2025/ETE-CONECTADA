import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

// EC-142: o site repassa /midia/<id> do portal com Range, define o cache
// público e não repassa tipos fora da lista nem cabeçalhos do portal.
const id = '11111111-1111-4111-8111-111111111111';
const video = Buffer.from('0123456789abcdefghij');
const seen: string[] = [];
const server = createServer((request, response) => {
  seen.push(`${request.url} ${request.headers.range ?? ''}`);
  if (request.url === '/api/publico/midia')
    return response.end(JSON.stringify({ items: [{ id, bad: true }] }));
  if (request.url === `/api/publico/midia/${id}`) {
    const range = /bytes=(\d+)-(\d+)/.exec(request.headers.range ?? '');
    const headers = {
      'Content-Type': 'video/mp4',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, no-store',
      'Set-Cookie': 'segredo=1',
      ETag: '"abc"',
    };
    if (!range) {
      response.writeHead(200, headers);
      return response.end(video);
    }
    const [start, end] = [Number(range[1]), Number(range[2])];
    response.writeHead(206, {
      ...headers,
      'Content-Range': `bytes ${start}-${end}/${video.length}`,
    });
    return response.end(video.subarray(start, end + 1));
  }
  if (request.url === `/api/publico/midia/${id}/capa`) {
    response.writeHead(200, { 'Content-Type': 'text/html' });
    return response.end('<script>alert(1)</script>');
  }
  response.writeHead(404, { 'Content-Type': 'application/json' });
  response.end('{}');
});

async function main() {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  process.env.PORTAL_INTERNAL_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const { mediaFile, publishedMedia } = await import('../../site/lib/media');
  const request = (headers: Record<string, string> = {}) =>
    new Request('http://site.example/midia', { headers });

  const full = await mediaFile(request(), id, false);
  assert.equal(full.status, 200);
  assert.equal(full.headers.get('cache-control'), 'public, max-age=300');
  assert.equal(full.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(full.headers.get('set-cookie'), null);
  assert.deepEqual(Buffer.from(await full.arrayBuffer()), video);

  const part = await mediaFile(request({ range: 'bytes=2-5' }), id, false);
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), 'bytes 2-5/20');
  assert.equal(Buffer.from(await part.arrayBuffer()).toString(), '2345');

  // Tipo fora da lista não passa, mesmo vindo do portal.
  assert.equal((await mediaFile(request(), id, true)).status, 404);
  // Id fora do formato nem chega ao portal.
  const before = seen.length;
  assert.equal((await mediaFile(request(), '../../api/x', false)).status, 404);
  assert.equal(seen.length, before);
  assert.equal(
    (await mediaFile(request(), '22222222-2222-4222-8222-222222222222', false))
      .status,
    404,
  );
  // Item fora do contrato é ignorado pelo catálogo.
  assert.deepEqual(await publishedMedia(), []);
  console.log(
    'OK: /midia do site com Range, cache público, sem cabeçalhos do portal e só tipos permitidos.',
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => server.close());
