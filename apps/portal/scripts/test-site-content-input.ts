import assert from 'node:assert/strict';
import {
  initialSiteContent,
  parseSiteContent,
  siteContentLimits,
  SiteContentError,
} from '../../../shared/site-content/site-content';
import { escola, historia } from '../../site/content/escola';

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
console.log('OK: contrato do conteúdo do site valida nome e história.');
