import { atualizouUmDocumento } from './atualizou-um-documento';

/**
 * Numa remoção condicional, diz se o filtro achou e removeu exatamente um documento: só então a
 * devolução do uso do cupom desconta o contador (ARQUITETURA.md, seções 9.4 e 11.29). A contagem
 * é decidida como na atualização condicional.
 */
export function removeuUmDocumento(resultado: {
  readonly deletedCount: number;
}): boolean {
  return atualizouUmDocumento({ matchedCount: resultado.deletedCount });
}
