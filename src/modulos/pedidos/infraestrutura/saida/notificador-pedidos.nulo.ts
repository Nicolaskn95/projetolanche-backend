import type { NotificadorPedidos } from '../../aplicacao/portas/notificador-pedidos.porta';

/**
 * Notificador que ainda não avisa ninguém: o tempo real entra na fatia B20, que liga a porta ao
 * adaptador Socket.io (ARQUITETURA-BACKEND.md, seção 2.6, "Tempo real").
 */
export class NotificadorPedidosNulo implements NotificadorPedidos {
  pedidoRecebido(): void {}

  pedidoAtualizado(): void {}
}
