import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';

/** Numeração sequencial por loja (ARQUITETURA-BANCO.md, seção 4.15, `contadores`). */
export interface RepositorioContadores {
  /**
   * Soma 1 ao número de pedido da loja e o devolve, começando em 1. Chamado dentro da unidade de
   * trabalho do pedido: desfeita a transação, o número volta (ARQUITETURA.md, seção 11.10).
   */
  proximoNumeroPedido(tenantId: TenantId): Promise<number>;
}

export const REPOSITORIO_CONTADORES = Symbol('REPOSITORIO_CONTADORES');
