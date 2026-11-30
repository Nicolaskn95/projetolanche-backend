import type { StatusPedido } from '../../../contratos';

/** Status em que o pedido terminou (seção 5.1): só com todos assim a exclusão dos dados é permitida. */
export const STATUS_QUE_ENCERRAM_PEDIDO: readonly StatusPedido[] = [
  'concluido',
  'recusado',
  'cancelado',
];

/** A exclusão dos dados do cliente é recusada se algum pedido dele ainda não terminou (RNF09, E7-3 a). */
export function exclusaoRecusada(
  statusDosPedidos: readonly StatusPedido[],
): boolean {
  return statusDosPedidos.some(
    (status) => !STATUS_QUE_ENCERRAM_PEDIDO.includes(status),
  );
}
