import { calendarDay } from './course-calendar-input';

export const declarationValidityDays = 15;
export const declarationValidityNotice = `Documento válido por ${declarationValidityDays} dias a partir da emissão.`;

export type ExpirationReason = 'PRAZO' | 'MUDANCA_ETAPA' | 'ENCERRAMENTO';
export type Expiration = { day: string; reason: ExpirationReason };

export function declarationExpiration(
  issuedAt: Date,
  now: Date,
  academicChanges: Expiration[],
): Expiration | null {
  const issueDay = calendarDay(issuedAt);
  const [year, month, day] = issueDay.split('-').map(Number);
  const deadline = new Date(
    Date.UTC(year, month - 1, day + declarationValidityDays),
  );
  let first: Expiration = {
    day: deadline.toISOString().slice(0, 10),
    reason: 'PRAZO',
  };
  for (const change of academicChanges) {
    if (change.day <= first.day) first = change;
  }
  return first.day <= calendarDay(now) ? first : null;
}

export function expiryLabel(expiry: Expiration) {
  const reason = {
    PRAZO: `Completou ${declarationValidityDays} dias da emissão.`,
    MUDANCA_ETAPA: 'O aluno mudou de série ou módulo.',
    ENCERRAMENTO: 'A matrícula foi encerrada.',
  }[expiry.reason];
  return (
    'Venceu em ' + expiry.day.split('-').reverse().join('/') + '. ' + reason
  );
}
export function isExpiration(value: unknown): value is Expiration {
  if (
    !value ||
    typeof value !== 'object' ||
    !('reason' in value) ||
    !('day' in value)
  )
    return false;
  return (
    ['PRAZO', 'MUDANCA_ETAPA', 'ENCERRAMENTO'].includes(String(value.reason)) &&
    typeof value.day === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.day)
  );
}
