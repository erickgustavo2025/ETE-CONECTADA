import { apiSecurityHeaders } from '../../../../shared/security-headers';

export function normalizeCpf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cpf = value.replace(/\D/g, '');
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return null;
  for (let position = 9; position < 11; position++) {
    const sum = [...cpf.slice(0, position)].reduce(
      (total, digit, index) => total + Number(digit) * (position + 1 - index),
      0,
    );
    const check = (sum * 10) % 11;
    if (Number(cpf[position]) !== (check === 10 ? 0 : check)) return null;
  }
  return cpf;
}

export function normalizeSchoolRegistration(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const registration = value.trim();
  return /^\d{6,8}$/.test(registration) ? registration : null;
}

export function validBirthDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.valueOf()) &&
    date.toISOString().slice(0, 10) === value &&
    date <= new Date()
  );
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? email
    : null;
}

// Compara o nome inteiro; não usa primeiro nome, aproximação ou ordem pai/mãe.
export function normalizeParentName(value: unknown): string | null {
  if (
    typeof value !== 'string' ||
    value.length > 180 ||
    /[\p{Cc}\p{Cf}]/u.test(value)
  )
    return null;
  const name = value.trim().replace(/\s+/gu, ' ');
  if (
    !/^[\p{L}\p{M}][\p{L}\p{M}'’ -]*$/u.test(name) ||
    name.split(' ').length < 2 ||
    name.split(' ').some((word) => !/\p{L}/u.test(word))
  )
    return null;
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/’/g, "'")
    .toLowerCase();
}

export type RegisteredParentage = {
  parentOne: string | null;
  parentTwo: string | null;
  parentageSource: string | null;
};

export function matchesRegisteredParent(
  value: unknown,
  details: RegisteredParentage | null | undefined,
): boolean {
  const name = normalizeParentName(value);
  if (
    !name ||
    !details ||
    !['SCHOOL_RECORD', 'SECRETARY_CORRECTION'].includes(
      details.parentageSource ?? '',
    )
  )
    return false;
  return [details.parentOne, details.parentTwo].some(
    (parent) => normalizeParentName(parent) === name,
  );
}

// Qualquer nome guardado conta, inclusive autodeclarado: nesse caso a
// conferência continua exigida e continua falhando até a escola confirmar.
export function hasRegisteredParentage(
  details: RegisteredParentage | null | undefined,
): boolean {
  return [details?.parentOne, details?.parentTwo].some(
    (parent) => typeof parent === 'string' && parent.trim() !== '',
  );
}

// Decisão de 07/12/2026: sem filiação registrada, o primeiro acesso confere só
// matrícula e nascimento. Com filiação, o nome informado precisa bater.
export function satisfiesParentage(
  value: unknown,
  details: RegisteredParentage | null | undefined,
): boolean {
  if (!hasRegisteredParentage(details)) return true;
  return matchesRegisteredParent(value, details);
}

export function disabledResponse() {
  return Response.json(
    { error: 'Procure a Secretaria para obter ajuda com o primeiro acesso.' },
    { status: 503, headers: apiSecurityHeaders },
  );
}

export function databaseErrorResponse() {
  return Response.json(
    {
      error: 'Não foi possível acessar o banco agora. Tente novamente depois.',
    },
    { status: 503, headers: apiSecurityHeaders },
  );
}
