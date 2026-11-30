import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openTestEnvironment, reportTestFailure } from './test-environment';
import { hashPassword } from '../src/lib/password';

// EC-142: biblioteca de imagens e vídeos pelo HTTP do portal, em banco
// descartável e com os vídeos numa pasta temporária.
async function main() {
  process.env.DECLARATION_REGISTRY_PREVIEW = 'true';
  const storage = await mkdtemp(join(tmpdir(), 'ete-midia-'));
  process.env.MEDIA_STORAGE_DIR = storage;
  const env = await openTestEnvironment({ http: true }),
    { db, base } = env;
  try {
    const password = 'Biblioteca#123';
    const staff = async (name: string) =>
      db.account.create({
        data: {
          staffName: name,
          role: 'secretary',
          status: 'active',
          email: randomUUID() + '@example.invalid',
          passwordHash: await hashPassword(password),
        },
      });
    const secretary = await staff('Secretaria fictícia da biblioteca');
    const other = await staff('Segunda secretaria fictícia');
    const pupil = await db.account.create({
      data: {
        email: randomUUID() + '@example.invalid',
        role: 'student',
        status: 'active',
        passwordHash: await hashPassword(password),
        student: {
          create: {
            fullName: 'Aluno fictício da biblioteca',
            birthDate: new Date('2008-01-01'),
          },
        },
      },
    });
    const login = async (email: string | null) => {
      const response = await fetch(base + '/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: base },
        body: JSON.stringify({ identifier: email, password }),
      });
      assert.equal(response.status, 200);
      return response.headers.get('set-cookie')!.split(';')[0];
    };
    const staffCookie = await login(secretary.email);
    const otherCookie = await login(other.email);
    const pupilCookie = await login(pupil.email);
    const api = '/api/secretaria/midia';
    const post = (
      body: object,
      cookie: string | null = staffCookie,
      origin = base,
    ) =>
      fetch(base + api, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: JSON.stringify(body),
      });
    const ok = async (body: object, cookie = staffCookie) => {
      const response = await post(body, cookie);
      const data = await response.json();
      assert.equal(response.status, 200, JSON.stringify(data));
      return data;
    };
    const status = async (
      body: object,
      expected: number,
      cookie = staffCookie,
    ) => {
      const response = await post(body, cookie);
      assert.equal(response.status, expected, await response.text());
    };
    const upload = (bytes: Buffer, cookie: string | null = staffCookie) =>
      fetch(base + api + '/video', {
        method: 'POST',
        headers: {
          'Content-Type': 'video/mp4',
          Origin: base,
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: new Uint8Array(bytes),
      });

    // JPEG 32x16 (marcador SOF0) e PNG 40x30, com enchimento até 100 bytes.
    const jpeg = (fill: number) =>
      Buffer.concat([
        Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08]),
        Buffer.from([0x00, 0x10, 0x00, 0x20, 0x03]),
        Buffer.alloc(120, fill),
      ]);
    const png = () => {
      const header = Buffer.alloc(24);
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(
        header,
      );
      header.writeUInt32BE(13, 8);
      header.write('IHDR', 12, 'latin1');
      header.writeUInt32BE(40, 16);
      header.writeUInt32BE(30, 20);
      return Buffer.concat([header, Buffer.alloc(100, 7)]);
    };
    const mp4 = (fill: number) =>
      Buffer.concat([
        Buffer.from([0x00, 0x00, 0x00, 0x18]),
        Buffer.from('ftypisom', 'latin1'),
        Buffer.alloc(4096, fill),
      ]);
    const details = {
      title: 'Laboratório de informática',
      altText: 'Alunos usando computadores no laboratório',
      caption: 'Aula prática de DS',
      credit: null,
      public: true,
    };
    const createImage = (requestKey: string, bytes = jpeg(1), extra = {}) => ({
      operation: 'create',
      kind: 'IMAGE',
      requestKey,
      imageBase64: bytes.toString('base64'),
      ...details,
      ...extra,
    });

    // Acesso: sem sessão, aluno e outra origem são recusados.
    const firstKey = randomUUID();
    assert.equal((await post(createImage(firstKey), null)).status, 401);
    assert.equal((await post(createImage(firstKey), pupilCookie)).status, 403);
    assert.equal(
      (await post(createImage(firstKey), staffCookie, 'https://outro.example'))
        .status,
      403,
    );
    assert.equal((await upload(mp4(1), null)).status, 401);
    assert.equal((await upload(mp4(1), pupilCookie)).status, 403);

    // Criação e reenvio com a mesma chave: um item só.
    const created = await ok(createImage(firstKey));
    assert.equal(created.changed, true);
    assert.equal(created.item.version, 1);
    assert.deepEqual(created.item.image, {
      mime: 'image/jpeg',
      width: 32,
      height: 16,
      size: jpeg(1).length,
    });
    assert.equal(created.item.updatedBy, 'Secretaria fictícia da biblioteca');
    const again = await ok(createImage(firstKey));
    assert.equal(again.changed, false);
    assert.equal(again.item.id, created.item.id);
    assert.equal(await db.mediaItem.count(), 1);
    const id = created.item.id as string;

    // Recusas de conteúdo e de campos.
    await status(createImage(randomUUID(), Buffer.alloc(200, 65)), 422);
    await status(createImage(randomUUID(), jpeg(1), { altText: 'abc' }), 422);
    await status(createImage(randomUUID(), jpeg(1), { title: 'x' }), 422);
    await status(createImage(randomUUID(), jpeg(1), { public: 'sim' }), 400);
    await status(createImage(randomUUID(), jpeg(1), { extra: 1 }), 400);
    await status(
      createImage(randomUUID(), jpeg(1), { caption: 'a\u0000b' }),
      422,
    );
    await status({ operation: 'apagar', mediaId: id }, 400);
    assert.equal(await db.mediaItem.count(), 1);

    // Catálogo e arquivo públicos: sem nome interno nem autoria.
    const catalogue = async () =>
      (await (await fetch(base + '/api/publico/midia')).json()).items as Array<
        Record<string, unknown>
      >;
    const listed = await catalogue();
    assert.equal(listed.length, 1);
    assert.equal(listed[0].id, id);
    assert.equal(listed[0].width, 32);
    assert.doesNotMatch(
      JSON.stringify(listed),
      /Laboratório de informática|Secretaria fictícia|updatedBy|title/,
    );
    const publicFile = await fetch(base + '/api/publico/midia/' + id);
    assert.equal(publicFile.status, 200);
    assert.equal(publicFile.headers.get('content-type'), 'image/jpeg');
    assert.deepEqual(Buffer.from(await publicFile.arrayBuffer()), jpeg(1));
    assert.equal(
      (await fetch(base + '/api/publico/midia/' + randomUUID())).status,
      404,
    );
    assert.equal((await fetch(base + '/api/publico/midia/x')).status, 404);
    const privateUrl = base + api + '/' + created.item.versionId;
    assert.equal((await fetch(privateUrl)).status, 401);
    assert.equal(
      (await fetch(privateUrl, { headers: { Cookie: pupilCookie } })).status,
      403,
    );
    const privateFile = await fetch(privateUrl, {
      headers: { Cookie: staffCookie },
    });
    assert.equal(privateFile.status, 200);
    assert.match(privateFile.headers.get('cache-control')!, /^private/);

    // Edição com a versão vista; reenvio igual não cria versão.
    const edit = (expectedVersion: number, extra = {}) => ({
      operation: 'update',
      mediaId: id,
      expectedVersion,
      ...details,
      ...extra,
    });
    const edited = await ok(edit(1, { caption: 'Aula prática de sistemas' }));
    assert.equal(edited.item.version, 2);
    assert.equal(
      (await ok(edit(1, { caption: 'Aula prática de sistemas' }))).changed,
      false,
    );
    await status(edit(1, { caption: 'Tela desatualizada' }), 409);
    await status(edit(2, { videoFile: 'a'.repeat(64) }), 400);

    // Duas secretarias gravando ao mesmo tempo: uma entra, a outra recebe 409.
    const race = await Promise.all([
      post(edit(2, { caption: 'Versão da primeira secretaria' })),
      post(edit(2, { caption: 'Versão da segunda secretaria' }), otherCookie),
    ]);
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
    const latest = await db.mediaVersion.findFirst({
      where: { mediaId: id },
      orderBy: { number: 'desc' },
    });
    assert.equal(latest?.number, 3);

    // Troca da imagem e item fechado para o site.
    const replaced = await ok(
      edit(3, {
        caption: latest!.caption,
        imageBase64: png().toString('base64'),
        public: false,
      }),
    );
    assert.equal(replaced.item.version, 4);
    assert.equal(replaced.item.image.mime, 'image/png');
    assert.equal(replaced.item.image.width, 40);
    assert.equal((await catalogue()).length, 0);
    assert.equal((await fetch(base + '/api/publico/midia/' + id)).status, 404);
    // A versão antiga continua guardada para a secretaria.
    const old = await fetch(privateUrl, { headers: { Cookie: staffCookie } });
    assert.deepEqual(Buffer.from(await old.arrayBuffer()), jpeg(1));

    // Remover, editar removido, reenviar a remoção e restaurar.
    const removed = await ok({
      operation: 'remove',
      mediaId: id,
      expectedVersion: 4,
    });
    assert.equal(removed.item.removed, true);
    assert.equal(
      (await ok({ operation: 'remove', mediaId: id, expectedVersion: 4 }))
        .changed,
      false,
    );
    await status(edit(5, { caption: 'Depois de remover' }), 409);
    assert.equal((await ok({ operation: 'list' })).items.length, 0);
    assert.equal(
      (await ok({ operation: 'list', includeRemoved: true })).items.length,
      1,
    );
    await status(
      { operation: 'restore', mediaId: id, expectedVersion: 5, version: 5 },
      409,
    );
    const restored = await ok({
      operation: 'restore',
      mediaId: id,
      expectedVersion: 5,
      version: 2,
    });
    assert.equal(restored.item.version, 6);
    assert.equal(restored.item.removed, false);
    assert.equal(restored.item.public, true);
    assert.equal(restored.item.image.mime, 'image/jpeg');
    assert.equal(restored.item.caption, 'Aula prática de sistemas');
    assert.equal(
      (
        await ok({
          operation: 'restore',
          mediaId: id,
          expectedVersion: 5,
          version: 2,
        })
      ).changed,
      false,
    );
    await status(
      { operation: 'restore', mediaId: id, expectedVersion: 6, version: 5 },
      422,
    );
    await status(
      { operation: 'restore', mediaId: id, expectedVersion: 6, version: 99 },
      404,
    );
    const history = await ok({ operation: 'history', mediaId: id });
    assert.deepEqual(
      history.versions.map((v: { action: string }) => v.action),
      ['RESTORE', 'REMOVE', 'EDIT', 'EDIT', 'EDIT', 'CREATE'],
    );
    assert.equal(history.versions[0].restoredFrom, 2);
    assert.equal((await catalogue()).length, 1);

    // Vídeo: tipo conferido pelos primeiros bytes, sem sobra no volume.
    const bad = await upload(Buffer.alloc(4096, 3));
    assert.equal(bad.status, 422);
    assert.deepEqual(await readdir(join(storage, 'tmp')), []);
    const sent = await upload(mp4(5));
    const video = await sent.json();
    assert.equal(sent.status, 200, JSON.stringify(video));
    assert.equal(
      video.videoFile,
      createHash('sha256').update(mp4(5)).digest('hex'),
    );
    assert.equal((await upload(mp4(5))).status, 200);
    assert.deepEqual(await readdir(join(storage, 'videos')), [video.videoFile]);
    await status(
      {
        operation: 'create',
        kind: 'VIDEO',
        requestKey: randomUUID(),
        videoFile: 'b'.repeat(64),
        ...details,
      },
      422,
    );
    const clip = await ok({
      operation: 'create',
      kind: 'VIDEO',
      requestKey: randomUUID(),
      videoFile: video.videoFile,
      posterBase64: png().toString('base64'),
      ...details,
      title: 'Vídeo da escola',
    });
    assert.equal(clip.item.video.size, mp4(5).length);
    assert.deepEqual(clip.item.video.poster, { width: 40, height: 30 });
    const clipUrl = base + '/api/publico/midia/' + clip.item.id;
    const full = await fetch(clipUrl);
    assert.equal(full.status, 200);
    assert.equal(full.headers.get('accept-ranges'), 'bytes');
    assert.deepEqual(Buffer.from(await full.arrayBuffer()), mp4(5));
    const part = await fetch(clipUrl, { headers: { Range: 'bytes=4-11' } });
    assert.equal(part.status, 206);
    assert.equal(
      part.headers.get('content-range'),
      `bytes 4-11/${mp4(5).length}`,
    );
    assert.equal(Buffer.from(await part.arrayBuffer()).toString(), 'ftypisom');
    assert.equal(
      (await fetch(clipUrl, { headers: { Range: 'bytes=999999-' } })).status,
      416,
    );
    const poster = await fetch(clipUrl + '/capa');
    assert.equal(poster.headers.get('content-type'), 'image/png');
    assert.equal(
      (await fetch(base + '/api/publico/midia/' + id + '/capa')).status,
      404,
    );
    // Sem capa: a edição pode retirar a capa.
    const noPoster = await ok({
      operation: 'update',
      mediaId: clip.item.id,
      expectedVersion: 1,
      ...details,
      title: 'Vídeo da escola',
      posterBase64: null,
    });
    assert.equal(noPoster.item.video.poster, null);

    // Histórico imutável, inclusive para o dono do banco.
    await assert.rejects(
      db.$executeRaw`UPDATE media_versions SET caption='alterado' WHERE media_id=${id}::uuid`,
    );
    await assert.rejects(db.$executeRaw`DELETE FROM media_files`);
    // A conta é revalidada no banco a cada operação.
    await db.account.update({
      where: { id: secretary.id },
      data: { status: 'pending', passwordHash: null },
    });
    const blocked = await post({ operation: 'list' });
    assert.ok([401, 403].includes(blocked.status));
    console.log(
      'OK: biblioteca com acesso da secretaria, tipo e dimensões pelos bytes, reenvio sem duplicar, versão vista (409), duas secretarias ao mesmo tempo, troca, remoção, restauração, catálogo público sem autoria, vídeo no volume com Range e capa, histórico imutável.',
    );
  } finally {
    await env.close();
    await rm(storage, { recursive: true, force: true });
  }
}

main().catch(reportTestFailure);
