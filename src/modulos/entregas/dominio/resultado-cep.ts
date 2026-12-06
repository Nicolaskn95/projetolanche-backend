import type { EnderecoCep } from '../../../contratos';

/**
 * O que a consulta de CEP descobriu (RF16, RF23, RNF16):
 * - `com_bairro`: endereço completo, o cliente do cardápio acha a zona de entrega por ele.
 * - `sem_bairro`: CEP válido, mas o serviço não devolveu bairro (CEP único da cidade).
 * - `nao_encontrado`: o serviço não conhece o CEP.
 * - `indisponivel`: serviço fora do ar, lento ou com resposta inválida.
 */
export type ResultadoCep =
  | { readonly situacao: 'com_bairro'; readonly endereco: EnderecoCep }
  | {
      readonly situacao: 'sem_bairro';
      readonly endereco: Omit<EnderecoCep, 'bairro'>;
    }
  | { readonly situacao: 'nao_encontrado' }
  | { readonly situacao: 'indisponivel' };

export const CEP_INDISPONIVEL: ResultadoCep = { situacao: 'indisponivel' };
