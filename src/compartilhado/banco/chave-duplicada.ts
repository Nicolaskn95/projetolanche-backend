/** Código do MongoDB para violação de índice único. */
const CODIGO_CHAVE_DUPLICADA = 11000;

/**
 * Campo que identifica o índice violado: a última chave de `keyPattern`. Nos índices compostos
 * da loja a primeira é sempre `tenantId`; a última é a que dá sentido ao índice (ARQUITETURA.md,
 * seção 11.10, "Idempotência"). Num índice de uma chave só, a última é a única.
 */
function campoDuplicado(erro: unknown): string | undefined {
  if (typeof erro !== 'object' || erro === null) return undefined;
  const { code, keyPattern } = erro as { code?: unknown; keyPattern?: unknown };
  if (code !== CODIGO_CHAVE_DUPLICADA) return undefined;
  if (typeof keyPattern !== 'object' || keyPattern === null) return undefined;
  return Object.keys(keyPattern).at(-1);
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

/**
 * Para a gravação que só quer garantir que o documento existe (RNF10): a violação de índice único
 * significa que outra gravação o criou no mesmo instante, então devolve `quandoDuplicado`. Qualquer
 * outro erro volta a ser lançado. Uso: `.catch((erro) => aceitarChaveDuplicada(erro, valor))`.
 */
export function aceitarChaveDuplicada<T>(erro: unknown, quandoDuplicado: T): T {
  if (campoDuplicado(erro) === undefined) throw erro;
  return quandoDuplicado;
}
