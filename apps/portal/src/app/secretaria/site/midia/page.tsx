import { notFound, redirect } from 'next/navigation';
import PortalHome from '@/components/portal-home';
import { declarationPortalEnabled } from '@/lib/declaration-documents';
import { currentSession } from '@/lib/session';
import MediaLibrary from './media-library';

export const metadata = { title: 'Imagens e vídeos do site | ETE CONECTADA' };

export default async function MediaLibraryPage() {
  if (!declarationPortalEnabled()) notFound();
  const session = await currentSession();
  if (!session) redirect('/login');
  if (session.role !== 'secretary') notFound();
  return (
    <PortalHome studentName={session.fullName} role={session.role} internalPage>
      <MediaLibrary />
    </PortalHome>
  );
}
