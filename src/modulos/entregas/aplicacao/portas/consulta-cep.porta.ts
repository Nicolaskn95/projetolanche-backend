import type { Cep, EnderecoCep } from '../../../../contratos';

/**
 * Endereço de um CEP pelo ViaCEP, com cache (RF16, RNF16). Nunca lança: `null` quando o CEP não tem
 * bairro, não existe ou o serviço está indisponível, e o cliente escolhe o bairro na lista.
 */
export interface ConsultaCep {
  consultar(cep: Cep): Promise<EnderecoCep | null>;
}

export const CONSULTA_CEP = Symbol('CONSULTA_CEP');
