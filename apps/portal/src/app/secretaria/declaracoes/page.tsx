import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import PortalHome from '@/components/portal-home';
import DocumentRegistry from '@/components/document-registry';
import { declarationPortalEnabled } from '@/lib/declaration-documents';
import { canManageDeclarations } from '@/lib/declaration-access';
import { currentSession } from '@/lib/session';

export const metadata = { title: 'Declarações dos alunos | ETE CONECTADA' };
export default async function SecretaryDeclarationsPage() {
  if (!declarationPortalEnabled()) notFound();
  const session = await currentSession();
  if (!session) redirect('/login');
  if (!canManageDeclarations(session.role)) notFound();
  return (
    <PortalHome studentName={session.fullName} role={session.role} internalPage>
      <div className="page-actions">
        <Link
          className="ete-button ete-button--secondary"
          href="/secretaria/declaracoes/modelo"
        >
          Configurar modelo
        </Link>
      </div>
      <DocumentRegistry />
    </PortalHome>
  );
}
