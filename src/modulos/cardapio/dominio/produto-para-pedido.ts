import type { Categoria } from './categoria';
import type { GrupoOpcoes } from './grupo-opcoes';
import type { Produto } from './produto';

/**
 * O que o pedido precisa de um produto da loja para conferir o carrinho e copiar o item
 * (porta CardapioParaPedido; ARQUITETURA-BACKEND.md, seção 2.6).
 */
export interface ProdutoParaPedido {
  readonly id: string;
  readonly nome: string;
  /** Preço base em centavos. */
  readonly preco: number;
  readonly esgotado: boolean;
  /** `false` quando a categoria está pausada (RF08). */
  readonly categoriaAtiva: boolean;
  /** Na ordem de `gruposOpcoesIds`, com as opções na ordem do grupo. */
  readonly grupos: readonly GrupoOpcoes[];
}

/**
 * Junta cada produto à sua categoria e aos seus grupos, todos já lidos da mesma loja. Categoria ou
 * grupo que não veio na leitura conta como inexistente: a categoria como não ativa, o grupo fica de fora.
 */
export function produtosParaPedido(
  produtos: readonly Produto[],
  categorias: readonly Categoria[],
  grupos: readonly GrupoOpcoes[],
): ProdutoParaPedido[] {
  return produtos.map(
    ({ id, nome, preco, esgotado, categoriaId, gruposOpcoesIds }) => ({
      id,
      nome,
      preco,
      esgotado,
      categoriaAtiva: categorias.some((c) => c.id === categoriaId && c.ativa),
      grupos: gruposOpcoesIds.flatMap((grupoId) =>
        grupos.filter((g) => g.id === grupoId),
      ),
    }),
  );
}
