// EC-148: os cinco cursos da escola. A identidade (slug, sigla e modalidade)
// é fixa; a secretaria edita o texto e escolhe fotos da biblioteca (EC-142).
// O site lê daqui e aplica por cima o que foi publicado (publishedCourses).
export type Modalidade = 'INTEGRADO' | 'SUBSEQUENTE';

export type Curso = {
  slug: string;
  sigla: string;
  nome: string;
  modalidade: Modalidade;
  turno: string;
  horario: string;
  duracao: string;
  vagas?: string;
  resumo: string;
  aprende: string[];
  atuacao: string;
};

const aprendeAdm = [
  'Rotinas administrativas, documentos e atendimento',
  'Noções de contabilidade, finanças e custos',
  'Gestão de pessoas, marketing e vendas',
  'Logística, estoques e compras',
  'Empreendedorismo e planejamento de negócios',
];
const aprendeDs = [
  'Lógica e linguagens de programação',
  'Desenvolvimento web: HTML, CSS e JavaScript',
  'Banco de dados e modelagem',
  'Análise de requisitos, testes e metodologias ágeis',
  'Projeto integrador com soluções reais',
];

export const cursos: Curso[] = [
  {
    slug: 'integrado-administracao',
    sigla: 'ADM',
    nome: 'Administração',
    modalidade: 'INTEGRADO',
    turno: 'Integral',
    horario: 'Jornada integral, de segunda a sexta',
    duracao: '3 anos, junto com o Ensino Médio',
    resumo:
      'Ensino Médio completo e formação técnica para atuar na gestão de empresas, órgãos públicos e organizações sociais.',
    aprende: aprendeAdm,
    atuacao:
      'Empresas de todos os portes, escritórios, comércio, serviços, setor público e negócio próprio.',
  },
  {
    slug: 'integrado-desenvolvimento-de-sistemas',
    sigla: 'DS',
    nome: 'Desenvolvimento de Sistemas',
    modalidade: 'INTEGRADO',
    turno: 'Integral',
    horario: 'Jornada integral, de segunda a sexta',
    duracao: '3 anos, junto com o Ensino Médio',
    resumo:
      'Ensino Médio completo e formação técnica para criar sites, aplicativos e sistemas, com aulas práticas no Espaço 4.0.',
    aprende: aprendeDs,
    atuacao:
      'Empresas de tecnologia, fábricas de software, setores de TI, startups e trabalho como desenvolvedor autônomo.',
  },
  {
    slug: 'subsequente-administracao',
    sigla: 'ADM',
    nome: 'Administração',
    modalidade: 'SUBSEQUENTE',
    turno: 'Noite',
    horario: 'Segunda a sexta, das 18h20 às 21h00',
    duracao: '3 módulos semestrais (1 ano e meio)',
    vagas: '90 vagas na seleção 2027.1',
    resumo:
      'Para quem já concluiu o Ensino Médio e quer uma profissão técnica na área de gestão, estudando à noite.',
    aprende: aprendeAdm,
    atuacao:
      'Empresas de todos os portes, escritórios, comércio, serviços, setor público e negócio próprio.',
  },
  {
    slug: 'subsequente-desenvolvimento-de-sistemas',
    sigla: 'DS',
    nome: 'Desenvolvimento de Sistemas',
    modalidade: 'SUBSEQUENTE',
    turno: 'Noite',
    horario: 'Segunda a sexta, das 18h20 às 21h00',
    duracao: '3 módulos semestrais (1 ano e meio)',
    vagas: '45 vagas na seleção 2027.1',
    resumo:
      'Para quem já concluiu o Ensino Médio e quer entrar na área de tecnologia, do design de interfaces à programação web.',
    aprende: [
      'Lógica e linguagens de programação',
      'Programação web com HTML5 e CSS3',
      'Ilustração vetorial e edição de imagens para web',
      'Banco de dados e metodologias ágeis',
      'Projetos integradores em grupo',
    ],
    atuacao:
      'Empresas de tecnologia, fábricas de software, setores de TI, startups e trabalho como desenvolvedor autônomo.',
  },
  {
    slug: 'subsequente-enfermagem',
    sigla: 'ENF',
    nome: 'Enfermagem',
    modalidade: 'SUBSEQUENTE',
    turno: 'Noite',
    horario: 'Segunda a sexta, das 18h20 às 21h00',
    duracao: '4 módulos semestrais (2 anos)',
    vagas: '45 vagas na seleção 2027.1',
    resumo:
      'Formação de técnicos em enfermagem, com aulas práticas no laboratório da escola e estágio supervisionado.',
    aprende: [
      'Fundamentos e técnicas de enfermagem',
      'Primeiros socorros e urgência',
      'Saúde coletiva e da família',
      'Cuidado à criança, à mulher e ao idoso',
      'Biossegurança e administração de medicamentos',
    ],
    atuacao:
      'Hospitais, unidades de saúde, clínicas, laboratórios, home care e programas de saúde pública.',
  },
];

// O que a secretaria edita de cada curso. Fotos são ids da biblioteca.
// Símbolos originais por sigla. Os dois apps servem os mesmos arquivos em
// /images/cursos, então o site e a prévia do editor mostram o mesmo desenho.
export const courseSymbols: Record<string, string> = {
  ADM: '/images/cursos/adm.svg',
  DS: '/images/cursos/ds.svg',
  ENF: '/images/cursos/enfermagem.svg',
};

export type CourseEdit = {
  nome: string;
  resumo: string;
  turno: string;
  horario: string;
  duracao: string;
  vagas: string;
  aprende: string[];
  atuacao: string;
  fotos: string[];
  simboloMediaId?: string;
  ementas?: string[];
  documentoUrl?: string;
};

export type SiteCourses = Record<string, CourseEdit>;

export const courseLimits = {
  nome: 80,
  resumo: 300,
  turno: 40,
  horario: 120,
  duracao: 120,
  vagas: 120,
  atuacao: 400,
  aprendeItem: 160,
  aprende: 8,
  fotos: 6,
  ementa: 1200,
  documentoUrl: 500,
} as const;

export function courseStageCount(curso: Pick<Curso, 'sigla' | 'modalidade'>) {
  return curso.modalidade === 'SUBSEQUENTE' && curso.sigla === 'ENF' ? 4 : 3;
}

export function courseStageLabel(mode: Modalidade, stage: number) {
  return mode === 'INTEGRADO' ? `${stage}ª série` : `Módulo ${stage}`;
}

export function initialCourse(curso: Curso): CourseEdit {
  return {
    nome: curso.nome,
    resumo: curso.resumo,
    turno: curso.turno,
    horario: curso.horario,
    duracao: curso.duracao,
    vagas: curso.vagas ?? '',
    aprende: curso.aprende,
    atuacao: curso.atuacao,
    fotos: [],
  };
}

// Curso a curso, o texto publicado por cima do próprio. Vagas vazias somem.
export function publishedCourses(
  edits?: SiteCourses,
): Array<Curso & Omit<CourseEdit, 'vagas'>> {
  return cursos.map((curso) => {
    const edit = edits?.[curso.slug];
    if (!edit) return { ...curso, fotos: [] };
    const { vagas, ...rest } = edit;
    return { ...curso, ...rest, vagas: vagas || undefined };
  });
}
