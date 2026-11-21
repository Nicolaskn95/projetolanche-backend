import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { RepositorioProdutos } from '../../src/modulos/cardapio/aplicacao/portas/repositorio-produtos.porta';
import type { PosicaoItem } from '../../src/modulos/cardapio/dominio/ordenacao';
import type {
  AlteracoesProduto,
  Produto,
  ProdutoNovo,
} from '../../src/modulos/cardapio/dominio/produto';
import { proximoId } from './ids';

interface Registro {
  readonly tenantId: TenantId;
  produto: Produto;
}

/**
 * Repositório de produtos em memória. Guarda na ordem de inserção, não na de `ordem`, como o
 * MongoDB sem `sort`. `aoDesvincular` permite ao teste observar quando a desvinculação acontece.
 */
export class RepositorioProdutosMemoria implements RepositorioProdutos {
  registros: Registro[] = [];
  aoDesvincular: () => void = () => undefined;

  listar(tenantId: TenantId): Promise<Produto[]> {
    return Promise.resolve(this.daLoja(tenantId).map((r) => r.produto));
  }

  listarDaCategoria(
    tenantId: TenantId,
    categoriaId: string,
  ): Promise<Produto[]> {
    return Promise.resolve(
      this.daLoja(tenantId)
        .map((r) => r.produto)
        .filter((produto) => produto.categoriaId === categoriaId),
    );
  }

  listarPorIds(tenantId: TenantId, ids: readonly string[]): Promise<Produto[]> {
    return Promise.resolve(
      this.daLoja(tenantId)
        .map((r) => r.produto)
        .filter(({ id }) => ids.includes(id)),
    );
  }

  buscar(tenantId: TenantId, produtoId: string): Promise<Produto | null> {
    return Promise.resolve(this.registro(tenantId, produtoId)?.produto ?? null);
  }

  inserir(tenantId: TenantId, novo: ProdutoNovo): Promise<Produto> {
    const produto = { ...novo, id: proximoId() };
    this.registros.push({ tenantId, produto });
    return Promise.resolve(produto);
  }

  atualizar(
    tenantId: TenantId,
    produtoId: string,
    alteracoes: AlteracoesProduto,
  ): Promise<Produto | null> {
    return Promise.resolve(this.alterar(tenantId, produtoId, alteracoes));
  }

  substituirFoto(
    tenantId: TenantId,
    produtoId: string,
    fotoChave: string | null,
  ): Promise<Produto | null> {
    const anterior = this.registro(tenantId, produtoId)?.produto ?? null;
    this.alterar(tenantId, produtoId, { fotoChave });
    return Promise.resolve(anterior);
  }

  excluir(tenantId: TenantId, produtoId: string): Promise<Produto | null> {
    const registro = this.registro(tenantId, produtoId);
    this.registros = this.registros.filter((r) => r !== registro);
    return Promise.resolve(registro?.produto ?? null);
  }

  regravarOrdem(
    tenantId: TenantId,
    posicoes: readonly PosicaoItem[],
  ): Promise<void> {
    for (const { id, ordem } of posicoes) {
      this.alterar(tenantId, id, { ordem });
    }
    return Promise.resolve();
  }

  desvincularGrupo(tenantId: TenantId, grupoId: string): Promise<void> {
    this.aoDesvincular();
    for (const registro of this.daLoja(tenantId)) {
      registro.produto = {
        ...registro.produto,
        gruposOpcoesIds: registro.produto.gruposOpcoesIds.filter(
          (id) => id !== grupoId,
        ),
      };
    }
    return Promise.resolve();
  }

  private alterar(
    tenantId: TenantId,
    produtoId: string,
    alteracoes: AlteracoesProduto,
  ): Produto | null {
    const registro = this.registro(tenantId, produtoId);
    if (registro === undefined) return null;
    registro.produto = { ...registro.produto, ...alteracoes };
    return registro.produto;
  }

  private daLoja(tenantId: TenantId): Registro[] {
    return this.registros.filter((r) => r.tenantId === tenantId);
  }

  private registro(tenantId: TenantId, produtoId: string) {
    return this.daLoja(tenantId).find((r) => r.produto.id === produtoId);
  }
}
