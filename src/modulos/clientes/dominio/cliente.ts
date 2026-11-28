import { fabricaErro } from '../../../compartilhado/erros/erro-aplicacao';

/** O cliente de uma loja como o painel o lista (RF13): sem endereços. */
export interface Cliente {
  readonly id: string;
  readonly nome: string;
  readonly whatsapp: string;
  /** Pedidos criados na loja, em qualquer status (seção 6). */
  readonly totalPedidos: number;
  readonly ultimoPedidoEm: Date;
}

/** Cliente inexistente e cliente de outra loja respondem igual (RNF14). */
export const clienteNaoEncontrado = fabricaErro(
  'CLIENTE_NAO_ENCONTRADO',
  'Cliente não encontrado.',
);
