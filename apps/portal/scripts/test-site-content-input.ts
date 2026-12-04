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
  parseSchoolPoint,
  pointFromMapLink,
  readSchoolLocationResults,
} from '../src/lib/school-location-input';
import {
  initialProjects,
  projectLimits,
  projetos,
  publishedProjects,
} from '../../../shared/site-content/site-projects';
import {
  courseLimits,
  cursos,
  initialCourse,
  publishedCourses,
} from '../../../shared/site-content/site-courses';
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
assert.deepEqual(parseSchoolPoint(-8.123456789, -34.9), {
  latitude: '-8.1234568',
  longitude: '-34.9',
});
assert.equal(parseSchoolPoint('-90', '0'), null);
assert.equal(parseSchoolPoint('', '0'), null);
assert.deepEqual(
  pointFromMapLink(
    'https://www.openstreetmap.org/?mlat=-8.05&mlon=-34.9#map=16/-8/-34',
  ),
  { latitude: '-8.05', longitude: '-34.9' },
);
assert.deepEqual(
  pointFromMapLink('https://www.openstreetmap.org/#map=16/-8.05/-34.9'),
  { latitude: '-8.05', longitude: '-34.9' },
);
assert.deepEqual(
  pointFromMapLink(
    'https://www.google.com/maps/search/?api=1&query=-8.05%2C-34.9',
  ),
  { latitude: '-8.05', longitude: '-34.9' },
);
assert.equal(
  pointFromMapLink(
    'https://www.openstreetmap.org.example.invalid/?mlat=-8.05&mlon=-34.9',
  ),
  null,
);
assert.deepEqual(
  readSchoolLocationResults({
    results: [
      { lat: -8.05, lon: -34.9, formatted: 'Escola fictícia' },
      { lat: null, lon: -34.9, formatted: 'Inválido' },
    ],
  }),
  [{ latitude: '-8.05', longitude: '-34.9', label: 'Escola fictícia' }],
);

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

// EC-148: cursos editados por slug, com fotos da biblioteca.
const photo = '6f1c2d3e-4b5a-4c6d-8e7f-0123456789ab';
const adm = cursos[0];
const editedCourse = {
  ...initialCourse(adm),
  nome: '  Gestão   e negócios ',
  vagas: '',
  fotos: [photo.toUpperCase()],
};
const parsedCourses = parseSiteContent({
  ...valid,
  cursos: { [adm.slug]: editedCourse },
}).cursos!;
assert.deepEqual(Object.keys(parsedCourses), [adm.slug]);
assert.equal(parsedCourses[adm.slug].nome, 'Gestão e negócios');
assert.equal(parsedCourses[adm.slug].vagas, '');
assert.deepEqual(parsedCourses[adm.slug].fotos, [photo]);
// Sem edição: o site mostra o curso como está; vagas vazias somem.
const merged = publishedCourses(parsedCourses);
assert.equal(merged.length, cursos.length);
assert.equal(merged[0].nome, 'Gestão e negócios');
assert.equal(merged[0].vagas, undefined);
assert.deepEqual(merged[1], { ...cursos[1], fotos: [] });
assert.equal(parseSiteContent(valid).cursos, undefined);
const withCourse = (change: Record<string, unknown>, slug = adm.slug) => ({
  ...valid,
  cursos: { [slug]: { ...initialCourse(adm), ...change } },
});
for (const input of [
  { ...valid, cursos: [] },
  withCourse({}, 'curso-inventado'),
  withCourse({ extra: true }),
  withCourse({ nome: '' }),
  withCourse({ resumo: 'x'.repeat(courseLimits.resumo + 1) }),
  withCourse({ atuacao: null }),
  withCourse({ aprende: [] }),
  withCourse({ aprende: Array(courseLimits.aprende + 1).fill('Item') }),
  withCourse({ aprende: ['ok', 'linha\nquebrada'] }),
  withCourse({ fotos: [photo, photo.toUpperCase()] }),
  withCourse({
    fotos: Array.from({ length: courseLimits.fotos + 1 }, (_, i) =>
      photo.replace(/b$/, String(i)),
    ),
  }),
  withCourse({ fotos: ['../imagem.jpg'] }),
])
  assert.throws(
    () => parseSiteContent(input),
    (error) => error instanceof SiteContentError && error.field === 'cursos',
    JSON.stringify(input).slice(0, 120),
  );
console.log(
  'OK: cursos editados por slug, fotos e mescla com o texto do site.',
);

