import { notFound, redirect } from 'next/navigation';
import PortalHome from '@/components/portal-home';
import { portalAccessEnabled } from '@/lib/portal-access';
import { currentSession } from '@/lib/session';
import ProjectsEditor from './projects-editor';

export const metadata = { title: 'Projetos do site | ETE CONECTADA' };

export default async function ProjectsEditorPage() {
  if (!portalAccessEnabled()) notFound();
  const session = await currentSession();
  if (!session) redirect('/login');
  if (session.role !== 'secretary') notFound();
  return (
    <PortalHome studentName={session.fullName} role={session.role} internalPage>
      <ProjectsEditor />
    </PortalHome>
  );
}
