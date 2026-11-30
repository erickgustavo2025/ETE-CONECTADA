import {
  estrutura,
  initialSpace,
  visibleSpaces,
} from '../../../shared/site-content/site-spaces';
import {
  contactLinks,
  contactMap,
  initialSiteContact,
} from '../../../shared/site-content/site-contact';
import assert from 'node:assert/strict';
import {
  initialHero,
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
const patron = {
  biography: 'Biografia fictícia.',
  alt: 'Retrato fictício',
  caption: '',
};
const timeline = [
  { date: 'Hoje', title: 'Segundo marco', description: 'Descrição fictícia.' },
  {
    date: '29/11/2026',
    title: 'Primeiro marco',
    description: 'Descrição fictícia.',
  },
];
assert.deepEqual(parseSiteContent({ ...valid, patron, timeline }), {
  ...valid,
  patron,
  timeline,
});
assert.deepEqual(parseSiteContent({ ...valid, timeline: [] }).timeline, []);
assert.throws(
  () => parseSiteContent({ ...valid, patron: { ...patron, alt: '' } }),
  SiteContentError,
);
assert.throws(
  () =>
    parseSiteContent({ ...valid, timeline: [{ ...timeline[0], date: '' }] }),
  SiteContentError,
);
console.log(
  'OK: contrato do conteúdo do site valida história, patrono e ordem dos marcos.',
);

const contact = {
  ...initialSiteContact,
  postalCode: '54320230',
  email: 'secretaria+teste@example.invalid',
};
const parsedContact = parseSiteContent({ ...valid, contact }).contact!;
assert.equal(parsedContact.postalCode, '54320-230');
assert.equal(
  new URL(contactMap(parsedContact).mapSrc).searchParams.get('marker'),
  '-8.1399278,-34.9460059',
);
assert.ok(
  contactLinks(parsedContact).some(
    ({ href }) => href === 'https://wa.me/5581984945485',
  ),
);
assert.ok(
  contactLinks(parsedContact).some(
    ({ href }) => href === 'mailto:secretaria+teste@example.invalid',
  ),
);
for (const fields of [
  { latitude: '86' },
  { longitude: '181' },
  { latitude: '0x10' },
  { postalCode: '54320' },
  { whatsapp: '5581984945485' },
  { routeUrl: 'javascript:alert(1)' },
  { routeUrl: 'https://user:password@example.invalid' },
  { socialUrl: 'https://example.invalid' },
  { email: 'teste@example.invalid?cc=other' },
]) {
  assert.throws(
    () => parseSiteContent({ ...valid, contact: { ...contact, ...fields } }),
    (error) => error instanceof SiteContentError && error.field === 'contact',
  );
}
console.log('OK: endereço, coordenadas, contato e links do site.');

assert.deepEqual(
  parseSiteContent({ ...valid, hero: initialHero }).hero,
  initialHero,
);
for (const headline of [' ', 'x'.repeat(37), 'linha\nquebrada']) {
  assert.throws(
    () => parseSiteContent({ ...valid, hero: { ...initialHero, headline } }),
    (error) => error instanceof SiteContentError && error.field === 'hero',
  );
}
console.log(
  'OK: textos da abertura são validados e versões antigas continuam legíveis.',
);

const currentSpace = estrutura.find((space) => space.slug === 'espaco-cria')!;
const edit = {
  ...initialSpace(currentSpace),
  nome: 'Laboratório de teste',
  capacidade: '0024',
};
const spaceContent = parseSiteContent({
  ...valid,
  spaces: { 'espaco-cria': edit },
});
assert.equal(spaceContent.spaces?.['espaco-cria'].capacidade, '24');
assert.equal(
  visibleSpaces(spaceContent.spaces).find(
    (space) => space.slug === 'espaco-cria',
  )?.nome,
  edit.nome,
);
assert.ok(
  !visibleSpaces({ 'espaco-cria': { ...edit, visivel: false } }).some(
    (space) => space.slug === 'espaco-cria',
  ),
);
for (const spaces of [
  { inexistente: edit },
  { 'espaco-cria': { ...edit, capacidade: '-4' } },
  { 'espaco-cria': { ...edit, visivel: 'false' } },
  { 'espaco-cria': { ...edit, destaques: ['x'.repeat(121)] } },
]) {
  assert.throws(
    () => parseSiteContent({ ...valid, spaces }),
    (error) => error instanceof SiteContentError && error.field === 'spaces',
  );
}
console.log(
  'OK: edição e visibilidade dos espaços são validadas sem alterar a referência original.',
);
