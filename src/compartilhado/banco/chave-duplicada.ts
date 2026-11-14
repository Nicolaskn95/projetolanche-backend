/** Código do MongoDB para violação de índice único. */
const CODIGO_CHAVE_DUPLICADA = 11000;

function campoDuplicado(erro: unknown): string | undefined {
  if (typeof erro !== 'object' || erro === null) return undefined;
  const { code, keyPattern } = erro as { code?: unknown; keyPattern?: unknown };
  if (code !== CODIGO_CHAVE_DUPLICADA) return undefined;
  if (typeof keyPattern !== 'object' || keyPattern === null) return undefined;
  return Object.keys(keyPattern)[0];
}

/**
 * Troca o erro de índice único do MongoDB pelo erro de negócio do campo repetido.
 * Qualquer outro erro volta sem mudança. Uso nos repositórios: `throw traduzirChaveDuplicada(erro, {...})`.
 */
export function traduzirChaveDuplicada(
  erro: unknown,
  traducoes: Readonly<Record<string, () => Error>>,
): unknown {
  const campo = campoDuplicado(erro);
  const traduzir = campo === undefined ? undefined : traducoes[campo];
  return traduzir === undefined ? erro : traduzir();
}
