import { getDb } from './db';

export type SchoolNumbers = {
  integrado: number;
  subsequente: number;
  total: number;
  cursos: Record<'INTEGRADO' | 'SUBSEQUENTE', Record<string, number>>;
  atualizadoEm: string;
};

type Row = {
  mode: 'INTEGRADO' | 'SUBSEQUENTE';
  course: string;
  students: bigint;
};

const CACHE_MS = 5 * 60 * 1000;
let cached: { at: number; value: SchoolNumbers } | null = null;

// Somente totais agregados: nenhum dado pessoal sai daqui.
// Conta alunos distintos com vínculo não encerrado (ativo ou ainda não conferido).
export async function schoolNumbers(now = Date.now()): Promise<SchoolNumbers> {
  if (cached && now - cached.at < CACHE_MS) return cached.value;
  const rows = await getDb().$queryRaw<Row[]>`
    SELECT mode::text AS mode, course_label AS course,
           COUNT(DISTINCT student_id) AS students
    FROM enrollments
    WHERE status <> 'ENDED'
    GROUP BY mode, course_label`;
  const cursos: SchoolNumbers['cursos'] = { INTEGRADO: {}, SUBSEQUENTE: {} };
  for (const row of rows) cursos[row.mode][row.course] = Number(row.students);
  const sum = (values: Record<string, number>) =>
    Object.values(values).reduce((total, value) => total + value, 0);
  const integrado = sum(cursos.INTEGRADO);
  const subsequente = sum(cursos.SUBSEQUENTE);
  const value = {
    integrado,
    subsequente,
    total: integrado + subsequente,
    cursos,
    atualizadoEm: new Date(now).toISOString(),
  };
  cached = { at: now, value };
  return value;
}
