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

export const spaceLimits = {
  nome: 100,
  resumo: 240,
  descricao: 1000,
  destaque: 120,
  destaques: 8,
  capacidade: 10000,
  fotos: 6,
} as const;

export type SpaceMedia = {
  capa?: string;
  fotos: string[];
  video?: string;
};

export type SpaceEdit = Pick<
  Estrutura,
  'nome' | 'resumo' | 'descricao' | 'destaques'
> & {
  capacidade: string;
  visivel: boolean;
  midia?: SpaceMedia;
};

export type SiteSpaces = Record<string, SpaceEdit>;

export function initialSpace(space: Estrutura): SpaceEdit {
  return {
    nome: space.nome,
    resumo: space.resumo,
    descricao: space.descricao,
    destaques: space.destaques,
    capacidade: '',
    visivel: true,
  };
}

export function visibleSpaces(edits?: SiteSpaces) {
  return estrutura.flatMap((space) => {
    const edit = edits?.[space.slug];
    return edit?.visivel === false ? [] : [{ ...space, ...edit }];
  });
}
