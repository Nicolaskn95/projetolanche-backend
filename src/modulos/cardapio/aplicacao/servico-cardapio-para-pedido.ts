import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import {
  produtosParaPedido,
  type ProdutoParaPedido,
} from '../dominio/produto-para-pedido';
import type { CardapioParaPedido } from './portas/cardapio-para-pedido.porta';
import type { RepositorioCategorias } from './portas/repositorio-categorias.porta';
import type { RepositorioGruposOpcoes } from './portas/repositorio-grupos-opcoes.porta';
import type { RepositorioProdutos } from './portas/repositorio-produtos.porta';

/**
 * Adaptador da porta CardapioParaPedido sobre os repositórios do cardápio: produtos e grupos lidos
 * por `_id`, sempre dentro da loja (RNF01, RNF14), a cada chamada e sem cache.
 */
export class ServicoCardapioParaPedido implements CardapioParaPedido {
  constructor(
    private readonly produtos: RepositorioProdutos,
    private readonly categorias: RepositorioCategorias,
    private readonly grupos: RepositorioGruposOpcoes,
  ) {}

  async obterProdutos(
    tenantId: TenantId,
    produtoIds: readonly string[],
  ): Promise<ProdutoParaPedido[]> {
    const produtos = await this.produtos.listarPorIds(tenantId, produtoIds);
    const grupoIds = produtos.flatMap(({ gruposOpcoesIds }) => gruposOpcoesIds);
    const [categorias, grupos] = await Promise.all([
      this.categorias.listar(tenantId),
      this.grupos.listarPorIds(tenantId, grupoIds),
    ]);
    return produtosParaPedido(produtos, categorias, grupos);
  }
}
