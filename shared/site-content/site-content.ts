import {
  estrutura,
  spaceLimits,
  type SiteSpaces,
  type SpaceMedia,
} from './site-spaces';
import {
  courseLimits,
  courseStageCount,
  cursos,
  type CourseEdit,
  type SiteCourses,
} from './site-courses';
import { projectLimits, type ProjectEdit } from './site-projects';
import {
  siteContactFields,
  type ContactField,
  type SiteContact,
} from './site-contact';

import {
  identityMediaFields,
  type IdentityMediaField,
  type SiteIdentityMedia,
} from './site-identity';

// Contrato do conteúdo editável do site (EC-139). O portal guarda e publica;
// o site só lê a versão publicada. Começa pelo nome e pela história.
export type PatronContent = { biography: string; alt: string; caption: string };
export type TimelineEntry = {
  date: string;
  title: string;
  description: string;
};

export const heroFields = {
  headline: { label: 'Primeira linha do título', max: 36 },
  headlineSecond: { label: 'Segunda linha do título', max: 36 },
  highlight: { label: 'Destaque do título', max: 36 },
  description: { label: 'Apresentação da escola', max: 300 },
  coursesLabel: { label: 'Botão de cursos', max: 40 },
  portalLabel: { label: 'Link do portal na abertura', max: 40 },
  caption: { label: 'Texto abaixo do logo da escola', max: 100 },
} as const;
export type HeroField = keyof typeof heroFields;
export type HeroContent = Record<HeroField, string>;

export const initialHero: HeroContent = {
  headline: 'Nossa escola.',
  headlineSecond: 'Sua história.',
  highlight: 'Mais conectadas.',
  description:
    'Ensino Médio Integrado e cursos técnicos gratuitos em Administração, Desenvolvimento de Sistemas e Enfermagem, no Jardim Jordão.',
  coursesLabel: 'Conhecer os cursos',
  portalLabel: 'Acessar meu portal',
  caption: 'Da nossa ETE. Para a nossa comunidade.',
};

// Matrículas distintas com situação Matriculado nas listas da secretaria de outubro de 2026.
// O site mostra estes totais enquanto os números ao vivo estão desligados, e a
// prévia da Personalização também.
export const matriculasDeReferencia = {
  integrado: 503,
  subsequente: 308,
  total: 811,
  periodo: 'out/2026',
};

// Números da faixa "A escola em números" que não vêm do banco de matrículas.
export type SiteNumbers = { classrooms: number; foundedYear: number };
export const initialNumbers: SiteNumbers = {
  classrooms: 12,
  foundedYear: 2016,
};

export type SiteContent = {
  schemaVersion: 1;
  schoolName: string;
  history: string[];
  patron?: PatronContent;
  portraitMediaId?: string;
  timeline?: TimelineEntry[];
  contact?: SiteContact;
  hero?: HeroContent;
  identityMedia?: SiteIdentityMedia;
  spaces?: SiteSpaces;
  // EC-148: só os cursos editados, por slug. Ausente: o site usa os próprios.
  cursos?: SiteCourses;
  // EC-150: a lista inteira de projetos. Ausente: o site usa a própria.
  projetos?: ProjectEdit[];
  // Ausente: o site usa initialNumbers.
  numeros?: SiteNumbers;
};

export const siteContentLimits = {
  schoolName: { min: 3, max: 120 },
  paragraph: { min: 1, max: 1200 },
  paragraphs: { min: 1, max: 8 },
  timelineEntries: 12,
  patron: { biography: 1200, alt: 200, caption: 300 },
  timeline: { date: 40, title: 120, description: 600 },
} as const;

