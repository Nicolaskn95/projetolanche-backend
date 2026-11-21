import type { Pedido } from '../../dominio/pedido';

/**
 * Aviso em tempo real dos pedidos (RF09; ARQUITETURA-BACKEND.md, seção 2.6, "Tempo real").
 * Chamado só depois da unidade de trabalho confirmada; não lança erro: uma falha ao avisar não
 * desfaz o pedido nem muda a resposta.
 */
export interface NotificadorPedidos {
  /** Pedido novo para o painel da loja (`pedido:recebido`). */
  pedidoRecebido(pedido: Pedido): void;
}

export const NOTIFICADOR_PEDIDOS = Symbol('NOTIFICADOR_PEDIDOS');
