export const declarationPage = { width: 595.28, height: 841.89 };

export const modelBlocks = {
  header: {
    label: 'Cabeçalho e brasão',
    box: [36, 52, 523, 151],
    min: [225, 100],
  },
  title: { label: 'Título', box: [45, 216, 505, 32], min: [130, 27] },
  body: {
    label: 'Texto da declaração',
    box: [45, 265, 505, 264],
    min: [270, 156],
  },
  date: { label: 'Cidade e data', box: [45, 539, 505, 25], min: [165, 24] },
  secretary: {
    label: 'Assinatura da Secretaria',
    box: [45, 574, 235, 96],
    min: [135, 77],
  },
  director: {
    label: 'Assinatura da Gestão',
    box: [315, 574, 235, 96],
    min: [135, 77],
  },
  qr: { label: 'QR, código e link', box: [45, 675, 505, 100], min: [270, 65] },
  footer: { label: 'Rodapé', box: [45, 778, 505, 48], min: [150, 28] },
} as const;

export type ModelBlock = keyof typeof modelBlocks;
export type ModelBox = [number, number, number, number];
export const modelBlockKeys = Object.keys(modelBlocks) as ModelBlock[];

export const modelTextFields = {
  header: {
    label: 'Texto do cabeçalho',
    max: 240,
    initial:
      'Secretaria de Educação\nEscola Técnica Estadual\nAdvogado José David Gil Rodrigues\nwww.pe.gov.br',
  },
  title: { label: 'Título', max: 90, initial: 'DECLARAÇÃO DE VÍNCULO' },
  body: {
    label: 'Texto e campos da declaração',
    max: 500,
    initial: '{{vinculo}}',
  },
  city: {
    label: 'Cidade da emissão',
    max: 85,
    initial: 'Jaboatão dos Guararapes',
  },
  secretaryName: { label: 'Nome da Secretaria', max: 180, initial: '' },
  secretaryRole: {
    label: 'Cargo da Secretaria',
    max: 80,
    initial: 'Secretário(a) Escolar',
  },
  secretaryRegistration: {
    label: 'Matrícula da Secretaria',
    max: 55,
    initial: '',
  },
  directorName: { label: 'Nome da Gestão', max: 180, initial: '' },
  directorRole: {
    label: 'Cargo da Gestão',
    max: 80,
    initial: 'Gestor(a) / Diretor(a)',
  },
  directorRegistration: { label: 'Matrícula da Gestão', max: 55, initial: '' },
  footer: {
    label: 'Texto do rodapé',
    max: 320,
    initial:
      'Escola Técnica Estadual Advogado José David Gil Rodrigues\nBR 101 Sul, km 78, Jardim Jordão, Jaboatão dos Guararapes-PE.\nInformações e Serviços: (81) 3181-2971',
  },
} as const;

export type ModelText = keyof typeof modelTextFields;
export const modelTextKeys = Object.keys(modelTextFields) as ModelText[];
export const modelStudentFields = {
  birthDate: 'Data de nascimento',
  birthplace: 'Naturalidade',
  parentage: 'Filiação',
  cpf: 'CPF',
  schoolRegistration: 'Número de matrícula',
  socialName: 'Nome social',
} as const;
export type ModelStudentField = keyof typeof modelStudentFields;
export const modelStudentFieldKeys = Object.keys(
  modelStudentFields,
) as ModelStudentField[];
export const defaultModelStudentFields: Record<ModelStudentField, boolean> = {
  schoolRegistration: false,
  cpf: true,
  birthDate: true,
  birthplace: true,
  parentage: true,
  socialName: true,
};
export function modelStudentDescription(
  name: string,
  parts: Partial<Record<ModelStudentField, string>>,
  included = defaultModelStudentFields,
) {
  return [
    name,
    ...modelStudentFieldKeys
      .filter((key) => included[key])
      .map((key) => parts[key])
      .filter(Boolean),
  ].join(', ');
}
export type DeclarationModelLayout = {
  blocks: Record<ModelBlock, ModelBox>;
  text: Record<ModelText, string>;
  signatures?: Partial<Record<ModelImageKey, SignatureOptions>>;
  studentFields?: Record<ModelStudentField, boolean>;
};
export type DeclarationModelMode = 'INTEGRADO' | 'SUBSEQUENTE';
export type DeclarationBodyParts = Record<
  'vinculo' | 'aluno' | 'matricula' | 'atividades',
  string
