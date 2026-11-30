import { emailTransport } from '../src/lib/email-transport';
import { openMaintenanceDatabase } from './database-maintenance';
import { changeStaffAccess } from './staff-access';
import {
  parseTestEnvironment,
  reportTestFailure,
  TestEnvironmentError,
  verifyTestDatabase,
} from './test-environment';

async function main() {
  const expected = parseTestEnvironment(process.env);
  const transport = emailTransport();
  if (
    expected.database !== 'ete_test_fap' ||
    transport?.origin !== 'https://portal.ete.localhost:3444' ||
    process.env.EMAIL_TRANSPORT !== 'smtp' ||
    process.env.SMTP_HOST !== 'mail'
  )
    throw new TestEnvironmentError(
      'Configure a secretaria no laboratório FAP.',
    );
  await verifyTestDatabase(expected);
  const db = openMaintenanceDatabase(expected.url);
  // Conservar o endereço já usado pelos laboratórios existentes.
  const staff = [
    ...Array.from({ length: 9 }, (_, index) => {
      const number = String(index + 2).padStart(2, '0');
      return {
        email: `secretaria.fap${number}@example.invalid`,
        name: `Secretaria Fictícia FAP ${number}`,
      };
    }),
    {
      email: 'secretaria.fap@example.invalid',
      name: 'Secretaria Fictícia FAP',
    },
  ];
  try {
    for (const { email, name } of staff) {
      const account = await db.account.findUnique({ where: { email } });
      if (account?.status === 'active' && account.role === 'secretary')
        continue;
      await changeStaffAccess(
        db,
        {
          action: 'invite',
          email,
          name,
          reason: 'Preparação do laboratório da equipe',
        },
        {
          origin: transport.origin,
          send: (to, link) =>
            transport.send(
              to,
              'Convite da secretaria do laboratório',
              `<p><a href="${link}">Definir senha da secretaria</a></p>`,
            ),
        },
      );
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch(reportTestFailure);
