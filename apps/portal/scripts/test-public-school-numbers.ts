import assert from 'node:assert/strict';
import { schoolNumbers } from '../src/lib/public-school-numbers';
import { syntheticEnrollmentValidity } from './enrollment-fixture';
import { openTestEnvironment, reportTestFailure } from './test-environment';

async function main() {
  const env = await openTestEnvironment();
  try {
    const active = syntheticEnrollmentValidity();
    const student = await env.db.student.create({
      data: {
        birthDate: new Date('2008-01-01'),
        fullName: 'Aluna fictícia das estatísticas',
      },
    });
    const other = await env.db.student.create({
      data: {
        birthDate: new Date('2008-01-01'),
        fullName: 'Aluno fictício das estatísticas',
      },
    });
    await env.db.enrollment.createMany({
      data: [
        {
          ...active,
          studentId: student.id,
          mode: 'INTEGRADO',
          grade: 1,
          courseLabel: 'ADM',
          className: 'TADM1IN-C',
        },
        {
          ...active,
          studentId: student.id,
          mode: 'INTEGRADO',
          grade: 1,
          courseLabel: 'DS',
          className: 'TDS1IN-C',
        },
        {
          ...active,
          studentId: student.id,
          mode: 'SUBSEQUENTE',
          moduleNumber: 1,
          periodLabel: '2026.2',
          courseLabel: 'ENF',
          className: 'STENFN1U',
        },
        {
          ...active,
          studentId: other.id,
          mode: 'INTEGRADO',
          grade: 1,
          courseLabel: 'DS',
          className: 'TDS1IN-C',
          status: 'ENDED',
        },
        {
          ...active,
          studentId: other.id,
          mode: 'SUBSEQUENTE',
          moduleNumber: 1,
          periodLabel: '2026.2',
          courseLabel: 'ENF',
          className: 'STENFN1U',
          status: 'UNCONFIRMED',
          schoolImportKey: 'school:fixture:0000001',
        },
      ],
    });
    assert.deepEqual(await schoolNumbers(), {
      integrado: 1,
      subsequente: 2,
      total: 2,
    });
    console.log(
      'OK: totais públicos incluem matrículas de lista escolar, excluem vínculos encerrados e deduplicam alunos.',
    );
  } finally {
    await env.close();
  }
}

main().catch(reportTestFailure);
