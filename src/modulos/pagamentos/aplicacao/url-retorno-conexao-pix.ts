import { CAMINHO_RETORNO_CONEXAO_PIX } from '../../../contratos';

/** A URL de retorno do OAuth: `URL_FRONTEND + CAMINHO_RETORNO_CONEXAO_PIX` (seção 11.15). */
export function urlRetornoConexaoPix(urlFrontend: string): string {
  return urlFrontend + CAMINHO_RETORNO_CONEXAO_PIX;
}
