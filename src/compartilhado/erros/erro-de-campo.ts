import type { CodigoErro } from '../../contratos';
import { fabricaErro, type ErroAplicacao } from './erro-aplicacao';

/**
 * Fábrica de um erro de negócio ligado a um campo da entrada, para o front-end mostrá-lo junto
 * do campo. Cada chamada da fábrica cria um erro novo.
 */
export function fabricaErroDeCampo(
  codigo: CodigoErro,
  mensagem: string,
  campo: string,
  mensagemCampo: string,
): () => ErroAplicacao {
  return fabricaErro(codigo, mensagem, [{ campo, mensagem: mensagemCampo }]);
}
