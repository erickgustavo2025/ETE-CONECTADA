import { notFound, redirect } from 'next/navigation';
import PortalHome from '@/components/portal-home';
import { canManageDeclarations } from '@/lib/declaration-access';
import { declarationPortalEnabled } from '@/lib/declaration-configuration';
import { currentSession } from '@/lib/session';
import DeclarationModelEditor from './model-editor';

export const metadata = {
  title: 'Configurar modelo de declaração | ETE Conectada',
};

export default async function DeclarationModelPage() {
  if (!declarationPortalEnabled()) notFound();
  const session = await currentSession();
  if (!session) redirect('/login');
  if (!canManageDeclarations(session.role)) notFound();
  return (
    <PortalHome studentName={session.fullName} role={session.role} internalPage>
      <DeclarationModelEditor />
    </PortalHome>
  );
}
