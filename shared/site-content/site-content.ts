// Contrato do conteúdo editável do site (EC-139). O portal guarda e publica;
// o site só lê a versão publicada. Nome, história e, desde a EC-148, cursos.
export type SiteContent = {
  schemaVersion: 1;
  schoolName: string;
  history: string[];
  // Ausente nas versões anteriores à EC-148: o site usa os cursos próprios.
  courses?: SiteCourse[];
};

// Os cinco cursos da escola. A identidade (slug, sigla e modalidade) é fixa;
// a secretaria edita o texto e escolhe fotos da biblioteca (EC-142).
export const courseCatalogue = [
  { slug: 'integrado-administracao', code: 'ADM', mode: 'INTEGRADO' },
  {
    slug: 'integrado-desenvolvimento-de-sistemas',
    code: 'DS',
    mode: 'INTEGRADO',
  },
  { slug: 'subsequente-administracao', code: 'ADM', mode: 'SUBSEQUENTE' },
  {
    slug: 'subsequente-desenvolvimento-de-sistemas',
    code: 'DS',
    mode: 'SUBSEQUENTE',
  },
  { slug: 'subsequente-enfermagem', code: 'ENF', mode: 'SUBSEQUENTE' },
] as const;

export type SiteCourse = {
  slug: (typeof courseCatalogue)[number]['slug'];
  name: string;
  summary: string;
  shift: string;
  schedule: string;
  duration: string;
  seats: string | null;
  learn: string[];
  careers: string;
  // Ids da biblioteca de imagens e vídeos, na ordem em que aparecem.
  photos: string[];
};

export const courseLimits = {
  name: { min: 3, max: 80 },
  summary: { min: 10, max: 300 },
  shift: { min: 3, max: 40 },
  schedule: { min: 3, max: 120 },
  duration: { min: 3, max: 120 },
  seats: { min: 3, max: 120 },
  learnItem: { min: 3, max: 160 },
  learn: { min: 1, max: 8 },
  careers: { min: 10, max: 400 },
  photos: { max: 6 },
} as const;

export const siteContentLimits = {
  schoolName: { min: 3, max: 120 },
  paragraph: { min: 1, max: 1200 },
  paragraphs: { min: 1, max: 8 },
} as const;

export class SiteContentError extends Error {
  constructor(
    message: string,
    readonly field: 'schoolName' | 'history' | 'courses' | 'content',
  ) {
    super(message);
  }
}

// Junta espaços repetidos e recusa caracteres de controle: cada parágrafo é
// um item da lista, sem quebras de linha internas.
function text(value: unknown) {
  if (typeof value !== 'string' || /\p{Cc}/u.test(value)) return null;
  return value.trim().replace(/\s+/g, ' ');
}

export function parseSiteContent(value: unknown): SiteContent {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new SiteContentError('Envie o conteúdo do site.', 'content');
  const input = value as Record<string, unknown>;
  const keys = Object.keys(input);
  if (
    keys.some(
      (k) => !['schemaVersion', 'schoolName', 'history', 'courses'].includes(k),
    ) ||
    input.schemaVersion !== 1
  )
    throw new SiteContentError('Confira os campos enviados.', 'content');
  const schoolName = text(input.schoolName);
  const { schoolName: n, paragraph: p, paragraphs: ps } = siteContentLimits;
  if (!schoolName || schoolName.length < n.min || schoolName.length > n.max)
    throw new SiteContentError(
      `Informe o nome da escola com ${n.min} a ${n.max} caracteres.`,
      'schoolName',
    );
  if (
    !Array.isArray(input.history) ||
    input.history.length < ps.min ||
    input.history.length > ps.max
  )
    throw new SiteContentError(
      `A história precisa ter de ${ps.min} a ${ps.max} parágrafos.`,
      'history',
    );
  const history = input.history.map(text);
  history.forEach((paragraph, index) => {
    if (!paragraph || paragraph.length > p.max)
      throw new SiteContentError(
        `Confira o parágrafo ${index + 1} da história (até ${p.max} caracteres).`,
        'history',
      );
  });
  const result: SiteContent = {
    schemaVersion: 1,
    schoolName,
    history: history as string[],
  };
  if (input.courses !== undefined) result.courses = parseCourses(input.courses);
  return result;
}

