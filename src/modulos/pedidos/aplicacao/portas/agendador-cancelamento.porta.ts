import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/**
 * Agenda o cancelamento automático por falta de resposta (RF37, seção 5.7) na fila
 * `cancelamento-automatico`. Chamado só depois da unidade de trabalho que pôs o pedido em `novo`.
 * Não lança: uma falha vira log de erro com a loja e o número do pedido (RNF13), e a varredura cobre.
 */
export interface AgendadorCancelamento {
  /** Cancela o pedido ainda `novo` em `limiteAceiteEm`; um job por pedido (`aceite-<pedidoId>`). */
  agendarCancelamento(
    tenantId: TenantId,
    pedidoId: string,
    limiteAceiteEm: Date,
    numeroPedido: number,
  ): Promise<void>;
}

export const AGENDADOR_CANCELAMENTO = Symbol('AGENDADOR_CANCELAMENTO');
