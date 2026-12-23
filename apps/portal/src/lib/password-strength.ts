export const weakPasswordMessage =
  'Essa senha é fácil de adivinhar. Evite sequências, palavras comuns e seus dados. Uma frase curta funciona bem.';

// Palavras que, sozinhas ou com números em volta, estão entre as primeiras tentadas.
const commonWords = new Set(
  `senha minhasenha senhas password passw passwd pass acesso login entrar
  admin administrador root user usuario teste testes test mudar trocar
  qwerty qwertyuiop asdf asdfgh asdfghjkl zxcvbn zxcvbnm qwer abc abcd abcde
  abcdef escola escolas colegio aluno aluna alunos professor professora
  secretaria diretor diretora ete eteconectada conectada gilrodrigues estudante
  matricula portal turma enfermagem administracao desenvolvimento
  brasil brazil pernambuco recife jaboatao jordao nordeste
  flamengo corinthians palmeiras santos vasco gremio cruzeiro
  sport sportrecife nautico santacruz saopaulo botafogo fluminense
  jesus jesuscristo deus deusefiel deusnocomando deuseamor
  amor amorzinho teamo euteamo meuamor familia felicidade princesa
  princesinha bebe gatinha gatinho lindo linda saudade estrela
  futebol neymar ronaldo pokemon naruto minecraft roblox freefire
  iloveyou welcome dragon monkey sunshine letmein master football
  superman batman computador celular internet samsung google facebook
  instagram`
    .split(/\s+/)
    .filter(Boolean),
);
const runs = [
  '01234567890123456789',
  'abcdefghijklmnopqrstuvwxyz',
  'qwertyuiopasdfghjklzxcvbnm',
  '1q2w3e4r5t6y7u8i9o0p',
  '1qaz2wsx3edc4rfv5tgb6yhn7ujm',
];
const reverse = (value: string) => [...value].reverse().join('');
const sequences = [...runs, ...runs.map(reverse)];

const plain = (value: string) =>
  value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const swapped: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
  '!': 'i',
};
const unswap = (value: string) =>
  value.replace(/[013457@$!]/g, (char) => swapped[char]);
// Tira até 8 números ou símbolos de cada ponta: em "S3nh@2026" sobra "senha".
function hasCommonCore(value: string) {
  const before = value.match(/^[^a-z]{0,8}/)![0].length;
  const after = value.match(/[^a-z]{0,8}$/)![0].length;
  for (let start = 0; start <= before; start++)
    for (let end = 0; end <= after; end++)
      if (commonWords.has(unswap(value.slice(start, value.length - end))))
        return true;
  return false;
}

/** Dados da pessoa que não devem formar a senha, quando já são conhecidos. */
export type PasswordOwner = {
  email?: string | null;
  cpf?: string | null;
  schoolRegistration?: string | null;
  birthDate?: string | Date | null;
};

function ownerPieces(owner: PasswordOwner) {
  const birth =
    owner.birthDate instanceof Date
      ? owner.birthDate.toISOString().slice(0, 10)
      : (owner.birthDate ?? '');
  const [year, month, day] = birth.split('-');
  return [
    plain(owner.email?.split('@')[0] ?? '').replace(/[\s._/-]/g, ''),
    owner.cpf?.replace(/\D/g, '') ?? '',
    owner.schoolRegistration ?? '',
    ...(day ? [`${day}${month}${year}`, `${year}${month}${day}`] : []),
  ].filter((piece) => piece.length >= 5);
}

// Vale só para senha nova. No login, a senha antiga continua entrando.
export function weakPassword(password: string, owner: PasswordOwner = {}) {
  const value = plain(password);
  const compact = value.replace(/[\s._/-]/g, '');
  // CPF, telefone, data de nascimento e matrícula são só números.
  if (/^\d{0,14}$/.test(compact)) return true;
  // "aaaaaaaa", "abababab", "abc1abc1".
  if (new Set(value).size <= 2 || /^([^\n]{1,4})\1+$/u.test(value)) return true;
  if (sequences.some((run) => run.includes(compact))) return true;
  if (hasCommonCore(value)) return true;
  return ownerPieces(owner).some(
    (piece) =>
      compact.includes(piece) && compact.replace(piece, '').length <= 5,
  );
}