const mediaId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const courseKeys = [
  'slug',
  'name',
  'summary',
  'shift',
  'schedule',
  'duration',
  'seats',
  'learn',
  'careers',
  'photos',
];
const courseLabels = {
  name: 'o nome',
  summary: 'o resumo',
  shift: 'o turno',
  schedule: 'o horário',
  duration: 'a duração',
  seats: 'as vagas',
  careers: 'onde atuar',
} as const;

// Os cinco cursos, na ordem do catálogo, sem campos a mais.
function parseCourses(value: unknown): SiteCourse[] {
  const fail = (message: string) => new SiteContentError(message, 'courses');
  if (!Array.isArray(value) || value.length !== courseCatalogue.length)
    throw fail('Envie os cinco cursos da escola.');
  return value.map((raw, index) => {
    const base = courseCatalogue[index];
    if (
      typeof raw !== 'object' ||
      raw === null ||
      Array.isArray(raw) ||
      Object.keys(raw).some((k) => !courseKeys.includes(k)) ||
      (raw as { slug?: unknown }).slug !== base.slug
    )
      throw fail('Confira os cursos enviados.');
    const c = raw as Record<string, unknown>;
    const label = `${base.code} ${base.mode === 'INTEGRADO' ? 'Integrado' : 'Subsequente'}`;
    const field = (key: keyof typeof courseLabels, optional = false) => {
      if (optional && (c[key] === null || c[key] === '')) return null;
      const clean = text(c[key]);
      const { min, max } = courseLimits[key];
      if (!clean || clean.length < min || clean.length > max)
        throw fail(
          `Confira ${courseLabels[key]} de ${label} (${min} a ${max} caracteres).`,
        );
      return clean;
    };
    const { learn: ls, learnItem: li, photos: ps } = courseLimits;
    if (
      !Array.isArray(c.learn) ||
      c.learn.length < ls.min ||
      c.learn.length > ls.max
    )
      throw fail(
        `${label}: o que se aprende precisa ter de ${ls.min} a ${ls.max} itens.`,
      );
    const learn = c.learn.map((item, i) => {
      const clean = text(item);
      if (!clean || clean.length < li.min || clean.length > li.max)
        throw fail(
          `${label}: confira o item ${i + 1} do que se aprende (${li.min} a ${li.max} caracteres).`,
        );
      return clean;
    });
    if (
      !Array.isArray(c.photos) ||
      c.photos.length > ps.max ||
      c.photos.some((id) => typeof id !== 'string' || !mediaId.test(id)) ||
      new Set(c.photos).size !== c.photos.length
    )
      throw fail(`${label}: escolha até ${ps.max} fotos diferentes.`);
    return {
      slug: base.slug,
      name: field('name')!,
      summary: field('summary')!,
      shift: field('shift')!,
      schedule: field('schedule')!,
      duration: field('duration')!,
      seats: field('seats', true),
      learn,
      careers: field('careers')!,
      photos: (c.photos as string[]).map((id) => id.toLowerCase()),
    };
  });
}

// Versão inicial: o texto que o site já publica em apps/site/content/escola.ts.
// O teste test-site-content-input garante que as duas cópias continuam iguais.
export const initialSiteContent: SiteContent = {
  schemaVersion: 1,
  schoolName: 'ETE Advogado José David Gil Rodrigues',
  history: [
    'A ETE Advogado José David Gil Rodrigues foi inaugurada em 29 de fevereiro de 2016, às margens da BR-101 Sul, no Jardim Jordão. Fica entre o Recife e Jaboatão dos Guararapes e nasceu para atender 19 comunidades do entorno.',
    'O primeiro ano letivo começou com cerca de 180 estudantes do 1º ano do Ensino Médio Integrado, nos cursos de Administração e Informática. De lá para cá, a escola cresceu: hoje oferece Administração e Desenvolvimento de Sistemas no Integrado e, à noite, Administração, Desenvolvimento de Sistemas e Enfermagem no Subsequente.',
    'Com 12 salas de aula, laboratórios, biblioteca, auditório e quadra poliesportiva, a escola une formação geral e profissional, com projetos que levam o que se aprende em sala para a comunidade.',
  ],
};

