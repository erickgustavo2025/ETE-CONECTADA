// Lê a lista de alunos colada pela secretaria (Excel, Google Planilhas ou texto).
// Ordem das colunas: matrícula, nome, nascimento, pai ou mãe, outro responsável.
// Só prepara o envio: o servidor confere tudo de novo antes de gravar.

export type PastedStudent = {
  registration: string;
  fullName: string;
  birthDate: string;
  parentOne?: string;
  parentTwo?: string;
};
export type PasteResult = {
  students: PastedStudent[];
  problems: string[];
  skippedHeader: boolean;
};

function separator(line: string) {
  if (line.includes('\t')) return '\t';
  if (line.includes(';')) return ';';
  return ',';
}

function isoDate(value: string): string | null {
  const text = value.trim();
  let day: number, month: number, year: number;
  const br = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (br) [day, month, year] = [Number(br[1]), Number(br[2]), Number(br[3])];
  else if (iso)
    [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;
  return date.toISOString().slice(0, 10);
}

const clean = (value: string | undefined) =>
  (value ?? '')
    .trim()
    .replace(/^"([\s\S]*)"$/, '$1')
    .replace(/\s+/g, ' ');

function isColumnHeader(cells: string[]) {
  const [registration = '', name = '', birth = ''] = cells
    .slice(0, 3)
    .map((cell) => cell.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase());
  return (
    /^matricula(?: escolar| do aluno)?$/.test(registration) &&
    /^nome(?: completo)?(?: do aluno)?$/.test(name) &&
    /^(?:data de )?nascimento$/.test(birth)
  );
}

export function parseClassListPaste(text: string): PasteResult {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim());
  const students: PastedStudent[] = [];
  const problems: string[] = [];
  let skippedHeader = false;
  lines.forEach((line, index) => {
    const cells = line.split(separator(line)).map(clean);
    if (index === 0 && isColumnHeader(cells)) {
      skippedHeader = true;
      return;
    }
    const registration = cells[0].replace(/[\s.-]/g, '');
    const where = `Linha ${students.length + problems.length + 1}`;
    if (!/^\d{6,8}$/.test(registration)) {
      problems.push(`${where}: a matrícula precisa ter de 6 a 8 números.`);
      return;
    }
    if (!cells[1]) {
      problems.push(`${where}: falta o nome do aluno.`);
      return;
    }
    const birthDate = isoDate(cells[2] ?? '');
    if (!birthDate) {
      problems.push(
        `${where}: confira a data de nascimento (use dia/mês/ano, por exemplo 06/06/2008).`,
      );
      return;
    }
    const student: PastedStudent = {
      registration,
      fullName: cells[1],
      birthDate,
    };
    if (cells[3]) student.parentOne = cells[3];
    if (cells[4]) student.parentTwo = cells[4];
    students.push(student);
  });
  return { students, problems, skippedHeader };
}
