import { calendarDay } from './course-calendar-input';
import type { Prisma } from '../generated/prisma/client';
import { academicInclude, plannedAcademicChange } from './school-academic';
import {
  declarationExpiration,
  type ExpirationReason,
} from './declaration-expiration';

export const validitySelect = {
  createdAt: true,
  snapshot: true,
  enrollment: {
    include: {
      ...academicInclude,
      academicEvents: {
        where: {
          kind: { in: ['END', 'REOPEN', 'PROGRESSION', 'REPEAT', 'TRANSFER'] },
        },
        select: {
          id: true,
          kind: true,
          createdAt: true,
          effectiveOn: true,
          beforeState: true,
          afterState: true,
        },
      },
    },
  },
} satisfies Prisma.DeclarationDocumentSelect;

type RecordWithValidity = Prisma.DeclarationDocumentGetPayload<{
  select: typeof validitySelect;
}>;
function fields(value: Prisma.JsonValue) {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value
    : {};
}
export function documentExpiration(
  record: RecordWithValidity,
  now = new Date(),
) {
  const school = record.enrollment;
  const snapshot = fields(record.snapshot);
  const key = snapshot.mode === 'INTEGRADO' ? 'grade' : 'moduleNumber';
  const stage = snapshot[key];
  const changes: { day: string; reason: ExpirationReason }[] = [];
  const correctedClosures = new Set(
    school.academicEvents
      .filter(
        (e) =>
          e.kind === 'REOPEN' &&
          e.effectiveOn.toISOString().slice(0, 10) <= calendarDay(now),
      )
      .map((e) => fields(e.afterState).correctsEventId),
  );
  for (const event of school.academicEvents) {
    if (event.createdAt < record.createdAt) continue;
    const day = event.effectiveOn.toISOString().slice(0, 10);
    if (event.kind === 'END' && !correctedClosures.has(event.id))
      changes.push({ day, reason: 'ENCERRAMENTO' });
    else if (
      typeof stage === 'number' &&
      typeof fields(event.afterState)[key] === 'number' &&
      fields(event.beforeState)[key] === stage &&
      fields(event.afterState)[key] !== stage
    )
      changes.push({ day, reason: 'MUDANCA_ETAPA' });
  }
  if (
    school.status === 'ENDED' &&
    !changes.some((c) => c.reason === 'ENCERRAMENTO')
  )
    changes.push({
      day: calendarDay(school.reviewedAt ?? now),
      reason: 'ENCERRAMENTO',
    });
  if (
    typeof stage === 'number' &&
    school[key] !== null &&
    school.validFrom &&
    school[key] !== stage
  )
    changes.push({
      day: school.validFrom.toISOString().slice(0, 10),
      reason: 'MUDANCA_ETAPA',
    });
  const projected =
    typeof stage === 'number' && school[key] === stage
      ? plannedAcademicChange(school, now)
      : null;
  if (projected?.kind === 'advance' && school[key] === stage)
    changes.push({ day: projected.next.effectiveOn, reason: 'MUDANCA_ETAPA' });
  return declarationExpiration(record.createdAt, now, changes);
}

export function documentStanding(
  row: RecordWithValidity & {
    status: string;
    terminalActions: { action: string }[];
  },
  now = new Date(),
) {
  const action = row.terminalActions[0]?.action;
  const expiry =
    !action && row.status === 'ISSUED' ? documentExpiration(row, now) : null;
  return {
    state: action ?? (expiry ? 'EXPIRED' : row.status),
    ...(expiry ? { expiry } : {}),
  };
}