export class SiteContentError extends Error {
  constructor(
    message: string,
    readonly field:
      | 'schoolName'
      | 'history'
      | 'patron'
      | 'timeline'
      | 'contact'
      | 'hero'
      | 'identityMedia'
      | 'spaces'
      | 'cursos'
      | 'projetos'
      | 'numeros'
      | 'content',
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
      (k) =>
        ![
          'schemaVersion',
          'schoolName',
          'history',
          'patron',
          'portraitMediaId',
          'timeline',
          'contact',
          'hero',
          'identityMedia',
          'spaces',
          'cursos',
          'projetos',
          'numeros',
        ].includes(k),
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
  if (input.patron !== undefined) {
    const { biography, alt, caption } = section(
      input.patron,
      siteContentLimits.patron,
      'patron',
      'os dados do patrono',
      ['caption'],
    );
    result.patron = { biography, alt, caption };
  }
  if (input.portraitMediaId !== undefined) {
    if (
      typeof input.portraitMediaId !== 'string' ||
      !mediaId.test(input.portraitMediaId)
    )
      throw new SiteContentError('Escolha um retrato da biblioteca.', 'patron');
    result.portraitMediaId = input.portraitMediaId.toLowerCase();
  }
  if (input.timeline !== undefined) {
    if (
      !Array.isArray(input.timeline) ||
      input.timeline.length > siteContentLimits.timelineEntries
    )
      throw new SiteContentError('Confira a quantidade de marcos.', 'timeline');
    result.timeline = input.timeline.map((entry, index) => {
      const { date, title, description } = section(
        entry,
        siteContentLimits.timeline,
        'timeline',
        `o marco ${index + 1}`,
      );
      return { date, title, description };
    });
  }
  if (input.contact !== undefined) result.contact = parseContact(input.contact);
  if (input.hero !== undefined) {
    const limits = Object.fromEntries(
      Object.entries(heroFields).map(([key, { max }]) => [key, max]),
    ) as Record<HeroField, number>;
    result.hero = section(input.hero, limits, 'hero', 'os textos da abertura');
  }
  if (input.identityMedia !== undefined)
    result.identityMedia = parseIdentityMedia(input.identityMedia);
  if (input.spaces !== undefined) result.spaces = parseSpaces(input.spaces);
  if (input.cursos !== undefined) result.cursos = parseCourses(input.cursos);
  if (input.projetos !== undefined)
    result.projetos = parseProjects(input.projetos);
  if (input.numeros !== undefined) result.numeros = parseNumbers(input.numeros);
  return result;
}

function parseNumbers(value: unknown, now = new Date()): SiteNumbers {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value) ||
    Object.keys(value).some((k) => k !== 'classrooms' && k !== 'foundedYear')
  )
    throw new SiteContentError('Confira os números da escola.', 'numeros');
  const { classrooms, foundedYear } = value as Record<string, unknown>;
  if (
    typeof classrooms !== 'number' ||
    !Number.isInteger(classrooms) ||
    classrooms < 1 ||
    classrooms > 500
  )
    throw new SiteContentError(
      'Informe quantas salas de aula a escola tem (de 1 a 500).',
      'numeros',
    );
  if (
    typeof foundedYear !== 'number' ||
    !Number.isInteger(foundedYear) ||
    foundedYear < 1900 ||
    foundedYear > now.getUTCFullYear()
  )
    throw new SiteContentError(
      'Informe o ano de inauguração com quatro dígitos.',
      'numeros',
    );
  return { classrooms, foundedYear };
}

function parseIdentityMedia(value: unknown): SiteIdentityMedia {
  const error = new SiteContentError(
    'Escolha as mídias da identidade na biblioteca.',
    'identityMedia',
  );
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw error;
  const result: SiteIdentityMedia = {};
  for (const [field, id] of Object.entries(value)) {
    if (
      !Object.hasOwn(identityMediaFields, field) ||
      typeof id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        id,
      )
    )
      throw error;
    result[field as IdentityMediaField] = id.toLowerCase();
  }
  return result;
}

function parseSpaces(value: unknown): SiteSpaces {
  const error = new SiteContentError(
    'Confira os dados dos espaços da escola.',
    'spaces',
  );
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw error;
  const spaces: SiteSpaces = {};
  for (const [slug, entry] of Object.entries(value)) {
    const space = estrutura.find((item) => item.slug === slug);
    if (
      !space ||
      typeof entry !== 'object' ||
      entry === null ||
      Array.isArray(entry)
    )
      throw error;
    const label = `os dados de ${space.nome}`;
    const { destaques, visivel, midia, ...fields } = entry as Record<
      string,
      unknown
    >;
    const { nome, resumo, descricao, capacidade } = section(
      fields,
      {
        nome: spaceLimits.nome,
        resumo: spaceLimits.resumo,
        descricao: spaceLimits.descricao,
        capacidade: 5,
      },
      'spaces',
      label,
      ['capacidade'],
    );
    const inventory = Array.isArray(destaques) ? destaques.map(text) : null;
    if (
      typeof visivel !== 'boolean' ||
      !inventory ||
      inventory.length > spaceLimits.destaques ||
      inventory.some((item) => !item || item.length > spaceLimits.destaque) ||
      (capacidade &&
        (!/^\d+$/.test(capacidade) ||
          Number(capacidade) < 1 ||
          Number(capacidade) > spaceLimits.capacidade))
    )
      throw new SiteContentError(`Confira ${label}.`, 'spaces');
    spaces[slug] = {
      nome,
      resumo,
      descricao,
      capacidade: capacidade && String(Number(capacidade)),
      destaques: inventory as string[],
      visivel,
    };
    if (midia !== undefined) spaces[slug].midia = parseSpaceMedia(midia);
  }
  return spaces;
}

