import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { openTestEnvironment, reportTestFailure } from './test-environment';
import { Prisma } from '../src/generated/prisma/client';
import { syntheticEnrollmentValidity } from './enrollment-fixture';
import { consumeAccessAttempt } from '../src/lib/access-throttle';
import { readStudentDeclarationPdf } from '../src/lib/declaration-pdf-archive';
import { issueDeclaration } from '../src/lib/declaration-issuance';

async function main() {
  process.env.DECLARATION_REGISTRY_PREVIEW = 'true';
  process.env.PORTAL_PUBLIC_URL = 'https://portal.example.invalid';
  const env = await openTestEnvironment();
  const { db } = env;
  try {
    const students: { id: string; accountId: string; enrollmentId: string }[] =
      [];
    for (let n = 0; n < 20; n++) {
      const student = await db.student.create({
        data: {
          fullName: `Aluno fictício simultâneo ${n}`,
          birthDate: new Date('2008-01-15'),
          details: {
            create: {
              parentOne: 'Filiação fictícia',
              parentageSource: 'SCHOOL_RECORD',
              birthCity: 'Recife',
              birthState: 'PE',
              birthCountry: 'BR',
              birthplaceSource: 'SCHOOL_RECORD',
            },
          },
          account: {
            create: {
              email: `${randomUUID()}@example.invalid`,
              passwordHash: 'ficticio',
              role: 'student',
              status: 'active',
            },
          },
          enrollments: {
            create: {
              mode: 'INTEGRADO',
              className: '2A DS fictícia',
              grade: 2,
              courseLabel: 'DS',
              ...syntheticEnrollmentValidity(),
            },
          },
        },
        include: { account: true, enrollments: true },
      });
      students.push({
        id: student.id,
        accountId: student.account!.id,
        enrollmentId: student.enrollments[0].id,
      });
    }
    const issue = (
      student: (typeof students)[number],
      requestKey: string = randomUUID(),
    ) =>
      issueDeclaration(student.accountId, {
        enrollmentId: student.enrollmentId,
        requestKey,
      });
    // Segura conexões por um tempo, como outras páginas do portal fariam.
    const hold = (sql: Prisma.Sql, ms: number) =>
      db.$transaction(
        async (tx) => {
          await tx.$queryRaw(sql);
          await sleep(ms);
        },
        { maxWait: 15000, timeout: 15000 },
      );

    // Mais alunos do que conexões, e cada um clicando duas vezes.
    const keys = students.map(() => randomUUID());
    const issued = await Promise.all(
      [0, 1].flatMap(() => students.map((s, n) => issue(s, keys[n]))),
    );
    assert.equal(issued.filter((result) => result.created).length, 20);
    assert.equal(new Set(issued.map((r) => r.document.id)).size, 20);
    assert.equal(await db.declarationDocument.count(), 20);
    assert.equal(await db.declarationCurrentIssue.count(), 20);
    console.log('OK: 20 alunos emitem juntos, sem falha nem repetição.');

    // Com o pool cheio por mais de 2 s, abrir o PDF espera a vez.
    const busy = Array.from({ length: 15 }, () =>
      hold(Prisma.sql`SELECT 1`, 3000),
    );
    await sleep(300);
    const file = await readStudentDeclarationPdf(
      db,
      students[1].accountId,
      issued[1].document.id,
    );
    assert.equal(file.pageCount, 1);
    await Promise.all(busy);
    // A secretaria segura a trava e os primeiros alunos ocupam o pool; os outros
    // só conseguem abrir a transação final depois de 2 s.
    const secretary = hold(
      Prisma.sql`SELECT pg_advisory_xact_lock(774056)::text`,
      10_000,
    );
    await sleep(300);
    const waited = await Promise.all(students.map((s) => issue(s)));
    assert.ok(waited.every((result) => result.created));
    await secretary;
    console.log('OK: pool ocupado não derruba a emissão nem o PDF.');

    // Outro aluno emitindo não segura a fila; a secretaria mudando dados, sim.
    let finished = false;
    const shared = hold(
      Prisma.sql`SELECT pg_advisory_xact_lock_shared(774056)::text`,
      4000,
    ).then(() => (finished = true));
    await sleep(300);
    await issue(students[2]);
    assert.equal(finished, false, 'Alunos diferentes não esperam um ao outro.');
    await shared;
    finished = false;
    const exclusive = hold(
      Prisma.sql`SELECT pg_advisory_xact_lock(774056)::text`,
      1500,
    ).then(() => (finished = true));
    await sleep(300);
    await issue(students[3]);
    assert.equal(finished, true, 'A emissão espera a mudança da secretaria.');
    await exclusive;
    console.log('OK: trava dividida entre alunos e exclusiva da secretaria.');

    // O contador continua exato com todos chegando no mesmo instante.
    await db.accessAttemptBucket.deleteMany();
    const same = await Promise.all(
      Array.from({ length: 40 }, () =>
        consumeAccessAttempt(db, 'issuance', students[0].accountId),
      ),
    );
    assert.equal(same.filter((decision) => decision.allowed).length, 10);
    await db.accessAttemptBucket.deleteMany();
    const everyone = await Promise.all(
      Array.from({ length: 150 }, (_, n) =>
        consumeAccessAttempt(db, 'issued-file', `ficticio-${n}`),
      ),
    );
    assert.equal(everyone.filter((decision) => decision.allowed).length, 120);
    assert.ok(
      everyone.every(
        (decision) =>
          decision.allowed ||
          (decision.retryAfter >= 1 && decision.retryAfter <= 60),
      ),
    );
    console.log(
      'OK: limites de 10 por aluno e 120 da escola continuam exatos.',
    );
  } finally {
    await env.close();
  }
}
main().catch(reportTestFailure);
