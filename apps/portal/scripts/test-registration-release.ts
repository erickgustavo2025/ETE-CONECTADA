import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { openTestEnvironment, reportTestFailure } from './test-environment';
import { hashPassword } from '../src/lib/password';

// Liberação do primeiro acesso por turma e por aluno, pelo HTTP do portal em
// banco descartável: do cadastro da secretaria até o aluno passar na conferência.
async function main() {
  process.env.DECLARATION_REGISTRY_PREVIEW = 'true';
  const env = await openTestEnvironment({ http: true }),
    { db, base } = env;
  try {
    const password = 'PrimeiroAcesso#123';
    const secretary = await db.account.create({
      data: {
        staffName: 'Secretaria fictícia da liberação',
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
        registrationAllowed: false,
        enrollments: {
          create: {
            mode: 'INTEGRADO',
            className: 'TDS1IN-P',
            courseLabel: 'DS',
            periodLabel: '2026',
            grade: 1,
          },
        },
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
      release = '/api/secretaria/alunos/primeiro-acesso';
    const check = async (schoolRegistration: string) =>
      (
        await ok('/api/registration/check', {
          schoolRegistration,
          birthDate: '2009-04-12',
        })
      ).result;
    const pending = async () =>
      (await ok('/api/secretaria/pendencias', {})).registrationBlocked;

    const target = {
      mode: 'INTEGRADO',
      courseLabel: 'DS',
      className: 'TDS1IN-P',
      periodLabel: '2026',
      stage: 1,
    };
    await ok(admin, { ...target, operation: 'createClass' });
    for (const [fullName, registration, parentOne] of [
      ['Aluna Fictícia Acesso Um', '99800001', 'Filiação Fictícia'],
      ['Aluno Fictício Acesso Dois', '99800002', ''],
    ]) {
      const data = {
        ...target,
        fullName,
        registration,
        birthDate: '2009-04-12',
        parentOne,
      };
      const { token } = await ok(admin, {
        ...data,
        operation: 'previewStudent',
      });
      await ok(admin, { ...data, operation: 'confirmStudent', token });
    }
    const { stage: ignored, ...key } = target;
    void ignored;

    // Antes da liberação: o aluno é recusado e a secretaria enxerga o motivo.
    assert.equal(await check('99800001'), 'unmatched');
    assert.equal(await pending(), 2);
    const search = (status: string) =>
      ok(admin, { operation: 'search', query: '', ...key, status, page: 1 });
    const waiting = await search('REGISTRATION_BLOCKED');
    assert.equal(waiting.total, 2);
    assert.ok(
      waiting.students.every(
        (s: { registrationAllowed: boolean }) => !s.registrationAllowed,
      ),
    );
    // Conta ativa não depende da liberação; os outros não contam como "sem bloqueio".
    assert.deepEqual(
      (await search('UNBLOCKED')).students.map((s: { id: string }) => s.id),
      [pupil.id],
    );
    const card = async () =>
      (
        await ok(admin, { operation: 'classes', mode: 'INTEGRADO' })
      ).classes.find(
        (c: { className: string }) => c.className === target.className,
      );
    assert.equal((await card()).students, 3);
    assert.equal((await card()).registrationBlocked, 2);

    // Autorização e entradas inválidas.
    const previewBody = { operation: 'preview', ...key };
    assert.equal((await post(release, previewBody, null)).status, 401);
    assert.equal((await post(release, previewBody, pupilCookie)).status, 403);
    assert.equal(
      (
        await post(
          release,
          previewBody,
          staffCookie,
          'https://outro.example.invalid',
        )
      ).status,
      403,
    );
    assert.equal(
      (await post(release, { ...previewBody, extra: 1 })).status,
      400,
    );
    const preview = await ok(release, previewBody);
    assert.deepEqual(preview.students, [
      'Aluna Fictícia Acesso Um',
      'Aluno Fictício Acesso Dois',
    ]);
    assert.equal(preview.withoutParentage, 1);
    const confirm = {
      operation: 'confirm',
      ...key,
      reason: 'Turma liberada no teste',
      confirmed: true,
      revision: preview.revision,
    };
    assert.equal(
      (await post(release, { ...confirm, confirmed: false })).status,
      400,
    );
    assert.equal(
      (await post(release, { ...confirm, reason: 'ok' })).status,
      400,
    );

    // Lista desatualizada não libera ninguém.
    const first = await db.student.findUniqueOrThrow({
      where: { schoolRegistration: '99800001' },
    });
    await db.student.update({
      where: { id: first.id },
      data: { fullName: 'Aluna Fictícia Acesso Corrigida' },
    });
    assert.equal((await post(release, confirm)).status, 409);
    assert.equal(await db.studentAccessChange.count(), 0);
    assert.equal(await check('99800001'), 'unmatched');

    const refreshed = await ok(release, previewBody);
    assert.deepEqual(
      await ok(release, { ...confirm, revision: refreshed.revision }),
      { confirmed: 2, skipped: [] },
    );
    const events = await db.studentAccessChange.findMany();
    assert.equal(events.length, 2);
    for (const event of events) {
      assert.equal(event.kind, 'REGISTRATION');
      assert.equal(event.blocked, false);
      assert.equal(event.reason, 'Turma liberada no teste');
      assert.equal(event.createdById, secretary.id);
      assert.equal(event.revision, 1);
    }
    // A conta ativa da mesma turma não entrou na liberação.
    assert.equal(
      (await db.student.findUniqueOrThrow({ where: { id: pupil.id } }))
        .registrationAllowed,
      false,
    );

    // Depois da liberação: cada aluno segue pela conferência que já existia.
    assert.equal(await check('99800001'), 'parentage');
    assert.equal(await check('99800002'), 'eligible');
    assert.equal(await pending(), 0);
    assert.equal((await card()).registrationBlocked, 0);
    assert.equal((await ok(release, previewBody)).pending, 0);
    assert.equal((await post(release, confirm)).status, 409);
    // Liberar o acesso não confirma a matrícula.
    assert.equal((await card()).unconfirmed, 3);

    // Aluno por aluno: suspender, liberar de novo e recusar conta ativa.
    const change = (studentId: string, blocked: boolean, revision: number) => ({
      operation: 'change',
      studentId,
      kind: 'REGISTRATION',
      blocked,
      revision,
      requestKey: randomUUID(),
      confirmed: true,
      reason: 'Conferência fictícia da ficha',
    });
    const suspended = await ok(admin, change(first.id, true, 1));
    assert.equal(suspended.student.registrationAllowed, false);
    assert.equal(suspended.history[0].kind, 'REGISTRATION');
    assert.equal(await check('99800001'), 'unmatched');
    assert.equal((await post(admin, change(first.id, true, 2))).status, 409);
    const allowed = change(first.id, false, 2);
    assert.equal((await ok(admin, allowed)).created, true);
    assert.equal((await ok(admin, allowed)).created, false);
    assert.equal(await check('99800001'), 'parentage');
    assert.equal((await post(admin, change(pupil.id, false, 0))).status, 409);

    // Matrícula encerrada não vira pendência.
    await db.enrollment.updateMany({
      where: { studentId: first.id },
      data: { status: 'ENDED' },
    });
    await db.student.update({
      where: { id: first.id },
      data: { registrationAllowed: false },
    });
    assert.equal(await pending(), 0);
    assert.equal((await ok(release, previewBody)).pending, 0);
    console.log(
      'OK: a secretaria libera o primeiro acesso por turma ou por aluno, com registro por aluno, e as telas mostram quem ainda não foi liberado.',
    );
  } finally {
    await env.close();
  }
}

main().catch(reportTestFailure);
