import { maintenanceMessage } from '../../../../shared/site-content/site-maintenance';
import { getDb } from './db';
import { RequestError } from './request-error';

const initialState = {
  revision: 0,
  enabled: false,
  message: '',
  createdAt: null,
  createdBy: null,
};

export async function publicSiteMaintenance() {
  const row = await getDb().siteMaintenanceEvent.findFirst({
    orderBy: { revision: 'desc' },
    select: { enabled: true, message: true },
  });
  return row ?? { enabled: false, message: '' };
}

export async function siteMaintenanceOperation(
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

  return getDb().$transaction(async (tx) => {
    if (!read) await tx.$queryRaw`SELECT pg_advisory_xact_lock(774154)::text`;
    const [actor] = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT a.id FROM accounts a
      LEFT JOIN students s ON s.id=a.student_id
      WHERE a.id=${actorId}::uuid AND a.role='secretary' AND a.status='active'
      AND NOT COALESCE(s.login_blocked,false) FOR SHARE OF a
    `;
    if (!actor) throw new RequestError('Acesso não autorizado.', 403);

    const history = await tx.siteMaintenanceEvent.findMany({
      orderBy: { revision: 'desc' },
      take: 20,
      include: { createdBy: { select: { staffName: true } } },
    });
    const current = history[0];
    if (
      !read &&
      typeof revision === 'number' &&
      typeof enabled === 'boolean' &&
      message !== null
    ) {
      if (revision !== (current?.revision ?? 0))
        throw new RequestError(
          'Outra pessoa alterou a manutenção. Recarregue para continuar.',
          409,
        );
      if (
        enabled !== (current?.enabled ?? false) ||
        message !== (current?.message ?? '')
      ) {
        history.unshift(
          await tx.siteMaintenanceEvent.create({
            data: {
              revision: revision + 1,
              enabled,
              message,
              createdById: actor.id,
            },
            include: { createdBy: { select: { staffName: true } } },
          }),
        );
      }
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
}
