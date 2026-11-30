import assert from 'node:assert/strict';
import {
  courseCatalogue,
  initialCourses,
  initialSiteContent,
  parseSiteContent,
  siteContentLimits,
  SiteContentError,
} from '../../../shared/site-content/site-content';
import { cursos, escola, historia } from '../../site/content/escola';

// A versão inicial do painel é o texto que o site já publica.
assert.equal(initialSiteContent.schoolName, escola.nome);
assert.deepEqual(initialSiteContent.history, historia);
assert.deepEqual(parseSiteContent(initialSiteContent), initialSiteContent);

assert.deepEqual(
  parseSiteContent({
    schemaVersion: 1,
    schoolName: '  ETE   Teste  ',
    history: ['  Um   parágrafo. '],
  }),
  { schemaVersion: 1, schoolName: 'ETE Teste', history: ['Um parágrafo.'] },
);

const valid = {
  schemaVersion: 1,
  schoolName: 'ETE Teste',
  history: ['Texto.'],
};
const rejected: Array<[unknown, SiteContentError['field']]> = [
  [null, 'content'],
  [[], 'content'],
  [{ ...valid, schemaVersion: 2 }, 'content'],
  [{ ...valid, extra: true }, 'content'],
  [{ ...valid, schoolName: 'AB' }, 'schoolName'],
  [
    { ...valid, schoolName: 'A'.repeat(siteContentLimits.schoolName.max + 1) },
    'schoolName',
  ],
  [{ ...valid, schoolName: 'ETE\u0000' }, 'schoolName'],
  [{ ...valid, schoolName: 42 }, 'schoolName'],
  [{ ...valid, history: [] }, 'history'],
  [{ ...valid, history: 'Texto.' }, 'history'],
  [{ ...valid, history: ['   '] }, 'history'],
  [{ ...valid, history: ['linha\nquebrada'] }, 'history'],
  [{ ...valid, history: [7] }, 'history'],
  [
    { ...valid, history: ['x'.repeat(siteContentLimits.paragraph.max + 1)] },
    'history',
  ],
  [
    {
      ...valid,
      history: Array(siteContentLimits.paragraphs.max + 1).fill('x'),
    },
    'history',
  ],
];
for (const [input, field] of rejected)
  assert.throws(
    () => parseSiteContent(input),
    (error) => error instanceof SiteContentError && error.field === field,
    JSON.stringify(input)?.slice(0, 80),
  );
// Cursos (EC-148): o valor inicial é o que o site já mostra.
assert.deepEqual(
  initialCourses,
  cursos.map((c) => ({
    slug: c.slug,
    name: c.nome,
    summary: c.resumo,
    shift: c.turno,
    schedule: c.horario,
    duration: c.duracao,
    seats: c.vagas ?? null,
    learn: c.aprende,
    careers: c.atuacao,
    photos: [],
  })),
);
assert.deepEqual(
  courseCatalogue.map((c) => c.slug),
  cursos.map((c) => c.slug),
);
const withCourses = { ...valid, courses: initialCourses };
assert.deepEqual(parseSiteContent(withCourses).courses, initialCourses);
// Versão publicada antes da EC-148 continua válida, sem cursos.
assert.equal(parseSiteContent(valid).courses, undefined);
const photo = '6f1c2d3e-4b5a-4c6d-8e7f-0123456789ab';
const edited: Array<Record<string, unknown>> = structuredClone(initialCourses);
edited[0] = {
  ...edited[0],
  name: '  Gestão   e negócios ',
  seats: '',
  photos: [photo.toUpperCase()],
};
const parsedCourse = parseSiteContent({ ...valid, courses: edited })
  .courses![0];
assert.equal(parsedCourse.name, 'Gestão e negócios');
assert.equal(parsedCourse.seats, null);
assert.deepEqual(parsedCourse.photos, [photo]);
const course = (change: Record<string, unknown>, index = 0) => {
  const list: unknown[] = structuredClone(initialCourses);
  list[index] = { ...(list[index] as object), ...change };
  return { ...valid, courses: list };
};
const badCourses: unknown[] = [
  { ...valid, courses: initialCourses.slice(0, 4) },
  { ...valid, courses: [...initialCourses].reverse() },
  { ...valid, courses: 'todos' },
  course({ slug: 'outro-curso' }),
  course({ extra: true }),
  course({ name: 'AB' }),
  course({ summary: 'curto' }),
  course({ careers: null }),
  course({ shift: 'x'.repeat(41) }),
  course({ learn: [] }),
  course({ learn: Array(9).fill('Item válido') }),
  course({ learn: ['ok', 'linha\nquebrada'] }),
  course({ photos: [photo, photo] }),
  course({
    photos: Array(7)
      .fill(0)
      .map((_, i) => photo.slice(0, -1) + i),
  }),
  course({ photos: ['../imagem.jpg'] }),
  course({ seats: 7 }, 4),
];
for (const input of badCourses)
  assert.throws(
    () => parseSiteContent(input),
    (error) => error instanceof SiteContentError && error.field === 'courses',
    JSON.stringify(input)?.slice(0, 120),
  );
console.log(
  'OK: contrato do conteúdo do site valida nome, história e os cinco cursos.',
);
