import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type { PagamentosPix } from '../../pagamentos/aplicacao/portas/pagamentos-pix.porta';
import type { PagamentoPixDoPedido } from '../dominio/pagamento-do-pedido';
import type { Pedido } from '../dominio/pedido';

/** Só a leitura do pagamento, que todas as saídas do pedido usam (seção 11.16, "Saídas"). */
export type LeituraPagamentos = Pick<PagamentosPix, 'buscarPorPedido'>;

/** O pedido e o seu pagamento PIX, juntos para os conversores das rotas e do tempo real. */
export interface PedidoComPagamento {
  readonly pedido: Pedido;
  readonly pagamento: PagamentoPixDoPedido | null;
}

/** Só o pedido PIX tem pagamento (seção 4.11 do banco): os demais nem consultam. */
export async function comPagamento(
  pagamentos: LeituraPagamentos,
  tenantId: TenantId,
  pedido: Pedido,
): Promise<PedidoComPagamento> {
  const pagamento =
    pedido.formaPagamento === 'pix'
      ? await pagamentos.buscarPorPedido(tenantId, pedido.id)
      : null;
  return { pedido, pagamento };
}
