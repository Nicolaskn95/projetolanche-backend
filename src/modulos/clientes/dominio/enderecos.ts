import type { Coordenadas, EnderecoEntrega } from '../../../contratos';

/** O que identifica um endereço salvo do cliente (ARQUITETURA.md, seção 11.10, "Cliente"). */
type ChaveEndereco = Pick<EnderecoEntrega, 'cep' | 'numero' | 'complemento'>;

/** Endereço salvo do cliente: o ponto confirmado no pedido do modo raio, nunca taxa nem faixa (p13). */
export type EnderecoSalvo = EnderecoEntrega & {
  readonly pontoEntrega: Coordenadas | null;
};

/** Troca o ponto do endereço já salvo com o mesmo CEP, número e complemento (S6-10). */
export type PontoDoEndereco = ChaveEndereco & {
  readonly pontoEntrega: Coordenadas | null;
};

function mesmoLugar(a: ChaveEndereco, b: ChaveEndereco): boolean {
  return (
    a.cep === b.cep && a.numero === b.numero && a.complemento === b.complemento
  );
}

/**
 * Endereços usados pelo cliente da loja (RF16), na ordem em que foram salvos. O endereço com o mesmo
 * CEP, número e complemento de um já salvo não entra de novo, e o salvo fica como está.
 */
export function incluirEndereco<E extends ChaveEndereco>(
  salvos: readonly E[],
  novo: E,
): E[] {
  return salvos.some((salvo) => mesmoLugar(salvo, novo))
    ? [...salvos]
    : [...salvos, novo];
}

/**
 * O que um pedido acrescenta aos endereços salvos do cliente: o endereço do Delivery, quando ainda
 * não está na lista; nada na Retirada (`null`).
 */
export function enderecosNovos<E extends ChaveEndereco>(
  salvos: readonly E[],
  novo: E | null,
): E[] {
  return novo === null
    ? []
    : incluirEndereco(salvos, novo).slice(salvos.length);
}
