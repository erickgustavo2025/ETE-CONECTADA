// EC-150: projetos das duas modalidades. O site lê daqui e, quando a
// secretaria publica uma lista, mostra a lista publicada (publishedProjects).
import type { Modalidade } from './site-courses';

export type Projeto = {
  // Fixo para cada projeto; a secretaria pode criar novos.
  id: string;
  titulo: string;
  modalidade: Modalidade;
  cursos: string;
  ano: string;
  resumo: string;
  link?: string;
  descricao?: string;
  destaque?: boolean;
};

export const projetos: Projeto[] = [
  {
    id: '3c7d2f1a-8b4e-4f6a-9d21-5e8b7a1c0f01',
    titulo: 'Declare certo, a ETE Gil lhe ajuda',
    modalidade: 'INTEGRADO',
    cursos: 'Administração e Desenvolvimento de Sistemas',
    ano: '2024',
    resumo:
      'Estudantes ajudaram, de graça, mais de 70 pessoas a declarar o Imposto de Renda. Os alunos de DS cuidaram do suporte tecnológico e os de Administração, do atendimento ao público.',
    link: 'https://portal.educacao.pe.gov.br/estudantes-da-ete-gil-rodrigues-auxiliam-a-populacao-na-declaracao-do-imposto-de-renda/',
  },
  {
    id: '3c7d2f1a-8b4e-4f6a-9d21-5e8b7a1c0f02',
    titulo: 'ETE Conectada',
    modalidade: 'INTEGRADO',
    cursos: 'Desenvolvimento de Sistemas',
    ano: '2026',
    resumo:
      'Este site e o portal do aluno: solicitação de declarações pela internet, com conferência por QR Code e menos filas na secretaria.',
  },
  {
    id: '3c7d2f1a-8b4e-4f6a-9d21-5e8b7a1c0f03',
    titulo: 'Seminário de Práticas Profissionais',
    modalidade: 'SUBSEQUENTE',
    cursos: 'Administração, Desenvolvimento de Sistemas e Enfermagem',
    ano: '2026',
    resumo:
      'Evento aberto à comunidade em que os estudantes apresentam projetos e experiências das práticas profissionais dos cursos técnicos.',
  },
];

// O que a secretaria edita. A lista publicada substitui a do site inteira.
export type ProjectEdit = {
  id: string;
  titulo: string;
  modalidade: Modalidade;
  cursos: string;
  ano: string;
  resumo: string;
  link: string;
  // Texto mais longo, mostrado em "Saiba mais". Pode ficar vazio.
  descricao: string;
  // Destaques aparecem primeiro na aba da modalidade.
  destaque: boolean;
  fotos: string[];
  // Id de um vídeo da biblioteca ou vazio.
  video: string;
  visivel: boolean;
};

export const projectLimits = {
  titulo: 120,
  cursos: 160,
  ano: 4,
  resumo: 600,
  descricao: 2000,
  link: 300,
  fotos: 6,
  projetos: 30,
} as const;

export function initialProjects(): ProjectEdit[] {
  return projetos.map((projeto) => ({
    id: projeto.id,
    titulo: projeto.titulo,
    modalidade: projeto.modalidade,
    cursos: projeto.cursos,
    ano: projeto.ano,
    resumo: projeto.resumo,
    link: projeto.link ?? '',
    descricao: projeto.descricao ?? '',
    destaque: projeto.destaque ?? false,
    fotos: [],
    video: '',
    visivel: true,
  }));
}

// Lista publicada (só os visíveis) ou, sem publicação, a do site.
// Lista publicada (só os visíveis, destaques primeiro) ou a do site.
export function publishedProjects(edits?: ProjectEdit[]) {
  const list = edits
    ? edits
        .filter((projeto) => projeto.visivel)
        .map((projeto) => ({
          id: projeto.id,
          titulo: projeto.titulo,
          modalidade: projeto.modalidade,
          cursos: projeto.cursos,
          ano: projeto.ano,
          resumo: projeto.resumo,
          descricao: projeto.descricao || undefined,
          destaque: projeto.destaque,
          link: projeto.link || undefined,
          fotos: projeto.fotos,
          video: projeto.video || undefined,
        }))
    : projetos.map((projeto) => ({
        ...projeto,
        destaque: projeto.destaque ?? false,
        fotos: [] as string[],
        video: undefined as string | undefined,
      }));
  // Ordem estável: destaques primeiro, depois a ordem escolhida.
  return [
    ...list.filter((projeto) => projeto.destaque),
    ...list.filter((projeto) => !projeto.destaque),
  ];
}
