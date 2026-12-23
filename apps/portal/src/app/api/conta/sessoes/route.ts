import {
  accountChangeError,
  accountChangeFailure,
  finishAccountChange,
  readAccountChange,
} from '@/lib/account-change-http';
import { withApiCanonicalPath } from '@/lib/api-route';
import { findSessionRecord } from '@/lib/session-record';

export const runtime = 'nodejs';

// Encerra todas as sessões da própria conta, inclusive a deste aparelho.
async function handlePOST(request: Request) {
  try {
    const input = await readAccountChange(request, []);
    if ('response' in input) return input.response;
    const session = await findSessionRecord(input.db, input.sessionHash);
    if (!session)
      return accountChangeFailure('Entre novamente para continuar.', 401);
    await input.db.session.deleteMany({
      where: { accountId: session.accountId },
    });
    return finishAccountChange();
  } catch (error) {
    return accountChangeError(error, 'Confira os campos enviados.');
  }
}

export const POST = withApiCanonicalPath(handlePOST);
