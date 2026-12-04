import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import * as XLSX from 'xlsx';
import { openTestEnvironment, reportTestFailure } from './test-environment';
import { schoolHeaderFixture } from './test-sheet-input';
import { hashPassword } from '../src/lib/password';
import { saveCourseCalendar } from '../src/lib/course-calendars';
import { declarationStudent, subsequentContext } from '../src/lib/declarations';
import { readCalendarDraft } from '../src/lib/course-calendar-input';

async function main() {
  process.env.DECLARATION_REGISTRY_PREVIEW = 'true';
  const env = await openTestEnvironment({ http: true }),
    { db, base } = env;
  const students: string[] = [],
    scopes: string[] = [];
  let constraint = false;
  try {
    assert.equal(await db.student.count(), 0);
    const password = 'TurmasSinteticas#123';
    const actor = await db.student.create({
      data: {
        fullName: 'Secretaria fictícia turmas',
        birthDate: new Date('2000-01-01'),
        account: {
          create: {
            email: `turmas-${randomUUID()}@eteconectada.invalid`,
            role: 'secretary',
            status: 'active',
            passwordHash: await hashPassword(password),
          },
        },
      },
      include: { account: true },
    });
    students.push(actor.id);
    const pupil = await db.student.create({
      data: {
        schoolRegistration: '00001001',
        fullName: 'Pessoa Fictícia Um',
        birthDate: new Date('2008-02-29'),
        registrationAllowed: false,
        loginBlocked: true,
        issuanceBlocked: true,
        accessRevision: 2,
        details: {
          create: {
            parentOne: 'Filiação Fictícia Um',
            parentTwo: 'Filiação Fictícia Dois',
            parentageSource: 'SCHOOL_RECORD',
          },
        },
        enrollments: {
          create: {
            mode: 'INTEGRADO',
            courseLabel: 'ADM',
            grade: 1,
            className: 'Integrado preservado',
          },
        },
      },
      include: { enrollments: true },
    });
    students.push(pupil.id);
    const untouched = pupil.enrollments[0];
    const login = await fetch(base + '/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: base },
      body: JSON.stringify({ identifier: actor.account!.email, password }),
    });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie')!.split(';')[0];
    const post = (value: object, auth = cookie) =>
      fetch(base + '/api/secretaria/importacao', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: base,
          Cookie: auth,
        },
        body: JSON.stringify({ ...value, format: 'school-header-v1' }),
      });
    const a = schoolHeaderFixture('SUBSEQUENTE', 'DS', 1, '2026.2', 'STDSIN1A');
    const b = schoolHeaderFixture('SUBSEQUENTE', 'DS', 1, '2026.2', 'STDSIN1B');
    const enf = schoolHeaderFixture(
      'SUBSEQUENTE',
      'ENF',
      4,
      '2026.2',
      'STENFN4U',
    );
    b.wb.Sheets['Fictícia'].A7 = { t: 's', v: '00001002' };
    enf.wb.Sheets['Fictícia'].A7 = { t: 's', v: '00001003' };
    XLSX.utils.book_append_sheet(a.wb, b.wb.Sheets['Fictícia'], 'DS B');
    XLSX.utils.book_append_sheet(a.wb, enf.wb.Sheets['Fictícia'], '3 - ENF');
    const payload = () => ({
      mode: 'SUBSEQUENTE',
      fileBase64: a.file().toString('base64'),
    });
    assert.equal(
      (await post({ ...payload(), action: 'inspect' }, '')).status,
      401,
    );
    const inspected = await post({ ...payload(), action: 'inspect' });
    assert.equal(inspected.status, 200);
    const inspection = await inspected.json();
    assert.equal(inspection.sheets.length, 3);
    assert.equal(inspection.sheets[2].stage, 4);
    assert.equal(inspection.sheets[2].reference.entryPeriod, '2025.1');
    assert.equal(JSON.stringify(inspection).includes('Pessoa Fictícia'), false);
    assert.equal(
      await db.courseOffering.count(),
      0,
      'Inspeção não cria referências.',
    );
    const contexts = inspection.sheets.map(
      (h: {
        sheetName: string;
        scopeId: string;
        classCode: string;
        periodLabel: string;
        courseLabel: string;
        stage: number;
      }) => ({
        sheetName: h.sheetName,
        scopeId: h.scopeId,
        className: h.classCode,
        periodLabel: h.periodLabel,
        courseLabel: h.courseLabel,
        stage: h.stage,
        sourceChoice: 'header',
        confirmed: true,
        bindings: {},
      }),
    );
    scopes.push(...contexts.map((c: { scopeId: string }) => c.scopeId));
    assert.equal(
      new Set(scopes).size,
      3,
      'A/B e cursos diferentes não se misturam.',
    );
    const preview = async () => {
      const response = await post({
        ...payload(),
        action: 'preview',
        contexts,
      });
      assert.equal(response.status, 200);
      return response.json();
    };
    let checked = await preview();
    assert.equal(checked.counts.createdEnrollments, 3);
    assert.equal(
      await db.courseOffering.count(),
      0,
      'Prévia não cria referências.',
    );
    const apply = () =>
      post({
        ...payload(),
        action: 'confirm',
        contexts,
        token: checked.token,
        confirmed: true,
      });
    await db.student.update({
      where: { id: pupil.id },
      data: { accessRevision: 3 },
    });
    assert.equal(
      (await apply()).status,
      409,
      'Mudança administrativa invalida a prévia.',
    );
    checked = await preview();
    await db.$executeRaw`ALTER TABLE enrollments ADD CONSTRAINT ec125_rollback CHECK(school_import_key IS NULL OR school_import_key NOT LIKE '%:00001002')`;
    constraint = true;
    assert.equal((await apply()).status, 409);
    assert.equal(
      await db.courseOffering.count(),
      0,
      'Falha reverte as três referências.',
    );
    assert.equal(await db.student.count(), 2, 'Falha reverte alunos novos.');
    assert.equal(await db.enrollment.count(), 1);
    assert.equal(
      (
        await db.sheetImportPreview.findUniqueOrThrow({
          where: { actorId: actor.account!.id },
        })
      ).consumedAt,
      null,
    );
    await db.$executeRaw`ALTER TABLE enrollments DROP CONSTRAINT ec125_rollback`;
    constraint = false;
    const applied = await apply();
    assert.equal(applied.status, 200);
    const counts = await applied.json();
    assert.deepEqual(await (await apply()).json(), counts);
    assert.equal(await db.courseOffering.count(), 3);
    assert.equal(await db.courseCalendarVersion.count(), 3);
    assert.equal(await db.enrollment.count(), 4);
    const saved = await db.student.findUniqueOrThrow({
      where: { id: pupil.id },
    });
    assert.equal(saved.loginBlocked, true);
    assert.equal(saved.issuanceBlocked, true);
    assert.equal(saved.accessRevision, 3);
    assert.equal(saved.registrationAllowed, false);
    assert.deepEqual(
      await db.enrollment.findUnique({ where: { id: untouched.id } }),
      untouched,
    );
    const emitted = await declarationStudent(db, pupil.id);
    const sub = emitted!.enrollments.find((e) => e.mode === 'SUBSEQUENTE')!;
    assert.deepEqual(subsequentContext(sub, new Date('2026-11-05T12:00:00Z')), {
      moduleNumber: 1,
      startsOn: '2026-08-01',
      endsOn: '2027-12-31',
      courseName: 'Desenvolvimento de Sistemas',
    });
    assert.equal(sub.validFrom!.toISOString().slice(0, 10), '2026-08-01');
    const previousSheet = a.wb.Sheets['DS B'];
    const rows = XLSX.utils.sheet_to_json<string[]>(previousSheet, {
      header: 1,
      raw: false,
      defval: '',
    });
    a.wb.Sheets['DS B'] = XLSX.utils.aoa_to_sheet(rows.slice(0, 6));
    checked = await preview();
    assert.equal(checked.counts.absent, 1);
    assert.equal((await apply()).status, 200);
    assert.equal(
      await db.enrollment.count(),
      4,
      'Ausente não é excluído nem encerrado.',
    );
    a.wb.Sheets['DS B'] = previousSheet;
    const oldVersion = await db.courseCalendarVersion.findFirstOrThrow({
      where: { offeringId: scopes[0] },
    });
    const corrected = readCalendarDraft(oldVersion.schedule);
    corrected.startsOn = '2026-08-03';
    corrected.modules[0].startsOn = '2026-08-03';
    await saveCourseCalendar(
      db,
      actor.account!.id,
      scopes[0],
      1,
      corrected,
      true,
    );
    checked = await preview();
    assert.equal(
      checked.sheets[0].reference.startsOn,
      '2026-08-03',
      'Referência corrigida prevalece sobre estimativa.',
    );
    assert.equal((await apply()).status, 200);
    assert.equal(
      await db.courseCalendarVersion.count({
        where: { offeringId: scopes[0] },
      }),
      2,
    );
    assert.deepEqual(
      await db.courseCalendarVersion.findUnique({
        where: { id: oldVersion.id },
      }),
      oldVersion,
      'Versão inicial preservada.',
    );
    // Repetente/transferência prévia: arquivo antigo não desfaz a colocação nem cria vínculo paralelo silencioso.
    await db.enrollment.update({
      where: { id: sub.id },
      data: {
        moduleNumber: 2,
        calendarModule: 2,
        periodLabel: '2027.1',
        progressionHeld: true,
      },
    });
    checked = await preview();
    assert.equal(checked.counts.conflicts, 1);
    assert.equal((await apply()).status, 409);
    assert.equal(
      (await db.enrollment.findUniqueOrThrow({ where: { id: sub.id } }))
        .moduleNumber,
      2,
    );
    const legacy = await fetch(base + '/api/secretaria/importacao', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: base,
        Cookie: cookie,
      },
      body: JSON.stringify({
        ...payload(),
        action: 'preview',
        contexts: contexts.map((c: Record<string, unknown>) =>
          Object.fromEntries(
            Object.entries(c).filter(([key]) => key !== 'sourceChoice'),
          ),
        ),
      }),
    });
    assert.equal(legacy.status, 200);
    assert.equal(
      (await legacy.json()).counts.conflicts,
      1,
      'Retirar a versão da requisição não contorna a proteção de colocação.',
    );
    // Fonte anterior inexistente é recusada, mesmo com UUID bem formado.
    const forged = await post({
      ...payload(),
      action: 'preview',
      contexts: contexts.map((c: object, index: number) =>
        index ? c : { ...c, scopeId: randomUUID(), sourceChoice: 'existing' },
      ),
    });
    assert.equal(forged.status, 409);
    await db.account.update({
      where: { id: actor.account!.id },
      data: { role: 'student' },
    });
    assert.equal((await post({ ...payload(), action: 'inspect' })).status, 403);
    await db.account.update({
      where: { id: actor.account!.id },
      data: { role: 'secretary' },
    });
    const secretary = await db.account.create({
      data: {
        staffName: 'Secretaria fictícia sem matrícula',
        role: 'secretary',
        status: 'active',
        email: randomUUID() + '@example.invalid',
        passwordHash: await hashPassword(password),
      },
    });
    const staffLogin = await fetch(base + '/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: base },
      body: JSON.stringify({ identifier: secretary.email, password }),
    });
    assert.equal(staffLogin.status, 200);
    const staffCookie = staffLogin.headers.get('set-cookie')!.split(';')[0];
    const admin = (value: object) =>
      fetch(base + '/api/secretaria/alunos/administracao', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: base,
          Cookie: staffCookie,
        },
        body: JSON.stringify(value),
      });
    const target = {
      mode: 'INTEGRADO',
      courseLabel: 'DS',
      stage: 1,
      className: 'TDS1IN-C',
      periodLabel: '2026',
    };
    const create = { ...target, operation: 'createClass' };
    const created = await admin(create);
    assert.equal(
      created.status,
      200,
      'Cadastro da turma: ' + (await created.text()),
    );
    assert.deepEqual(await (await admin(create)).json(), { created: false });
    const catalog = await (
      await admin({ operation: 'classes', mode: 'INTEGRADO' })
    ).json();
    assert.ok(
      catalog.classes.some(
        (row: { className: string; students: number }) =>
          row.className === target.className && row.students === 0,
      ),
    );
    // Vincula uma pessoa já cadastrada a outro curso sem alterar identidade e bloqueios.
    const data = {
      ...target,
      registration: pupil.schoolRegistration,
      fullName: pupil.fullName,
      birthDate: '2008-02-29',
      parentOne: 'Filiação Fictícia Um',
      parentTwo: 'Filiação Fictícia Dois',
    };
    const check = await admin({ ...data, operation: 'previewStudent' });
    assert.equal(
      check.status,
      200,
      'prévia de aluno que já tem cadastro escolar',
    );
    const { token } = await check.json();
    assert.equal(typeof token, 'string');
    assert.equal(
      await db.enrollment.count({ where: { className: target.className } }),
      0,
    );
    const confirm = { ...data, operation: 'confirmStudent', token };
    assert.equal((await admin(confirm)).status, 200);
    assert.equal((await admin(confirm)).status, 200);
    const manual = await db.enrollment.findFirstOrThrow({
      where: { className: target.className },
    });
    assert.equal(manual.studentId, pupil.id);
    assert.equal(manual.status, 'UNCONFIRMED');
    assert.equal(
      (await db.student.findUniqueOrThrow({ where: { id: pupil.id } }))
        .loginBlocked,
      true,
    );
    const file = schoolHeaderFixture(
      'INTEGRADO',
      'DS',
      1,
      '2026',
      target.className,
    );
    const fileBase64 = file.file().toString('base64');
    const scan = await (
      await post({ action: 'inspect', mode: 'INTEGRADO', fileBase64 })
    ).json();
    const later = {
      action: 'preview',
      mode: 'INTEGRADO',
      fileBase64,
      contexts: [
        {
          ...target,
          sheetName: scan.sheets[0].sheetName,
          scopeId: scan.sheets[0].scopeId,
          sourceChoice: 'header',
          confirmed: true,
        },
      ],
    };
    delete (later.contexts[0] as Record<string, unknown>).mode;
    const previewImport = await post(later);
    assert.equal(previewImport.status, 200);
    const verified = await previewImport.json();
    assert.equal(verified.counts.createdEnrollments, 0);
    assert.equal(verified.counts.unchanged, 1);
    assert.equal(
      (
        await post({
          ...later,
          action: 'confirm',
          token: verified.token,
          confirmed: true,
        })
      ).status,
      200,
    );
    assert.equal(
      await db.enrollment.count({ where: { className: target.className } }),
      1,
    );
    assert.equal(
      await db.manualSchoolRecord.count({ where: { actorId: secretary.id } }),
      2,
    );
    const nursing = {
      mode: 'SUBSEQUENTE',
      courseLabel: 'ENF',
      stage: 4,
      className: 'STENFN4U',
      periodLabel: '2027.1',
    };
    assert.equal(
      (await admin({ ...nursing, operation: 'createClass' })).status,
      200,
    );
    const fresh = {
      ...nursing,
      registration: '00200741',
      fullName: 'Pessoa Fictícia Avulsa',
      birthDate: '2008-01-10',
      parentOne: 'Filiação Fictícia Avulsa',
    };
    const freshPreview = await admin({ ...fresh, operation: 'previewStudent' });
    assert.equal(freshPreview.status, 200);
    const approval = await freshPreview.json();
    assert.equal(approval.action, 'create');
    assert.equal(
      (
        await admin({
          ...fresh,
          operation: 'confirmStudent',
          token: approval.token,
        })
      ).status,
      200,
    );
    const freshStudent = await db.student.findUniqueOrThrow({
      where: { schoolRegistration: fresh.registration },
      include: { enrollments: true, account: true },
    });
    assert.equal(freshStudent.enrollments[0].moduleNumber, 4);
    assert.equal(freshStudent.enrollments[0].status, 'UNCONFIRMED');
    assert.equal(freshStudent.registrationAllowed, false);
    assert.equal(freshStudent.account, null);

    // Lista colada: turma inteira de uma vez, tudo ou nada, com a linha nos erros.
    const listTarget = {
      mode: 'INTEGRADO',
      courseLabel: 'DS',
      stage: 2,
      className: 'TDS2IN-Z',
      periodLabel: '2026',
    };
    assert.equal(
      (await admin({ ...listTarget, operation: 'createClass' })).status,
      200,
    );
    const listed = [1, 2, 3].map((n) => ({
      registration: `0030010${n}`,
      fullName: `Pessoa Fictícia Lista ${n}`,
      birthDate: `2009-03-0${n}`,
      parentOne: `Filiação Fictícia Lista ${n}`,
    }));
    const listPreview = (students: unknown) =>
      admin({ ...listTarget, operation: 'previewStudents', students });
    const badDate = await listPreview([
      listed[0],
      { ...listed[1], birthDate: '2009-02-30' },
    ]);
    assert.equal(badDate.status, 422);
    assert.match((await badDate.json()).error, /^Linha 2: /);
    const repeated = await listPreview([listed[0], listed[0]]);
    assert.equal(repeated.status, 422);
    assert.match((await repeated.json()).error, /^Linha 2: .*mais de uma vez/);
    assert.equal(
      (
        await listPreview(
          Array.from({ length: 81 }, (_, i) => ({
            ...listed[0],
            registration: String(400000 + i),
          })),
        )
      ).status,
      422,
    );
    const enrolledElsewhere = await listPreview([
      {
        registration: pupil.schoolRegistration,
        fullName: pupil.fullName,
        birthDate: '2008-02-29',
      },
      listed[0],
    ]);
    assert.equal(enrolledElsewhere.status, 409);
    assert.match(
      (await enrolledElsewhere.json()).error,
      new RegExp('^Linha 1 \\(' + pupil.schoolRegistration + '\\): '),
    );
    const listCheck = await listPreview(listed);
    assert.equal(listCheck.status, 200, 'prévia da lista colada');
    const listResult = await listCheck.json();
    assert.equal(typeof listResult.token, 'string');
    assert.deepEqual(
      listResult.rows.map((row: { action: string }) => row.action),
      ['create', 'create', 'create'],
    );
    assert.equal(
      await db.enrollment.count({ where: { className: listTarget.className } }),
      0,
      'Prévia da lista não grava.',
    );
    const recordsBefore = await db.manualSchoolRecord.count({
      where: { enrollmentId: { not: null } },
    });
    const listConfirm = {
      ...listTarget,
      operation: 'confirmStudents',
      students: listed,
      token: listResult.token,
    };
    const listApplied = await admin(listConfirm);
    assert.equal(listApplied.status, 200, await listApplied.clone().text());
    assert.deepEqual(await listApplied.json(), {
      confirmed: true,
      students: 3,
    });
    assert.equal((await admin(listConfirm)).status, 200, 'Repetição segura.');
    assert.equal(
      await db.enrollment.count({ where: { className: listTarget.className } }),
      3,
    );
    assert.equal(
      await db.manualSchoolRecord.count({
        where: { enrollmentId: { not: null } },
      }),
      recordsBefore + 3,
      'Um registro de cadastro manual por aluno da lista.',
    );
    const again = await (await listPreview(listed)).json();
    assert.deepEqual(
      again.rows.map((row: { action: string }) => row.action),
      ['unchanged', 'unchanged', 'unchanged'],
    );
    assert.equal(
      (
        await admin({
          ...listTarget,
          operation: 'confirmStudents',
          students: listed,
          token: again.token,
        })
      ).status,
      200,
    );
    assert.equal(
      await db.manualSchoolRecord.count({
        where: { enrollmentId: { not: null } },
      }),
      recordsBefore + 3,
      'Colar de novo quem já está na turma não cria registro.',
    );

    const newIntegrated = schoolHeaderFixture(
      'INTEGRADO',
      'DS',
      2,
      '2026',
      'TDS2IN-D',
    );
    newIntegrated.wb.Sheets['Fictícia'].A7 = { t: 's', v: '00001997' };
    const newFile = newIntegrated.file().toString('base64');
    const badMode = await post({
      action: 'inspect',
      mode: 'SUBSEQUENTE',
      fileBase64: newFile,
    });
    assert.equal(badMode.status, 422, await badMode.clone().text());
    const newScan = await post({
      action: 'inspect',
      mode: 'INTEGRADO',
      fileBase64: newFile,
    });
    assert.equal(newScan.status, 200);
    const newHeader = (await newScan.json()).sheets[0];
    const newImport = {
      action: 'preview',
      mode: 'INTEGRADO',
      fileBase64: newFile,
      contexts: [
        {
          sheetName: newHeader.sheetName,
          scopeId: newHeader.scopeId,
          className: newHeader.classCode,
          periodLabel: newHeader.periodLabel,
          courseLabel: newHeader.courseLabel,
          stage: newHeader.stage,
          sourceChoice: 'header',
          confirmed: true,
          bindings: {},
        },
      ],
    };
    const newPreview = await post(newImport);
    assert.equal(newPreview.status, 200, await newPreview.clone().text());
    const newPlan = await newPreview.json();
    assert.equal(newPlan.counts.createdEnrollments, 1);
    assert.equal(
      await db.student.count({ where: { schoolRegistration: '00001997' } }),
      0,
    );
    const newConfirm = {
      ...newImport,
      action: 'confirm',
      token: newPlan.token,
      confirmed: true,
    };
    const newApplied = await post(newConfirm);
    assert.equal(newApplied.status, 200, await newApplied.clone().text());
    assert.equal((await post(newConfirm)).status, 200);
    const integrated = await db.enrollment.findMany({
      where: { student: { schoolRegistration: '00001997' } },
    });
    assert.equal(integrated.length, 1);
    assert.equal(integrated[0].mode, 'INTEGRADO');
    assert.equal(integrated[0].className, 'TDS2IN-D');
    assert.equal(integrated[0].grade, 2);
    await assert.rejects(db.manualSchoolRecord.deleteMany(), /histórico/);
    console.log(
      'OK: importação automática A/B/ENF4, prévia sem escrita, referências estimadas/corrigidas, rollback, replay, bloqueios, vínculo integrado e colocação preservados, fonte forjada e papel trocado recusados, cadastro avulso nos dois modos, auditoria e conciliação com XLS.',
    );
  } finally {
    try {
      if (constraint)
        await db.$executeRaw`ALTER TABLE enrollments DROP CONSTRAINT ec125_rollback`;
    } finally {
      await env.close();
    }
  }
}
main().catch(reportTestFailure);
