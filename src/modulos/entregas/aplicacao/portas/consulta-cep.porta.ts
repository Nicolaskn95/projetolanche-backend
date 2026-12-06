import type { Cep } from '../../../../contratos';
import type { ResultadoCep } from '../../dominio/resultado-cep';

/**
 * Endereço de um CEP pelo serviço de CEP, com cache (RF16, RF23, RNF16). Nunca lança: a falha do
 * serviço é o resultado `indisponivel`.
 */
export interface ConsultaCep {
  consultar(cep: Cep): Promise<ResultadoCep>;
}

export const CONSULTA_CEP = Symbol('CONSULTA_CEP');
