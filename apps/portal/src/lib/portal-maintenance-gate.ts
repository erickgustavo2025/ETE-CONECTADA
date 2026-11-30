import { apiSecurityHeaders } from '../../../../shared/security-headers';
import { portalAccessEnabled } from './portal-access';
import { portalMaintenanceState } from './portal-maintenance';
import { currentSession } from './session';

// EC-151: serviços de aluno que param durante a manutenção do portal. As
// rotas da secretaria, as públicas e a verificação por QR continuam.
const studentServices =
  /^\/api\/(conta|declaracao|registration|password-reset)(\/|$)/;

// Páginas que continuam abertas: entrada (a secretaria precisa entrar),
// verificação pública por QR e a área da secretaria.
const openPages = /^\/(login|validar\/[^/]+|secretaria(\/.*)?)$/;

// Estado para a página. Se o banco não responder, o portal segue como antes.
export async function portalMaintenanceView(path: string) {
  // Com o portal fechado (produção ainda não liberada), nada consulta o banco:
  // os serviços de aluno já não funcionam e o test:production confere isso.
  if (!portalAccessEnabled()) return null;
  try {
    const state = await portalMaintenanceState();
    if (!state.enabled) return null;
    const session = await currentSession();
    const secretary = session?.role === 'secretary';
    return {
      message: state.message,
      secretary,
      blocked: !secretary && !openPages.test(path),
    };
  } catch {
    return null;
  }
}

// 503 para os serviços de aluno enquanto o portal está em manutenção.
export async function studentMaintenanceResponse(pathname: string) {
  if (!studentServices.test(pathname)) return null;
  const view = await portalMaintenanceView(pathname);
  if (!view || view.secretary) return null;
  return Response.json(
    { error: view.message, maintenance: true },
    {
      status: 503,
      headers: { ...apiSecurityHeaders, 'Retry-After': '300' },
    },
  );
}
