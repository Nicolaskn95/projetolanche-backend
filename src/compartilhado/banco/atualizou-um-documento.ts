/**
 * Numa atualização condicional, diz se a pré-condição do filtro valia: o filtro achou o documento.
 * Usa `matchedCount`, e não `modifiedCount`, porque é o filtro que carrega a pré-condição
 * (ARQUITETURA.md, seção 9.4).
 */
export function atualizouUmDocumento(resultado: {
  readonly matchedCount: number;
}): boolean {
  return resultado.matchedCount === 1;
}
