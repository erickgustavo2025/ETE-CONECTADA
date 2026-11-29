// Contrato do conteúdo editável do site (EC-139). O portal guarda e publica;
// o site só lê a versão publicada. Começa pelo nome e pela história.
export type SiteContent = {
  schemaVersion: 1;
  schoolName: string;
  history: string[];
};

export const siteContentLimits = {
  schoolName: { min: 3, max: 120 },
  paragraph: { min: 1, max: 1200 },
  paragraphs: { min: 1, max: 8 },
} as const;

export class SiteContentError extends Error {
  constructor(
    message: string,
    readonly field: 'schoolName' | 'history' | 'content',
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
    keys.some((k) => !['schemaVersion', 'schoolName', 'history'].includes(k)) ||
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
  return { schemaVersion: 1, schoolName, history: history as string[] };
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
