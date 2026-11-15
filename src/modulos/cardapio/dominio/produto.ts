import type {
  Produto as ProdutoSaida,
  SalvarProdutoEntrada,
} from '../../../contratos';
import { fabricaErro } from '../../../compartilhado/erros/erro-aplicacao';
import { conferirCategoria } from './categoria';
import { grupoOpcoesNaoEncontrado } from './grupo-opcoes';
import { emOrdem, proximaOrdem, type ItemOrdenado } from './ordenacao';

/**
 * Produto do cardápio (ARQUITETURA-BANCO.md, seção 4.5). `ordem` é a posição dentro da categoria;
 * `gruposOpcoesIds` está na ordem de exibição. `esgotado: true` = pausado (RF08).
 */
export interface Produto {
  readonly id: string;
  readonly categoriaId: string;
  readonly nome: string;
  readonly descricao: string;
  /** Preço base em centavos. */
  readonly preco: number;
  readonly esgotado: boolean;
  readonly ordem: number;
  readonly gruposOpcoesIds: readonly string[];
}

export type ProdutoNovo = Omit<Produto, 'id'>;

/** O que se grava ao alterar um produto: a edição inteira ou só `esgotado`. */
export type AlteracoesProduto = Partial<ProdutoNovo>;

/** Produto inexistente e produto de outra loja respondem igual (ARQUITETURA.md, seção 6). */
export const produtoNaoEncontrado = fabricaErro(
  'PRODUTO_NAO_ENCONTRADO',
  'Produto não encontrado.',
);

/**
 * A categoria e cada grupo do produto precisam ser da loja (ARQUITETURA-BANCO.md, seção 4.16):
 * senão CATEGORIA_NAO_ENCONTRADA, conferida primeiro, ou GRUPO_OPCOES_NAO_ENCONTRADO.
 */
export function conferirReferencias(
  {
    categoriaId,
    gruposOpcoesIds,
  }: Pick<SalvarProdutoEntrada, 'categoriaId' | 'gruposOpcoesIds'>,
  categoriasDaLoja: readonly string[],
  gruposDaLoja: readonly string[],
): void {
  conferirCategoria(categoriaId, categoriasDaLoja);
  if (!gruposOpcoesIds.every((id) => gruposDaLoja.includes(id))) {
    throw grupoOpcoesNaoEncontrado();
  }
}

/** Produto novo entra disponível, no fim da categoria; a foto vem depois, pela rota própria. */
export function novoProduto(
  entrada: SalvarProdutoEntrada,
  daCategoria: readonly ItemOrdenado[],
): ProdutoNovo {
  return { ...entrada, esgotado: false, ordem: proximaOrdem(daCategoria) };
}

/**
 * Edição: substitui os dados, sem tocar em `esgotado`. Na mesma categoria mantém a posição; ao
 * mudar de categoria, vai para o fim da nova (`daCategoria` são os produtos da categoria de destino).
 */
export function produtoSalvo(
  atual: Produto,
  entrada: SalvarProdutoEntrada,
  daCategoria: readonly ItemOrdenado[],
): AlteracoesProduto {
  const ordem =
    atual.categoriaId === entrada.categoriaId
      ? atual.ordem
      : proximaOrdem(daCategoria);
  return { ...entrada, ordem };
}

/** Produto no formato do contrato. A foto entra na fatia B10; até lá, `fotoUrl: null`. */
export function produtoNoPainel(produto: Produto): ProdutoSaida {
  return {
    ...produto,
    gruposOpcoesIds: [...produto.gruposOpcoesIds],
    fotoUrl: null,
  };
}

/** Produtos pela ordem das categorias recebidas (já ordenadas) e, dentro de cada uma, por `ordem`. */
export function emOrdemDoCardapio<
  T extends Pick<Produto, 'categoriaId' | 'ordem'>,
>(
  produtos: readonly T[],
  categoriasEmOrdem: readonly { readonly id: string }[],
): T[] {
  return categoriasEmOrdem.flatMap(({ id }) =>
    emOrdem(produtos.filter(({ categoriaId }) => categoriaId === id)),
  );
}
