/** Converte o documento lido do banco, ou devolve null quando ele não existe. */
export function converterSeExiste<D, E>(
  documento: D | null,
  converter: (documento: D) => E,
): E | null {
  return documento === null ? null : converter(documento);
}