const mediaId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseSpaceMedia(value: unknown): SpaceMedia {
  const error = new SiteContentError(
    'Escolha a capa, as fotos e o vídeo do espaço na biblioteca.',
    'spaces',
  );
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw error;
  const input = value as Record<string, unknown>;
  const isId = (id: unknown): id is string =>
    typeof id === 'string' && mediaId.test(id);
  const { capa, fotos, video } = input;
  if (
    Object.keys(input).some(
      (key) => !['capa', 'fotos', 'video'].includes(key),
    ) ||
    (capa !== undefined && !isId(capa)) ||
    (video !== undefined && !isId(video)) ||
    !Array.isArray(fotos) ||
    fotos.length > spaceLimits.fotos ||
    !fotos.every(isId)
  )
    throw error;
  const photos = fotos.map((id) => id.toLowerCase());
  if (new Set(photos).size !== photos.length) throw error;
  const result: SpaceMedia = { fotos: photos };
  if (capa) result.capa = capa.toLowerCase();
  if (video) result.video = video.toLowerCase();
  return result;
}

// EC-148: cada curso editado traz todos os campos; vagas podem ficar vazias.
// Fotos: até seis ids diferentes da biblioteca, na ordem de exibição.
function parseCourses(value: unknown): SiteCourses {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new SiteContentError('Confira os dados dos cursos.', 'cursos');
  const courses: SiteCourses = {};
  for (const [slug, entry] of Object.entries(value)) {
    const curso = cursos.find((item) => item.slug === slug);
    if (
      !curso ||
      typeof entry !== 'object' ||
      entry === null ||
      Array.isArray(entry)
    )
      throw new SiteContentError('Confira os dados dos cursos.', 'cursos');
    const modalidade =
      curso.modalidade === 'INTEGRADO' ? 'Integrado' : 'Subsequente';
    const label = `os dados de ${curso.nome} (${modalidade})`;
    const error = new SiteContentError(`Confira ${label}.`, 'cursos');
    const { aprende, fotos, simboloMediaId, ementas, documentoUrl, ...fields } =
      entry as Record<string, unknown>;
    const { nome, resumo, turno, horario, duracao, vagas, atuacao } = section(
      fields,
      {
        nome: courseLimits.nome,
        resumo: courseLimits.resumo,
        turno: courseLimits.turno,
        horario: courseLimits.horario,
        duracao: courseLimits.duracao,
        vagas: courseLimits.vagas,
        atuacao: courseLimits.atuacao,
      },
      'cursos',
      label,
      ['vagas'],
    );
    const learn = Array.isArray(aprende) ? aprende.map(text) : null;
    if (
      !learn ||
      !learn.length ||
      learn.length > courseLimits.aprende ||
      learn.some((item) => !item || item.length > courseLimits.aprendeItem)
    )
      throw error;
    if (
      !Array.isArray(fotos) ||
      fotos.length > courseLimits.fotos ||
      fotos.some((id) => typeof id !== 'string' || !mediaId.test(id)) ||
      new Set(fotos.map((id: string) => id.toLowerCase())).size !== fotos.length
    )
      throw new SiteContentError(
        `Escolha até ${courseLimits.fotos} fotos diferentes para ${curso.nome} (${modalidade}).`,
        'cursos',
      );
    const course: CourseEdit = {
      nome,
      resumo,
      turno,
      horario,
      duracao,
      vagas,
      aprende: learn as string[],
      atuacao,
      fotos: (fotos as string[]).map((id) => id.toLowerCase()),
    };
    if (simboloMediaId !== undefined) {
      if (typeof simboloMediaId !== 'string' || !mediaId.test(simboloMediaId))
        throw error;
      course.simboloMediaId = simboloMediaId.toLowerCase();
    }
    if (ementas !== undefined) {
      if (!Array.isArray(ementas) || ementas.length > courseStageCount(curso))
        throw error;
      const syllabus = ementas.map((entry: unknown) => {
        if (typeof entry !== 'string' || entry.length > courseLimits.ementa)
          throw error;
        const lines = entry.split(/\r?\n/).map(text);
        if (lines.includes(null)) throw error;
        return lines.join('\n').trim();
      });
      const lastFilled = syllabus.findLastIndex(Boolean);
      if (lastFilled >= 0) course.ementas = syllabus.slice(0, lastFilled + 1);
    }
    if (documentoUrl !== undefined) {
      const url = text(documentoUrl);
      if (
        url === null ||
        url.length > courseLimits.documentoUrl ||
        !httpsUrl(url)
      )
        throw new SiteContentError(
          'Use um link HTTPS para o documento oficial.',
          'cursos',
        );
      if (url) course.documentoUrl = url;
    }
    courses[slug] = course;
  }
  return courses;
}

