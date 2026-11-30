// Conteúdo institucional do site. As fontes de cada dado estão em docs/site/fontes.md.
// Na fase 2 este arquivo passa a ser o valor inicial do painel da secretaria.

export type Modalidade = 'INTEGRADO' | 'SUBSEQUENTE';

// Matrículas distintas com situação Matriculado nas listas da secretaria de outubro de 2026.
export const matriculasDeReferencia = {
  integrado: 503,
  subsequente: 308,
  total: 811,
  periodo: 'out/2026',
};

export const escola = {
  nome: 'ETE Advogado José David Gil Rodrigues',
  nomeCompleto: 'Escola Técnica Estadual Advogado José David Gil Rodrigues',
  inauguracao: '29 de fevereiro de 2016',
  anoInauguracao: 2016,
  salas: 12,
  alunosPorTurno: 540,
  comunidades: 19,
};

export const historia = [
  'A ETE Advogado José David Gil Rodrigues foi inaugurada em 29 de fevereiro de 2016, às margens da BR-101 Sul, no Jardim Jordão. Fica entre o Recife e Jaboatão dos Guararapes e nasceu para atender 19 comunidades do entorno.',
  'O primeiro ano letivo começou com cerca de 180 estudantes do 1º ano do Ensino Médio Integrado, nos cursos de Administração e Informática. De lá para cá, a escola cresceu: hoje oferece Administração e Desenvolvimento de Sistemas no Integrado e, à noite, Administração, Desenvolvimento de Sistemas e Enfermagem no Subsequente.',
  'Com 12 salas de aula, laboratórios, biblioteca, auditório e quadra poliesportiva, a escola une formação geral e profissional, com projetos que levam o que se aprende em sala para a comunidade.',
];

export const patrono = {
  nome: 'Advogado José David Gil Rodrigues',
  // Retrato da árvore do FamilySearch (ver docs/site/fontes.md). Trocar por foto cedida pela escola ou família.
  foto: '/images/patrono.jpg' as string | undefined,
};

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

// Símbolos das profissões usados nos cartões dos cursos.
export const simbolos: Record<string, string> = {
  ADM: '/images/cursos/adm.svg',
  DS: '/images/cursos/ds.svg',
  ENF: '/images/cursos/enfermagem.svg',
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

export { estrutura } from '../../../shared/site-content/site-spaces';
export type {
  Estrutura,
  IconeEstrutura,
} from '../../../shared/site-content/site-spaces';

export type Projeto = {
  titulo: string;
  modalidade: Modalidade;
  cursos: string;
  ano: string;
  resumo: string;
  link?: string;
};

export const projetos: Projeto[] = [
  {
    titulo: 'Declare certo, a ETE Gil lhe ajuda',
    modalidade: 'INTEGRADO',
    cursos: 'Administração e Desenvolvimento de Sistemas',
    ano: '2024',
    resumo:
      'Estudantes ajudaram, de graça, mais de 70 pessoas a declarar o Imposto de Renda. Os alunos de DS cuidaram do suporte tecnológico e os de Administração, do atendimento ao público.',
    link: 'https://portal.educacao.pe.gov.br/estudantes-da-ete-gil-rodrigues-auxiliam-a-populacao-na-declaracao-do-imposto-de-renda/',
  },
  {
    titulo: 'ETE Conectada',
    modalidade: 'INTEGRADO',
    cursos: 'Desenvolvimento de Sistemas',
    ano: '2026',
    resumo:
      'Este site e o portal do aluno: solicitação de declarações pela internet, com conferência por QR Code e menos filas na secretaria.',
  },
  {
    titulo: 'Seminário de Práticas Profissionais',
    modalidade: 'SUBSEQUENTE',
    cursos: 'Administração, Desenvolvimento de Sistemas e Enfermagem',
    ano: '2026',
    resumo:
      'Evento aberto à comunidade em que os estudantes apresentam projetos e experiências das práticas profissionais dos cursos técnicos.',
  },
];
