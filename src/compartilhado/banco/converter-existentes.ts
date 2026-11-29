/** Converte cada documento lido e descarta os que a conversão recusa (devolve null), mantendo a ordem. */
export function converterExistentes<D, E>(
  documentos: readonly D[],
  converter: (documento: D) => E | null,
): E[] {
  return documentos.flatMap((documento) => {
    const convertido = converter(documento);
    return convertido === null ? [] : [convertido];
  });
}