// Cursos iniciais: o texto que o site já publica em apps/site/content/escola.ts.
// O teste test-site-content-input garante que as duas cópias continuam iguais.
export const initialCourses: SiteCourse[] = [
  {
    slug: 'integrado-administracao',
    name: 'Administração',
    summary:
      'Ensino Médio completo e formação técnica para atuar na gestão de empresas, órgãos públicos e organizações sociais.',
    shift: 'Integral',
    schedule: 'Jornada integral, de segunda a sexta',
    duration: '3 anos, junto com o Ensino Médio',
    seats: null,
    learn: [
      'Rotinas administrativas, documentos e atendimento',
      'Noções de contabilidade, finanças e custos',
      'Gestão de pessoas, marketing e vendas',
      'Logística, estoques e compras',
      'Empreendedorismo e planejamento de negócios',
    ],
    careers:
      'Empresas de todos os portes, escritórios, comércio, serviços, setor público e negócio próprio.',
    photos: [],
  },
  {
    slug: 'integrado-desenvolvimento-de-sistemas',
    name: 'Desenvolvimento de Sistemas',
    summary:
      'Ensino Médio completo e formação técnica para criar sites, aplicativos e sistemas, com aulas práticas no Espaço 4.0.',
    shift: 'Integral',
    schedule: 'Jornada integral, de segunda a sexta',
    duration: '3 anos, junto com o Ensino Médio',
    seats: null,
    learn: [
      'Lógica e linguagens de programação',
      'Desenvolvimento web: HTML, CSS e JavaScript',
      'Banco de dados e modelagem',
      'Análise de requisitos, testes e metodologias ágeis',
      'Projeto integrador com soluções reais',
    ],
    careers:
      'Empresas de tecnologia, fábricas de software, setores de TI, startups e trabalho como desenvolvedor autônomo.',
    photos: [],
  },
  {
    slug: 'subsequente-administracao',
    name: 'Administração',
    summary:
      'Para quem já concluiu o Ensino Médio e quer uma profissão técnica na área de gestão, estudando à noite.',
    shift: 'Noite',
    schedule: 'Segunda a sexta, das 18h20 às 21h00',
    duration: '3 módulos semestrais (1 ano e meio)',
    seats: '90 vagas na seleção 2027.1',
    learn: [
      'Rotinas administrativas, documentos e atendimento',
      'Noções de contabilidade, finanças e custos',
      'Gestão de pessoas, marketing e vendas',
      'Logística, estoques e compras',
      'Empreendedorismo e planejamento de negócios',
    ],
    careers:
      'Empresas de todos os portes, escritórios, comércio, serviços, setor público e negócio próprio.',
    photos: [],
  },
  {
    slug: 'subsequente-desenvolvimento-de-sistemas',
    name: 'Desenvolvimento de Sistemas',
    summary:
      'Para quem já concluiu o Ensino Médio e quer entrar na área de tecnologia, do design de interfaces à programação web.',
    shift: 'Noite',
    schedule: 'Segunda a sexta, das 18h20 às 21h00',
    duration: '3 módulos semestrais (1 ano e meio)',
    seats: '45 vagas na seleção 2027.1',
    learn: [
      'Lógica e linguagens de programação',
      'Programação web com HTML5 e CSS3',
      'Ilustração vetorial e edição de imagens para web',
      'Banco de dados e metodologias ágeis',
      'Projetos integradores em grupo',
    ],
    careers:
      'Empresas de tecnologia, fábricas de software, setores de TI, startups e trabalho como desenvolvedor autônomo.',
    photos: [],
  },
  {
    slug: 'subsequente-enfermagem',
    name: 'Enfermagem',
    summary:
      'Formação de técnicos em enfermagem, com aulas práticas no laboratório da escola e estágio supervisionado.',
    shift: 'Noite',
    schedule: 'Segunda a sexta, das 18h20 às 21h00',
    duration: '4 módulos semestrais (2 anos)',
    seats: '45 vagas na seleção 2027.1',
    learn: [
      'Fundamentos e técnicas de enfermagem',
      'Primeiros socorros e urgência',
      'Saúde coletiva e da família',
      'Cuidado à criança, à mulher e ao idoso',
      'Biossegurança e administração de medicamentos',
    ],
    careers:
      'Hospitais, unidades de saúde, clínicas, laboratórios, home care e programas de saúde pública.',
    photos: [],
  },
];
