import { apiSecurityHeaders } from '../../../../shared/security-headers';
import { studentMaintenanceResponse } from './portal-maintenance-gate';

type ApiHandler = (request: Request) => Response | Promise<Response>;

// Normaliza o endereço antes do corpo, sem o buffer que o Proxy cria para uploads,
// e para os serviços de aluno durante a manutenção do portal (EC-151).
export function withApiCanonicalPath(handler: ApiHandler): ApiHandler {
  return async (request) => {
    const url = new URL(request.url);
    if (url.pathname.endsWith('/')) {
      const path = '/' + url.pathname.replace(/\/+$/, '').replace(/^\/+/, '');
      return new Response(null, {
        status: 308,
        headers: { ...apiSecurityHeaders, Location: path + url.search },
      });
    }
    // EC-151: serviços de aluno respondem 503 durante a manutenção do portal.
    const maintenance = await studentMaintenanceResponse(url.pathname);
    if (maintenance) return maintenance;
    return handler(request);
  };
}
