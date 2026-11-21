import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { Pedido, PedidoNovo } from '../../dominio/pedido';

/**
 * A chave de idempotência já foi usada na loja por outro pedido (índice único
 * `{ tenantId, chaveIdempotencia }`): quem chama lê o pedido gravado pela chave (RNF10).
 */
export class ChaveIdempotenciaJaUsada extends Error {
  constructor() {
    super('Chave de idempotência já usada nesta loja.');
    this.name = 'ChaveIdempotenciaJaUsada';
  }
}

export interface RepositorioPedidos {
  /** O pedido da loja criado com a chave (RNF10); `null` se nenhum foi criado com ela. */
  buscarPorChaveIdempotencia(
    tenantId: TenantId,
    chaveIdempotencia: string,
  ): Promise<Pedido | null>;
  /** Grava o pedido na loja. Chave já usada na loja: ChaveIdempotenciaJaUsada. */
  inserir(tenantId: TenantId, pedido: PedidoNovo): Promise<Pedido>;
}

export const REPOSITORIO_PEDIDOS = Symbol('REPOSITORIO_PEDIDOS');
