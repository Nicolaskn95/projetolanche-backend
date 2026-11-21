import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { ProdutoParaPedido } from '../../dominio/produto-para-pedido';

/**
 * Porta oferecida pelo módulo cardapio ao módulo pedidos (exportada pelo CardapioModule;
 * ARQUITETURA-BACKEND.md, seção 2.6). Lê do banco a cada chamada, sem cache.
 */
export interface CardapioParaPedido {
  /**
   * Os produtos da loja entre os identificadores pedidos, sem ordem garantida. Produto inexistente
   * ou de outra loja não vem (RNF14): o pedido o trata como fora do cardápio.
   */
  obterProdutos(
    tenantId: TenantId,
    produtoIds: readonly string[],
  ): Promise<ProdutoParaPedido[]>;
}

export const CARDAPIO_PARA_PEDIDO = Symbol('CARDAPIO_PARA_PEDIDO');
