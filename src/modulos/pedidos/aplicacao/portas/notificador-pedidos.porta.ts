import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { PagamentoPixDoPedido } from '../../dominio/pagamento-do-pedido';
import type { Pedido } from '../../dominio/pedido';

/**
 * Aviso em tempo real dos pedidos (RF09; ARQUITETURA-BACKEND.md, seção 2.6, "Tempo real"), com o
 * pagamento PIX do pedido para as cargas (seção 11.16, "Saídas"; `null` sem PIX).
 * Chamado só depois da unidade de trabalho confirmada; não lança erro: uma falha ao avisar não
 * desfaz o pedido nem muda a resposta.
 */
export interface NotificadorPedidos {
  /** Pedido novo para o painel da loja `tenantId` (`pedido:recebido`). */
  pedidoRecebido(
    tenantId: TenantId,
    pedido: Pedido,
    pagamento: PagamentoPixDoPedido | null,
  ): void;
  /** Mudança de status, uma vez por mudança, para o painel e o acompanhamento (`pedido:atualizado`). */
  pedidoAtualizado(
    tenantId: TenantId,
    pedido: Pedido,
    pagamento: PagamentoPixDoPedido | null,
  ): void;
  /**
   * RF38: cancelado por falta de resposta (RF37), só para o painel da loja `tenantId`
   * (`pedido:cancelado_automaticamente`), depois do `pedidoAtualizado` da mesma mudança.
   */
  pedidoCanceladoAutomaticamente(
    tenantId: TenantId,
    pedido: Pedido,
    pagamento: PagamentoPixDoPedido | null,
  ): void;
  /**
   * Pagamento PIX confirmado (seção 5.4, RF10): `pedido:recebido` no painel, com o alerta, e
   * `pedido:atualizado` no acompanhamento; o pedido já está em `novo`.
   */
  pagamentoConfirmado(
    tenantId: TenantId,
    pedido: Pedido,
    pagamento: PagamentoPixDoPedido,
  ): void;
}

export const NOTIFICADOR_PEDIDOS = Symbol('NOTIFICADOR_PEDIDOS');
