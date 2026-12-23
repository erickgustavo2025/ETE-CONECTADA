import assert from 'node:assert/strict';
import sharp from 'sharp';
import { cleanImage } from '../src/lib/clean-image';
import { randomUUID } from 'node:crypto';
import { openTestEnvironment, reportTestFailure } from './test-environment';
import { hashPassword } from '../src/lib/password';

// Imagem das turmas pelo HTTP do portal em banco descartável: envio, leitura,
// troca, remoção, recusas e histórico imutável.
async function main() {
  process.env.DECLARATION_REGISTRY_PREVIEW = 'true';
  const env = await openTestEnvironment({ http: true }),
    { db, base } = env;
  try {
    const password = 'TurmaImagem#123';
    const secretary = await db.account.create({
      data: {
        staffName: 'Secretaria fictícia das imagens',
        role: 'secretary',
        status: 'active',
        email: randomUUID() + '@example.invalid',
        passwordHash: await hashPassword(password),
      },
    });
    const pupil = await db.student.create({
      data: {
        fullName: 'Aluno fictício com conta',
        birthDate: new Date('2008-01-01'),
        account: {
          create: {
            email: randomUUID() + '@example.invalid',
            role: 'student',
            status: 'active',
            passwordHash: await hashPassword(password),
          },
        },
      },
      include: { account: true },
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
    const other = await db.account.create({
      data: {
        staffName: 'Segunda secretaria fictícia',
        role: 'secretary',
        status: 'active',
        email: randomUUID() + '@example.invalid',
        passwordHash: await hashPassword(password),
      },
    });
    const otherCookie = await login(other.email);
    const pupilCookie = await login(pupil.account!.email);
    const post = (
      path: string,
      body: object,
      cookie: string | null = staffCookie,
      origin = base,
    ) =>
      fetch(base + path, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: JSON.stringify(body),
      });
    const ok = async (
      path: string,
      body: object,
      cookie: string = staffCookie,
    ) => {
      const response = await post(path, body, cookie);
      const data = await response.json();
      assert.equal(response.status, 200, JSON.stringify(data));
      return data;
    };
    const admin = '/api/secretaria/alunos/administracao',
      images = '/api/secretaria/turmas/imagem';
    const key = {
      mode: 'INTEGRADO',
      courseLabel: 'DS',
      className: 'TDS1IN-I',
      periodLabel: '2026',
    };
    await ok(admin, { ...key, stage: 1, operation: 'createClass' });
    const card = async () =>
      (
        await ok(admin, { operation: 'classes', mode: 'INTEGRADO' })
      ).classes.find(
        (c: { className: string }) => c.className === key.className,
      );
    assert.equal((await card()).imageable, true);
    assert.equal((await card()).imageId, null);

    // Imagens de verdade: o portal regrava o arquivo antes de guardar.
    const pictures = await Promise.all(
      ['#2563eb', '#facc15'].map((background) =>
        sharp({ create: { width: 40, height: 20, channels: 3, background } })
          .withExif({ IFD0: { Make: 'CelularFicticio' } })
          .jpeg()
          .toBuffer(),
      ),
    );
    const jpeg = (n: 1 | 2) => pictures[n - 1].toString('base64');
    const save = (
      imageBase64: string,
      extra: object = {},
      expectedImageId: string | null = null,
    ) => ({
      operation: 'save',
      ...key,
      imageBase64,
      expectedImageId,
      ...extra,
    });

    // Recusas: sessão, papel, origem, campos, tipo, tamanho e turma.
    assert.equal((await post(images, save(jpeg(1)), null)).status, 401);
    assert.equal((await post(images, save(jpeg(1)), pupilCookie)).status, 403);
    assert.equal(
      (
        await post(
          images,
          save(jpeg(1)),
          staffCookie,
          'https://outro.example.invalid',
        )
      ).status,
      403,
    );
    assert.equal((await post(images, save(jpeg(1), { extra: 1 }))).status, 400);
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg">' + ' '.repeat(200) + '</svg>',
    ).toString('base64');
    assert.equal((await post(images, save(svg))).status, 422);
    const huge = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff]),
      Buffer.alloc(2 * 1024 * 1024),
    ]).toString('base64');
    assert.ok([413, 422].includes((await post(images, save(huge))).status));
    assert.equal(
      (await post(images, { ...save(jpeg(1)), className: 'NAO-EXISTE' }))
        .status,
      404,
    );
    assert.equal(await db.classImageVersion.count(), 0);

    // Envio, leitura, mesma imagem sem nova versão e troca.
    const first = await ok(images, save(jpeg(1)));
    assert.equal(first.changed, true);
    assert.equal((await card()).imageId, first.imageId);
    const read = await fetch(
      base + '/api/secretaria/turmas/imagem/' + first.imageId,
      {
        headers: { Cookie: staffCookie },
      },
    );
    assert.equal(read.status, 200);
    assert.equal(read.headers.get('content-type'), 'image/jpeg');
    assert.deepEqual(
      Buffer.from(await read.arrayBuffer()),
      (await cleanImage(pictures[0], 'image/jpeg')).bytes,
    );
    assert.equal(
      (
        await fetch(base + '/api/secretaria/turmas/imagem/' + first.imageId, {
          headers: { Cookie: pupilCookie },
        })
      ).status,
      403,
    );
    // Reenvio da mesma imagem não grava de novo, mesmo com a tela antiga.
    assert.deepEqual(await ok(images, save(jpeg(1))), {
      imageId: first.imageId,
      changed: false,
    });
    // Tela aberta antes da primeira imagem não sobrescreve a troca de outra pessoa.
    assert.equal((await post(images, save(jpeg(2)))).status, 409);
    const second = await ok(images, save(jpeg(2), {}, first.imageId));
    assert.notEqual(second.imageId, first.imageId);
    assert.equal((await card()).imageId, second.imageId);

    // Remoção volta para a arte do curso e mantém o histórico.
    const remove = (expectedImageId: string | null) => ({
      operation: 'remove',
      ...key,
      expectedImageId,
    });
    assert.equal((await post(images, remove(first.imageId))).status, 409);
    assert.equal((await card()).imageId, second.imageId);
    assert.deepEqual(await ok(images, remove(second.imageId)), {
      imageId: null,
      changed: true,
    });
    assert.equal((await card()).imageId, null);
    assert.deepEqual(await ok(images, remove(second.imageId)), {
      imageId: null,
      changed: false,
    });
    const versions = await db.classImageVersion.findMany();
    assert.equal(versions.length, 3);
    assert.ok(versions.every((v) => v.createdById === secretary.id));
    await assert.rejects(
      db.$executeRaw`UPDATE class_image_versions SET mime='image/png'`,
    );
    await assert.rejects(db.$executeRaw`DELETE FROM class_image_versions`);
    // Nome próprio da turma: define, repete, recusa inválido e retira.
    const rename = (
      nickname: string | null,
      expectedNickname: string | null = null,
    ) => ({
      operation: 'rename',
      ...key,
      nickname,
      expectedNickname,
    });
    assert.equal((await card()).nickname, null);
    assert.deepEqual(await ok(images, rename('  Monarcas  '), otherCookie), {
      nickname: 'Monarcas',
      changed: true,
    });
    assert.equal((await card()).nickname, 'Monarcas');
    assert.equal((await card()).className, key.className);
    assert.deepEqual(await ok(images, rename('Monarcas'), otherCookie), {
      nickname: 'Monarcas',
      changed: false,
    });
    // Outra secretaria, com a tela aberta antes do nome, não o apaga sem saber.
    assert.equal(
      (await post(images, rename('Águias'), otherCookie)).status,
      409,
    );
    assert.equal((await card()).nickname, 'Monarcas');
    assert.equal((await post(images, rename('M'), otherCookie)).status, 422);
    assert.equal(
      (await post(images, rename('x'.repeat(61)), otherCookie)).status,
      422,
    );
    assert.equal(
      (await post(images, rename('a\u0000b'), otherCookie)).status,
      422,
    );
    assert.equal(
      (await post(images, rename('Águias', 'Monarcas'), pupilCookie)).status,
      403,
    );
    // Duas gravações simultâneas sobre a mesma tela: só uma passa.
    const race = await Promise.all([
      post(images, rename('Águias', 'Monarcas'), otherCookie),
      post(images, rename('Leões', 'Monarcas'), staffCookie),
    ]);
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
    const winner = (await card()).nickname;
    assert.ok(['Águias', 'Leões'].includes(winner));
    assert.deepEqual(await ok(images, rename('', winner), otherCookie), {
      nickname: null,
      changed: true,
    });
    assert.equal((await card()).nickname, null);
    assert.equal(await db.classNicknameVersion.count(), 3);
    await assert.rejects(db.$executeRaw`DELETE FROM class_nickname_versions`);
    console.log(
      'OK: a secretaria dá nome à turma e envia, troca e remove a imagem; tipo, tamanho, turma e acesso são conferidos e o histórico é imutável.',
    );
  } finally {
    await env.close();
  }
}

main().catch(reportTestFailure);
