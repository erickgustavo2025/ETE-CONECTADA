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
  endereco: {
    linha1: 'Rodovia BR-101 Sul, km 78, s/n',
    linha2: 'Jardim Jordão, Jaboatão dos Guararapes/PE',
    cep: '54320-230',
    referencia:
      'Em frente ao Posto Padre Cícero, esquina com a Tv. Boanerges Pereira',
    lat: -8.1399278,
    lon: -34.9460059,
  },
  contato: {
    telefone: '(81) 3181-2971',
    whatsapp: '(81) 98494-5485',
    whatsappLink: 'https://wa.me/5581984945485',
    instagram: '@ete.iburajordao',
    instagramLink: 'https://www.instagram.com/ete.iburajordao/',
  },
};

export const historia = [
  'A ETE Advogado José David Gil Rodrigues foi inaugurada em 29 de fevereiro de 2016, às margens da BR-101 Sul, no Jardim Jordão. Fica entre o Recife e Jaboatão dos Guararapes e nasceu para atender 19 comunidades do entorno.',
  'O primeiro ano letivo começou com cerca de 180 estudantes do 1º ano do Ensino Médio Integrado, nos cursos de Administração e Informática. De lá para cá, a escola cresceu: hoje oferece Administração e Desenvolvimento de Sistemas no Integrado e, à noite, Administração, Desenvolvimento de Sistemas e Enfermagem no Subsequente.',
  'Com 12 salas de aula, laboratórios, biblioteca, auditório e quadra poliesportiva, a escola une formação geral e profissional, com projetos que levam o que se aprende em sala para a comunidade.',
];

export const linhaDoTempo = [
  {
    marco: '1959',
    titulo: 'O patrono',
    texto:
      'O advogado José David Gil Rodrigues funda no Recife o escritório que leva seu nome.',
  },
  {
    marco: '2016',
    titulo: 'Inauguração',
    texto:
      'Em 29 de fevereiro, a escola abre as portas com cerca de 180 estudantes do 1º ano do Integrado, em Administração e Informática.',
  },
  {
    marco: '2024',
    titulo: 'Escola para a comunidade',
    texto:
      'No projeto "Declare certo", estudantes de ADM e DS ajudam mais de 70 pessoas a declarar o Imposto de Renda.',
  },
  {
    marco: 'Hoje',
    titulo: 'Cinco cursos, dois turnos',
    texto:
      'Integrado em ADM e DS e, à noite, Subsequente em ADM, DS e Enfermagem, com 12 salas e até 540 alunos por turno.',
  },
];

