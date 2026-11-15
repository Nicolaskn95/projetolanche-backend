import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type {
  AlteracoesCategoria,
  Categoria,
  CategoriaNova,
} from '../../dominio/categoria';
import type { PosicaoItem } from '../../dominio/ordenacao';

/** Categorias de uma loja. Todo método filtra pelo tenantId (RNF01, RNF08). */
export interface RepositorioCategorias {
  /** Todas as categorias da loja, ativas e inativas, sem ordem garantida. */
  listar(tenantId: TenantId): Promise<Categoria[]>;
  inserir(tenantId: TenantId, categoria: CategoriaNova): Promise<Categoria>;
  /** Devolve a categoria alterada; `null` se ela não existe nessa loja. */
  atualizar(
    tenantId: TenantId,
    categoriaId: string,
    alteracoes: AlteracoesCategoria,
  ): Promise<Categoria | null>;
  /** Devolve a categoria excluída; `null` se ela não existe nessa loja. */
  excluir(tenantId: TenantId, categoriaId: string): Promise<Categoria | null>;
  /** Grava a ordem de cada categoria indicada, só entre as da loja. */
  regravarOrdem(
    tenantId: TenantId,
    posicoes: readonly PosicaoItem[],
  ): Promise<void>;
}

export const REPOSITORIO_CATEGORIAS = Symbol('REPOSITORIO_CATEGORIAS');
