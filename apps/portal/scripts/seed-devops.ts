import {
  parseTestEnvironment,
  reportTestFailure,
  TestEnvironmentError,
  verifyTestDatabase,
} from './test-environment';
import { openMaintenanceDatabase } from './database-maintenance';

const turma = 'Turma DevOps';
const students = [
  [
    '9900301',
    '99999030106',
    '2008-01-15',
    'Lia Martins Prado',
    'Clara Martins Prado',
  ],
  [
    '9900302',
    '99999030297',
    '2008-02-21',
    'Davi Coelho Reis',
    'Renato Coelho Reis',
  ],
  [
    '9900303',
    '99999030378',
    '2008-03-09',
    'Nina Freitas Lobo',
    'Marta Freitas Lobo',
  ],
  [
    '9900304',
    '99999030459',
    '2008-04-17',
    'Theo Pires Neves',
    'Paulo Pires Neves',
  ],
  [
    '9900305',
    '99999030530',
    '2008-05-28',
    'Eva Nunes Paiva',
    'Lúcia Nunes Paiva',
  ],
  [
    '9900306',
    '99999030610',
    '2008-06-06',
    'Ivo Barros Mota',
    'César Barros Mota',
  ],
  [
    '9900307',
    '99999030700',
    '2008-07-24',
    'Luna Leal Torres',
    'Beatriz Leal Torres',
  ],
  [
    '9900308',
    '99999030882',
    '2008-08-13',
    'Ravi Vale Castro',
    'Daniel Vale Castro',
  ],
  [
    '9900309',
    '99999030963',
    '2008-09-30',
    'Mila Duarte Lima',
    'Ana Duarte Lima',
  ],
  [
    '9900310',
    '99999031005',
    '2008-10-11',
    'Noé Rocha Melo',
    'Bruno Rocha Melo',
  ],
] as const;

const subsequentStudents = [
  [
    '9900401',
    '99999040179',
    '2005-02-01',
    'Ana Fictício Fap',
    'Responsável Fictício Fap',
  ],
  [
    '9900402',
    '99999040250',
    '2005-02-02',
    'Bruno Fictício Fap',
    'Responsável Fictício Fap',
  ],
  [
    '9900403',
    '99999040330',
    '2005-02-03',
    'Célia Fictício Fap',
    'Responsável Fictício Fap',
  ],
  [
    '9900404',
    '99999040411',
    '2005-02-04',
    'Davi Fictício Fap',
    'Responsável Fictício Fap',
  ],
  [
    '9900405',
    '99999040500',
    '2005-02-05',
    'Eva Fictício Fap',
    'Responsável Fictício Fap',
  ],
  [
    '9900406',
    '99999040683',
    '2005-02-06',
    'Fábio Fictício Fap',
    'Responsável Fictício Fap',
  ],
  [
    '9900407',
    '99999040764',
    '2005-02-07',
    'Giovana Fictício Fap',
    'Responsável Fictício Fap',
  ],
  [
    '9900408',
    '99999040845',
    '2005-02-08',
    'Hugo Fictício Fap',
    'Responsável Fictício Fap',
  ],
  [
    '9900409',
    '99999040926',
    '2005-02-09',
    'Íris Fictício Fap',
    'Responsável Fictício Fap',
  ],
  [
    '9900410',
    '99999041060',
    '2005-02-10',
    'João Fictício Fap',
    'Responsável Fictício Fap',
  ],
] as const;

async function main() {
  const expected = parseTestEnvironment(process.env);
  await verifyTestDatabase(expected);
  const fap = expected.database === 'ete_test_fap';
  const enrollments = [
    ...students.map((student) => ({ student, mode: 'INTEGRADO' as const })),
    ...(fap
      ? subsequentStudents.map((student) => ({
          student,
          mode: 'SUBSEQUENTE' as const,
        }))
      : []),
  ];
  const db = openMaintenanceDatabase(expected.url);
  try {
    await db.$transaction(
      async (tx) => {
        for (const { student, mode } of enrollments) {
          const [schoolRegistration, cpf, birth, fullName, parentOne] = student;
          const integrated = mode === 'INTEGRADO';
          const importSourceId = `demo:devops:${schoolRegistration}`;
          const birthDate = new Date(`${birth}T00:00:00Z`);
          const existing = await tx.student.findUnique({
            where: { schoolRegistration },
            include: {
              details: true,
              enrollments: { where: { importSourceId } },
            },
          });
          if (existing) {
            if (
              existing.importSourceId !== importSourceId ||
              existing.cpf !== cpf ||
              existing.fullName !== fullName ||
              existing.birthDate.getTime() !== birthDate.getTime() ||
              existing.details?.parentOne !== parentOne ||
              existing.details.parentageSource !== 'SCHOOL_RECORD' ||
              existing.enrollments.length !== 1
            )
              throw new TestEnvironmentError(
                'Há um cadastro diferente da fixture. A turma foi cancelada sem alterações.',
              );
            continue;
          }
          await tx.student.create({
            data: {
              schoolRegistration,
              importSourceId,
              cpf,
              fullName,
              birthDate,
              registrationAllowed: true,
              details: {
                create: { parentOne, parentageSource: 'SCHOOL_RECORD' },
              },
              enrollments: {
                create: {
                  importSourceId,
                  mode,
                  className: integrated ? turma : 'Turma DevOps Subsequente',
                  courseLabel: 'DS',
                  grade: integrated ? 2 : null,
                  moduleNumber: integrated ? null : 1,
                  status: 'ACTIVE',
                  periodLabel: integrated ? '2026' : '2026.2',
                  validFrom: new Date(integrated ? '2026-01-01' : '2026-07-01'),
                  validUntil: new Date('2099-12-31T00:00:00Z'),
                  reviewedAt: new Date(),
                },
              },
            },
          });
        }
      },
      { timeout: 30_000 },
    );
    console.log(
      fap
        ? 'FAP preparado com 10 matrículas fictícias do Integrado e 10 do Subsequente.'
        : 'Turma DevOps preparada com 10 matrículas sintéticas.',
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch(reportTestFailure);
