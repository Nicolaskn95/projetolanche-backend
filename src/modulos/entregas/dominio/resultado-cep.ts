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

/** Endereço já no vocabulário do domínio; `bairro` vazio quando o serviço não o devolveu. */
export interface EnderecoConvertido {
  readonly logradouro: string | null;
  readonly bairro: string;
  readonly cidade: string;
  readonly uf: EnderecoCep['uf'];
}

/** `com_bairro` ou `sem_bairro` conforme o serviço devolveu (ou não) o bairro (RF16). */
export function resultadoComEndereco(
  cep: EnderecoCep['cep'],
  { bairro, ...resto }: EnderecoConvertido,
): ResultadoCep {
  return bairro === ''
    ? { situacao: 'sem_bairro', endereco: { cep, ...resto } }
    : { situacao: 'com_bairro', endereco: { cep, bairro, ...resto } };
}
