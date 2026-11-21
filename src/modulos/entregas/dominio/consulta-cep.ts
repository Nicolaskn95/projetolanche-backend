import type { ConsultaCep, EnderecoCep } from '../../../contratos';
import type { ZonaEntrega } from './zona-entrega';

/** O CEP não resolveu o bairro (sem bairro, não encontrado ou ViaCEP fora do ar): RF16. */
export const ESCOLHER_BAIRRO: ConsultaCep = { situacao: 'escolher_bairro' };

/**
 * Situação de um endereço com bairro (ARQUITETURA.md, seção 11.9, item 5): com a zona da loja é
 * `atendido`, com a taxa cadastrada (RF11); sem zona é `nao_atendido`, e o Delivery fica
 * bloqueado (RF20).
 */
export function situacaoDoEndereco(
  endereco: EnderecoCep,
  zona: ZonaEntrega | null,
): ConsultaCep {
  return zona === null
    ? { situacao: 'nao_atendido' }
    : { situacao: 'atendido', endereco, zona };
}
