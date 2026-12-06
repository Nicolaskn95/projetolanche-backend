import type { StatusPedido } from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/**
 * Agenda as mensagens de WhatsApp ao cliente na fila `envio-whatsapp` (seção 11.24). Chamado só
 * depois da unidade de trabalho confirmada. Não lança: uma falha vira log de erro com a loja e o
 * número do pedido (RNF04, RNF13), e o pedido segue.
 */
export interface AgendadorMensagens {
  /** Um job por pedido e status (`jobId` `status-<pedidoId>-<status>`): a repetição é barrada. */
  agendarMensagemStatus(
    tenantId: TenantId,
    pedidoId: string,
    status: StatusPedido,
    numeroPedido: number,
  ): Promise<void>;
  /** Um job por pedido (`jobId` `entregador-<pedidoId>`), no despacho com entregador (RF28, seção 11.25). */
  agendarMensagemEntregador(
    tenantId: TenantId,
    pedidoId: string,
    numeroPedido: number,
  ): Promise<void>;
  /** Um job por pedido (`jobId` `entregador-cancelado-<pedidoId>`): o aviso ao motoboy do cancelamento (RF28). */
  agendarMensagemEntregadorCancelamento(
    tenantId: TenantId,
    pedidoId: string,
    numeroPedido: number,
  ): Promise<void>;
}

export const AGENDADOR_MENSAGENS = Symbol('AGENDADOR_MENSAGENS');
