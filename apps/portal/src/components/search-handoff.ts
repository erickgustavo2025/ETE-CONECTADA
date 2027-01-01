// Leva uma busca de uma tela da secretaria para outra (ex.: busca rápida da
// página inicial → Alunos). Fica só na memória da aba: nome e matrícula nunca
// vão para a URL nem para o armazenamento do navegador.
type Target = 'alunos' | 'declaracoes';
let pending: { target: Target; query: string } | null = null;

export function handOffSearch(target: Target, query: string) {
  pending = { target, query: query.trim().slice(0, 180) };
}

export function takeHandedSearch(target: Target) {
  if (pending?.target !== target) return null;
  const query = pending.query;
  pending = null;
  return query.length >= 2 ? query : null;
}

// Abre uma turma na tela de Alunos (ex.: depois da importação).
export type HandedClass = {
  mode: 'INTEGRADO' | 'SUBSEQUENTE';
  className: string;
  periodLabel: string | null;
  courseLabel: string;
};
let pendingClass: HandedClass | null = null;

export function handOffClass(target: HandedClass) {
  pendingClass = target;
}

export function takeHandedClass() {
  const target = pendingClass;
  pendingClass = null;
  return target;
}

// Abre a lista de Alunos já filtrada por uma situação (ex.: a conferir).
export type HandedStatus =
  'UNCONFIRMED' | 'REGISTRATION_BLOCKED' | 'LOGIN_BLOCKED' | 'ISSUANCE_BLOCKED';
let pendingStatus: HandedStatus | null = null;

export function handOffStatus(status: HandedStatus) {
  pendingStatus = status;
}

export function takeHandedStatus() {
  const status = pendingStatus;
  pendingStatus = null;
  return status;
}
