import type { StatusPedido } from '../../../contratos';
import type { Pedido } from './pedido';

const STATUS_COM_ESTORNO: readonly StatusPedido[] = ['recusado', 'cancelado'];

/**
 * O pedido que a lista "Estornos de hoje" mostra (RF26, seção 11.19): recusado ou cancelado e pago
 * por PIX. O pagamento em estorno é escolhido pela consulta; aqui só se confere o pedido.
 */
export function pedidoComEstornoPix(pedido: Pedido): boolean {
  return (
    pedido.formaPagamento === 'pix' &&
    STATUS_COM_ESTORNO.includes(pedido.status)
  );
}
