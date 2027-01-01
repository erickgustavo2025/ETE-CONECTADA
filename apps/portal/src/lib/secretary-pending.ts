import { administerStudents } from './student-administration';

// Contagens da página inicial da secretaria. Reaproveita a busca de alunos,
// com as mesmas regras de quem é aluno administrável e de cada situação.
export async function secretaryPending(actorId: string) {
  const total = async (status: string) =>
    (
      await administerStudents(actorId, {
        operation: 'search',
        query: '',
        mode: '',
        className: '',
        status,
        page: 1,
      })
    ).total;
  return {
    unconfirmed: await total('UNCONFIRMED'),
    registrationBlocked: await total('REGISTRATION_BLOCKED'),
    loginBlocked: await total('LOGIN_BLOCKED'),
    issuanceBlocked: await total('ISSUANCE_BLOCKED'),
  };
}
