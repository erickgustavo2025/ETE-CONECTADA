import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { openTestEnvironment, reportTestFailure } from './test-environment';
import { hashPassword } from '../src/lib/password';

// EC-151: manutenção do portal pelo HTTP do portal em banco descartável.
// Alunos param; secretaria, rotas públicas e verificação por QR continuam.
async function main() {
  process.env.DECLARATION_REGISTRY_PREVIEW = 'true';
  const env = await openTestEnvironment({ http: true }),
    { db, base } = env;
  try {
    const password = 'Manutencao#123';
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
    const ana = await staff('Secretaria fictícia Ana');
    const bia = await staff('Secretaria fictícia Bia');
    const pupil = await db.account.create({
      data: {
        email: randomUUID() + '@example.invalid',
        role: 'student',
        status: 'active',
        passwordHash: await hashPassword(password),
        student: {
          create: {
            fullName: 'Aluno fictício da manutenção',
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
    const [anaCookie, biaCookie, pupilCookie] = [
      await login(ana.email),
      await login(bia.email),
      await login(pupil.email),
    ];
    const call = (
      path: string,
      cookie: string | null,
      body?: object,
      origin = base,
    ) =>
      fetch(base + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: body && JSON.stringify(body),
        redirect: 'manual',
      });
    const control = '/api/secretaria/manutencao';
    const ok = async (cookie: string, body: object) => {
      const response = await call(control, cookie, body);
      const data = await response.json();
      assert.equal(response.status, 200, JSON.stringify(data));
      return data;
    };
    const page = async (path: string, cookie: string | null) =>
      (await call(path, cookie)).text();
    const message = 'Portal fictício em manutenção até as 18h.';

    // Quem pode ligar: só a secretaria, da mesma origem.
    const read = { operation: 'read' };
    assert.equal((await call(control, null, read)).status, 401);
    assert.equal((await call(control, pupilCookie, read)).status, 403);
    assert.equal(
      (await call(control, anaCookie, read, 'https://outro.example')).status,
      403,
    );
    let state = await ok(anaCookie, read);
    assert.equal(state.state.revision, 0);
    assert.equal(
      (
        await call(control, anaCookie, {
          operation: 'set',
          revision: 0,
          enabled: true,
          message: ' ',
        })
      ).status,
      400,
    );
    const enable = { operation: 'set', revision: 0, enabled: true, message };
    state = await ok(anaCookie, enable);
    assert.equal(state.state.enabled, true);
    assert.equal(state.state.createdBy, 'Secretaria fictícia Ana');
    // Tela desatualizada: a outra secretaria recebe 409.
    assert.equal((await call(control, biaCookie, enable)).status, 409);
    // Reenviar o mesmo estado não cria evento.
    await ok(anaCookie, { ...enable, revision: 1 });
    assert.equal(await db.portalMaintenanceEvent.count(), 1);

    // Serviços de aluno param com o aviso.
    for (const [path, cookie, body] of [
      ['/api/declaracao/solicitacoes', pupilCookie, undefined],
      // Criação de pedido pelo aluno (aceite do card EC-151).
      ['/api/declaracao/solicitacoes', pupilCookie, { enrollmentId: 'x' }],
      ['/api/conta/senha', pupilCookie, {}],
      ['/api/registration/check', null, {}],
      ['/api/password-reset/request', null, {}],
    ] as const) {
      const response = await call(path, cookie, body);
      assert.equal(response.status, 503, path);
      assert.equal(response.headers.get('retry-after'), '300');
      assert.equal((await response.json()).error, message);
    }
    // Secretaria, rotas públicas e verificação continuam.
    assert.notEqual(
      (await call('/api/conta/senha', anaCookie, {})).status,
      503,
    );
    assert.equal(
      (
        await call('/api/secretaria/historico', anaCookie, {
          categoria: 'ACESSO',
        })
      ).status,
      200,
    );
    assert.notEqual((await call('/api/publico/conteudo', null)).status, 503);
    assert.notEqual(
      (await call('/api/documentos/verificacao', null, { code: 'X' })).status,
      503,
    );

    // Páginas: aluno vê o aviso; login e secretaria seguem abertos.
    const pupilHome = await page('/', pupilCookie);
    assert.match(pupilHome, /Portal em manutenção/);
    assert.match(pupilHome, /Portal fictício em manutenção até as 18h\./);
    assert.match(
      await page('/declaracao', pupilCookie),
      /Portal em manutenção/,
    );
    const loginPage = await page('/login', null);
    assert.doesNotMatch(loginPage, /<h1[^>]*>Portal em manutenção/);
    assert.match(loginPage, /Portal fictício em manutenção até as 18h\./);
    const staffHome = await page('/', anaCookie);
    assert.doesNotMatch(staffHome, /<h1[^>]*>Portal em manutenção/);
    assert.match(staffHome, /em manutenção para os alunos/);

    // Desligar devolve o portal aos alunos.
    state = await ok(biaCookie, {
      operation: 'set',
      revision: 1,
      enabled: false,
      message: '',
    });
    assert.equal(state.state.enabled, false);
    assert.equal(state.events.length, 2);
    assert.notEqual(
      (await call('/api/declaracao/solicitacoes', pupilCookie)).status,
      503,
    );
    assert.notEqual(
      (
        await call('/api/declaracao/solicitacoes', pupilCookie, {
          enrollmentId: 'x',
        })
      ).status,
      503,
    );
    assert.doesNotMatch(await page('/', pupilCookie), /Portal em manutenção/);

    // Histórico imutável.
    await assert.rejects(
      db.$executeRaw`UPDATE portal_maintenance_events SET message='x' WHERE revision=1`,
    );
    await assert.rejects(
      db.$executeRaw`DELETE FROM portal_maintenance_events WHERE revision=1`,
    );
    console.log(
      'OK: manutenção do portal com acesso da secretaria, 409, reenvio sem evento, serviços de aluno em 503, secretaria e rotas públicas abertas, páginas com aviso e histórico imutável.',
    );
  } finally {
    await env.close();
  }
}

main().catch(reportTestFailure);