>;
export const modelImageKeys = ['secretary', 'director'] as const;
export const declarationModelImageLimit = 600_000;
export type ModelImageKey = (typeof modelImageKeys)[number];

export type SignaturePlacement = {
  height: number;
  left: number;
  top: number;
};
export type SignatureOptions = {
  hideLine: boolean;
  placement?: SignaturePlacement;
};

export const defaultSignaturePlacement: SignaturePlacement = {
  height: 33,
  left: 50,
  top: 0,
};

export function signatureImageHeightLimit(block: ModelBox) {
  return Math.max(0, Math.floor(block[3] - 42));
}

export function signatureImageGeometry(
  block: ModelBox,
  dimensions: { width: number; height: number },
  placement?: SignaturePlacement,
) {
  const [x, y, blockWidth] = block;
  const settings = placement ?? defaultSignaturePlacement;
  const maxHeight = signatureImageHeightLimit(block);
  const availableWidth = Math.max(0, blockWidth - 16);
  const scale = Math.min(
    availableWidth / dimensions.width,
    Math.min(settings.height, maxHeight) / dimensions.height,
  );
  const width = dimensions.width * scale;
  const height = dimensions.height * scale;
  const horizontalTravel = Math.max(0, availableWidth - width);
  const verticalTravel = Math.max(0, maxHeight - height);
  const left = (horizontalTravel * settings.left) / 100;
  const top = placement ? (verticalTravel * settings.top) / 100 : 35 - height;

  return {
    x: x + 8 + left,
    y: y + top,
    width,
    height,
    horizontalTravel,
    verticalTravel,
    lineOffset: Math.max(37, top + height + 2),
  };
}

export function defaultDeclarationModel(): DeclarationModelLayout {
  return {
    blocks: Object.fromEntries(
      modelBlockKeys.map((key) => [key, [...modelBlocks[key].box]]),
    ) as DeclarationModelLayout['blocks'],
    text: Object.fromEntries(
      modelTextKeys.map((key) => [key, modelTextFields[key].initial]),
    ) as DeclarationModelLayout['text'],
  };
}

export function modelLayoutError(layout: DeclarationModelLayout) {
  for (const key of modelBlockKeys) {
    const [x, y, width, height] = layout.blocks[key];
    const { label, min } = modelBlocks[key];
    if (
      ![x, y, width, height].every(Number.isFinite) ||
      x < 16 ||
      y < 44 ||
      x + width > declarationPage.width - 16 ||
      y + height > declarationPage.height - 14 ||
      width < min[0] ||
      height < min[1]
    ) {
      return `Confira posição e tamanho de “${label}” dentro da folha A4.`;
    }
  }
  for (const [index, key] of modelBlockKeys.entries()) {
    const [x, y, width, height] = layout.blocks[key];
    for (const other of modelBlockKeys.slice(index + 1)) {
      const [ox, oy, ow, oh] = layout.blocks[other];
      if (x < ox + ow && ox < x + width && y < oy + oh && oy < y + height) {
        return `“${modelBlocks[key].label}” e “${modelBlocks[other].label}” estão sobrepostos.`;
      }
    }
  }
  const tokens = [...layout.text.body.matchAll(/\{\{([^{}]+)\}\}/g)]
    .map((match) => match[1])
    .sort()
    .join(',');
  if (tokens !== 'vinculo' && tokens !== 'aluno,atividades,matricula')
    return 'Use {{vinculo}} para o parágrafo padrão ou inclua uma vez cada campo: {{aluno}}, {{matricula}} e {{atividades}}.';
  return '';
}

export function fillDeclarationModel(
  template: string,
  parts: DeclarationBodyParts,
) {
  return template.replace(
    /\{\{(vinculo|aluno|matricula|atividades)\}\}/g,
    (_, key: keyof DeclarationBodyParts) => parts[key],
  );
}
