import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { openTestEnvironment, reportTestFailure } from './test-environment';
import { hashPassword } from '../src/lib/password';

// Confirmação das matrículas da turma inteira, pelo HTTP do portal em banco
// descartável. A secretaria usa conta própria, sem vínculo de aluno.
async function main() {
  process.env.DECLARATION_REGISTRY_PREVIEW = 'true';
  const env = await openTestEnvironment({ http: true }),
    { db, base } = env;
  try {
    const password = 'TurmaLote#123';
    const secretary = await db.account.create({
      data: {
        staffName: 'Secretaria fictícia do lote',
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
    const ok = async (path: string, body: object) => {
      const response = await post(path, body);
      const data = await response.json();
      assert.equal(response.status, 200, JSON.stringify(data));
      return data;
    };
    const admin = '/api/secretaria/alunos/administracao',
      batch = '/api/secretaria/alunos/confirmacao-turma';

    // Turma nova com dois alunos cadastrados pelo painel: ficam "a conferir".
    const target = {
      mode: 'INTEGRADO',
      courseLabel: 'DS',
      className: 'TDS1IN-L',
      periodLabel: '2026',
      stage: 1,
    };
    await ok(admin, { ...target, operation: 'createClass' });
    for (const [fullName, registration] of [
      ['Aluna Fictícia Lote Um', '99700001'],
      ['Aluno Fictício Lote Dois', '99700002'],
    ]) {
      const data = {
        ...target,
        fullName,
        registration,
        birthDate: '2009-04-12',
        parentOne: 'Filiação Fictícia',
      };
      const { token } = await ok(admin, {
        ...data,
        operation: 'previewStudent',
      });
      await ok(admin, { ...data, operation: 'confirmStudent', token });
    }
    const key = {
      mode: target.mode,
      courseLabel: target.courseLabel,
      className: target.className,
      periodLabel: target.periodLabel,
    };
    const classes = await ok(admin, {
      operation: 'classes',
      mode: 'INTEGRADO',
    });
    const card = classes.classes.find(
      (c: { className: string }) => c.className === target.className,
    );
    assert.equal(card.students, 2);
    assert.equal(card.unconfirmed, 2);
    const pending = await ok(admin, {
      operation: 'search',
      query: '',
      ...key,
      status: 'UNCONFIRMED',
      page: 1,
    });
    assert.equal(pending.total, 2);

    // Autorização e entradas inválidas.
    assert.equal(
      (await post(batch, { operation: 'preview', ...key }, null)).status,
      401,
    );
    assert.equal(
      (await post(batch, { operation: 'preview', ...key }, pupilCookie)).status,
      403,
    );
    assert.equal(
      (
        await post(
          batch,
          { operation: 'preview', ...key },
          staffCookie,
          'https://outro.example.invalid',
        )
      ).status,
      403,
    );
    assert.equal(
      (await post(batch, { operation: 'preview', ...key, extra: 1 })).status,
      400,
    );
    const preview = await ok(batch, { operation: 'preview', ...key });
    const confirm = {
      operation: 'confirm',
      ...key,
      reason: 'Lista conferida no teste',
      confirmed: true,
      revision: preview.revision,
    };
    assert.equal(
      (await post(batch, { ...confirm, confirmed: false })).status,
      400,
    );
    assert.equal((await post(batch, { ...confirm, reason: 'ok' })).status, 400);

    // Prévia, lista desatualizada e confirmação.
    assert.equal(preview.pending, 2);
    assert.deepEqual(preview.students, [
      'Aluna Fictícia Lote Um',
      'Aluno Fictício Lote Dois',
    ]);
    const before = await db.enrollment.findFirstOrThrow({
      where: { className: target.className },
    });
    await db.student.update({
      where: { id: before.studentId },
      data: { fullName: 'Nome Fictício Corrigido' },
    });
    assert.equal((await post(batch, confirm)).status, 409);
    const refreshed = await ok(batch, { operation: 'preview', ...key });
    assert.equal(refreshed.pending, preview.pending);
    assert.notEqual(refreshed.revision, preview.revision);
    assert.equal(
      await db.enrollment.count({
        where: { className: target.className, status: 'ACTIVE' },
      }),
      0,
    );
    const result = await ok(batch, {
      ...confirm,
      revision: refreshed.revision,
    });
    assert.deepEqual(result, { confirmed: 2, skipped: [] });
    const rows = await db.enrollment.findMany({
      where: { className: target.className },
    });
    assert.equal(rows.length, 2);
    for (const row of rows) {
      assert.equal(row.status, 'ACTIVE');
      assert.equal(row.reviewedById, secretary.id);
    }
    const events = await db.schoolAcademicEvent.findMany({
      where: { enrollmentId: { in: rows.map((r) => r.id) }, kind: 'ENABLE' },
    });
    assert.equal(events.length, 2);
    assert.ok(events.every((e) => e.reason === 'Lista conferida no teste'));
    assert.ok(events.every((e) => e.actorId === secretary.id));

    // Nada mais a conferir; repetir a confirmação não grava outra vez.
    assert.equal(
      (await ok(batch, { operation: 'preview', ...key })).pending,
      0,
    );
    assert.equal((await post(batch, confirm)).status, 409);
    const after = await ok(admin, { operation: 'classes', mode: 'INTEGRADO' });
    assert.equal(
      after.classes.find(
        (c: { className: string }) => c.className === target.className,
      ).unconfirmed,
      0,
    );
    console.log(
      'OK: a secretaria confirma as matrículas da turma de uma vez, com um registro por aluno, e listas desatualizadas são recusadas.',
    );
  } finally {
    await env.close();
  }
}

main().catch(reportTestFailure);
