import type { TenantId } from '../tenant/tenant-id';

/**
 * Nomes das salas do tempo real (ARQUITETURA.md, seção 7.3). A sala é escolhida pelo servidor; o
 * cliente nunca a pede.
 */

/** Painel do lojista (canal `/painel`). */
export function salaDaLoja(tenantId: TenantId): string {
  return `loja:${tenantId}`;
}

/** Página de acompanhamento (canal `/acompanhamento`): o `_id` do pedido, nunca o token. */
export function salaDoPedido(pedidoId: string): string {
  return `pedido:${pedidoId}`;
}