function httpsUrl(value: string) {
  if (!value) return true;
  if (!/^https:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname && !url.username && !url.password);
  } catch {
    return false;
  }
}

function photoIds(value: unknown, max: number) {
  if (
    !Array.isArray(value) ||
    value.length > max ||
    value.some((id) => typeof id !== 'string' || !mediaId.test(id)) ||
    new Set(value.map((id: string) => id.toLowerCase())).size !== value.length
  )
    return null;
  return (value as string[]).map((id) => id.toLowerCase());
}

// EC-150: até 30 projetos, cada um com id próprio, modalidade, ano de quatro
// dígitos, descrição e link https opcionais, destaque, até seis fotos e um
// vídeo da biblioteca e visibilidade.
function parseProjects(value: unknown): ProjectEdit[] {
  const fail = (message: string) => new SiteContentError(message, 'projetos');
  if (!Array.isArray(value) || value.length > projectLimits.projetos)
    throw fail(`Cadastre até ${projectLimits.projetos} projetos.`);
  const seen = new Set<string>();
  return value.map((entry, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry))
      throw fail('Confira os projetos enviados.');
    const { id, modalidade, fotos, visivel, destaque, video, ...fields } =
      entry as Record<string, unknown>;
    const label = `o projeto ${index + 1}`;
    if (
      typeof id !== 'string' ||
      !mediaId.test(id) ||
      seen.has(id.toLowerCase()) ||
      (modalidade !== 'INTEGRADO' && modalidade !== 'SUBSEQUENTE') ||
      typeof visivel !== 'boolean' ||
      typeof destaque !== 'boolean' ||
      (video !== '' && (typeof video !== 'string' || !mediaId.test(video)))
    )
      throw fail(`Confira ${label}.`);
    seen.add(id.toLowerCase());
    const {
      titulo,
      cursos: courses,
      ano,
      resumo,
      descricao,
      link,
    } = section(
      fields,
      {
        titulo: projectLimits.titulo,
        cursos: projectLimits.cursos,
        ano: projectLimits.ano,
        resumo: projectLimits.resumo,
        descricao: projectLimits.descricao,
        link: projectLimits.link,
      },
      'projetos',
      label,
      ['link', 'descricao'],
    );
    if (!/^(19|20)\d{2}$/.test(ano))
      throw fail(`Informe o ano de ${titulo} com quatro dígitos.`);
    if (!httpsUrl(link))
      throw fail(`O link de ${titulo} precisa começar com https://.`);
    const photos = photoIds(fotos, projectLimits.fotos);
    if (!photos)
      throw fail(
        `Escolha até ${projectLimits.fotos} fotos diferentes para ${titulo}.`,
      );
    return {
      id: id.toLowerCase(),
      titulo,
      modalidade,
      cursos: courses,
      ano,
      resumo,
      descricao,
      destaque,
      link,
      fotos: photos,
      video: (video as string).toLowerCase(),
      visivel,
    };
  });
}

