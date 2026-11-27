import { fabricaErro } from '../../../compartilhado/erros/erro-aplicacao';

/**
 * Entregador (motoboy) da loja (ARQUITETURA-BANCO.md, seção 4.9, RF28). Só entregador ativo pode
 * ser atribuído a um pedido.
 */
export interface Entregador {
  readonly id: string;
  readonly nome: string;
  readonly whatsapp: string;
  readonly ativo: boolean;
}

/** O que o lojista informa ao cadastrar um entregador (RF28). */
export type DadosEntregador = Pick<Entregador, 'nome' | 'whatsapp'>;

/** O que o despacho precisa de um entregador ativo: a cópia que o pedido guarda (seção 4.10). */
export type EntregadorDespachavel = Pick<
  Entregador,
  'id' | 'nome' | 'whatsapp'
>;

/** Por que um entregador não pode ser atribuído: inexistente ou de outra loja, ou desativado. */
export type ResultadoEntregador =
  EntregadorDespachavel | 'nao_encontrado' | 'inativo';

/** Entregador inexistente e entregador de outra loja respondem igual (RNF08, RNF14). */
export const entregadorNaoEncontrado = fabricaErro(
  'ENTREGADOR_NAO_ENCONTRADO',
  'Entregador não encontrado.',
);

/** Decide se o entregador lido da loja pode ser atribuído a um pedido (RF28). */
export function paraDespacho(
  entregador: Entregador | null,
): ResultadoEntregador {
  if (entregador === null) return 'nao_encontrado';
  if (!entregador.ativo) return 'inativo';
  const { id, nome, whatsapp } = entregador;
  return { id, nome, whatsapp };
}
