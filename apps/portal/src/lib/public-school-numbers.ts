import { getDb } from './db';

export type SchoolNumbers = {
  integrado: number;
  subsequente: number;
  total: number;
};
type Counts = { [Key in keyof SchoolNumbers]: bigint };

const CACHE_MS = 5000;
let cached: { at: number; value: SchoolNumbers } | null = null;
let pending: Promise<SchoolNumbers> | undefined;

// O total geral conta cada estudante uma vez, inclusive nos casos de dois vínculos.
export async function schoolNumbers(now = Date.now()): Promise<SchoolNumbers> {
  if (cached && now - cached.at < CACHE_MS) return cached.value;
  pending ??= getDb().$queryRaw<[Counts]>`
    SELECT
      COUNT(DISTINCT student_id) FILTER (WHERE mode = 'INTEGRADO') AS integrado,
      COUNT(DISTINCT student_id) FILTER (WHERE mode = 'SUBSEQUENTE') AS subsequente,
      COUNT(DISTINCT student_id) AS total
    FROM enrollments
    WHERE status <> 'ENDED'
      AND (status = 'ACTIVE' OR school_import_key LIKE 'school:%')`
    .then(([counts]) => {
      const value = {
        integrado: Number(counts.integrado),
        subsequente: Number(counts.subsequente),
        total: Number(counts.total),
      };
      cached = { at: now, value };
      return value;
    })
    .finally(() => {
      pending = undefined;
    });
  return pending;
}
