import { maintenanceMessage } from '../../../../shared/site-content/site-maintenance';
import { getDb } from './db';
import { RequestError } from './request-error';

// EC-151: manutenção do portal para os alunos. Mesmas regras da manutenção do
// site (EC-154): revisão vista (409), trava, eventos imutáveis com autoria.
const PORTAL_MAINTENANCE_LOCK = 774151;
const CACHE_MS = 5_000;

type State = { enabled: boolean; message: string };
let cached: { at: number; value: State } | null = null;

// Estado atual, guardado por poucos segundos: é consultado a cada página e
// serviço de aluno. Quem muda o estado limpa a memória no mesmo processo.
export async function portalMaintenanceState(now = Date.now()): Promise<State> {
  if (cached && now - cached.at < CACHE_MS) return cached.value;
  const row = await getDb().portalMaintenanceEvent.findFirst({
    orderBy: { revision: 'desc' },
    select: { enabled: true, message: true },
  });
  const value = row ?? { enabled: false, message: '' };
  cached = { at: now, value };
  return value;
}

export function clearPortalMaintenanceCache() {
  cached = null;
}

const initialState = {
  revision: 0,
  enabled: false,
  message: '',
  createdAt: null,
  createdBy: null,
};

export async function portalMaintenanceOperation(
  actorId: string,
  input: Record<string, unknown>,
) {
  const read = input.operation === 'read' && Object.keys(input).length === 1;
  const { revision, enabled } = input;
  const message =
    enabled === false && input.message === ''
      ? ''
      : maintenanceMessage(input.message);
  if (
    !read &&
    (input.operation !== 'set' ||
      Object.keys(input).length !== 4 ||
      typeof revision !== 'number' ||
      !Number.isSafeInteger(revision) ||
      revision < 0 ||
      typeof enabled !== 'boolean' ||
      message === null ||
      (!enabled && message !== ''))
  )
    throw new RequestError('Confira o estado e o aviso de manutenção.', 400);

  const result = await getDb().$transaction(async (tx) => {
    if (!read)
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(${PORTAL_MAINTENANCE_LOCK})::text`;
    const [actor] = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT a.id FROM accounts a
      LEFT JOIN students s ON s.id=a.student_id
      WHERE a.id=${actorId}::uuid AND a.role='secretary' AND a.status='active'
      AND NOT COALESCE(s.login_blocked,false) FOR SHARE OF a
    `;
    if (!actor) throw new RequestError('Acesso não autorizado.', 403);
    const history = await tx.portalMaintenanceEvent.findMany({
      orderBy: { revision: 'desc' },
      take: 20,
      include: { createdBy: { select: { staffName: true } } },
    });
    const current = history[0];
    if (!read && typeof revision === 'number' && typeof enabled === 'boolean') {
      if (revision !== (current?.revision ?? 0))
        throw new RequestError(
          'Outra pessoa alterou a manutenção do portal. Recarregue para continuar.',
          409,
        );
      // Reenviar o mesmo estado não cria evento.
      if (
        enabled !== (current?.enabled ?? false) ||
        message !== (current?.message ?? '')
      )
        history.unshift(
          await tx.portalMaintenanceEvent.create({
            data: {
              revision: revision + 1,
              enabled,
              message: message!,
              createdById: actor.id,
            },
            include: { createdBy: { select: { staffName: true } } },
          }),
        );
    }
    const events = history.slice(0, 20).map((event) => ({
      revision: event.revision,
      enabled: event.enabled,
      message: event.message,
      createdAt: event.createdAt.toISOString(),
      createdBy: event.createdBy.staffName,
    }));
    return { state: events[0] ?? initialState, events };
  });
  if (!read) clearPortalMaintenanceCache();
  return result;
}
