import { notFound, redirect } from 'next/navigation';
import PortalHome from '@/components/portal-home';
import SecretaryHelp from '@/components/secretary-help';
import { declarationPortalEnabled } from '@/lib/declaration-documents';
import { currentSession } from '@/lib/session';

export const metadata = { title: 'Como fazer | ETE CONECTADA' };
export default async function SecretaryHelpPage() {
  if (!declarationPortalEnabled()) notFound();
  const session = await currentSession();
  if (!session) redirect('/login');
  if (session.role !== 'secretary') notFound();
  return (
    <PortalHome studentName={session.fullName} role={session.role} internalPage>
      <SecretaryHelp />
    </PortalHome>
  );
}
