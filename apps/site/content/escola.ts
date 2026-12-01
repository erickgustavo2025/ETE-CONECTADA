// Conteúdo institucional do site. As fontes de cada dado estão em docs/site/fontes.md.
// Na fase 2 este arquivo passa a ser o valor inicial do painel da secretaria.

import type { Modalidade } from '../../../shared/site-content/site-courses';
import { patronName } from '../../../shared/site-content/site-content';
export type { Modalidade };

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
  nome: patronName,
  // Retrato da árvore do FamilySearch (ver docs/site/fontes.md). Trocar por foto cedida pela escola ou família.
  foto: '/images/patrono.jpg' as string | undefined,
};

// Símbolos das profissões usados nos cartões dos cursos.
export const simbolos: Record<string, string> = {
  ADM: '/images/cursos/adm.svg',
  DS: '/images/cursos/ds.svg',
  ENF: '/images/cursos/enfermagem.svg',
};

export { cursos } from '../../../shared/site-content/site-courses';
export type { Curso } from '../../../shared/site-content/site-courses';

export { estrutura } from '../../../shared/site-content/site-spaces';
export type {
  Estrutura,
  IconeEstrutura,
} from '../../../shared/site-content/site-spaces';

import type { Projeto as ProjetoDoSite } from '../../../shared/site-content/site-projects';
export { projetos } from '../../../shared/site-content/site-projects';
export type Projeto = ProjetoDoSite;