export const patrono = {
  nome: 'Advogado José David Gil Rodrigues',
  // Retrato da árvore do FamilySearch (ver docs/site/fontes.md). Trocar por foto cedida pela escola ou família.
  foto: '/images/patrono.jpg' as string | undefined,
  texto:
    'A escola leva o nome do advogado pernambucano José David Gil Rodrigues, nascido em 14 de fevereiro de 1928. Em 1959, fundou no Recife o escritório de advocacia que leva seu nome e segue em atividade até hoje. Faleceu em 1997, em Fernando de Noronha.',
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

export type Estrutura = {
  slug: string;
  nome: string;
  categoria: string;
  resumo: string;
  descricao: string;
  destaques: string[];
  icone: IconeEstrutura;
  imagem?: string;
};

export type IconeEstrutura =
  | 'sala'
  | 'livro'
  | 'computador'
  | 'notebook'
  | 'cria'
  | 'saude'
  | 'ciencia'
  | 'auditorio'
  | 'quadra';

export const estrutura: Estrutura[] = [
  {
    slug: 'espaco-4-0',
    nome: 'Espaço 4.0',
    categoria: 'Tecnologia',
    resumo: 'O ambiente das aulas técnicas de Desenvolvimento de Sistemas.',
    descricao:
      'Espaço voltado às aulas práticas do curso de Desenvolvimento de Sistemas, pensado para programação, trabalho em equipe e projetos integradores.',
    destaques: [
      'Aulas técnicas de Desenvolvimento de Sistemas',
      'Uso dos carrinhos móveis de notebooks',
      'Projetos em grupo e metodologias ágeis',
    ],
    icone: 'computador',
  },
  {
    slug: 'carrinhos-de-notebooks',
    nome: 'Carrinhos de notebooks',
    categoria: 'Tecnologia',
    resumo: '46 notebooks em carrinhos móveis para as turmas de DS.',
    descricao:
      'Carrinhos móveis com 46 notebooks levam o laboratório até a turma. São usados nas aulas técnicas de Desenvolvimento de Sistemas no Espaço 4.0.',
    destaques: [
      '46 notebooks',
      'Carrinhos móveis com carregamento',
      'Usados nas aulas técnicas de DS',
    ],
    icone: 'notebook',
  },
  {
    slug: 'espaco-cria',
    nome: 'Espaço Cria',
    categoria: 'Inovação',
    resumo: 'Laboratório maker com cortadora a laser e impressão 3D.',
    descricao:
      'Espaço de criação e prototipagem, onde os estudantes transformam ideias em objetos reais, do desenho no computador à peça pronta.',
    destaques: [
      'Cortadora a laser',
      'Impressoras 3D',
      '12 computadores',
      'Sala climatizada',
    ],
    icone: 'cria',
  },
  {
    slug: 'laboratorio-de-informatica',
    nome: 'Laboratório de Informática',
    categoria: 'Tecnologia',
    resumo: 'Computadores para aulas, pesquisas e atividades práticas.',
    descricao:
      'Laboratório com computadores para as aulas técnicas e para atividades de todas as turmas.',
    destaques: [
      'Computadores conectados à internet',
      'Aulas práticas e pesquisas',
    ],
    icone: 'computador',
  },
  {
    slug: 'laboratorio-de-enfermagem',
    nome: 'Laboratório de Enfermagem',
    categoria: 'Saúde',
    resumo: 'Onde os técnicos de Enfermagem treinam os procedimentos.',
    descricao:
      'Ambiente que simula situações de cuidado para que os estudantes pratiquem técnicas de enfermagem antes do estágio.',
    destaques: [
      'Aulas práticas de procedimentos',
      'Preparação para o estágio supervisionado',
    ],
    icone: 'saude',
  },
  {
    slug: 'laboratorio-de-biologia',
    nome: 'Laboratório de Biologia',
    categoria: 'Ciências',
    resumo: 'Aulas práticas de Biologia e investigação científica.',
    descricao:
      'Laboratório para experimentos e observações que aproximam a teoria das aulas de Biologia da prática.',
    destaques: ['Experimentos e observação', 'Apoio às aulas do Ensino Médio'],
    icone: 'ciencia',
  },
  {
    slug: 'laboratorio-de-quimica',
    nome: 'Laboratório de Química',
    categoria: 'Ciências',
    resumo: 'Experimentos de Química com segurança.',
    descricao:
      'Laboratório para aulas práticas de Química, com experimentos realizados com acompanhamento e cuidados de segurança.',
    destaques: ['Experimentos práticos', 'Apoio às aulas do Ensino Médio'],
    icone: 'ciencia',
  },
  {
    slug: 'biblioteca',
    nome: 'Biblioteca',
    categoria: 'Estudo',
    resumo: 'Acervo e espaço para leitura e estudo.',
    descricao:
      'Espaço de leitura, pesquisa e estudo, com acervo para as disciplinas do Ensino Médio e dos cursos técnicos.',
    destaques: ['Acervo para todas as disciplinas', 'Espaço de estudo'],
    icone: 'livro',
  },
  {
    slug: 'salas-de-aula',
    nome: 'Salas de aula',
    categoria: 'Ensino',
    resumo: '12 salas de aula e capacidade para 540 alunos por turno.',
    descricao:
      'A escola tem 12 salas de aula, que recebem até 540 estudantes por turno entre o Integrado e o Subsequente.',
    destaques: ['12 salas de aula', 'Até 540 alunos por turno'],
    icone: 'sala',
  },
  {
    slug: 'auditorio',
    nome: 'Auditório',
    categoria: 'Convivência',
    resumo: 'Palestras, apresentações e eventos da escola.',
    descricao:
      'Espaço para palestras, apresentações de projetos, seminários e eventos da comunidade escolar.',
    destaques: ['Seminários e apresentações', 'Eventos da comunidade escolar'],
    icone: 'auditorio',
  },
  {
    slug: 'quadra-poliesportiva',
    nome: 'Quadra poliesportiva',
    categoria: 'Esporte',
    resumo:
      'Educação física, esportes e eventos, em um galpão coberto de cerca de 1.100 m².',
    descricao:
      'Quadra coberta para as aulas de Educação Física, treinos, campeonatos e festas da escola. O galpão tem cerca de 1.100 m².',
    destaques: [
      'Galpão coberto de cerca de 1.100 m²',
      'Aulas de Educação Física',
      'Campeonatos e eventos',
    ],
    icone: 'quadra',
  },
];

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
