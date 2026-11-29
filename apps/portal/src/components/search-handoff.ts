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
