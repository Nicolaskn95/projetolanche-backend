/** Diz se o driver devolveu um documento (remoção ou leitura condicional) ou `null`. */
export function achouDocumento(documento: unknown): boolean {
  return documento !== null;
}