// EC-150: lista de projetos editada pela secretaria.
const projectList = initialProjects();
assert.equal(projectList.length, projetos.length);
assert.deepEqual(
  publishedProjects(undefined).map((p) => p.id),
  projetos.map((p) => p.id),
);
const newId = '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const projectsInput = [
  { ...projectList[0], visivel: false },
  {
    id: newId.toUpperCase(),
    titulo: '  Feira   de ciências ',
    modalidade: 'SUBSEQUENTE',
    cursos: 'Enfermagem',
    ano: '2026',
    resumo: 'Projeto fictício.',
    descricao: '',
    destaque: true,
    link: '',
    fotos: [photo],
    video: '',
    visivel: true,
  },
  {
    ...projectList[1],
    id: '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e',
    titulo: 'Projeto comum',
    descricao: 'Texto longo do projeto comum.',
    video: newId.replace(/d$/, 'f'),
  },
];
const parsedProjects = parseSiteContent({
  ...valid,
  projetos: projectsInput,
}).projetos!;
assert.equal(parsedProjects[1].id, newId);
assert.equal(parsedProjects[1].titulo, 'Feira de ciências');
const shown = publishedProjects(parsedProjects);
// Oculto some; destaque vem primeiro, mesmo cadastrado depois.
assert.deepEqual(
  shown.map((p) => p.titulo),
  ['Feira de ciências', 'Projeto comum'],
);
assert.equal(shown[0].link, undefined);
assert.equal(shown[0].descricao, undefined);
assert.equal(shown[1].descricao, 'Texto longo do projeto comum.');
assert.equal(shown[1].video, newId.replace(/d$/, 'f'));
assert.deepEqual(parseSiteContent({ ...valid, projetos: [] }).projetos, []);
const withProject = (change: Record<string, unknown>) => ({
  ...valid,
  projetos: [{ ...projectsInput[1], ...change }],
});
for (const input of [
  { ...valid, projetos: {} },
  {
    ...valid,
    projetos: Array(projectLimits.projetos + 1).fill(projectsInput[1]),
  },
  { ...valid, projetos: [projectsInput[1], projectsInput[1]] },
  withProject({ id: 'abc' }),
  withProject({ modalidade: 'TECNICO' }),
  withProject({ visivel: 'sim' }),
  withProject({ titulo: '' }),
  withProject({ ano: '26' }),
  withProject({ ano: '3026' }),
  withProject({ link: 'http://exemplo.com' }),
  withProject({ link: 'javascript:alert(1)' }),
  withProject({ resumo: 'x'.repeat(projectLimits.resumo + 1) }),
  withProject({ fotos: [photo, photo] }),
  withProject({ extra: 1 }),
  withProject({ destaque: 'sim' }),
  withProject({ video: '../video.mp4' }),
  withProject({ descricao: 'x'.repeat(projectLimits.descricao + 1) }),
])
  assert.throws(
    () => parseSiteContent(input),
    (error) => error instanceof SiteContentError && error.field === 'projetos',
    JSON.stringify(input).slice(0, 120),
  );
console.log(
  'OK: projetos com id, modalidade, ano, descrição, link https, destaque, fotos, vídeo e visibilidade.',
);

const logoId = '550e8400-e29b-41d4-a716-446655440000';
assert.deepEqual(
  parseSiteContent({
    ...valid,
    identityMedia: { siteLogo: logoId.toUpperCase() },
  }).identityMedia,
  { siteLogo: logoId },
);
for (const identityMedia of [
  { siteLogo: 'fora-da-biblioteca' },
  { desconhecido: logoId },
  [],
]) {
  assert.throws(
    () => parseSiteContent({ ...valid, identityMedia }),
    (error) =>
      error instanceof SiteContentError && error.field === 'identityMedia',
  );
}
console.log('OK: referências opcionais e tipos de campos da identidade.');

// Números da escola: opcionais, inteiros e dentro dos limites.
assert.deepEqual(
  parseSiteContent({ ...valid, numeros: { classrooms: 14, foundedYear: 2016 } })
    .numeros,
  { classrooms: 14, foundedYear: 2016 },
);
assert.equal(parseSiteContent(valid).numeros, undefined);
for (const numeros of [
  { classrooms: 0, foundedYear: 2016 },
  { classrooms: 12.5, foundedYear: 2016 },
  { classrooms: '12', foundedYear: 2016 },
  { classrooms: 12, foundedYear: 1899 },
  { classrooms: 12, foundedYear: new Date().getUTCFullYear() + 1 },
  { classrooms: 12 },
  { classrooms: 12, foundedYear: 2016, extra: 1 },
  null,
]) {
  assert.throws(
    () => parseSiteContent({ ...valid, numeros }),
    (error) => error instanceof SiteContentError && error.field === 'numeros',
  );
}
console.log('OK: números da escola (salas e inauguração) validados.');