function parseContact(value: unknown): SiteContact {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new SiteContentError(
      'Confira os dados de contato e localização.',
      'contact',
    );
  const input = value as Record<string, unknown>;
  const fields = Object.keys(siteContactFields) as ContactField[];
  if (
    Object.keys(input).some(
      (key) => key !== 'photoMediaId' && !Object.hasOwn(siteContactFields, key),
    )
  )
    throw new SiteContentError(
      'Confira os campos de contato e localização.',
      'contact',
    );
  const contact = {} as SiteContact;
  for (const field of fields) {
    const { label, max, required } = siteContactFields[field];
    const item = text(input[field]);
    if (item === null || item.length > max || (required && !item))
      throw new SiteContentError(`Confira o campo ${label}.`, 'contact');
    contact[field] = item;
  }
  if (input.photoMediaId !== undefined) {
    if (
      typeof input.photoMediaId !== 'string' ||
      !mediaId.test(input.photoMediaId)
    )
      throw new SiteContentError('Escolha uma foto da biblioteca.', 'contact');
    contact.photoMediaId = input.photoMediaId.toLowerCase();
  }

  const coordinate = (value: string, limit: number) =>
    /^-?\d+(?:\.\d+)?$/.test(value) && Math.abs(Number(value)) <= limit;
  if (!coordinate(contact.latitude, 85) || !coordinate(contact.longitude, 180))
    throw new SiteContentError(
      'Informe coordenadas válidas usando ponto decimal.',
      'contact',
    );
  if (!/^\d{5}-?\d{3}$/.test(contact.postalCode))
    throw new SiteContentError('Informe um CEP de oito dígitos.', 'contact');
  contact.postalCode = contact.postalCode.replace(/^(\d{5})(\d{3})$/, '$1-$2');
  const phone = (value: string) =>
    /^\+?(?:[ .()-]*\d){10,15}$/.test(value) &&
    (value.startsWith('+') || value.replace(/\D/g, '').length <= 11);
  if (
    (contact.phone && !phone(contact.phone)) ||
    (contact.whatsapp && !phone(contact.whatsapp))
  )
    throw new SiteContentError(
      'Confira o telefone e o WhatsApp. Use + para informar o código do país.',
      'contact',
    );
  if (contact.email && !/^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/.test(contact.email))
    throw new SiteContentError('Informe um e-mail válido.', 'contact');
  if (contact.instagram && !/^@?[a-z0-9_.]{1,30}$/i.test(contact.instagram))
    throw new SiteContentError('Informe o usuário do Instagram.', 'contact');
  if (
    !httpsUrl(contact.routeUrl) ||
    !httpsUrl(contact.socialUrl) ||
    Boolean(contact.socialUrl) !== Boolean(contact.socialName)
  )
    throw new SiteContentError(
      'Use links HTTPS e preencha o nome e o link da outra rede juntos.',
      'contact',
    );
  return contact;
}

function section<K extends string>(
  value: unknown,
  limits: Record<K, number>,
  field: 'patron' | 'timeline' | 'hero' | 'spaces' | 'cursos' | 'projetos',
  label: string,
  optional: NoInfer<K>[] = [],
): Record<K, string> {
  const error = new SiteContentError(`Confira ${label}.`, field);
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw error;
  const input = value as Record<string, unknown>;
  const keys = Object.keys(limits) as K[];
  if (Object.keys(input).length !== keys.length) throw error;
  const normalized = {} as Record<K, string>;
  for (const key of keys) {
    const item = text(input[key]);
    if (
      item === null ||
      (!item && !optional.includes(key)) ||
      item.length > limits[key]
    )
      throw error;
    normalized[key] = item;
  }
  return normalized;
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

export const initialTimeline: TimelineEntry[] = [
  {
    date: '1959',
    title: 'O patrono',
    description:
      'O advogado José David Gil Rodrigues funda no Recife o escritório que leva seu nome.',
  },
  {
    date: '2016',
    title: 'Inauguração',
    description:
      'Em 29 de fevereiro, a escola abre as portas com cerca de 180 estudantes do 1º ano do Integrado, em Administração e Informática.',
  },
  {
    date: '2024',
    title: 'Escola para a comunidade',
    description:
      'No projeto "Declare certo", estudantes de ADM e DS ajudam mais de 70 pessoas a declarar o Imposto de Renda.',
  },
  {
    date: 'Hoje',
    title: 'Cinco cursos, dois turnos',
    description:
      'Integrado em ADM e DS e, à noite, Subsequente em ADM, DS e Enfermagem, com 12 salas e até 540 alunos por turno.',
  },
];

// Nome de quem dá nome à escola: usado pelo site e pela prévia da Personalização.
export const patronName = 'Advogado José David Gil Rodrigues';

export const initialPatron: PatronContent = {
  biography:
    'A escola leva o nome do advogado pernambucano José David Gil Rodrigues, nascido em 14 de fevereiro de 1928. Em 1959, fundou no Recife o escritório de advocacia que leva seu nome e segue em atividade até hoje. Faleceu em 1997, em Fernando de Noronha.',
  alt: 'Foto do Advogado José David Gil Rodrigues',
  caption: '',
};
