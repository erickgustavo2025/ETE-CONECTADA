// Registra só o tipo e o código. A mensagem do banco pode citar dados do aluno.
export function logUnexpectedError(action: string, error: unknown) {
  const code =
    error instanceof Error && 'code' in error && typeof error.code === 'string'
      ? ` ${error.code}`
      : '';
  const name = error instanceof Error ? error.name : 'Erro desconhecido';
  console.error(`Falha ao ${action}: ${name}${code}`);
}
