import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { PosicaoItem } from '../../dominio/ordenacao';
import type {
  AlteracoesProduto,
  Produto,
  ProdutoNovo,
} from '../../dominio/produto';

/**
 * Produtos de uma loja. Todo método filtra pelo tenantId (RNF01, RNF08); os que devolvem `null`
 * deixam a decisão de "não encontrado" para o caso de uso.
 */
export interface RepositorioProdutos {
  /** Todos os produtos da loja, sem ordem garantida. */
  listar(tenantId: TenantId): Promise<Produto[]>;
  /** Os produtos de uma categoria da loja, sem ordem garantida. */
  listarDaCategoria(
    tenantId: TenantId,
    categoriaId: string,
  ): Promise<Produto[]>;
  /** Os produtos da loja entre os identificadores, sem ordem garantida. */
  listarPorIds(tenantId: TenantId, ids: readonly string[]): Promise<Produto[]>;
  /** `null` se o produto não existe nessa loja. */
  buscar(tenantId: TenantId, produtoId: string): Promise<Produto | null>;
  inserir(tenantId: TenantId, produto: ProdutoNovo): Promise<Produto>;
  /** Devolve o produto alterado; `null` se ele não existe nessa loja. */
  atualizar(
    tenantId: TenantId,
    produtoId: string,
    alteracoes: AlteracoesProduto,
  ): Promise<Produto | null>;
  /**
   * Grava a chave da foto (ou `null`) em uma única operação e devolve o produto como estava antes,
   * para remover o arquivo substituído; `null` se ele não existe nessa loja.
   */
  substituirFoto(
    tenantId: TenantId,
    produtoId: string,
    fotoChave: string | null,
  ): Promise<Produto | null>;
  /** Devolve o produto excluído; `null` se ele não existe nessa loja. */
  excluir(tenantId: TenantId, produtoId: string): Promise<Produto | null>;
  /** Grava a ordem de cada produto indicado, só entre os da loja. */
  regravarOrdem(
    tenantId: TenantId,
    posicoes: readonly PosicaoItem[],
  ): Promise<void>;
  /** Tira o grupo de `gruposOpcoesIds` de todos os produtos da loja (exclusão do grupo). */
  desvincularGrupo(tenantId: TenantId, grupoId: string): Promise<void>;
}

export const REPOSITORIO_PRODUTOS = Symbol('REPOSITORIO_PRODUTOS');
